import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletCard } from "@/components/ui/WalletCard";
import { groupAccounts, useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useSettingsStore } from "@/store/settings-store";
import { router } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Colors } from "@/constants/theme";

export default function AccountsScreen() {
  const uid = useAuthStore(state => state.user?.uid);
  const accounts = useAccountStore(state => state.accounts);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const ready = snapshot?.uid === uid && !!snapshot;
  const walletGroups = groupAccounts(ready ? accounts : []);

  return (
    <SettingsPage title="Accounts">
      <View>
        <FinanceRow title="Balances and net worth" icon="chart-box-outline"
          onPress={() => router.push("/settings/accounts/overview")} />
        <FinanceRow title="Credit card statements" icon="credit-card-outline"
          onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "cards" } })} />
        <FinanceRow title="Payment methods" icon="contactless-payment"
          onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "methods" } })} />
        <FinanceRow title="Investments" icon="chart-line"
          onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "portfolio" } })} />
        <FinanceRow title="Wallet transfers" icon="swap-horizontal"
          onPress={() => router.push("/settings/accounts/transfers")} />
        <FinanceRow title="Reconcile a statement" icon="playlist-check"
          onPress={() => router.push("/settings/accounts/reconcile")} />
      </View>
      <GradientButton title="Add account"
        onPress={() => router.push({ pathname: "/settings/accounts/[id]", params: { id: "new" } })} />
      {!ready ? (
        <ActivityIndicator accessibilityLabel="Loading accounts" color={Colors.primary.main} />
      ) : snapshot.failed ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>Could not load accounts. Check your connection.</Text>
      ) : snapshot.fromCache ? (
        <Text style={styles.detail}>{accounts.length ? "Showing saved account balances while syncing." : "Waiting to sync accounts."}</Text>
      ) : !accounts.length ? <Text style={styles.detail}>Add an account to start tracking its balance.</Text> : null}
      {[...walletGroups].map(([group, wallets]) => (
        <View key={group} style={styles.section}>
          <Text accessibilityRole="header" style={styles.label}>{group}</Text>
          {wallets.map(account => (
            <WalletCard key={account.id} account={account} currency={currency} showPurpose={false}
              onPress={() => router.push({ pathname: "/settings/accounts/[id]", params: { id: account.id } })} />
          ))}
        </View>
      ))}
    </SettingsPage>
  );
}
