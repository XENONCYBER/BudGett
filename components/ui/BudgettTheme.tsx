import { applyThemeColor, BudgettPalettes, type BudgettColors } from "@/constants/theme";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { useSettingsStore } from "@/store/settings-store";
import * as SystemUI from "expo-system-ui";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";

type Scheme = keyof typeof BudgettPalettes;

const themes = {
  light: { scheme: "light", colors: BudgettPalettes.light },
  dark: { scheme: "dark", colors: BudgettPalettes.dark },
  amoled: { scheme: "amoled", colors: BudgettPalettes.amoled },
} as const;

const AppearanceContext = createContext<{ scheme: Scheme; colors: BudgettColors }>(themes.light);

export function BudgettThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme() === "dark" ? "dark" : "light";
  const preference = useSettingsStore(state => state.appearance);
  const scheme = preference === "dark" || preference === "amoled" || preference === "light" ? preference : system;
  const accent = useSettingsStore(state => state.themeColor);
  const theme = useMemo(() => ({ scheme, colors: applyThemeColor(themes[scheme].colors, accent, scheme === "light") }), [scheme, accent]);
  const { colors } = theme;
  const base = scheme === "light" ? DefaultTheme : DarkTheme;

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.surface.background).catch(() => {});
  }, [colors.surface.background]);

  const navigationTheme = useMemo(() => ({
    ...base,
    colors: {
      ...base.colors,
      background: colors.surface.background,
      card: colors.surface.container,
      primary: colors.primary.main,
      text: colors.text.primary,
      border: colors.outline,
      notification: colors.error,
    },
  }), [base, colors]);

  return (
    <AppearanceContext.Provider value={theme}>
      <ThemeProvider value={navigationTheme}>
        {children}
      </ThemeProvider>
    </AppearanceContext.Provider>
  );
}

export function useBudgettTheme() {
  return useContext(AppearanceContext);
}

export function useColors() {
  return useBudgettTheme().colors;
}

// Build each stylesheet at most once per palette, when the screen is used.
export function createThemedStyles<T>(create: (colors: BudgettColors) => T) {
  const cache = new WeakMap<BudgettColors, T>();

  return function useThemedStyles() {
    const { colors } = useBudgettTheme();
    if (!cache.has(colors)) cache.set(colors, create(colors));
    return cache.get(colors)!;
  };
}
