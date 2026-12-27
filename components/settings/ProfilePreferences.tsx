import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { useAuthStore } from "@/store/auth-store";
import { CURRENCIES, type CurrencyCode } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Switch, Text, View } from "react-native";

export function ProfilePreferences() {
  const currency = useSettingsStore(state => state.currency);
  const setCurrency = useSettingsStore(state => state.setCurrency);
  const haptic = useSettingsStore(state => state.hapticEnabled);
  const setHaptic = useSettingsStore(state => state.setHapticEnabled);
  const [currencyPicker, setCurrencyPicker] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  const signOut = () => Alert.alert("Sign out of Budgett?", "Sign in to the same account to return to your records.",
    [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: async () => {
      setSigningOut(true);
      setError("");
      try { await useAuthStore.getState().signOut(); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "Could not sign out. Try again."); }
      finally { setSigningOut(false); }
    } }]);

  return <>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Your account</Text>
      <FinanceRow title="Profile and security" detail="Profile, password and linked Google account" icon="account-edit-outline"
        onPress={() => router.push("/settings/profile")} />
      <FinanceRow title="Accounts" detail="Bank accounts, wallets, cards and investments" icon="wallet-outline"
        onPress={() => router.push("/settings/accounts")} />
      <FinanceRow title="Planner" detail="Recurring entries and monthly budgets" icon="calendar-clock"
        onPress={() => router.push("/settings/planner")} />
      <FinanceRow title="Backup and data" detail="Personal backup, restore and transaction import" icon="database-arrow-down-outline"
        onPress={() => router.push("/settings/backup")} />
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Preferences</Text>
      <FinanceRow title="Defaults" detail="Default account and category for new entries" icon="tune-variant"
        onPress={() => router.push("/settings/defaults")} />
      <FinanceRow title="Categories" icon="shape-outline" onPress={() => router.push("/settings/categories")} />
      <FinanceRow title="Quick transactions" icon="lightning-bolt-outline" onPress={() => router.push("/settings/quick-transactions")} />
      <FinanceRow title="Device notifications" icon="bell-outline" onPress={() => router.push("/settings/notifications")} />
      <FinanceRow title="Default currency" detail={`${currency} · ${CURRENCIES[currency].name}`} icon="currency-usd"
        onPress={() => setCurrencyPicker(true)} />
      {Platform.OS === "android" && <View style={styles.row}>
        <Text style={[styles.label, { flex: 1 }]}>Vibrate after saving an expense or income</Text>
        <Switch accessibilityLabel="Vibrate after saving a transaction" value={haptic} onValueChange={setHaptic} />
      </View>}
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    <GradientButton title="Sign out" variant="secondary" loading={signingOut} onPress={signOut} />
    <OptionSheet visible={currencyPicker} title="Default currency" onClose={() => setCurrencyPicker(false)}>
      <Text style={styles.detail}>This is used for shared expenses and older accounts without an assigned currency.</Text>
      {(Object.keys(CURRENCIES) as CurrencyCode[]).map(code => <FinanceRow key={code} title={CURRENCIES[code].name}
        detail={code} icon="currency-usd" selected={currency === code} onPress={() => {
          const select = () => { setCurrency(code); setCurrencyPicker(false); };
          if (currency === code) { setCurrencyPicker(false); return; }
          Alert.alert("Change default currency?", `Shared expenses and untagged wallet amounts will use ${code}. Budgett keeps assigned wallet currencies and does not convert balances.`,
            [{ text: "Cancel", style: "cancel" }, { text: "Use " + code, onPress: select }]);
        }} />)}
    </OptionSheet>
  </>;
}
