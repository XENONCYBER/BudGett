import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { BalanceHero } from "@/components/finance/BalanceHero";
import { statementStatus } from "@/components/finance/AccountStrip";
import { WalletOrderSheet } from "@/components/finance/WalletOrderSheet";
import { Button } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { WalletPreview } from "@/components/ui/WalletCard";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { ProfileShortcut } from "@/components/ui/ProfileShortcut";
import { expressiveColor, Group, groupedCorners, groupedCornersH, groupPositionFor, Shape, Spacing, Typography, type ExpressiveTone } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { remainingStatement, summarizeBalances, unpaidStatements } from "@/store/account-overview";
import { useAuthStore } from "@/store/auth-store";
import { entryCurrency, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import { usePlanner, type Recurrence } from "@/store/planner";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useQuickTransactionStore, type QuickTransaction } from "@/store/quick-transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import { useMonthTransactions } from "@/store/use-month-transactions";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useIsFocused } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.sectionHeading}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {action}
  </View>;
}

function HomeShortcut({ label, icon, tone, position, onPress }: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  tone: ExpressiveTone;
  position: ReturnType<typeof groupPositionFor>;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const tint = expressiveColor(colors, tone);
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    onPress={onPress} style={({ pressed }) => [styles.shortcut, groupedCornersH(position, Shape.xxl), { backgroundColor: tint.background }, pressed && styles.pressed]}>
    <MaterialCommunityIcons name={icon} color={tint.ink} size={23} />
    <Text style={[styles.shortcutLabel, { color: tint.ink }]}>{label}</Text>
  </Pressable>;
}

export default function DashboardScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const { width } = useWindowDimensions();
  const walletWidth = Math.max(220, Math.min(396, width * 0.85));
  const focused = useIsFocused();
  const uid = useAuthStore(state => state.user?.uid);
  const accounts = useAccountStore(state => state.accounts);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const templates = useQuickTransactionStore(state => state.quickTransactions);
  const [showQuick, setShowQuick] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const walletOrder = useSettingsStore(state => uid ? state.walletOrder[uid] : undefined);
  const setWalletOrder = useSettingsStore(state => state.setWalletOrder);
  const orderedWallets = useMemo(() => {
    const rank = new Map(walletOrder?.map((id, index) => [id, index]));
    return [...accounts].sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size));
  }, [accounts, walletOrder]);
  const month = new Date();
  const { transactions: monthItems, error: monthError, complete: monthComplete } = useMonthTransactions(month);
  const recurrences = usePlanner<Recurrence>(focused ? uid : undefined, "recurrences");
  const statements = useFinanceRecords<CardStatement>(focused ? uid : undefined, "cardStatements");
  const ready = !!uid && !!snapshot && snapshot.uid === uid;
  const walletMap = useMemo(() => new Map((ready ? accounts : []).map(wallet => [wallet.id, wallet])), [accounts, ready]);
  const totalCash = useMemo(() => summarizeBalances(ready
    ? accounts.filter(item => item.type !== "credit" && item.type !== "broker") : [], [], currency), [ready, accounts, currency]);
  const completeCash = ready && !snapshot.fromCache && !snapshot.failed;
  const cashLines = [...totalCash]
    .sort(([a], [b]) => Number(b === currency) - Number(a === currency) || a.localeCompare(b))
    .map(([code, total]) => ({ code, amount: total.cash || (completeCash && !total.incomplete) ? formatMoney(total.cash, code) : "—" }));
  const balanceLines = cashLines.length || !completeCash ? cashLines : [{ code: currency, amount: formatMoney(0, currency) }];
  const cashStatus = ready && snapshot.failed ? "Could not refresh recorded balances."
    : [...totalCash.values()].some(total => total.incomplete) ? "Some recorded balances could not be included."
    : !completeCash ? (cashLines.length ? "Showing saved balances while syncing." : "Waiting to sync balances…") : undefined;

  const totals = useMemo(() => {
    const resultByCurrency = new Map<CurrencyCode, { income: number; expense: number }>();
    for (const entry of monthItems ?? []) {
      const code = entryCurrency(entry, walletMap, currency);
      const result = resultByCurrency.get(code) ?? { income: 0, expense: 0 };
      result[entry.amount < 0 || entry.type === "expense" ? "expense" : "income"] += Math.abs(entry.amount);
      resultByCurrency.set(code, result);
    }
    return resultByCurrency;
  }, [monthItems, walletMap, currency]);

  const today = dayKey(month);
  const dueStatements = useMemo(() => unpaidStatements(statements?.items ?? []), [statements?.items]);
  const openStatements = (wallet?: string, statement?: string) =>
    router.push({ pathname: "/settings/accounts/overview", params: {
      panel: "cards", ...(wallet && { wallet }), ...(statement && { statement }),
    } });
  const upcoming = useMemo(() => [
    ...(recurrences?.entries ?? []).map(item => ({
      id: "recurrence-" + item.id, title: item.title, wallet: walletMap.get(item.walletId)?.name,
      date: item.nextDue, amount: item.amount, currency: walletCurrency(item, walletCurrency(walletMap.get(item.walletId), currency)),
      kind: "recurrence" as const,
      status: item.type === "income" ? (item.nextDue === today ? "Expected today" : `Expected ${formatDay(item.nextDue)}`)
        : item.nextDue < today ? `Overdue · ${formatDay(item.nextDue)}`
        : item.nextDue === today ? "Due today" : `Due ${formatDay(item.nextDue)}`,
      overdue: item.nextDue < today && item.type === "expense",
      direction: item.type === "income" ? "Into" : "From",
      walletId: item.walletId,
    })),
    ...dueStatements.map(item => ({
      id: "statement-" + item.id, title: "Card payment", wallet: walletMap.get(item.walletId)?.name,
      date: item.dueOn, amount: remainingStatement(item), currency: item.currency,
      kind: "statement" as const, status: statementStatus(item, today), direction: "", overdue: item.dueOn < today,
      walletId: item.walletId, statementId: item.id,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).slice(0, 3),
  [recurrences?.entries, dueStatements, walletMap, currency, today]);
  const upcomingStatus = recurrences?.error || statements?.error ? "Some upcoming items could not be loaded."
    : !recurrences || !statements || recurrences.fromCache || statements.fromCache
      ? (upcoming.length ? "Showing available due dates while syncing." : "Checking bills and card payments…")
      : undefined;

  const quickWallet = (template: QuickTransaction) => {
    if (!ready) return undefined;
    if (template.accountId) return walletMap.get(template.accountId);
    return accounts.find(wallet => wallet.id === defaultAccountId && wallet.type !== "broker")
      ?? accounts.find(wallet => wallet.isDefault && wallet.type !== "broker") ?? accounts.find(wallet => wallet.type !== "broker");
  };
  const shortcuts = [
    { label: "Quick add", icon: "lightning-bolt", tone: "yellow", action: () => setShowQuick(true) },
    { label: "Settle up", icon: "cash-check", tone: "violet", action: () => router.push("/settle") },
    { label: "Stats", icon: "chart-donut", tone: "blue", action: () => router.navigate("/(tabs)/stats") },
  ] as const;
  const rose = expressiveColor(Colors, "red");
  const mint = expressiveColor(Colors, "green");
  const blue = expressiveColor(Colors, "blue");
  const monthTotals = totals.size ? [...totals.entries()] : [[currency, { income: 0, expense: 0 }]] as const;

  return (
    <View style={styles.screen}>
      <ChromeContent chrome={chrome}>
        <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
          contentContainerStyle={[styles.content, { paddingTop: chrome.topPadding, paddingBottom: chrome.bottomPadding }]}>
          <BalanceHero title="Cash in wallets" balances={balanceLines} status={cashStatus} wallet
            action={<Pressable accessibilityRole="button" accessibilityLabel="Open accounts"
              style={({ pressed }) => [styles.heroAction, pressed && styles.pressed]} onPress={() => router.navigate("/(tabs)/accounts")}>
              <Text style={styles.heroActionText}>Accounts</Text>
              <MaterialCommunityIcons name="arrow-top-right" size={17} color={Colors.hero.background} />
            </Pressable>} />

          <View style={styles.section}>
            <SectionHeading title="My Wallets"
              action={<Button title="View all" size="sm" variant="tonal" onPress={() => router.navigate("/(tabs)/accounts")} />} />
            <FlatList horizontal data={ready ? orderedWallets : []} keyExtractor={account => account.id}
              showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={walletWidth + Spacing.md}
              initialNumToRender={3} maxToRenderPerBatch={3} windowSize={5}
              ItemSeparatorComponent={<View style={styles.walletGap} />}
              getItemLayout={(_, index) => ({ length: walletWidth, offset: index * (walletWidth + Spacing.md), index })}
              renderItem={({ item: account }) => <WalletPreview account={account} currency={currency} width={walletWidth}
                onPress={() => router.push({ pathname: "/settings/accounts/[id]", params: { id: account.id } })} />}
              ListFooterComponent={<View style={[styles.walletTools, ready && accounts.length > 0 && styles.walletFooter]}>
                <Pressable accessibilityRole="button" accessibilityLabel="Add wallet"
                  onPress={() => router.push({ pathname: "/settings/accounts/[id]", params: { id: "new" } })}
                  style={({ pressed }) => [styles.walletTool, pressed && styles.pressed]}>
                  <View style={styles.walletToolIcon}>
                    <MaterialCommunityIcons name="plus" size={23} color={Colors.primary.onContainer} />
                  </View>
                  <Text style={styles.walletToolLabel}>Add wallet</Text>
                </Pressable>
                {ready && accounts.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Reorder wallets"
                  onPress={() => setReorderOpen(true)}
                  style={({ pressed }) => [styles.walletTool, styles.reorderWallet, pressed && styles.pressed]}>
                  <MaterialCommunityIcons name="swap-vertical" size={23} color={Colors.tertiary.onContainer} />
                  <Text style={[styles.walletToolLabel, styles.reorderLabel]}>Reorder</Text>
                </Pressable>}
              </View>} />
        </View>

        <View style={styles.connectedActions}>
          {shortcuts.map(({ label, icon, tone, action }, index) => {
            const tint = expressiveColor(Colors, tone);
            return <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={action}
              style={({ pressed }) => [styles.connectedAction, groupedCornersH(groupPositionFor(index, shortcuts.length), Shape.xxl),
                { backgroundColor: tint.background }, pressed && styles.pressed]}>
              <MaterialCommunityIcons name={icon} size={25} color={tint.ink} />
              <Text style={[styles.shortcutLabel, { color: tint.ink }]}>{label}</Text>
            </Pressable>;
          })}
        </View>
        <View style={styles.shortcuts}>
          <HomeShortcut label="Transfer" icon="swap-horizontal" tone="blue" position="first" onPress={() => router.push("/settings/accounts/transfers")} />
          <HomeShortcut label="Card dues" icon="credit-card-clock-outline" tone="red" position="middle"
            onPress={() => openStatements(dueStatements[0]?.walletId, dueStatements[0]?.id)} />
          <HomeShortcut label="Planner" icon="calendar-month-outline" tone="green" position="last" onPress={() => router.push("/settings/planner")} />
        </View>

        <View style={styles.section}>
          <SectionHeading title="This month" />
          <View style={styles.monthPanel}>
            <View style={[styles.monthHeading, groupedCorners("first", Shape.xxl)]}>
              <MaterialCommunityIcons name="calendar-month-outline" size={24} color={Colors.primary.onContainer} />
              <Text style={styles.monthPeriod}>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Text>
            </View>
            {monthError || (ready && snapshot.failed) ? <Text style={styles.panelMessage}>Could not load the full month.</Text>
              : !monthComplete || !ready ? <Text style={styles.panelMessage}>Loading this month’s totals…</Text>
              : monthTotals.map(([code, total]) => (
                <View key={code} style={styles.monthRow}>
                  {monthTotals.length > 1 && <Text style={styles.code}>{code}</Text>}
                  <View style={styles.monthValues}>
                    <View style={[styles.monthMetric, styles.monthLeft, { backgroundColor: rose.background }]}>
                      <View style={styles.metricTitle}>
                        <MaterialCommunityIcons name="arrow-top-right" size={20} color={rose.ink} />
                        <Text style={[styles.shortcutLabel, { color: rose.ink }]}>Spending</Text>
                      </View>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.metricAmount, { color: rose.ink }]}>{formatMoney(total.expense, code)}</Text>
                    </View>
                    <View style={[styles.monthMetric, styles.monthRight, { backgroundColor: mint.background }]}>
                      <View style={styles.metricTitle}>
                        <MaterialCommunityIcons name="arrow-bottom-left" size={20} color={mint.ink} />
                        <Text style={[styles.shortcutLabel, { color: mint.ink }]}>Income</Text>
                      </View>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.metricAmount, { color: mint.ink }]}>{formatMoney(total.income, code)}</Text>
                    </View>
                  </View>
                </View>
              ))}
          </View>
        </View>
        <View style={styles.section}>
          <SectionHeading title="Coming up" action={upcoming.length > 0
            ? <Button title="See planner" size="sm" variant="tonal" onPress={() => router.push("/settings/planner")} /> : undefined} />
          <View style={styles.upcomingPanel}>
            {upcoming.map((item, index) => <Pressable key={item.id} accessibilityRole="button"
              onPress={() => item.kind === "statement" ? openStatements(item.walletId, item.statementId) : router.push("/settings/planner")}
              style={({ pressed }) => [styles.upcomingRow, groupedCorners(groupPositionFor(index, upcoming.length), Shape.xxl), pressed && styles.pressed]}>
              <View style={[styles.upcomingIcon, { backgroundColor: item.kind === "statement" ? rose.background : blue.background }]} importantForAccessibility="no">
                <MaterialCommunityIcons name={item.kind === "statement" ? "credit-card-outline" : "calendar-clock"}
                  color={item.kind === "statement" ? rose.ink : blue.ink} size={19} />
              </View>
              <View style={styles.upcomingBody}>
                <Text style={styles.upcomingName}>{item.title}</Text>
                <Text style={styles.detail}>{item.wallet ? [item.direction, item.wallet].filter(Boolean).join(" ") : "Account unavailable"}</Text>
                <Text style={[styles.dueDate, item.overdue && styles.overdue]}>{item.status}</Text>
              </View>
              <View style={styles.upcomingValue}>
                <Text style={styles.upcomingAmount}>{formatMoney(item.amount, item.currency)}</Text>
                <Text style={styles.dueDate}>{item.currency}</Text>
              </View>
            </Pressable>)}
            {!upcoming.length && !upcomingStatus && <View style={styles.emptyUpcoming}>
              <View style={[styles.emptyIcon, { backgroundColor: blue.background }]}>
                <MaterialCommunityIcons name="calendar-check-outline" size={26} color={blue.ink} />
              </View>
              <View style={styles.upcomingBody}>
                <Text style={styles.upcomingName}>Nothing due</Text>
                <Text style={styles.detail}>Recurring entries and card payments will appear here.</Text>
              </View>
              <Button title="Open planner" size="sm" variant="tonal" onPress={() => router.push("/settings/planner")} />
            </View>}
            {upcomingStatus && <Text accessibilityLiveRegion="polite" style={styles.panelMessage}>{upcomingStatus}</Text>}
          </View>
        </View>

      </ScrollView>
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.pageTitle}>Budgett</Text>
          <ProfileShortcut />
        </View>
      </ScrollHeader>

      {reorderOpen && ready && <WalletOrderSheet key={uid} wallets={orderedWallets}
        onClose={() => setReorderOpen(false)} onSave={ids => {
          if (uid) setWalletOrder(uid, ids.filter(id => walletMap.has(id)));
          setReorderOpen(false);
        }} />}
      <OptionSheet visible={showQuick} title="Quick add" closeLabel="Close quick add" onClose={() => setShowQuick(false)}
        footer={<Button title="Manage presets" size="sm" variant="tonal" onPress={() => {
          setShowQuick(false);
          router.push("/settings/quick-transactions");
        }} />}>
        {!templates.length && <Text style={styles.detail}>Create presets for transactions you record often.</Text>}
        {templates.map(template => {
          const wallet = quickWallet(template);
          const code = walletCurrency(wallet, currency);
          const expense = template.type === "expense";
          return <FinanceRow key={template.id} title={template.title}
            detail={wallet ? `${expense ? "From" : "Into"} ${wallet.name} · ${code}` : "Account unavailable"}
            value={wallet ? `${expense ? "−" : "+"}${formatMoney(template.amount, code)}` : undefined}
            valueColor={expense ? Colors.expense : Colors.income}
            icon={expense ? "arrow-top-right" : "arrow-bottom-left"}
            onPress={() => {
              setShowQuick(false);
              router.push({ pathname: "/transaction/create", params: { preset: template.id } });
            }} />;
        })}
      </OptionSheet>
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, gap: Spacing.lg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm, gap: Spacing.md },
  pageTitle: { ...Typography.pageTitle, color: Colors.text.primary, letterSpacing: -1, flexShrink: 1 },
  heroAction: { minHeight: 48, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs,
    borderRadius: Shape.full, backgroundColor: Colors.hero.text, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  heroActionText: { ...Typography.labelLarge, color: Colors.hero.background, flexShrink: 1 },
  code: { ...Typography.labelLarge, color: Colors.text.secondary },
  shortcuts: { flexDirection: "row", gap: 4 },
  shortcut: { flex: 1, minWidth: 0, minHeight: 76, padding: Spacing.sm, gap: Spacing.xs,
    alignItems: "center", justifyContent: "center", overflow: "hidden" },
  shortcutLabel: { ...Typography.labelLarge, color: Colors.text.primary, textAlign: "center" },
  connectedActions: { flexDirection: "row", gap: 4 },
  connectedAction: { flex: 1, minHeight: 76, alignItems: "center", justifyContent: "center",
    padding: Spacing.sm, gap: Spacing.xs, overflow: "hidden" },
  section: { gap: Spacing.sm },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: Spacing.sm },
  sectionTitle: { ...Typography.titleLarge, color: Colors.text.primary, flexShrink: 1 },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  upcomingPanel: { gap: Group.gap },
  walletGap: { width: Spacing.md },
  walletFooter: { marginLeft: Spacing.md },
  walletTools: { width: 116, minHeight: 180, gap: Spacing.sm },
  walletTool: { flexGrow: 1, minHeight: 72, borderRadius: Shape.xl, backgroundColor: Colors.surface.containerHigh,
    gap: Spacing.xs, padding: Spacing.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  walletToolIcon: { width: 32, height: 32, borderRadius: Shape.full, backgroundColor: Colors.primary.container,
    alignItems: "center", justifyContent: "center" },
  walletToolLabel: { ...Typography.labelMedium, textAlign: "center", color: Colors.text.primary },
  reorderWallet: { backgroundColor: Colors.tertiary.container },
  reorderLabel: { color: Colors.tertiary.onContainer },
  monthPanel: { gap: Group.gap },
  monthHeading: { backgroundColor: Colors.primary.container, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  panelMessage: { ...Typography.bodyMedium, color: Colors.text.secondary, paddingVertical: Spacing.md },
  upcomingRow: { flexDirection: "row", minHeight: 84, alignItems: "center", paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg,
    gap: Spacing.md, borderRadius: Shape.md, overflow: "hidden", backgroundColor: Colors.surface.containerHigh },
  emptyUpcoming: { borderRadius: Shape.xxl, backgroundColor: Colors.surface.containerHigh, flexDirection: "row", alignItems: "center", flexWrap: "wrap", padding: Spacing.md, gap: Spacing.sm },
  emptyIcon: { width: 48, height: 48, borderRadius: Shape.md, justifyContent: "center", alignItems: "center" },
  upcomingIcon: { width: 44, height: 44, borderRadius: Shape.md, backgroundColor: Colors.primary.container,
    alignItems: "center", justifyContent: "center" },
  upcomingBody: { flex: 1, minWidth: 0, gap: 2 },
  upcomingValue: { flexShrink: 1, maxWidth: "38%", alignItems: "flex-end", gap: 2 },
  upcomingName: { ...Typography.titleMedium, color: Colors.text.primary, flexShrink: 1 },
  upcomingAmount: { ...Typography.financialValue, color: Colors.text.primary, textAlign: "right" },
  dueDate: { ...Typography.labelMedium, color: Colors.text.secondary },
  overdue: { color: Colors.warning, fontWeight: "700" },
  monthPeriod: { ...Typography.titleLarge, color: Colors.primary.onContainer, flexShrink: 1 },
  monthRow: { gap: Group.gap },
  monthValues: { flexDirection: "row", gap: Group.gap },
  monthMetric: { flex: 1, minWidth: 0, padding: Spacing.md, gap: Spacing.sm },
  monthLeft: { borderRadius: Shape.xs, borderBottomLeftRadius: Shape.xxl },
  monthRight: { borderRadius: Shape.xs, borderBottomRightRadius: Shape.xxl },
  metricTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs },
  metricAmount: { ...Typography.amountMedium, fontVariant: ["tabular-nums"] },
  pressed: { opacity: 0.75 },
}));
