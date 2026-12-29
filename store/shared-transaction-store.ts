import { db } from '@/config/firebase';
import {
    collection,
    doc,
    getDocsFromServer,
    limit,
    onSnapshot,
    query,
    runTransaction,
    updateDoc,
    where,
    type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { create } from 'zustand';
import { changeSharedEntries, createSharedEntry } from './shared-ledger';
import { useAuthStore } from './auth-store';
import { useNotificationStore } from './notification-store';

export type SharedTransactionStatus = 'pending' | 'approved';

export interface SharedTransaction {
    id: string;
    // Transaction details (visible to participant)
    title: string;
    category: string;
    note?: string;

    // Creator (person who paid) - visible to participant
    creatorUid: string;
    creatorName: string;

    // Participant (person who owes) - visible to participant
    participantUid: string;
    participantName: string;
    participantAmount: number; // What this specific participant owes - the ONLY amount they see

    // Private fields (only visible to creator via linkedTransactionId)
    // These are stored but only the creator should access full transaction details
    amount?: number; // Total transaction amount - only meaningful to creator
    creatorAmount?: number; // Creator's share - only meaningful to creator

    // Status tracking
    status: SharedTransactionStatus;
    autoApproved: boolean;
    // Settled = moved to history (mirrors contact-transaction settle flow)
    settled?: boolean;

    // Timestamps
    createdAt: Date;
    expiresAt: Date; // 15 days from creation

    // Link to main transaction (creator's full transaction with all details)
    linkedTransactionId?: string;
}

interface SharedTransactionState {
    sharedTransactions: SharedTransaction[];
    loading: boolean;
    error: string | null;

    // Actions
    createSharedTransaction: (data: Omit<SharedTransaction, 'id' | 'createdAt' | 'expiresAt' | 'status' | 'autoApproved'>) => Promise<string>;
    approveTransaction: (id: string) => Promise<void>;
    updateTransaction: (
        id: string,
        uid: string,
        data: { title?: string; note?: string; participantAmount?: number }
    ) => Promise<void>;
    deleteTransaction: (id: string, creatorUid: string) => Promise<void>;
    deleteMultipleTransactions: (ids: string[], uid: string) => Promise<void>;
    markMultipleSettled: (ids: string[], settled: boolean) => Promise<void>;

    // Getters
    getIncomingTransactions: (uid: string) => SharedTransaction[];
    getOutgoingTransactions: (uid: string) => SharedTransaction[];

    // Subscriptions
    subscribeToSharedTransactions: (uid: string, friendUid: string) => () => void;
}


export const useSharedTransactionStore = create<SharedTransactionState>((set, get) => ({
    sharedTransactions: [],
    loading: false,
    error: null,

    // Create a new shared transaction when splitting with a friend
    createSharedTransaction: async (data) => {
        set({ loading: true, error: null });
        try {
            const id = await createSharedEntry(data);
            useNotificationStore.getState().addNotification({
                type: "transaction", title: "Split Created",
                message: `You split "${data.title}" with ${data.participantName}`,
                data: { sharedTransactionId: id, amount: data.participantAmount, creatorUid: data.creatorUid },
                relatedTransactionId: id, fromUid: data.creatorUid, ownerUid: data.creatorUid,
            });
            return id;
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    approveTransaction: async (id) => {
        await updateDoc(doc(db, "sharedTransactions", id), { status: "approved" });
    },

    updateTransaction: async (id, uid, data) => {
        await changeSharedEntries(uid, [id], { kind: "edit", data });
    },

    deleteTransaction: async (id, uid) => {
        await changeSharedEntries(uid, [id], { kind: "delete" });
    },

    deleteMultipleTransactions: async (ids, uid) => {
        await changeSharedEntries(uid, ids, { kind: "delete" });
    },

    markMultipleSettled: async (ids, settled) => {
        const uid = useAuthStore.getState().user?.uid;
        if (!uid) throw new Error("Not authenticated");
        await changeSharedEntries(uid, ids, { kind: "settled", settled });
    },

    getIncomingTransactions: (uid) => {
        return get().sharedTransactions.filter((t) => t.participantUid === uid);
    },

    // Get transactions where user is the creator (outgoing)
    getOutgoingTransactions: (uid) => {
        return get().sharedTransactions.filter((t) => t.creatorUid === uid);
    },

    // Subscribe to shared transactions for a user
    subscribeToSharedTransactions: (uid, friendUid) => {
        const directionResults = new Map<string, SharedTransaction[]>();
        const unsubscribes = ['creatorUid', 'participantUid'].map(field => onSnapshot(query(
            collection(db, 'sharedTransactions'),
            where('users', 'array-contains', uid),
            where(field, '==', friendUid),
        ), snapshot => {
            directionResults.set(field, snapshot.docs.map(mapSharedTransaction));
            if (directionResults.size === 2) set({ sharedTransactions: [...directionResults.values()].flat() });
        }, error => {
            console.error('Shared transactions subscription error:', error);
            set({ error: error.message });
        }));
        return () => unsubscribes.forEach(unsubscribe => unsubscribe());
    },
}));

function mapSharedTransaction(doc: QueryDocumentSnapshot): SharedTransaction {
    const data = doc.data();
    return {
        id: doc.id,
        title: data.title,
        category: data.category,
        note: data.note,
        creatorUid: data.creatorUid,
        creatorName: data.creatorName,
        amount: data.amount,
        creatorAmount: data.creatorAmount,
        participantUid: data.participantUid,
        participantName: data.participantName,
        participantAmount: data.participantAmount,
        status: data.status,
        autoApproved: data.autoApproved,
        settled: data.settled || false,
        createdAt: new Date(data.createdAt),
        expiresAt: new Date(data.expiresAt),
        linkedTransactionId: data.linkedTransactionId,
    };
}

export async function approveExpiredShares(uid: string, isActive: () => boolean) {
    const cutoff = new Date().toISOString();
    const expired = query(collection(db, 'sharedTransactions'),
        where('users', 'array-contains', uid), where('status', '==', 'pending'),
        where('expiresAt', '<=', cutoff), limit(100));
    while (isActive()) {
        const page = await getDocsFromServer(expired);
        if (page.empty || !isActive()) return;
        await runTransaction(db, async tx => {
            const fresh = await Promise.all(page.docs.map(entry => tx.get(entry.ref)));
            if (!isActive()) return;
            for (const entry of fresh) {
                const data = entry.data();
                if (data?.status === 'pending' && typeof data.expiresAt === 'string' && data.expiresAt <= cutoff) {
                    tx.update(entry.ref, { status: 'approved', autoApproved: true });
                }
            }
        });
        if (page.size < 100) return;
    }
}
