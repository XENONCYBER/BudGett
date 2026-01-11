import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    orderBy,
    query,
    updateDoc,
    where
} from 'firebase/firestore';
import { create } from 'zustand';
import { useFriendsStore } from './friends-store';
import { useNotificationStore } from './notification-store';

export type SharedTransactionStatus = 'pending' | 'approved' | 'declined';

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
    deleteTransaction: (id: string, creatorUid: string) => Promise<void>;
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

            // Send notification to participant - only show their specific amount
            const { addNotification } = useNotificationStore.getState();
            addNotification({
                type: 'transaction',
                title: 'New Split Transaction',
                message: `${data.creatorName} added you to "${data.title}" - You owe ₹${Math.abs(data.participantAmount).toFixed(2)}`,
                data: {
                    sharedTransactionId: docRef.id,
                    amount: data.participantAmount, // Only their amount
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

    // Auto-approve transactions older than 15 days
    autoApproveExpired: async () => {
        const now = new Date();
        const pendingTransactions = get().sharedTransactions.filter(
            (t) => t.status === 'pending' && new Date(t.expiresAt) < now
        );

        for (const transaction of pendingTransactions) {
            try {
                await updateDoc(doc(db, 'sharedTransactions', transaction.id), {
                    status: 'approved',
                    autoApproved: true,
                });
            } catch (error) {
                console.error('Failed to auto-approve transaction:', transaction.id, error);
            }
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
            orderBy('createdAt', 'desc')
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
                    createdAt: new Date(data.createdAt),
                    expiresAt: new Date(data.expiresAt),
                    linkedTransactionId: data.linkedTransactionId,
                };
            });

            set({ sharedTransactions: transactions });

            // Auto-approve expired transactions on each update
            get().autoApproveExpired();
        });
    },
}));
