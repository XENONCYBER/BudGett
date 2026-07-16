import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface CurrencyConfig {
    code: CurrencyCode;
    symbol: string;
    name: string;
    locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
    INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
    USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
    EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
    GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
};

interface SettingsState {
    currency: CurrencyCode;
    defaultAccountId: string | null;
    defaultCategoryId: string | null;
    hapticEnabled: boolean;
    notificationsEnabled: boolean;

    // Computed
    getCurrencySymbol: () => string;
    formatCurrency: (amount: number) => string;

    // Actions
    setCurrency: (currency: CurrencyCode) => void;
    setDefaultAccountId: (accountId: string | null) => void;
    setDefaultCategoryId: (categoryId: string | null) => void;
    setHapticEnabled: (enabled: boolean) => void;
    setNotificationsEnabled: (enabled: boolean) => void;
}

// Cache formatters — Intl.NumberFormat construction is expensive on Hermes
// and formatCurrency is called inside list rows
const formatterCache: Partial<Record<CurrencyCode, Intl.NumberFormat>> = {};

const getFormatter = (code: CurrencyCode): Intl.NumberFormat => {
    if (!formatterCache[code]) {
        const config = CURRENCIES[code];
        formatterCache[code] = new Intl.NumberFormat(config.locale, {
            style: 'currency',
            currency: config.code,
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        });
    }
    return formatterCache[code]!;
};

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set, get) => ({
            currency: 'INR', // Default to INR
            defaultAccountId: null,
            defaultCategoryId: 'food', // Default to food

            hapticEnabled: true,
            notificationsEnabled: true,

            getCurrencySymbol: () => {
                return CURRENCIES[get().currency].symbol;
            },

            formatCurrency: (amount: number) => {
                return getFormatter(get().currency).format(amount);
            },

            setCurrency: (currency) => set({ currency }),
            setDefaultAccountId: (accountId) => set({ defaultAccountId: accountId }),
            setDefaultCategoryId: (categoryId) => set({ defaultCategoryId: categoryId }),
            setHapticEnabled: (enabled) => set({ hapticEnabled: enabled }),
            setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),
        }),
        {
            name: 'budgett-settings',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
