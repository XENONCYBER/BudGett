import { db } from '@/config/firebase';
import { CategoryKey } from '@/constants/theme';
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
import { useAccountStore } from './account-store';

export interface Participant {
    uid: string;
    displayName: string;
    username: string;
    amount: number;
    status: 'active' | 'rejected';
    avatarColor?: string;
}

export interface Transaction {
    id: string;
    title: string;
    amount: number;
    category: CategoryKey;
    date: Date;
    createdBy: string;
    createdByName: string;
    version: number;
    participants: Participant[];
    note?: string | null;
    type: 'expense' | 'income';
    accountId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Settlement {
    id: string;
    payerId: string;
    payerName: string;
    receiverId: string;
    receiverName: string;
    amount: number;
    status: 'pending' | 'completed' | 'rejected' | 'requested';
    note?: string;
    timestamp: Date;
    // For Firestore syncing
    users?: string[]; // [payerId, receiverId] for array-contains queries
    accountId?: string; // Account used for payment
    expiresAt?: Date; // 15 days for auto-approval
    autoApproved?: boolean;
}

interface TransactionState {
    transactions: Transaction[];
    settlements: Settlement[];
    loading: boolean;
    error: string | null;

    // Actions
    addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'version'>) => Promise<string>;
    updateTransaction: (id: string, updates: Partial<Transaction>) => Promise<void>;
    removeTransaction: (id: string) => Promise<void>;
    addSettlement: (settlement: Omit<Settlement, 'id'>) => Promise<string>;
    updateSettlement: (id: string, updates: Partial<Settlement>) => Promise<void>;
    setLoading: (loading: boolean) => void;

    // Subscriptions
    subscribeToTransactions: (uid: string) => () => void;
    subscribeToSettlements: (uid: string) => () => void;
}

export const useTransactionStore = create<TransactionState>((set, get) => ({
    transactions: [],
    settlements: [],
    loading: false,
    error: null,

    // Add import at top: import { useAccountStore } from './account-store';

    addTransaction: async (transaction) => {
        set({ loading: true });
        try {
            const now = new Date();
            const docRef = await addDoc(collection(db, 'transactions'), {
                ...transaction,
                date: transaction.date.toISOString(),
                version: 1,
                createdAt: now.toISOString(),
                updatedAt: now.toISOString(),
            });

            // Update Account Balance
            // If expense, subtract. If income, add.
            // transaction.amount is already negative for expense, positive for income?
            // Let's check `create.tsx`: 
            // amount: transactionType === 'expense' ? -totalAmount : totalAmount,
            // So transaction.amount supports direct addition.

            // Wait, logic check. `updateBalance` in account-store takes (id, amount, operation).
            // operation: 'add' | 'subtract'.
            // If I pass negative amount to 'add', effectively subtracts?
            // account-store: newBalance = operation === 'add' ? balance + amount : balance - amount;

            // So if I have -100 expense.
            // option A: updateBalance(id, 100, 'subtract')
            // option B: updateBalance(id, -100, 'add') -> balance + (-100) = balance - 100.

            // I'll use Option A for clarity if possible, but simpler:
            // Actually, simply:
            const amountVal = Math.abs(transaction.amount);
            const operation = transaction.amount >= 0 ? 'add' : 'subtract';

            await useAccountStore.getState().updateBalance(
                transaction.accountId,
                amountVal,
                operation
            );

            set({ loading: false });
            return docRef.id;
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateTransaction: async (id, updates) => {
        set({ loading: true });
        try {
            await updateDoc(doc(db, 'transactions', id), {
                ...updates,
                updatedAt: new Date().toISOString(),
            });
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    removeTransaction: async (id) => {
        set({ loading: true });
        try {
            // Also delete any linked contact transactions
            const { useContactsStore } = await import('./contacts-store');
            const { deleteByLinkedTransactionId } = useContactsStore.getState();
            await deleteByLinkedTransactionId(id);
            
            // Delete the main transaction
            await deleteDoc(doc(db, 'transactions', id));
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    addSettlement: async (settlement) => {
        set({ loading: true });
        try {
            const EXPIRY_DAYS = 15;
            const now = new Date();
            const expiresAt = new Date(now.getTime() + EXPIRY_DAYS * 24 * 60 * 60 * 1000);

            // Build settlement data with users array for syncing
            const settlementData: Record<string, any> = {
                payerId: settlement.payerId,
                payerName: settlement.payerName,
                receiverId: settlement.receiverId,
                receiverName: settlement.receiverName,
                amount: settlement.amount,
                status: settlement.status,
                timestamp: settlement.timestamp.toISOString(),
                users: [settlement.payerId, settlement.receiverId], // For array-contains queries
                expiresAt: expiresAt.toISOString(),
                autoApproved: false,
            };

            // Add optional fields if present
            if (settlement.note) {
                settlementData.note = settlement.note;
            }
            if (settlement.accountId) {
                settlementData.accountId = settlement.accountId;
            }

            const docRef = await addDoc(collection(db, 'settlements'), settlementData);
            set({ loading: false });
            return docRef.id;
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateSettlement: async (id, updates) => {
        set({ loading: true });
        try {
            await updateDoc(doc(db, 'settlements', id), updates);
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    setLoading: (loading) => set({ loading }),

    // Subscribe to transactions where user is creator or participant
    subscribeToTransactions: (uid: string) => {
        // Subscribe to transactions created by user
        const q = query(
            collection(db, 'transactions'),
            orderBy('createdAt', 'desc')
        );

        return onSnapshot(q, (snapshot) => {
            const transactions: Transaction[] = [];
            snapshot.forEach((doc) => {
                const data = doc.data();
                transactions.push({
                    id: doc.id,
                    title: data.title,
                    amount: data.amount,
                    category: data.category,
                    date: new Date(data.date),
                    createdBy: data.createdBy,
                    createdByName: data.createdByName,
                    version: data.version,
                    participants: data.participants || [], // Ensure it's always an array
                    note: data.note || null,
                    type: data.type || (data.amount < 0 ? 'expense' : 'income'), // Fallback for old data
                    accountId: data.accountId || 'default', // Fallback
                    createdAt: new Date(data.createdAt),
                    updatedAt: new Date(data.updatedAt),
                });
            });

            const filteredTransactions = transactions.filter((t) =>
                t.createdBy === uid ||
                (t.participants && t.participants.some((p: Participant) => p.uid === uid))
            );

            set({ transactions: filteredTransactions });
        });
    },

    // Subscribe to settlements where user is in the users array
    subscribeToSettlements: (uid: string) => {
        // Use array-contains query for proper syncing
        // Note: orderBy removed to avoid requiring composite index
        // Sorting is done client-side instead
        const q = query(
            collection(db, 'settlements'),
            where('users', 'array-contains', uid)
        );

        return onSnapshot(q, (snapshot) => {
            const settlements: Settlement[] = snapshot.docs.map((doc) => {
                const data = doc.data();
                return {
                    id: doc.id,
                    payerId: data.payerId,
                    payerName: data.payerName,
                    receiverId: data.receiverId,
                    receiverName: data.receiverName,
                    amount: data.amount,
                    status: data.status,
                    note: data.note,
                    timestamp: new Date(data.timestamp),
                    users: data.users,
                    accountId: data.accountId,
                    expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
                    autoApproved: data.autoApproved,
                };
            }).sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()); // Sort client-side

            set({ settlements });
        });
    },
}));
