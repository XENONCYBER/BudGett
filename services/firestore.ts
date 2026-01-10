import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    setDoc,
    Timestamp,
    updateDoc,
    where
} from 'firebase/firestore';

// Types
export interface UserProfile {
    uid: string;
    username: string;
    displayName: string;
    email: string;
    avatarUrl?: string;
    createdAt: Timestamp;
    stats: {
        totalOwedToMe: number;
        totalIOwe: number;
    };
}

export interface Friend {
    id: string;
    users: [string, string];
    balances: Record<string, number>;
    status: 'pending' | 'active';
    createdAt: Timestamp;
    requestedBy: string;
}

export interface Transaction {
    id: string;
    title: string;
    amount: number;
    category: string;
    date: Timestamp;
    createdBy: string;
    createdByName: string;
    participants: {
        uid: string;
        displayName: string;
        username: string;
        amount: number;
        status: 'active' | 'removed';
    }[];
    version: number;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export interface Settlement {
    id: string;
    payerId: string;
    payerName: string;
    receiverId: string;
    receiverName: string;
    amount: number;
    status: 'pending' | 'completed' | 'rejected';
    note?: string;
    timestamp: Timestamp;
}

// User functions
export async function createUser(uid: string, data: Omit<UserProfile, 'uid' | 'createdAt' | 'stats'>) {
    const userRef = doc(db, 'users', uid);
    await setDoc(userRef, {
        ...data,
        uid,
        createdAt: Timestamp.now(),
        stats: { totalOwedToMe: 0, totalIOwe: 0 },
    });
}

export async function getUser(uid: string): Promise<UserProfile | null> {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    return userSnap.exists() ? (userSnap.data() as UserProfile) : null;
}

export async function updateUser(uid: string, data: Partial<UserProfile>) {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, data);
}

export async function findUserByUsername(username: string): Promise<UserProfile | null> {
    const q = query(collection(db, 'users'), where('username', '==', username.toLowerCase()));
    const snapshot = await getDocs(q);
    return snapshot.empty ? null : (snapshot.docs[0].data() as UserProfile);
}

export async function searchUsers(searchQuery: string): Promise<UserProfile[]> {
    // Simple prefix search on username
    const q = query(
        collection(db, 'users'),
        where('username', '>=', searchQuery.toLowerCase()),
        where('username', '<=', searchQuery.toLowerCase() + '\uf8ff')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => doc.data() as UserProfile);
}

// Friend functions
export async function sendFriendRequest(fromUid: string, toUid: string) {
    const friendRef = await addDoc(collection(db, 'friends'), {
        users: [fromUid, toUid],
        balances: { [fromUid]: 0, [toUid]: 0 },
        status: 'pending',
        requestedBy: fromUid,
        createdAt: Timestamp.now(),
    });
    return friendRef.id;
}

export async function acceptFriendRequest(friendshipId: string) {
    const friendRef = doc(db, 'friends', friendshipId);
    await updateDoc(friendRef, { status: 'active' });
}

export async function getFriends(uid: string): Promise<Friend[]> {
    const q = query(
        collection(db, 'friends'),
        where('users', 'array-contains', uid),
        where('status', '==', 'active')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Friend));
}

export function subscribeFriends(uid: string, callback: (friends: Friend[]) => void) {
    const q = query(
        collection(db, 'friends'),
        where('users', 'array-contains', uid),
        where('status', '==', 'active')
    );
    return onSnapshot(q, (snapshot) => {
        const friends = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Friend));
        callback(friends);
    });
}

// Transaction functions
export async function createTransaction(data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'version'>) {
    const now = Timestamp.now();
    const transactionRef = await addDoc(collection(db, 'transactions'), {
        ...data,
        version: 1,
        createdAt: now,
        updatedAt: now,
    });
    return transactionRef.id;
}

export async function getTransactions(uid: string): Promise<Transaction[]> {
    const q = query(
        collection(db, 'transactions'),
        where('participants', 'array-contains', { uid }),
        orderBy('date', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Transaction));
}

export function subscribeTransactions(uid: string, callback: (transactions: Transaction[]) => void) {
    const q = query(
        collection(db, 'transactions'),
        orderBy('date', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
        const transactions = snapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as Transaction))
            .filter((t) =>
                t.createdBy === uid ||
                t.participants.some((p) => p.uid === uid)
            );
        callback(transactions);
    });
}

// Settlement functions
export async function createSettlement(data: Omit<Settlement, 'id'>) {
    const settlementRef = await addDoc(collection(db, 'settlements'), data);
    return settlementRef.id;
}

export async function updateSettlement(id: string, data: Partial<Settlement>) {
    const settlementRef = doc(db, 'settlements', id);
    await updateDoc(settlementRef, data);
}

export function subscribeSettlements(uid: string, callback: (settlements: Settlement[]) => void) {
    const q = query(
        collection(db, 'settlements'),
        orderBy('timestamp', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
        const settlements = snapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as Settlement))
            .filter((s) => s.payerId === uid || s.receiverId === uid);
        callback(settlements);
    });
}
