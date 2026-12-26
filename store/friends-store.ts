import { db } from '@/config/firebase';
import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    onSnapshot,
    runTransaction,
    query,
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

type FriendProfile = Pick<Friend, 'username' | 'displayName' | 'avatarUrl'>;
let cachedProfilesFor: string | undefined;
const profileCache = new Map<string, { profile: FriendProfile; expires: number }>();
const pendingProfiles = new Map<string, Promise<void>>();
let searchRevision = 0;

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

    deleteFriend: async (uid) => {
        const current = useAuthStore.getState().user;
        if (!current) throw new Error('Not authenticated');
        const friend = get().friends.find(f => f.uid === uid);
        if (!friend?.friendshipId) throw new Error('Friendship not found');
        const shared = await getDocs(query(collection(db, 'sharedTransactions'),
            where('users', 'array-contains', current.uid)));
        if (shared.docs.some(d => {
            const data = d.data();
            return !data.settled && ((data.creatorUid === uid && data.participantUid === current.uid) ||
                (data.participantUid === uid && data.creatorUid === current.uid));
        })) throw new Error('Settle outstanding shared entries before removing this friend');
        await runTransaction(db, async tx => {
            const ref = doc(db, 'friendships', friend.friendshipId!);
            const snap = await tx.get(ref);
            if (!snap.exists()) return;
            if ((snap.data().balances?.[current.uid] ?? 0) !== 0)
                throw new Error('Settle the outstanding balance before removing this friend');
            tx.delete(ref);
        });
        set(state => ({ friends: state.friends.filter(f => f.uid !== uid) }));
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

            if (currentUser.uid === toUser.uid) throw new Error('Cannot request yourself');
            if (get().friends.some(f => f.uid === toUser.uid)) throw new Error('Already friends');
            const previous = await getDocs(query(collection(db, 'friendRequests'),
                where('fromUid', '==', currentUser.uid), where('status', '==', 'pending')));
            if (previous.docs.some(d => d.data().toUid === toUser.uid)) {
                set({ loading: false });
                return;
            }
            const requestId = [currentUser.uid, toUser.uid].map(encodeURIComponent).join(':');
            await runTransaction(db, async tx => {
                const ref = doc(db, 'friendRequests', requestId);
                const existing = await tx.get(ref);
                if (existing.exists() && existing.data().status === 'pending') return;
                tx.set(ref, newRequest);
            });
            set({ loading: false });
        } catch (error: any) {
            set({ loading: false });
            throw error;
        }
    },

    acceptRequest: async (requestId) => {
        const current = useAuthStore.getState().user;
        if (!current) throw new Error('Not authenticated');
        const request = get().incomingRequests.find(r => r.id === requestId);
        if (!request) throw new Error('Request not found');
        const friendships = await getDocs(query(collection(db, 'friendships'),
            where('users', 'array-contains', current.uid)));
        const existing = friendships.docs.find(d => Array.isArray(d.data().users) &&
            d.data().users.includes(request.fromUid))?.id;
        const pairId = [current.uid, request.fromUid].sort().map(encodeURIComponent).join(':');
        await runTransaction(db, async tx => {
            const requestRef = doc(db, 'friendRequests', requestId);
            const friendshipRef = doc(db, 'friendships', existing || pairId);
            const [req, friendship] = await Promise.all([tx.get(requestRef), tx.get(friendshipRef)]);
            if (!req.exists()) throw new Error('Request no longer exists');
            if (req.data().status === 'accepted') return;
            if (req.data().status !== 'pending' || req.data().toUid !== current.uid ||
                req.data().fromUid !== request.fromUid) throw new Error('Request is no longer available');
            if (!friendship.exists()) tx.set(friendshipRef, {
                users: [current.uid, request.fromUid],
                balances: { [current.uid]: 0, [request.fromUid]: 0 },
                createdAt: new Date().toISOString(),
            });
            tx.update(requestRef, { status: 'accepted' });
        });
    },

    rejectRequest: async (requestId) => {
        await runTransaction(db, async tx => {
            const ref = doc(db, 'friendRequests', requestId);
            const snap = await tx.get(ref);
            if (snap.exists() && snap.data().status === 'pending') tx.delete(ref);
        });
        set(state => ({ incomingRequests: state.incomingRequests.filter(r => r.id !== requestId) }));
    },

    searchUsers: async (searchQuery) => {
        const revision = ++searchRevision;
        const uid = useAuthStore.getState().user?.uid;
        if (!uid) return;
        const current = () => searchRevision === revision && useAuthStore.getState().user?.uid === uid;
        if (searchQuery.length < 2) {
            set({ searchResults: [], searchLoading: false });
            return;
        }

        set({ searchLoading: true });
        try {
            // Search by username prefix
            const q = query(
                collection(db, 'users'),
                where('username', '>=', searchQuery.toLowerCase()),
                where('username', '<=', searchQuery.toLowerCase() + '\uf8ff'),
                limit(25)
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
                .filter((u) => u.uid !== uid); // Exclude self

            if (current()) set({ searchResults: results, searchLoading: false });
        } catch (error) {
            console.error('Search error:', error);
            if (current()) set({ searchResults: [], searchLoading: false });
        }
    },

    clearSearch: () => {
        searchRevision++;
        set({ searchResults: [], searchLoading: false });
    },

    // Subscribe to friends list in real-time
    subscribeToFriends: (uid: string) => {
        const q = query(
            collection(db, 'friendships'),
            where('users', 'array-contains', uid)
        );

        if (cachedProfilesFor !== uid) {
            cachedProfilesFor = uid;
            profileCache.clear();
            pendingProfiles.clear();
        }
        let active = true;
        let revision = 0;
        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const version = ++revision;
            const friendships = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() } as {
                id: string; users: string[]; balances?: Record<string, number>;
            }));
            const otherUids = new Set(friendships.map((f) => f.users.find(u => u !== uid)));

            await Promise.all([...otherUids].map(otherUid => {
                if (!otherUid || (profileCache.get(otherUid)?.expires ?? 0) > Date.now()) return;
                const key = `${uid}:${otherUid}`;
                const pending = pendingProfiles.get(key);
                if (pending) return pending;
                const request = getDoc(doc(db, 'users', otherUid)).then(snapshot => {
                    if (cachedProfilesFor !== uid || !snapshot.exists()) return;
                    const { username, displayName, avatarUrl } = snapshot.data();
                    profileCache.set(otherUid, {
                        profile: { username, displayName, avatarUrl },
                        expires: Date.now() + 5 * 60_000,
                    });
                }).catch(error => {
                    console.error('Friend profile read failed:', error);
                }).finally(() => {
                    if (pendingProfiles.get(key) === request) pendingProfiles.delete(key);
                });
                pendingProfiles.set(key, request);
                return request;
            }));
            if (!active || revision !== version || useAuthStore.getState().user?.uid !== uid) return;

            const friends: Friend[] = [];
            for (const friendship of friendships) {
                const otherUid = friendship.users.find((u: string) => u !== uid);
                const profile = otherUid ? profileCache.get(otherUid)?.profile : undefined;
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
        return () => {
            active = false;
            unsubscribe();
        };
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
