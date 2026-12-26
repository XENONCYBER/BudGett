import { db } from '@/config/firebase';
import {
    addDoc,
    collection,
    doc,
    increment,
    onSnapshot,
    getDocs,
    limit,
    runTransaction,
    query,
    updateDoc,
    where,
    writeBatch,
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

// Account type icons — MaterialCommunityIcons names (rendered via MCI everywhere)
export const ACCOUNT_ICONS: Record<Account['type'], string> = {
    upi: 'qrcode-scan',
    cash: 'cash',
    bank: 'bank',
    custom: 'wallet',
};

// Default accounts to create for new users
export const DEFAULT_ACCOUNTS = [
    { name: 'Cash', type: 'cash' as const, icon: 'cash', color: '#A6D48E', balance: 0 },
    { name: 'UPI', type: 'upi' as const, icon: 'qrcode-scan', color: '#D0BCFF', balance: 0 },
    { name: 'Bank Account', type: 'bank' as const, icon: 'bank', color: '#A9C7FF', balance: 0 },
];

// Icon migration map for old emoji/Ionicons icons to MaterialCommunityIcons names
const ICON_MIGRATION_MAP: Record<string, string> = {
    '💵': 'cash',
    '📱': 'qrcode-scan',
    '🏦': 'bank',
    '💳': 'wallet',
    'scan': 'qrcode-scan', // Old Ionicons name
    'business': 'bank', // Old Ionicons name
    'card': 'wallet', // Old Ionicons name
    'cellphone-wireless': 'qrcode-scan', // Old UPI glyph
};

// Helper to get valid MaterialCommunityIcons name from stored icon
export const getValidAccountIcon = (icon: string | undefined): string => {
    if (!icon) return 'wallet';
    // Check if it needs migration
    if (ICON_MIGRATION_MAP[icon]) {
        return ICON_MIGRATION_MAP[icon];
    }
    // If it's already a valid icon name, return it
    const validIcons = ['cash', 'qrcode-scan', 'bank', 'wallet', 'credit-card', 'cash-multiple'];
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
        const user = useAuthStore.getState().user;
        if (!user) throw new Error('Not authenticated');
        set({ loading: true, error: null });
        try {
            const history = await getDocs(query(collection(db, 'transactions'),
                where('createdBy', '==', user.uid), where('accountId', '==', id), limit(1)));
            if (!history.empty) throw new Error('An account with transaction history cannot be deleted');
            const settlements = await getDocs(query(collection(db, 'settlements'),
                where('users', 'array-contains', user.uid)));
            if (settlements.docs.some(s => s.data().accountId === id && s.data().payerId === user.uid)) {
                throw new Error('An account with settlement history cannot be deleted');
            }
            const accounts = await getDocs(query(collection(db, 'accounts'), where('userId', '==', user.uid)));
            const replacement = accounts.docs.filter(a => a.id !== id).sort((a, b) => a.id.localeCompare(b.id))[0];
            await runTransaction(db, async tx => {
                const ref = doc(db, 'accounts', id);
                const account = await tx.get(ref);
                if (!account.exists()) return;
                if (account.data().userId !== user.uid) throw new Error('Account unavailable');
                if (account.data().balance !== 0) throw new Error('Move the account balance before deleting it');
                const next = account.data().isDefault && replacement ? await tx.get(replacement.ref) : null;
                if (next?.exists()) tx.update(next.ref, { isDefault: true });
                tx.delete(ref);
            });
        } catch (error: any) {
            set({ error: error.message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },

    setDefaultAccount: async (id) => {
        set({ loading: true });
        try {
            // Single atomic batch: clear old defaults + set new one
            const batch = writeBatch(db);
            for (const account of get().accounts) {
                if (account.isDefault && account.id !== id) {
                    batch.update(doc(db, 'accounts', account.id), { isDefault: false });
                }
            }
            batch.update(doc(db, 'accounts', id), { isDefault: true });
            await batch.commit();
            set({ loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateBalance: async (id, amount, operation) => {
        try {
            // Atomic server-side increment avoids read-modify-write races
            const delta = operation === 'add' ? amount : -amount;
            await updateDoc(doc(db, 'accounts', id), { balance: increment(delta) });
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
        }, (error) => {
            console.error('Accounts subscription error:', error);
            set({ error: error.message });
        });
    },
}));
