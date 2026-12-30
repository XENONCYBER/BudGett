import { CurrencyChoices } from "@/components/ui/ChoiceTiles";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useColors } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input, SearchInput } from "@/components/ui/Input";
import { MaterialSwitch } from "@/components/ui/MaterialSwitch";
import { parseExchangeRate } from "@/store/ledger-math";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { Categories, Group, themeColors, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { CURRENCIES, type CurrencyCode } from "@/store/currency";
import { appearanceLabels, useSettingsStore } from "@/store/settings-store";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

export function ProfilePreferences() {
  const styles = useSettingsPageStyles();
  const colors = useColors();
  const appearance = useSettingsStore(state => state.appearance);
  const themeColor = useSettingsStore(state => state.themeColor);
  const currency = useSettingsStore(state => state.currency);
  const setCurrency = useSettingsStore(state => state.setCurrency);
  const travelEnabled = useSettingsStore(state => state.travelEnabled);
  const travelCurrency = useSettingsStore(state => state.travelCurrency);
  const travelRate = useSettingsStore(state => state.travelRate);
  const setTravelEnabled = useSettingsStore(state => state.setTravelEnabled);
  const setTravelCurrency = useSettingsStore(state => state.setTravelCurrency);
  const setTravelRate = useSettingsStore(state => state.setTravelRate);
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
  const [currencySearch, setCurrencySearch] = useState("");
  const [pendingCurrency, setPendingCurrency] = useState<CurrencyCode>();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const query = currencySearch.trim().toLowerCase();
  const matchingCurrencies = Object.values(CURRENCIES).filter(item =>
    item.code.toLowerCase().includes(query) || item.name.toLowerCase().includes(query)).map(item => item.code);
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
          onPress={() => { setCurrencySearch(""); setCurrencyPicker(true); }} />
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
        <FinanceRow title="Appearance" detail={`${appearanceLabels[appearance]} · ${themeColors[themeColor]?.label ?? "Lavender"}`} icon="theme-light-dark" groupPosition="first"
          onPress={() => router.push("/settings/appearance")} />
        <FinanceRow groupPosition={Platform.OS === "android" ? "middle" : "last"} title="Device notifications" detail={alerts ? "Preferences enabled" : "Off"} icon="bell-outline"
          onPress={() => router.push("/settings/notifications")} />
        {Platform.OS === "android" && <MaterialSwitch groupPosition="last" label="Vibrate after saving a transaction"
          value={haptic} onValueChange={setHaptic} />}
      </View>
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <GradientButton title="Sign out" variant="errorTonal" loading={signingOut} onPress={() => setConfirmSignOut(true)}
      icon={<MaterialCommunityIcons name="logout" color={colors.error} size={20} />} />
    <ConfirmDialog visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} onConfirm={signOut}
      title="Sign out of Budgett?" message="Sign in to the same account to return to your records."
      confirmText="Sign out" variant="danger" icon="logout" iconColor={colors.error} />
    <OptionSheet visible={currencyPicker} title="Default currency" onClose={() => setCurrencyPicker(false)}>
      <MaterialSwitch label="Temporary travel currency" value={travelEnabled} onValueChange={setTravelEnabled} />
      {travelEnabled && <>
        <Input label={`1 ${travelCurrency} equals this many ${currency}`} value={travelRate} onChangeText={setTravelRate}
          keyboardType="decimal-pad" maxLength={20} error={travelRate && !parseExchangeRate(travelRate) ? "Enter a positive exchange rate." : undefined} />
        <Text style={styles.detail}>Choose the currency you’ll enter while travelling. Default: {currency}.</Text>
      </>}
      <SearchInput accessibilityLabel="Search currencies" placeholder="Search currencies" value={currencySearch}
        onChangeText={setCurrencySearch} onClear={() => setCurrencySearch("")} />
      {!matchingCurrencies.length && <Text style={styles.detail}>No matching currencies.</Text>}
      <CurrencyChoices value={travelEnabled ? travelCurrency : currency} options={matchingCurrencies} onChange={code => {
        if (travelEnabled) {
          if (travelCurrency !== code) setTravelCurrency(code);
          return;
        }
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

const groups = StyleSheet.create({
  rows: { gap: Group.gap },
});
