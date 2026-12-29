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
import { isCurrency, type CurrencyCode } from './currency';
import { useSettingsStore } from './settings-store';
import { requireMoney } from './ledger-math';

export interface Account {
    id: string;
    userId: string;
    name: string;
    type: 'upi' | 'cash' | 'bank' | 'custom' | 'credit' | 'broker';
    balance: number;
    icon: string;
    color: string;
    isDefault: boolean;
    createdAt: Date;
    currency?: CurrencyCode;
    purpose?: string;
    creditLimit?: number;
}

export function groupAccounts(accounts: Account[]) {
    const groups = new Map<string, Account[]>();
    for (const account of accounts) {
        const name = account.type === "credit" ? "Credit cards" : account.type === "broker" ? "Broker accounts" :
            account.purpose?.trim() || "Other wallets";
        const group = groups.get(name) ?? [];
        group.push(account);
        groups.set(name, group);
    }
    return groups;
}

interface AccountState {
    accounts: Account[];
    loading: boolean;
    error: string | null;
    accountSnapshot?: { uid: string; fromCache: boolean; failed?: boolean };

    // Actions
    addAccount: (account: Omit<Account, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
    updateAccount: (id: string, updates: Partial<Account>, expectedBalance?: number) => Promise<void>;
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
    credit: 'credit-card',
    broker: 'chart-line',
};

export const ACCOUNT_ICON_CHOICES = [
    ["Wallet", "wallet"], ["Bank", "bank"], ["Cash", "cash"], ["UPI", "qrcode-scan"],
    ["Credit card", "credit-card-outline"], ["Investments", "chart-line"], ["Savings", "piggy-bank-outline"],
    ["Salary", "briefcase-outline"], ["Travel", "airplane"], ["Home", "home-outline"], ["Shopping", "cart-outline"],
    ["Education", "school-outline"], ["Emergency fund", "shield-check-outline"], ["Gift", "gift-outline"],
] as const;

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
    if (Object.hasOwn(ICON_MIGRATION_MAP, icon)) return ICON_MIGRATION_MAP[icon];
    if (ACCOUNT_ICON_CHOICES.some(([, value]) => icon === value) ||
        Object.values(ACCOUNT_ICONS).includes(icon) || icon === 'cash-multiple') return icon;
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
            if (accountData.type === 'credit') requireMoney(accountData.creditLimit ?? 0, true);

            const newAccount = {
                ...accountData,
                balance: requireMoney(accountData.balance),
                currency: isCurrency(accountData.currency) ? accountData.currency : useSettingsStore.getState().currency,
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

    updateAccount: async (id, updates, expectedBalance) => {
        set({ loading: true });
        try {
            const uid = useAuthStore.getState().user?.uid;
            const ref = doc(db, 'accounts', id);
            if (!uid) throw new Error('Sign in to edit this wallet.');
            await runTransaction(db, async transaction => {
                const wallet = await transaction.get(ref);
                const before = wallet.data();
                if (!before || before.userId !== uid) throw new Error('Wallet unavailable.');
                const patch: Record<string, unknown> = {};
                for (const key of ['name', 'type', 'icon', 'color', 'purpose'] as const) {
                    if (updates[key] !== undefined) patch[key] = updates[key];
                }
                const specializedType = (type: unknown) => type === 'credit' || type === 'broker';
                if (updates.type !== undefined && updates.type !== before.type &&
                    (specializedType(before.type) || specializedType(updates.type))) {
                    throw new Error('Keep this wallet’s existing type. Create a separate wallet for a card or investment account.');
                }
                if (updates.creditLimit !== undefined && before.type === 'credit') {
                    patch.creditLimit = requireMoney(updates.creditLimit, true);
                }
                if (updates.currency !== undefined) {
                    if (!isCurrency(updates.currency) || (isCurrency(before.currency) && before.currency !== updates.currency)) {
                        throw new Error('A wallet keeps its assigned currency. Use a transfer to move funds to another currency.');
                    }
                    patch.currency = updates.currency;
                }
                if (updates.balance !== undefined) {
                    if (expectedBalance !== undefined && before.balance !== expectedBalance) {
                        throw new Error('The balance changed. Reopen this wallet before adjusting it.');
                    }
                    patch.balance = requireMoney(updates.balance);
                }
                if (Object.keys(patch).length) transaction.update(ref, patch);
            });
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
                if (account.data().hasTransfers) throw new Error('A wallet with transfer history cannot be deleted.');
                if (account.data().hasFinanceRecords) throw new Error('A wallet with linked financial records cannot be deleted.');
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

        if (get().accountSnapshot?.uid !== userId) set({ accounts: [], accountSnapshot: undefined });
        let accounts: Account[] | undefined;
        return onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
            if (!accounts || snapshot.docChanges().length) accounts = snapshot.docs.map((doc) => {
                const data = doc.data();
                return {
                    id: doc.id,
                    ...data,
                    // Migrate old emoji icons to valid MaterialCommunityIcons names
                    icon: getValidAccountIcon(data.icon),
                    createdAt: new Date(data.createdAt),
                } as Account;
            });

            const previous = get();
            if (previous.accounts !== accounts || previous.accountSnapshot?.fromCache !== snapshot.metadata.fromCache ||
                previous.accountSnapshot.failed) {
                set({ accounts, accountSnapshot: { uid: userId, fromCache: snapshot.metadata.fromCache } });
            }
        }, (error) => {
            console.error('Accounts subscription error:', error);
            set({ accountSnapshot: { uid: userId, fromCache: true, failed: true }, error: error.message });
        });
    },
}));
