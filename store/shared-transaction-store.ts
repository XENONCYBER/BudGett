import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    limit,
    onSnapshot,
    orderBy,
    query,
    updateDoc,
    where,
    writeBatch
} from 'firebase/firestore';
import { create } from 'zustand';
import { useFriendsStore } from './friends-store';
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
    autoApproveExpired: () => Promise<void>;

    // Getters
    getIncomingTransactions: (uid: string) => SharedTransaction[];
    getOutgoingTransactions: (uid: string) => SharedTransaction[];

    // Subscriptions
    subscribeToSharedTransactions: (uid: string) => () => void;
}

const EXPIRY_DAYS = 15;

export const useSharedTransactionStore = create<SharedTransactionState>((set, get) => ({
    sharedTransactions: [],
    loading: false,
    error: null,

    // Create a new shared transaction when splitting with a friend
    createSharedTransaction: async (data) => {
        set({ loading: true });
        try {
            const now = new Date();
            const expiresAt = new Date(now.getTime() + EXPIRY_DAYS * 24 * 60 * 60 * 1000);

            // Build transaction data - only include what the participant needs to see
            // The participant should only see their specific share, not total or others' shares
            const transactionData: Record<string, any> = {
                // Transaction info visible to participant
                title: data.title,
                category: data.category,

                // Creator info
                creatorUid: data.creatorUid,
                creatorName: data.creatorName,

                // Participant info - the main data they care about
                participantUid: data.participantUid,
                participantName: data.participantName,
                participantAmount: data.participantAmount, // Only their specific share

                // For Firestore queries
                users: [data.creatorUid, data.participantUid],

                // Status tracking
                status: 'pending',
                autoApproved: false,
                createdAt: now.toISOString(),
                expiresAt: expiresAt.toISOString(),
            };

            // Only add note if it has a value (visible to participant)
            if (data.note) {
                transactionData.note = data.note;
            }

            // Store linkedTransactionId so creator can access full transaction details
            if (data.linkedTransactionId) {
                transactionData.linkedTransactionId = data.linkedTransactionId;
            }

            // Optionally store total amount for creator's reference (not shown to participant in UI)
            if (data.amount !== undefined) {
                transactionData.amount = data.amount;
            }
            if (data.creatorAmount !== undefined) {
                transactionData.creatorAmount = data.creatorAmount;
            }

            const docRef = await addDoc(collection(db, 'sharedTransactions'), transactionData);

            // Local record for the creator. (Notifications are on-device only —
            // the participant learns about the split via their own
            // sharedTransactions subscription.)
            const { addNotification } = useNotificationStore.getState();
            addNotification({
                type: 'transaction',
                title: 'Split Created',
                message: `You split "${data.title}" with ${data.participantName} — they owe ${Math.abs(data.participantAmount).toFixed(2)}`,
                data: {
                    sharedTransactionId: docRef.id,
                    amount: data.participantAmount,
                    creatorUid: data.creatorUid,
                },
                relatedTransactionId: docRef.id,
                fromUid: data.creatorUid,
            });

            set({ loading: false });
            return docRef.id;
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Participant approves the transaction
    approveTransaction: async (id) => {
        set({ loading: true });
        try {
            await updateDoc(doc(db, 'sharedTransactions', id), {
                status: 'approved',
            });
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Edit transaction — only the creator can edit; amount changes adjust the
    // friend balance for unsettled entries (mirrors delete's balance revert)
    updateTransaction: async (id, uid, data) => {
        set({ loading: true });
        try {
            const transaction = get().sharedTransactions.find((t) => t.id === id);
            if (!transaction) {
                throw new Error('Transaction not found');
            }
            if (transaction.creatorUid !== uid) {
                throw new Error('Only the transaction creator can edit this transaction');
            }

            // Adjust friend balance for the amount delta (unsettled entries only)
            if (
                data.participantAmount !== undefined &&
                data.participantAmount !== transaction.participantAmount &&
                !transaction.settled
            ) {
                const { updateFriendBalance, friends } = useFriendsStore.getState();
                const friend = friends.find((f) => f.uid === transaction.participantUid);
                if (friend) {
                    const delta = data.participantAmount - transaction.participantAmount;
                    await updateFriendBalance(transaction.participantUid, (friend.balance || 0) + delta);
                }
            }

            const updates: Record<string, any> = {};
            if (data.title !== undefined) updates.title = data.title;
            if (data.note !== undefined) updates.note = data.note;
            if (data.participantAmount !== undefined) updates.participantAmount = data.participantAmount;
            await updateDoc(doc(db, 'sharedTransactions', id), updates);

            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Delete transaction - only creator can delete, reverts balances and removes from both sides
    deleteTransaction: async (id, creatorUid) => {
        set({ loading: true });
        try {
            const transaction = get().sharedTransactions.find((t) => t.id === id);
            if (!transaction) {
                throw new Error('Transaction not found');
            }

            // Verify that only the creator can delete
            if (transaction.creatorUid !== creatorUid) {
                throw new Error('Only the transaction creator can delete this transaction');
            }

            // Revert the balance - undo what was added when transaction was created
            const { updateFriendBalance, friends } = useFriendsStore.getState();
            const friend = friends.find((f) => f.uid === transaction.participantUid);
            if (friend) {
                // Subtract what was added when transaction was created
                const newBalance = (friend.balance || 0) - transaction.participantAmount;
                await updateFriendBalance(transaction.participantUid, newBalance);
            }

            // Delete from Firestore - this removes it from BOTH sides since they share the same document
            await deleteDoc(doc(db, 'sharedTransactions', id));

            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Batch delete — creator-owned entries revert balances; used by selection mode.
    // Entries the user didn't create are skipped (only creators may delete).
    deleteMultipleTransactions: async (ids, uid) => {
        set({ loading: true });
        try {
            const all = get().sharedTransactions;
            const deletable = ids
                .map((id) => all.find((t) => t.id === id))
                .filter((t): t is SharedTransaction => !!t && t.creatorUid === uid);

            if (deletable.length === 0) {
                set({ loading: false });
                return;
            }

            // Revert balances per friend (only unsettled entries still affect balance)
            const { updateFriendBalance, friends } = useFriendsStore.getState();
            const balanceDelta = new Map<string, number>();
            for (const t of deletable) {
                if (!t.settled) {
                    balanceDelta.set(
                        t.participantUid,
                        (balanceDelta.get(t.participantUid) || 0) - t.participantAmount
                    );
                }
            }
            for (const [friendUid, delta] of balanceDelta) {
                const friend = friends.find((f) => f.uid === friendUid);
                if (friend && delta !== 0) {
                    await updateFriendBalance(friendUid, (friend.balance || 0) + delta);
                }
            }

            const batch = writeBatch(db);
            for (const t of deletable) {
                batch.delete(doc(db, 'sharedTransactions', t.id));
            }
            await batch.commit();
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Mark entries settled/unsettled — mirrors contact-store markMultipleSettled.
    // Settling moves entries to history and removes their effect on the balance;
    // restoring re-applies it.
    markMultipleSettled: async (ids, settled) => {
        set({ loading: true });
        try {
            const all = get().sharedTransactions;
            const targets = ids
                .map((id) => all.find((t) => t.id === id))
                .filter((t): t is SharedTransaction => !!t && !!t.settled !== settled);

            if (targets.length === 0) {
                set({ loading: false });
                return;
            }

            const { updateFriendBalance, friends } = useFriendsStore.getState();
            const balanceDelta = new Map<string, number>();
            for (const t of targets) {
                const sign = settled ? -1 : 1; // settle removes the debt, restore re-adds it
                balanceDelta.set(
                    t.participantUid,
                    (balanceDelta.get(t.participantUid) || 0) + sign * t.participantAmount
                );
            }
            for (const [friendUid, delta] of balanceDelta) {
                const friend = friends.find((f) => f.uid === friendUid);
                if (friend && delta !== 0) {
                    await updateFriendBalance(friendUid, (friend.balance || 0) + delta);
                }
            }

            const batch = writeBatch(db);
            for (const t of targets) {
                batch.update(doc(db, 'sharedTransactions', t.id), { settled });
            }
            await batch.commit();
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Auto-approve transactions older than 15 days
    autoApproveExpired: async () => {
        const now = new Date();
        const pendingTransactions = get().sharedTransactions.filter(
            (t) => t.status === 'pending' && new Date(t.expiresAt) < now
        );
        if (pendingTransactions.length === 0) return;

        // Single batched write: one snapshot re-fire instead of one per doc
        try {
            const batch = writeBatch(db);
            for (const transaction of pendingTransactions) {
                batch.update(doc(db, 'sharedTransactions', transaction.id), {
                    status: 'approved',
                    autoApproved: true,
                });
            }
            await batch.commit();
        } catch (error) {
            console.error('Failed to auto-approve transactions:', error);
        }
    },

    // Get transactions where user is the participant (incoming)
    getIncomingTransactions: (uid) => {
        return get().sharedTransactions.filter((t) => t.participantUid === uid);
    },

    // Get transactions where user is the creator (outgoing)
    getOutgoingTransactions: (uid) => {
        return get().sharedTransactions.filter((t) => t.creatorUid === uid);
    },

    // Subscribe to shared transactions for a user
    subscribeToSharedTransactions: (uid: string) => {
        // Query for transactions where user is in the users array (creator or participant)
        // Using array-contains allows Firestore security rules to work properly
        const q = query(
            collection(db, 'sharedTransactions'),
            where('users', 'array-contains', uid),
            orderBy('createdAt', 'desc'),
            limit(300)
        );

        return onSnapshot(q, (snapshot) => {
            const transactions: SharedTransaction[] = snapshot.docs.map((doc) => {
                const data = doc.data();
                return {
                    id: doc.id,
                    title: data.title,
                    amount: data.amount,
                    category: data.category,
                    note: data.note,
                    creatorUid: data.creatorUid,
                    creatorName: data.creatorName,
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
            });

            set({ sharedTransactions: transactions });

            // Auto-approve expired transactions on each update
            get().autoApproveExpired();
        }, (error) => {
            console.error('Shared transactions subscription error:', error);
            set({ error: error.message });
        });
    },
}));
