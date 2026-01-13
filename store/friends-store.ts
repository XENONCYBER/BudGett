import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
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

            // Find the friendship document
            const q = query(
                collection(db, 'friendships'),
                where('users', 'array-contains', currentUser.uid)
            );
            const snapshot = await getDocs(q);

            for (const docSnap of snapshot.docs) {
                const data = docSnap.data();
                if (data.users.includes(uid)) {
                    // Found the friendship, delete it
                    await deleteDoc(doc(db, 'friendships', docSnap.id));
                    break;
                }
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
        // Update local state first
        set((state) => ({
            friends: state.friends.map((f) =>
                f.uid === uid ? { ...f, balance } : f
            ),
        }));

        // Persist to Firestore - update BOTH sides of the friendship
        // My balance = X means friend's balance = -X
        try {
            const currentUser = useAuthStore.getState().user;
            if (!currentUser) return;

            // Find the friendship document
            const q = query(
                collection(db, 'friendships'),
                where('users', 'array-contains', currentUser.uid)
            );
            const snapshot = await getDocs(q);

            for (const docSnap of snapshot.docs) {
                const data = docSnap.data();
                if (data.users.includes(uid)) {
                    // Found the friendship, update BOTH balances
                    // My balance is positive (they owe me) = their balance is negative (they owe me)
                    await updateDoc(doc(db, 'friendships', docSnap.id), {
                        [`balances.${currentUser.uid}`]: balance,
                        [`balances.${uid}`]: -balance, // Opposite for the friend
                    });
                    break;
                }
            }
        } catch (error) {
            console.error('Failed to update friend balance:', error);
        }
    },

    sendFriendRequest: async (toUser) => {
        set({ loading: true });
        try {
            const currentUser = useAuthStore.getState().user;
            if (!currentUser) throw new Error('Not authenticated');

            // Get current user profile
            const userDoc = await getDocs(
                query(collection(db, 'users'), where('uid', '==', currentUser.uid))
            );
            const userData = userDoc.docs[0]?.data();

            const newRequest = {
                fromUid: currentUser.uid,
                fromUsername: userData?.username || 'unknown',
                fromDisplayName: userData?.displayName || 'Unknown',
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

        return onSnapshot(q, async (snapshot) => {
            const friendships = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
            }));

            // For each friendship, get the other user's profile
            const friends: Friend[] = [];
            for (const friendship of friendships) {
                const otherUid = (friendship as any).users.find((u: string) => u !== uid);
                if (otherUid) {
                    const userSnapshot = await getDocs(
                        query(collection(db, 'users'), where('uid', '==', otherUid))
                    );
                    if (!userSnapshot.empty) {
                        const userData = userSnapshot.docs[0].data();
                        const balances = (friendship as any).balances || {};
                        friends.push({
                            uid: otherUid,
                            username: userData.username,
                            displayName: userData.displayName,
                            avatarUrl: userData.avatarUrl,
                            balance: balances[uid] || 0,
                        });
                    }
                }
            }

            set({ friends });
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
