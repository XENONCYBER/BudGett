import { ChoiceTiles, CurrencyChoices } from "@/components/ui/ChoiceTiles";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { Categories, Group, groupedCorners, Shape, Spacing, themeColors, type ThemeColor, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { CURRENCIES, type CurrencyCode } from "@/store/currency";
import { useSettingsStore, type AppearancePreference } from "@/store/settings-store";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Switch, Text, View } from "react-native";

const appearances: Record<AppearancePreference, string> = {
  system: "System default", light: "Light", dark: "Dark grey", amoled: "AMOLED black",
};

export function ProfilePreferences() {
  const styles = useSettingsPageStyles();
  const colors = useColors();
  const groups = useGroupStyles();
  const appearance = useSettingsStore(state => state.appearance);
  const setAppearance = useSettingsStore(state => state.setAppearance);
  const themeColor = useSettingsStore(state => state.themeColor);
  const setThemeColor = useSettingsStore(state => state.setThemeColor);
  const [appearancePicker, setAppearancePicker] = useState(false);
  const currency = useSettingsStore(state => state.currency);
  const setCurrency = useSettingsStore(state => state.setCurrency);
  const haptic = useSettingsStore(state => state.hapticEnabled);
  const setHaptic = useSettingsStore(state => state.setHapticEnabled);
  const alerts = useSettingsStore(state => state.notificationsEnabled);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const defaultCategoryId = useSettingsStore(state => state.defaultCategoryId);
  const uid = useAuthStore(state => state.user?.uid);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const accounts = useAccountStore(state => state.accounts);
  const custom = useCategoryStore(state => state.customCategories);
  const [currencyPicker, setCurrencyPicker] = useState(false);
  const [pendingCurrency, setPendingCurrency] = useState<CurrencyCode>();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const eligible = uid && snapshot?.uid === uid ? accounts.filter(item => item.type !== "broker") : [];
  const account = eligible.find(item => item.id === defaultAccountId) ?? eligible.find(item => item.isDefault) ?? eligible[0];
  const category = custom.find(item => item.id === defaultCategoryId)?.name ??
    Categories[defaultCategoryId as CategoryKey]?.label ?? Categories.other.label;

  const signOut = async () => {
    setConfirmSignOut(false);
    setSigningOut(true);
    setError("");
    try { await useAuthStore.getState().signOut(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not sign out. Try again."); }
    finally { setSigningOut(false); }
  };


  return <>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Your account</Text>
      <View style={groups.rows}>
        <FinanceRow groupPosition="first" title="Profile and sign-in" detail="Edit your profile or manage sign-in methods" icon="account-edit-outline"
          onPress={() => router.push("/settings/profile")} />
        <FinanceRow groupPosition="last" title="Accounts" detail="Bank accounts, wallets, cards and investments" icon="wallet-outline"
          onPress={() => router.navigate("/(tabs)/accounts")} />
      </View>
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Transactions</Text>
      <View style={groups.rows}>
        <FinanceRow groupPosition="first" title="Transaction defaults" detail={account ? `${account.name} · ${category}` : `Category · ${category}`} icon="tune-variant"
          onPress={() => router.push("/settings/defaults")} />
        <FinanceRow groupPosition="middle" title="Categories" icon="shape-outline" onPress={() => router.push("/settings/categories")} />
        <FinanceRow groupPosition="middle" title="Quick transactions" icon="lightning-bolt-outline" onPress={() => router.push("/settings/quick-transactions")} />
        <FinanceRow groupPosition="last" title="Default currency" detail={`${currency} · ${CURRENCIES[currency].name}`} icon="currency-usd"
          onPress={() => setCurrencyPicker(true)} />
      </View>
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Planning and data</Text>
      <View style={groups.rows}>
        <FinanceRow groupPosition="first" title="Planner" detail="Scheduled bills and income" icon="calendar-clock"
          onPress={() => router.push("/settings/planner")} />
        <FinanceRow groupPosition="middle" title="Budgets" detail="Monthly limits and remaining spending" icon="chart-donut"
          onPress={() => router.navigate("/(tabs)/budgets")} />
        <FinanceRow groupPosition="last" title="Backup and data" detail="Backup, restore, export and import" icon="database-arrow-down-outline"
          onPress={() => router.push("/settings/backup")} />
      </View>
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>On this device</Text>
      <View style={groups.rows}>
        <FinanceRow title="Appearance" detail={appearances[appearance]} icon="theme-light-dark" groupPosition="first"
          onPress={() => setAppearancePicker(true)} />
        <FinanceRow groupPosition={Platform.OS === "android" ? "middle" : "last"} title="Device notifications" detail={alerts ? "Preferences enabled" : "Off"} icon="bell-outline"
          onPress={() => router.push("/settings/notifications")} />
        {Platform.OS === "android" && <View style={[styles.row, groups.toggle, groupedCorners("last")]}>
          <Text style={[styles.label, { flex: 1 }]}>Vibrate after saving an expense or income</Text>
          <Switch accessibilityLabel="Vibrate after saving a transaction" value={haptic} onValueChange={setHaptic} />
        </View>}
      </View>
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <GradientButton title="Sign out" variant="errorTonal" loading={signingOut} onPress={() => setConfirmSignOut(true)}
      icon={<MaterialCommunityIcons name="logout" color={colors.error} size={20} />} />
    <ConfirmDialog visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} onConfirm={signOut}
      title="Sign out of Budgett?" message="Sign in to the same account to return to your records."
      confirmText="Sign out" variant="danger" icon="logout" iconColor={colors.error} />
    <OptionSheet visible={appearancePicker} title="Appearance" onClose={() => setAppearancePicker(false)}>
      <Text style={styles.label}>Display mode</Text>
      {(Object.keys(appearances) as AppearancePreference[]).map(value => <FinanceRow key={value}
        title={appearances[value]} icon={value === "light" ? "white-balance-sunny" : value === "system" ? "cellphone" : "weather-night"}
        selected={value === appearance} onPress={() => setAppearance(value)} />)}
      <Text style={styles.label}>Theme color</Text>
      <ChoiceTiles value={themeColor} onChange={value => setThemeColor(value as ThemeColor)}
        items={(Object.keys(themeColors) as ThemeColor[]).map(value => ({
          value, label: themeColors[value].label,
          art: <View style={[groups.swatch, { backgroundColor: themeColors[value].dark[0] }]} />,
        }))} />
      <GradientButton title="Done" onPress={() => setAppearancePicker(false)} />
    </OptionSheet>
    <OptionSheet visible={currencyPicker} title="Default currency" onClose={() => setCurrencyPicker(false)}>
      <Text style={styles.detail}>This is used for shared expenses and older accounts without an assigned currency.</Text>
      <CurrencyChoices value={currency} onChange={code => {
        setCurrencyPicker(false);
        if (currency !== code) setPendingCurrency(code);
      }} />
    </OptionSheet>
    <ConfirmDialog visible={!!pendingCurrency} onClose={() => setPendingCurrency(undefined)}
      title="Change default currency?" icon="currency-usd"
      message={`Shared expenses and untagged wallet amounts will use ${pendingCurrency}. Budgett keeps assigned wallet currencies and does not convert balances.`}
      confirmText={"Use " + pendingCurrency} onConfirm={() => {
        if (pendingCurrency) setCurrency(pendingCurrency);
        setPendingCurrency(undefined);
      }} />
  </>;
}

const useGroupStyles = createThemedStyles(colors => StyleSheet.create({
  swatch: { width: 26, height: 26, borderRadius: Shape.full },
  rows: { gap: Group.gap },
  toggle: { backgroundColor: colors.surface.container, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
}));
