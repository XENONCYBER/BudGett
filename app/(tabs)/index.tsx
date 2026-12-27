import { Avatar } from "@/components/ui/Avatar";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Colors, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { entryCurrency, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { remainingStatement, useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import { useNotificationStore } from "@/store/notification-store";
import { usePlanner, type Recurrence } from "@/store/planner";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useQuickTransactionStore, type QuickTransaction } from "@/store/quick-transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import { useMonthTransactions } from "@/store/use-month-transactions";
import { playTransactionFeedback } from "@/store/transaction-feedback";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return <View style={styles.sectionHeading}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {action}
  </View>;
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" style={styles.textAction} onPress={onPress}>
    <Text style={styles.link}>{label}</Text>
    <MaterialCommunityIcons name="chevron-right" size={16} color={Colors.primary.main} />
  </Pressable>;
}

export default function DashboardScreen() {
  const { top } = useSafeAreaInsets();
  const focused = useIsFocused();
  const uid = useAuthStore(state => state.user?.uid);
  const profile = useUserStore(state => state.profile);
  const accounts = useAccountStore(state => state.accounts);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const unread = useNotificationStore(state => state.unreadCount);
  const templates = useQuickTransactionStore(state => state.quickTransactions);
  const [showQuick, setShowQuick] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);
  const quickPending = useRef(false);
  const [quickError, setQuickError] = useState<string>();
  const month = new Date();
  const { transactions: monthItems, error: monthError, complete: monthComplete } = useMonthTransactions(month);
  const recurrences = usePlanner<Recurrence>(focused ? uid : undefined, "recurrences");
  const statements = useFinanceRecords<CardStatement>(focused ? uid : undefined, "cardStatements");
  const walletMap = useMemo(() => new Map(accounts.map(wallet => [wallet.id, wallet])), [accounts]);
  const ready = !!snapshot && snapshot.uid === uid;
  const totalCash = new Map<CurrencyCode, number>();
  for (const account of ready ? accounts : []) {
    if (account.type === "credit" || account.type === "broker") continue;
    const code = walletCurrency(account, currency);
    totalCash.set(code, (totalCash.get(code) ?? 0) + account.balance);
  }

  const totals = new Map<CurrencyCode, { income: number; expense: number }>();
  for (const entry of monthItems ?? []) {
    const code = entryCurrency(entry, walletMap, currency);
    const result = totals.get(code) ?? { income: 0, expense: 0 };
    result[entry.type === "income" ? "income" : "expense"] += Math.abs(entry.amount);
    totals.set(code, result);
  }

  const today = dayKey(month);
  const upcoming = [
    ...(recurrences?.entries ?? []).map(item => ({
      id: "recurrence-" + item.id, title: item.title, wallet: walletMap.get(item.walletId)?.name,
      date: item.nextDue, amount: item.amount, currency: walletCurrency(item, walletCurrency(walletMap.get(item.walletId), currency)),
      kind: "recurrence" as const, walletId: item.walletId,
    })),
    ...(statements?.items ?? []).filter(item => remainingStatement(item) > 0).map(item => ({
      id: "statement-" + item.id, title: "Card payment", wallet: walletMap.get(item.walletId)?.name,
      date: item.dueOn, amount: remainingStatement(item), currency: item.currency,
      kind: "statement" as const, walletId: item.walletId,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);

  const quickWallet = (template: QuickTransaction) => template.accountId
    ? walletMap.get(template.accountId)
    : accounts.find(wallet => wallet.id === defaultAccountId && wallet.type !== "broker")
      ?? accounts.find(wallet => wallet.isDefault && wallet.type !== "broker") ?? accounts.find(wallet => wallet.type !== "broker");

  const recordQuick = async (template: QuickTransaction) => {
    if (quickPending.current || !uid) return;
    const account = quickWallet(template);
    if (!account) {
      setQuickError("This preset needs an available account. Edit it under Manage presets.");
      return;
    }
    quickPending.current = true;
    setSavingQuick(true);
    setQuickError(undefined);
    try {
      const id = await useTransactionStore.getState().addTransaction({
        title: template.title,
        amount: template.type === "expense" ? -template.amount : template.amount,
        category: template.category as CategoryKey,
        date: new Date(),
        createdBy: uid,
        createdByName: profile?.displayName || "You",
        participants: [],
        accountId: account.id,
        type: template.type,
        note: template.note || null,
      });
      if (useAuthStore.getState().user?.uid === uid) {
        void playTransactionFeedback();
        useQuickTransactionStore.getState().recordUsage(template.id);
        setShowQuick(false);
        router.push({ pathname: "/transaction/[id]", params: { id, saved: template.type } });
      }
    } catch (error) {
      setQuickError(error instanceof Error ? error.message : "Could not save the transaction. Try again.");
    } finally {
      quickPending.current = false;
      setSavingQuick(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: top }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.identity}>
            <Avatar name={profile?.displayName || "Budgett"} size="sm" imageUrl={profile?.avatarUrl || undefined} color={profile?.avatarColor} />
            <Text accessibilityRole="header" style={styles.pageTitle}>Home</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Inbox, ${unread} unread` : "Inbox"}
            onPress={() => router.push("/notifications")} style={styles.iconButton}>
            <MaterialCommunityIcons name="bell-outline" size={23} color={Colors.text.primary} />
            {unread > 0 && <View style={styles.badge} />}
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={styles.balanceLabel}>Cash in wallets</Text>
            <TextAction label="Accounts" onPress={() => router.push("/settings/accounts")} />
          </View>
          {!ready || (snapshot.fromCache && !totalCash.size) ? (
            <Text style={styles.detail}>{snapshot?.failed ? "Could not load balances." : "Waiting to sync balances…"}</Text>
          ) : totalCash.size ? [...totalCash].map(([code, value], index) => (
            <View key={code} style={styles.balanceLine}>
              <Text style={index === 0 ? styles.balance : styles.secondaryBalance}>{formatMoney(value, code)}</Text>
              <Text style={styles.code}>{code}</Text>
            </View>
          )) : <Text style={styles.detail}>Add a cash, bank, or UPI wallet to see your available cash.</Text>}
          {ready && snapshot.fromCache && totalCash.size > 0 &&
            <Text style={styles.detail}>{snapshot.failed ? "Could not refresh balances." : "Showing saved balances while syncing."}</Text>}
        </View>

        <View style={styles.actions}>
          <TextAction label="Quick add" onPress={() => { setQuickError(undefined); setShowQuick(true); }} />
          <TextAction label="Settle up" onPress={() => router.push("/settle")} />
        </View>

        <View>
          <SectionHeading title="Upcoming" action={<TextAction label="Planner" onPress={() => router.push("/settings/planner")} />} />
          {upcoming.map(item => <FinanceRow key={item.id} title={item.title}
            icon={item.kind === "statement" ? "credit-card-outline" : "calendar-clock"}
            detail={`${item.date < today ? "Overdue" : item.date === today ? "Due today" : "Due " + formatDay(item.date)} · ${item.wallet || "Account unavailable"}`}
            value={`${formatMoney(item.amount, item.currency)} ${item.currency}`}
            onPress={() => item.kind === "statement"
              ? router.push({ pathname: "/settings/accounts/overview", params: { panel: "cards", wallet: item.walletId } })
              : router.push("/settings/planner")} />)}
          {(!recurrences || !statements) && <Text style={styles.detail}>Loading bills and card payments…</Text>}
          {(recurrences?.error || statements?.error) && <Text accessibilityLiveRegion="polite" style={styles.detail}>Some upcoming items could not be loaded.</Text>}
          {!upcoming.length && recurrences && statements && !recurrences.error && !statements.error &&
            <Text style={styles.detail}>No recurring entries or unpaid statements.</Text>}
        </View>

        <View>
          <SectionHeading title={month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            action={<TextAction label="Stats" onPress={() => router.navigate("/(tabs)/stats")} />} />
          {monthError ? <Text style={styles.detail}>Could not load the full month.</Text> : !monthComplete ? (
            <Text style={styles.detail}>Loading this month’s totals…</Text>
          ) : (totals.size ? [...totals.entries()] : [[currency, { income: 0, expense: 0 }]] as const).map(([code, total]) => (
            <View key={code} style={styles.monthRow}>
              <Text style={styles.code}>{code}</Text>
              <Text style={styles.detail}>Income <Text style={styles.income}>{formatMoney(total.income, code)}</Text></Text>
              <Text style={styles.detail}>Spent <Text style={styles.expense}>{formatMoney(total.expense, code)}</Text></Text>
            </View>
          ))}
        </View>

      </ScrollView>

      <Modal visible={showQuick} transparent animationType="none" onRequestClose={() => { if (!savingQuick) setShowQuick(false); }}>
        <View style={styles.overlay}>
          <View style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.sectionHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Quick add</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close quick add" disabled={savingQuick}
                style={styles.iconButton} onPress={() => setShowQuick(false)}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.text.primary} />
              </Pressable>
            </View>
            <ScrollView style={styles.templates}>
              {!templates.length && <Text style={styles.detail}>Create presets for transactions you record often.</Text>}
              {templates.map(template => {
                const wallet = quickWallet(template);
                const code = walletCurrency(wallet, currency);
                const expense = template.type === "expense";
                return <FinanceRow key={template.id} title={template.title}
                  detail={wallet ? `${expense ? "From" : "Into"} ${wallet.name} · ${code}` : "Account unavailable"}
                  value={wallet ? `${expense ? "−" : "+"}${formatMoney(template.amount, code)}` : undefined}
                  valueColor={expense ? Colors.expense : Colors.income}
                  icon={expense ? "arrow-top-right" : "arrow-bottom-left"} disabled={savingQuick}
                  onPress={() => {
                    if (!wallet) { setQuickError("This preset needs an account. Choose Manage presets to update it."); return; }
                    Alert.alert(expense ? "Record expense?" : "Record income?",
                      `${formatMoney(template.amount, code)} ${code} ${expense ? "from" : "into"} ${wallet.name}`,
                      [{ text: "Cancel", style: "cancel" }, { text: "Record", onPress: () => void recordQuick(template) }]);
                  }} />;
              })}
            </ScrollView>
            {savingQuick && <Text accessibilityLiveRegion="polite" style={styles.detail}>Saving transaction…</Text>}
            {quickError && <Text accessibilityLiveRegion="polite" style={styles.expense}>{quickError}</Text>}
            {!savingQuick && <TextAction label="Manage presets" onPress={() => {
              setShowQuick(false);
              router.push("/settings/quick-transactions");
            }} />}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, gap: Spacing.lg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: Spacing.sm, gap: Spacing.md },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.md },
  pageTitle: { ...Typography.pageTitle, color: Colors.text.primary },
  iconButton: { width: 48, height: 48, borderRadius: Shape.sm, alignItems: "center", justifyContent: "center", backgroundColor: Colors.surface.container },
  badge: { position: "absolute", right: 10, top: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.expense },
  hero: { backgroundColor: Colors.surface.container, borderRadius: Shape.xl, paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.lg, gap: Spacing.xs },
  balanceLabel: { ...Typography.titleMedium, color: Colors.text.primary, flexShrink: 1 },
  balance: { ...Typography.financialTotal, color: Colors.text.primary, flexShrink: 1 },
  secondaryBalance: { ...Typography.headlineMedium, fontVariant: ["tabular-nums"], color: Colors.text.primary, flexShrink: 1 },
  balanceLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: Spacing.sm },
  code: { ...Typography.labelLarge, color: Colors.text.secondary },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xl },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: Spacing.sm },
  sectionTitle: { ...Typography.titleLarge, color: Colors.text.primary, flexShrink: 1 },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  link: { ...Typography.labelLarge, color: Colors.primary.main, flexShrink: 1 },
  textAction: { minWidth: 48, minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  monthRow: { paddingVertical: Spacing.sm, flexDirection: "row", flexWrap: "wrap", gap: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.outline },
  income: { ...Typography.financialValue, color: Colors.income },
  expense: { ...Typography.financialValue, color: Colors.expense },
  overlay: { flex: 1, padding: Spacing.lg, justifyContent: "center", backgroundColor: "#000A" },
  sheet: { maxHeight: "85%", borderRadius: Shape.xl, backgroundColor: Colors.surface.container, padding: Spacing.lg, gap: Spacing.sm },
  templates: { flexGrow: 0 },
});
