import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThemeColor } from "@/constants/theme";

import { CURRENCIES, formatMoney, type CurrencyCode } from './currency';

export { CURRENCIES, type CurrencyCode } from './currency';
export type AppearancePreference = "system" | "light" | "dark" | "amoled";
export const appearanceLabels: Record<AppearancePreference, string> = {
  system: "System default", light: "Light", dark: "Dark grey", amoled: "AMOLED black",
};

type NavigationBlurStrength = number | "light" | "medium" | "strong";

export function navigationBlurPercent(strength: NavigationBlurStrength): number {
    if (typeof strength === "number" && Number.isFinite(strength)) {
        return Math.max(0, Math.min(100, Math.round(strength)));
    }
    return strength === "light" ? 24 : strength === "strong" ? 90 : 48;
}
export type NotificationKind = 'transaction' | 'settlement' | 'friend_request' | 'reminder';
const defaultNotificationPreferences: Record<NotificationKind, boolean> = {
    transaction: true, settlement: true, friend_request: true, reminder: true,
};

interface SettingsState {
    currency: CurrencyCode;
    travelEnabled: boolean;
    travelCurrency: CurrencyCode;
    travelRate: string;
    setTravelEnabled: (enabled: boolean) => void;
    setTravelCurrency: (currency: CurrencyCode) => void;
    setTravelRate: (rate: string) => void;
    walletOrder: Record<string, string[]>;
    setWalletOrder: (uid: string, ids: string[]) => void;
    appearance: AppearancePreference;
    navigationBlur: boolean;
    navigationTintOpacity: number | null;
    setNavigationTintOpacity: (opacity: number) => void;
    navigationBlurStrength: NavigationBlurStrength;
    setNavigationBlur: (enabled: boolean) => void;
    setNavigationBlurStrength: (strength: number) => void;
    themeColor: ThemeColor;
    setThemeColor: (color: ThemeColor) => void;
    defaultAccountId: string | null;
    defaultCategoryId: string | null;
    hapticEnabled: boolean;
    notificationsEnabled: boolean;
    notificationPreferences: Record<NotificationKind, boolean>;

    // Computed
    getCurrencySymbol: () => string;
    formatCurrency: (amount: number) => string;

    // Actions
    setAppearance: (appearance: AppearancePreference) => void;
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
            appearance: 'dark',
            navigationBlur: true,
            navigationTintOpacity: null,
            setNavigationTintOpacity: (navigationTintOpacity) => set({ navigationTintOpacity }),
            navigationBlurStrength: 48,
            setNavigationBlur: (navigationBlur) => set({ navigationBlur }),
            setNavigationBlurStrength: (navigationBlurStrength) => set({ navigationBlurStrength }),
            themeColor: 'lavender',
            setThemeColor: (themeColor) => set({ themeColor }),
            currency: 'INR', // Default to INR
            travelEnabled: false,
            travelCurrency: 'USD',
            travelRate: '',
            setTravelEnabled: (travelEnabled) => set({ travelEnabled }),
            setTravelCurrency: (travelCurrency) => set({ travelCurrency, travelRate: '' }),
            setTravelRate: (travelRate) => set({ travelRate }),
            walletOrder: {},
            setWalletOrder: (uid, ids) => set(state => ({ walletOrder: { ...state.walletOrder, [uid]: ids } })),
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

            setAppearance: (appearance) => set({ appearance }),
            setCurrency: (currency) => set({ currency, travelRate: '' }),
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
