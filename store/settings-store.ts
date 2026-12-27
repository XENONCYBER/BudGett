import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { CURRENCIES, formatMoney, type CurrencyCode } from './currency';

export { CURRENCIES, type CurrencyCode } from './currency';
export type NotificationKind = 'transaction' | 'settlement' | 'friend_request' | 'reminder';
const defaultNotificationPreferences: Record<NotificationKind, boolean> = {
    transaction: true, settlement: true, friend_request: true, reminder: true,
};

interface SettingsState {
    currency: CurrencyCode;
    defaultAccountId: string | null;
    defaultCategoryId: string | null;
    hapticEnabled: boolean;
    notificationsEnabled: boolean;
    notificationPreferences: Record<NotificationKind, boolean>;

    // Computed
    getCurrencySymbol: () => string;
    formatCurrency: (amount: number) => string;

    // Actions
    setCurrency: (currency: CurrencyCode) => void;
    setDefaultAccountId: (accountId: string | null) => void;
    setDefaultCategoryId: (categoryId: string | null) => void;
    setHapticEnabled: (enabled: boolean) => void;
    setNotificationsEnabled: (enabled: boolean) => void;
    setNotificationPreference: (kind: NotificationKind, enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set, get) => ({
            currency: 'INR', // Default to INR
            defaultAccountId: null,
            defaultCategoryId: 'food', // Default to food

            hapticEnabled: true,
            notificationsEnabled: false,
            notificationPreferences: defaultNotificationPreferences,

            getCurrencySymbol: () => {
                return CURRENCIES[get().currency].symbol;
            },

            formatCurrency: (amount: number) => {
                return formatMoney(amount, get().currency);
            },

            setCurrency: (currency) => set({ currency }),
            setDefaultAccountId: (accountId) => set({ defaultAccountId: accountId }),
            setDefaultCategoryId: (categoryId) => set({ defaultCategoryId: categoryId }),
            setHapticEnabled: (enabled) => set({ hapticEnabled: enabled }),
            setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),
            setNotificationPreference: (kind, enabled) => set(state => ({
                notificationPreferences: { ...state.notificationPreferences, [kind]: enabled },
            })),
        }),
        {
            name: 'budgett-settings',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
