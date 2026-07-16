import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    updateDoc,
    where,
} from 'firebase/firestore';
import { create } from 'zustand';
import { useAuthStore } from './auth-store';

export interface Friend {
    uid: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    balance: number; // positive = they owe you, negative = you owe them
    friendshipId?: string; // Firestore doc id of the friendship
}

export interface FriendRequest {
    id: string;
    fromUid: string;
    fromUsername: string;
    fromDisplayName: string;
    toUid: string;
    toUsername?: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: Date;
}

interface FriendsState {
    friends: Friend[];
    incomingRequests: FriendRequest[];
    outgoingRequests: FriendRequest[];
    loading: boolean;
    searchResults: Friend[];
    searchLoading: boolean;

    // Actions
    setFriends: (friends: Friend[]) => void;
    addFriend: (friend: Friend) => void;
    removeFriend: (uid: string) => void;
    deleteFriend: (uid: string) => Promise<void>;
    updateFriendBalance: (uid: string, balance: number) => Promise<void>;

    // Request actions
    sendFriendRequest: (toUser: { uid: string; username: string; displayName: string }) => Promise<void>;
    acceptRequest: (requestId: string) => Promise<void>;
    rejectRequest: (requestId: string) => Promise<void>;

    // Search
    searchUsers: (query: string) => Promise<void>;
    clearSearch: () => void;

    // Firebase subscriptions
    subscribeToFriends: (uid: string) => () => void;
    subscribeToRequests: (uid: string) => () => void;
}

export const useFriendsStore = create<FriendsState>((set, get) => ({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    loading: false,
    searchResults: [],
    searchLoading: false,

    setFriends: (friends) => set({ friends }),

    addFriend: (friend) =>
        set((state) => ({ friends: [...state.friends, friend] })),

    removeFriend: (uid) =>
        set((state) => ({
            friends: state.friends.filter((f) => f.uid !== uid),
        })),

    deleteFriend: async (uid: string) => {
        try {
            const currentUser = useAuthStore.getState().user;
            if (!currentUser) throw new Error('Not authenticated');

            // Use the friendship id captured during subscription; fall back to a query
            const friend = get().friends.find((f) => f.uid === uid);
            let friendshipId = friend?.friendshipId;

            if (!friendshipId) {
                const q = query(
                    collection(db, 'friendships'),
                    where('users', 'array-contains', currentUser.uid)
                );
                const snapshot = await getDocs(q);
                friendshipId = snapshot.docs.find((d) => d.data().users.includes(uid))?.id;
            }

            if (friendshipId) {
                await deleteDoc(doc(db, 'friendships', friendshipId));
            }

            // Update local state
            set((state) => ({
                friends: state.friends.filter((f) => f.uid !== uid),
            }));
        } catch (error) {
            console.error('Failed to delete friend:', error);
            throw error;
        }
    },

    updateFriendBalance: async (uid, balance) => {
        const currentUser = useAuthStore.getState().user;
        if (!currentUser) throw new Error('Not authenticated');

        const friend = get().friends.find((f) => f.uid === uid);
        const friendshipId = friend?.friendshipId;
        if (!friendshipId) throw new Error('Friendship not found');

        // Optimistic local update
        const previousFriends = get().friends;
        set((state) => ({
            friends: state.friends.map((f) =>
                f.uid === uid ? { ...f, balance } : f
            ),
        }));

        // Persist to Firestore - update BOTH sides of the friendship
        // My balance = X means friend's balance = -X
        try {
            await updateDoc(doc(db, 'friendships', friendshipId), {
                [`balances.${currentUser.uid}`]: balance,
                [`balances.${uid}`]: -balance, // Opposite for the friend
            });
        } catch (error) {
            // Roll back the optimistic update so local and remote stay in sync
            set({ friends: previousFriends });
            console.error('Failed to update friend balance:', error);
            throw error;
        }
    },

    sendFriendRequest: async (toUser) => {
        set({ loading: true });
        try {
            const currentUser = useAuthStore.getState().user;
            if (!currentUser) throw new Error('Not authenticated');

            // Use the already-loaded profile; fall back to a direct doc get
            const { useUserStore } = await import('./user-store');
            let profile = useUserStore.getState().profile;
            if (!profile) {
                const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
                profile = userSnap.exists() ? (userSnap.data() as any) : null;
            }

            const newRequest = {
                fromUid: currentUser.uid,
                fromUsername: profile?.username || 'unknown',
                fromDisplayName: profile?.displayName || 'Unknown',
                toUid: toUser.uid,
                toUsername: toUser.username,
                status: 'pending',
                createdAt: new Date().toISOString(),
            };

            await addDoc(collection(db, 'friendRequests'), newRequest);
            set({ loading: false });
        } catch (error: any) {
            set({ loading: false });
            throw error;
        }
    },

    acceptRequest: async (requestId) => {
        set({ loading: true });
        try {
            const request = get().incomingRequests.find((r) => r.id === requestId);
            if (!request) throw new Error('Request not found');

            const currentUser = useAuthStore.getState().user;
            if (!currentUser) throw new Error('Not authenticated');

            // Update request status
            await updateDoc(doc(db, 'friendRequests', requestId), {
                status: 'accepted',
            });

            // Create friendship document
            await addDoc(collection(db, 'friendships'), {
                users: [currentUser.uid, request.fromUid],
                balances: {
                    [currentUser.uid]: 0,
                    [request.fromUid]: 0,
                },
                createdAt: new Date().toISOString(),
            });

            set({ loading: false });
        } catch (error: any) {
            set({ loading: false });
            throw error;
        }
    },

    rejectRequest: async (requestId) => {
        set({ loading: true });
        try {
            await deleteDoc(doc(db, 'friendRequests', requestId));
            set((state) => ({
                incomingRequests: state.incomingRequests.filter((r) => r.id !== requestId),
                loading: false,
            }));
        } catch (error: any) {
            set({ loading: false });
            throw error;
        }
    },

    searchUsers: async (searchQuery) => {
        if (searchQuery.length < 2) {
            set({ searchResults: [], searchLoading: false });
            return;
        }

        set({ searchLoading: true });
        try {
            const currentUser = useAuthStore.getState().user;

            // Search by username prefix
            const q = query(
                collection(db, 'users'),
                where('username', '>=', searchQuery.toLowerCase()),
                where('username', '<=', searchQuery.toLowerCase() + '\uf8ff')
            );

            const snapshot = await getDocs(q);
            const results: Friend[] = snapshot.docs
                .map((doc) => {
                    const data = doc.data();
                    return {
                        uid: data.uid,
                        username: data.username,
                        displayName: data.displayName,
                        avatarUrl: data.avatarUrl,
                        balance: 0,
                    };
                })
                .filter((u) => u.uid !== currentUser?.uid); // Exclude self

            set({ searchResults: results, searchLoading: false });
        } catch (error) {
            console.error('Search error:', error);
            set({ searchResults: [], searchLoading: false });
        }
    },

    clearSearch: () => set({ searchResults: [], searchLoading: false }),

    // Subscribe to friends list in real-time
    subscribeToFriends: (uid: string) => {
        const q = query(
            collection(db, 'friendships'),
            where('users', 'array-contains', uid)
        );

        // Cache friend profiles so repeat snapshots (e.g. balance updates)
        // don't refetch every user document
        const profileCache = new Map<string, { username: string; displayName: string; avatarUrl?: string }>();

        return onSnapshot(q, async (snapshot) => {
            const friendships = snapshot.docs.map((docSnap) => ({
                id: docSnap.id,
                ...(docSnap.data() as any),
            }));

            // Fetch uncached profiles in parallel with direct doc gets
            // (user docs are keyed by uid)
            const uncachedUids = friendships
                .map((f) => f.users.find((u: string) => u !== uid))
                .filter((otherUid): otherUid is string => !!otherUid && !profileCache.has(otherUid));

            await Promise.all(
                uncachedUids.map(async (otherUid) => {
                    const userSnap = await getDoc(doc(db, 'users', otherUid));
                    if (userSnap.exists()) {
                        const data = userSnap.data();
                        profileCache.set(otherUid, {
                            username: data.username,
                            displayName: data.displayName,
                            avatarUrl: data.avatarUrl,
                        });
                    }
                })
            );

            const friends: Friend[] = [];
            for (const friendship of friendships) {
                const otherUid = friendship.users.find((u: string) => u !== uid);
                const profile = otherUid ? profileCache.get(otherUid) : undefined;
                if (otherUid && profile) {
                    const balances = friendship.balances || {};
                    friends.push({
                        uid: otherUid,
                        username: profile.username,
                        displayName: profile.displayName,
                        avatarUrl: profile.avatarUrl,
                        balance: balances[uid] || 0,
                        friendshipId: friendship.id,
                    });
                }
            }

            set({ friends });
        }, (error) => {
            console.error('Friends subscription error:', error);
        });
    },

    // Subscribe to friend requests
    subscribeToRequests: (uid: string) => {
        // Incoming requests
        const incomingQuery = query(
            collection(db, 'friendRequests'),
            where('toUid', '==', uid),
            where('status', '==', 'pending')
        );

        const outgoingQuery = query(
            collection(db, 'friendRequests'),
            where('fromUid', '==', uid),
            where('status', '==', 'pending')
        );

        const unsubIncoming = onSnapshot(incomingQuery, (snapshot) => {
            const requests: FriendRequest[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
                createdAt: new Date((doc.data() as any).createdAt),
            })) as FriendRequest[];
            set({ incomingRequests: requests });
        });

        const unsubOutgoing = onSnapshot(outgoingQuery, (snapshot) => {
            const requests: FriendRequest[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
                createdAt: new Date((doc.data() as any).createdAt),
            })) as FriendRequest[];
            set({ outgoingRequests: requests });
        });

        return () => {
            unsubIncoming();
            unsubOutgoing();
        };
    },
}));
