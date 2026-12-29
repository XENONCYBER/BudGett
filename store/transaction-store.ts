import { db } from '@/config/firebase';
import { CategoryKey } from '@/constants/theme';
import {
    collection,
    limit,
    onSnapshot,
    orderBy,
    query,
    where,
    type QueryDocumentSnapshot,
    type QuerySnapshot,
} from 'firebase/firestore';
import { create } from 'zustand';
import { createPersonal, deletePersonal, editPersonal, type SplitTargets } from './personal-ledger';
import { useAuthStore } from './auth-store';
import { recordSettlement, resolveSettlement } from './settlement-ledger';
import { isCurrency, type CurrencyCode } from './currency';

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
    currency?: CurrencyCode;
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
    requestId?: string;
    currency?: CurrencyCode;
    ledgerManaged?: boolean;
    kind?: 'request' | 'payment';
    resolvedAt?: Date;
}

export const mapTransaction = (docSnap: QueryDocumentSnapshot): Transaction => {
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
        currency: isCurrency(data.currency) ? data.currency : undefined,
    };
};

export const mapSettlement = (doc: QueryDocumentSnapshot): Settlement => {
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
        requestId: data.requestId,
        kind: data.kind === 'request' || data.kind === 'payment' ? data.kind : undefined,
        ledgerManaged: data.ledgerManaged === true,
        resolvedAt: data.resolvedAt ? new Date(data.resolvedAt) : undefined,
        accountId: data.accountId,
        currency: isCurrency(data.currency) ? data.currency : undefined,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
        autoApproved: data.autoApproved,
    };
};

export const transactionFilters = (uid: string) => [
    where('createdBy', '==', uid),
    where('users', 'array-contains', uid),
];

export function watchTransactions(
    uid: string,
    window: { limit: number } | { start: string; end: string },
    onData: (transactions: Transaction[], complete: boolean) => void,
    onError: (error: Error) => void,
) {
    const constraints = 'limit' in window
        ? [orderBy('date', 'desc'), limit(window.limit)]
        : [where('date', '>=', window.start), where('date', '<', window.end), orderBy('date', 'desc')];
    const filters = transactionFilters(uid);
    const results = filters.map(() => new Map<string, Transaction>());
    const ready = new Set<number>();
    const confirmed = new Set<number>();

    let published = false;
    let publishedComplete = false;
    let publishedEntries: Transaction[] = [];

    const update = (index: number, snapshot: QuerySnapshot) => {
        const changes = snapshot.docChanges();
        for (const change of changes) {
            if (change.type === 'removed') results[index].delete(change.doc.id);
            else results[index].set(change.doc.id, mapTransaction(change.doc));
        }
        if (!snapshot.metadata.fromCache) confirmed.add(index);
        ready.add(index);
        if (ready.size !== filters.length) return;
        const complete = confirmed.size === filters.length;
        if (!published || changes.length) {
            const byId = new Map([...results[0], ...results[1]]);
            publishedEntries = [...byId.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
        } else if (publishedComplete === complete) {
            return;
        }
        published = true;
        publishedComplete = complete;
        onData(publishedEntries, complete);
    };

    const stop = filters.map((filter, index) =>
        onSnapshot(query(collection(db, 'transactions'), filter, ...constraints),
            { includeMetadataChanges: true }, snapshot => update(index, snapshot), onError));
    return () => stop.forEach(unsubscribe => unsubscribe());
}

interface TransactionState {
    transactions: Transaction[];
    settlements: Settlement[];
    settlementSnapshot?: { uid: string; complete: boolean; failed?: boolean };
    loading: boolean;
    error: string | null;

    // Actions
    addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'version'>, splits?: SplitTargets, methodId?: string) => Promise<string>;
    updateTransaction: (id: string, updates: Partial<Transaction>, expected?: Pick<Transaction, 'amount' | 'version'>) => Promise<void>;
    removeTransaction: (id: string, expected?: Pick<Transaction, 'amount' | 'version'>) => Promise<void>;
    addSettlement: (settlement: Omit<Settlement, 'id'>, operationId: string) => Promise<string>;
    updateSettlement: (id: string, updates: Partial<Settlement>) => Promise<void>;
    setLoading: (loading: boolean) => void;

    // Subscriptions
    subscribeToTransactions: (uid: string) => () => void;
    subscribeToSettlements: (uid: string, includePending: boolean) => () => void;
}

export const useTransactionStore = create<TransactionState>((set) => ({
    transactions: [],
    settlements: [],
    loading: false,
    error: null,

    addTransaction: async (transaction, splits, methodId) => {
        set({ loading: true, error: null });
        try {
            return await createPersonal(transaction, splits, methodId);
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    updateTransaction: async (id, updates, expected) => {
        set({ loading: true, error: null });
        try {
            await editPersonal(id, updates, expected);
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    removeTransaction: async (id, expected) => {
        const uid = useAuthStore.getState().user?.uid;
        if (!uid) throw new Error("Not authenticated");
        set({ loading: true, error: null });
        try {
            await deletePersonal(uid, id, expected);
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    addSettlement: async (settlement, operationId) => {
        const uid = useAuthStore.getState().user?.uid;
        if (!uid) throw new Error("Not authenticated");
        set({ loading: true, error: null });
        try {
            return await recordSettlement(uid, settlement, operationId);
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    updateSettlement: async (id, updates) => {
        const uid = useAuthStore.getState().user?.uid;
        if (!uid || !updates.status) throw new Error("Invalid settlement update");
        set({ loading: true, error: null });
        try {
            await resolveSettlement(uid, id, updates.status);
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    setLoading: (loading) => set({ loading }),

    // Subscribe to transactions where user is creator or participant.
    // Two targeted queries (merged by id) instead of downloading the whole
    // collection and filtering client-side.
    subscribeToTransactions: (uid: string) =>
        watchTransactions(uid, { limit: 20 }, transactions => set({ transactions }), error => {
            console.error('Recent transactions subscription error:', error);
            set({ error: error.message });
        }),

    subscribeToSettlements: (uid, includePending) => {
        const mine = query(collection(db, 'settlements'), where('users', 'array-contains', uid));
        let recent: Settlement[] = [];
        let pending: Settlement[] = [];
        let recentReady = false;
        let pendingReady = !includePending;
        let failed = false;
        set({ settlementSnapshot: { uid, complete: false } });
        const publish = () => {
            const merged = new Map([...pending, ...recent].map(entry => [entry.id, entry]));
            set({
                settlements: [...merged.values()].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()),
                settlementSnapshot: { uid, complete: recentReady && pendingReady, failed },
            });
        };
        const onError = (error: Error) => {
            console.error('Settlements subscription error:', error);
            failed = true;
            set({ error: error.message, settlementSnapshot: { uid, complete: false, failed } });
        };
        const stopRecent = onSnapshot(query(mine, orderBy('timestamp', 'desc'), limit(includePending ? 200 : 20)),
            { includeMetadataChanges: true }, snapshot => {
                recentReady ||= !snapshot.metadata.fromCache;
                recent = snapshot.docs.map(mapSettlement);
                publish();
            }, onError);
        const stopPending = includePending ? onSnapshot(query(mine, where('status', 'in', ['pending', 'requested'])),
            { includeMetadataChanges: true }, snapshot => {
                pendingReady ||= !snapshot.metadata.fromCache;
                pending = snapshot.docs.map(mapSettlement);
                publish();
            }, onError) : undefined;
        return () => {
            stopRecent();
            stopPending?.();
        };
    },
}));
