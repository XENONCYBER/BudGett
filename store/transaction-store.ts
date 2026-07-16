import { db } from '@/config/firebase';
import { CategoryKey } from '@/constants/theme';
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

    addTransaction: async (transaction) => {
        set({ loading: true });
        try {
            const now = new Date();
            const docRef = await addDoc(collection(db, 'transactions'), {
                ...transaction,
                date: transaction.date.toISOString(),
                version: 1,
                // users array enables targeted array-contains queries + security rules
                users: [
                    transaction.createdBy,
                    ...transaction.participants.map((p) => p.uid).filter(Boolean),
                ],
                createdAt: now.toISOString(),
                updatedAt: now.toISOString(),
            });

            // Update account balance: amount is negative for expenses, positive for income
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
            const existing = get().transactions.find((t) => t.id === id);

            await updateDoc(doc(db, 'transactions', id), {
                ...updates,
                updatedAt: new Date().toISOString(),
            });

            // If the amount changed, apply the delta to the account balance
            if (
                existing &&
                typeof updates.amount === 'number' &&
                updates.amount !== existing.amount
            ) {
                const delta = updates.amount - existing.amount;
                const accountId = updates.accountId || existing.accountId;
                if (accountId) {
                    await useAccountStore.getState().updateBalance(
                        accountId,
                        Math.abs(delta),
                        delta >= 0 ? 'add' : 'subtract'
                    );
                }
            }

            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    removeTransaction: async (id) => {
        set({ loading: true });
        try {
            const transaction = get().transactions.find((t) => t.id === id);

            // Also delete any linked contact transactions
            const { useContactsStore } = await import('./contacts-store');
            const { deleteByLinkedTransactionId } = useContactsStore.getState();
            await deleteByLinkedTransactionId(id);

            // Delete the main transaction
            await deleteDoc(doc(db, 'transactions', id));

            // Reverse the account balance change made when it was added
            if (transaction?.accountId) {
                const amountVal = Math.abs(transaction.amount);
                const operation = transaction.amount >= 0 ? 'subtract' : 'add';
                await useAccountStore.getState().updateBalance(
                    transaction.accountId,
                    amountVal,
                    operation
                );
            }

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

    // Subscribe to transactions where user is creator or participant.
    // Two targeted queries (merged by id) instead of downloading the whole
    // collection and filtering client-side.
    subscribeToTransactions: (uid: string) => {
        const MAX_TRANSACTIONS = 500;

        const mapDoc = (docSnap: any): Transaction => {
            const data = docSnap.data();
            return {
                id: docSnap.id,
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
            };
        };

        // Results of each query, merged on every snapshot
        let createdByResults: Transaction[] = [];
        let participantResults: Transaction[] = [];

        const merge = () => {
            const byId = new Map<string, Transaction>();
            for (const t of createdByResults) byId.set(t.id, t);
            for (const t of participantResults) byId.set(t.id, t);
            const merged = Array.from(byId.values()).sort(
                (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
            );
            set({ transactions: merged });
        };

        const onError = (error: any) => {
            console.error('Transactions subscription error:', error);
            set({ error: error.message });
        };

        const createdByQuery = query(
            collection(db, 'transactions'),
            where('createdBy', '==', uid),
            orderBy('createdAt', 'desc'),
            limit(MAX_TRANSACTIONS)
        );

        // Covers transactions where the user is a participant (docs written
        // with the denormalized `users` array)
        const participantQuery = query(
            collection(db, 'transactions'),
            where('users', 'array-contains', uid),
            orderBy('createdAt', 'desc'),
            limit(MAX_TRANSACTIONS)
        );

        const unsubCreatedBy = onSnapshot(createdByQuery, (snapshot) => {
            createdByResults = snapshot.docs.map(mapDoc);
            merge();
        }, onError);

        const unsubParticipant = onSnapshot(participantQuery, (snapshot) => {
            participantResults = snapshot.docs.map(mapDoc);
            merge();
        }, onError);

        return () => {
            unsubCreatedBy();
            unsubParticipant();
        };
    },

    // Subscribe to settlements where user is in the users array
    subscribeToSettlements: (uid: string) => {
        const q = query(
            collection(db, 'settlements'),
            where('users', 'array-contains', uid),
            orderBy('timestamp', 'desc'),
            limit(200)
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
            });

            set({ settlements });
        }, (error) => {
            console.error('Settlements subscription error:', error);
            set({ error: error.message });
        });
    },
}));
