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

// Account type icons mapping - use Ionicons names
export const ACCOUNT_ICONS: Record<Account['type'], string> = {
    upi: 'scan',
    cash: 'cash',
    bank: 'business',
    custom: 'card',
};

// Default accounts to create for new users
export const DEFAULT_ACCOUNTS = [
    { name: 'Cash', type: 'cash' as const, icon: 'cash', color: '#4ADE80', balance: 0 },
    { name: 'UPI', type: 'upi' as const, icon: 'cellphone-wireless', color: '#8B5CF6', balance: 0 },
    { name: 'Bank Account', type: 'bank' as const, icon: 'bank', color: '#3B82F6', balance: 0 },
];

// Icon migration map for old emoji icons to new MaterialCommunityIcons names
const ICON_MIGRATION_MAP: Record<string, string> = {
    '💵': 'cash',
    '📱': 'cellphone-wireless',
    '🏦': 'bank',
    '💳': 'wallet',
    'scan': 'cellphone-wireless', // Old Ionicons name
    'business': 'bank', // Old Ionicons name
    'card': 'wallet', // Old Ionicons name
};

// Helper to get valid MaterialCommunityIcons name from stored icon
export const getValidAccountIcon = (icon: string | undefined): string => {
    if (!icon) return 'wallet';
    // Check if it needs migration
    if (ICON_MIGRATION_MAP[icon]) {
        return ICON_MIGRATION_MAP[icon];
    }
    // If it's already a valid icon name, return it
    const validIcons = ['cash', 'cellphone-wireless', 'bank', 'wallet', 'credit-card', 'cash-multiple'];
    if (validIcons.includes(icon)) {
        return icon;
    }
    // Default fallback
    return 'wallet';
};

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
            const accounts: Account[] = snapshot.docs.map((doc) => {
                const data = doc.data();
                return {
                    id: doc.id,
                    ...data,
                    // Migrate old emoji icons to valid MaterialCommunityIcons names
                    icon: getValidAccountIcon(data.icon),
                    createdAt: new Date(data.createdAt),
                } as Account;
            });

            set({ accounts });
        });
    },
}));
