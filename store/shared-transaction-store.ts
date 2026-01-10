import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    doc,
    onSnapshot,
    orderBy,
    query,
    updateDoc
} from 'firebase/firestore';
import { create } from 'zustand';
import { useFriendsStore } from './friends-store';
import { useNotificationStore } from './notification-store';

export type SharedTransactionStatus = 'pending' | 'approved' | 'declined';

export interface SharedTransaction {
    id: string;
    // Transaction details
    title: string;
    amount: number; // Total transaction amount
    category: string;
    note?: string;

    // Creator (person who paid)
    creatorUid: string;
    creatorName: string;
    creatorAmount: number; // Creator's share

    // Participant (person who owes)
    participantUid: string;
    participantName: string;
    participantAmount: number; // What participant owes

    // Status tracking
    status: SharedTransactionStatus;
    autoApproved: boolean;

    // Timestamps
    createdAt: Date;
    expiresAt: Date; // 15 days from creation

    // Link to main transaction
    linkedTransactionId?: string;
}

interface SharedTransactionState {
    sharedTransactions: SharedTransaction[];
    loading: boolean;
    error: string | null;

    // Actions
    createSharedTransaction: (data: Omit<SharedTransaction, 'id' | 'createdAt' | 'expiresAt' | 'status' | 'autoApproved'>) => Promise<string>;
    approveTransaction: (id: string) => Promise<void>;
    declineTransaction: (id: string) => Promise<void>;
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

            const docRef = await addDoc(collection(db, 'sharedTransactions'), {
                ...data,
                status: 'pending',
                autoApproved: false,
                createdAt: now.toISOString(),
                expiresAt: expiresAt.toISOString(),
            });

            // Send notification to participant
            const { addNotification } = useNotificationStore.getState();
            addNotification({
                type: 'transaction',
                title: 'New Split Transaction',
                message: `${data.creatorName} added you to "${data.title}" - You owe ₹${data.participantAmount.toFixed(2)}`,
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

    // Participant declines the transaction - revert balances
    declineTransaction: async (id) => {
        set({ loading: true });
        try {
            const transaction = get().sharedTransactions.find((t) => t.id === id);
            if (!transaction) {
                throw new Error('Transaction not found');
            }

            // Revert the balance on creator's side
            const { updateFriendBalance, friends } = useFriendsStore.getState();
            const friend = friends.find((f) => f.uid === transaction.participantUid);
            if (friend) {
                // Subtract what was added when transaction was created
                const newBalance = (friend.balance || 0) - transaction.participantAmount;
                await updateFriendBalance(transaction.participantUid, newBalance);
            }

            // Update status to declined
            await updateDoc(doc(db, 'sharedTransactions', id), {
                status: 'declined',
            });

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
        // Query for transactions where user is creator OR participant
        const q = query(
            collection(db, 'sharedTransactions'),
            orderBy('createdAt', 'desc')
        );

        return onSnapshot(q, (snapshot) => {
            const transactions: SharedTransaction[] = [];
            snapshot.forEach((doc) => {
                const data = doc.data();
                // Only include if user is involved
                if (data.creatorUid === uid || data.participantUid === uid) {
                    transactions.push({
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
                    });
                }
            });

            set({ sharedTransactions: transactions });

            // Auto-approve expired transactions on each update
            get().autoApproveExpired();
        });
    },
}));
