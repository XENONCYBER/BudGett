import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    updateDoc,
    where,
} from 'firebase/firestore';
import { create } from 'zustand';
import { useAuthStore } from './auth-store';

export interface Account {
    id: string;
    userId: string;
    name: string;
    type: 'upi' | 'cash' | 'bank' | 'custom';
    balance: number;
    icon: string;
    color: string;
    isDefault: boolean;
    createdAt: Date;
}

interface AccountState {
    accounts: Account[];
    loading: boolean;
    error: string | null;

    // Actions
    addAccount: (account: Omit<Account, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
    updateAccount: (id: string, updates: Partial<Account>) => Promise<void>;
    deleteAccount: (id: string) => Promise<void>;
    setDefaultAccount: (id: string) => Promise<void>;
    updateBalance: (id: string, amount: number, operation: 'add' | 'subtract') => Promise<void>;
    getDefaultAccount: () => Account | undefined;
    subscribeToAccounts: (userId: string) => () => void;
}

// Account type icons mapping
export const ACCOUNT_ICONS: Record<Account['type'], string> = {
    upi: '⚡',
    cash: '💵',
    bank: '🏛️',
    custom: '💳',
};

// Default accounts to create for new users
export const DEFAULT_ACCOUNTS = [
    { name: 'Cash', type: 'cash' as const, icon: '💵', color: '#4ADE80', balance: 0 },
    { name: 'UPI', type: 'upi' as const, icon: '⚡', color: '#8B5CF6', balance: 0 },
    { name: 'Bank Account', type: 'bank' as const, icon: '🏛️', color: '#3B82F6', balance: 0 },
];

export const useAccountStore = create<AccountState>((set, get) => ({
    accounts: [],
    loading: false,
    error: null,

    addAccount: async (accountData) => {
        set({ loading: true });
        try {
            const user = useAuthStore.getState().user;
            if (!user) throw new Error('Not authenticated');

            const newAccount = {
                ...accountData,
                userId: user.uid,
                isDefault: get().accounts.length === 0, // First account is default
                createdAt: new Date().toISOString(),
            };

            const docRef = await addDoc(collection(db, 'accounts'), newAccount);
            set({ loading: false });
            return docRef.id;
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateAccount: async (id, updates) => {
        set({ loading: true });
        try {
            await updateDoc(doc(db, 'accounts', id), updates);
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    deleteAccount: async (id) => {
        set({ loading: true });
        try {
            await deleteDoc(doc(db, 'accounts', id));
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    setDefaultAccount: async (id) => {
        set({ loading: true });
        try {
            const accounts = get().accounts;

            // Set all accounts to non-default first
            for (const account of accounts) {
                if (account.isDefault) {
                    await updateDoc(doc(db, 'accounts', account.id), { isDefault: false });
                }
            }

            // Set the selected one as default
            await updateDoc(doc(db, 'accounts', id), { isDefault: true });
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateBalance: async (id, amount, operation) => {
        try {
            const account = get().accounts.find((a) => a.id === id);
            if (!account) throw new Error('Account not found');

            const newBalance = operation === 'add'
                ? account.balance + amount
                : account.balance - amount;

            await updateDoc(doc(db, 'accounts', id), { balance: newBalance });
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        }
    },

    getDefaultAccount: () => {
        return get().accounts.find((a) => a.isDefault) || get().accounts[0];
    },

    subscribeToAccounts: (userId: string) => {
        const q = query(
            collection(db, 'accounts'),
            where('userId', '==', userId)
        );

        return onSnapshot(q, (snapshot) => {
            const accounts: Account[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
                createdAt: new Date(doc.data().createdAt),
            })) as Account[];

            set({ accounts });
        });
    },
}));
