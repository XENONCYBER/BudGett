import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { HomeAgenda, HomeBudgetHero, HomeMonthWidget, type HomeAgendaItem } from "@/components/finance/HomeOverview";
import { statementStatus } from "@/components/finance/AccountStrip";
import { WalletOrderSheet } from "@/components/finance/WalletOrderSheet";
import { Button } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { WalletPreview } from "@/components/ui/WalletCard";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { ProfileShortcut } from "@/components/ui/ProfileShortcut";
import { expressiveColor, groupedCornersH, groupPositionFor, Shape, Spacing, Typography, type ExpressiveTone } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { remainingStatement, unpaidStatements } from "@/store/account-overview";
import { useAuthStore } from "@/store/auth-store";
import { entryCurrency, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import { usePlanner, type CategoryBudget, type Recurrence } from "@/store/planner";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { useQuickTransactionStore, type QuickTransaction } from "@/store/quick-transaction-store";
import { budgetReport, monthCashFlow, selectBudgetLimits } from "@/store/budget-report";
import { reportEntries } from "@/store/spending-report";
import { useSettingsStore } from "@/store/settings-store";
import { useMonthTransactions } from "@/store/use-month-transactions";
import MaterialCommunityIcons from "@/components/ui/MaterialCommunityIcons";
import { router, useIsFocused } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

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
  const walletWidth = Math.max(220, Math.min(396, width * 0.70));
  const focused = useIsFocused();
  const uid = useAuthStore(state => state.user?.uid);
  const accounts = useAccountStore(state => state.accounts);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const templates = useQuickTransactionStore(state => state.quickTransactions);
  const [chartCurrency, setChartCurrency] = useState<CurrencyCode>();
  const [showQuick, setShowQuick] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const walletOrder = useSettingsStore(state => uid ? state.walletOrder[uid] : undefined);
  const setWalletOrder = useSettingsStore(state => state.setWalletOrder);
  const orderedWallets = useMemo(() => {
    const rank = new Map(walletOrder?.map((id, index) => [id, index]));
    return [...accounts].sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size));
  }, [accounts, walletOrder]);
  const today = dayKey(new Date());
  const month = useMemo(() => dateForDay(today), [today]);
  const { transactions: monthItems, error: monthError, complete: monthComplete } = useMonthTransactions(month);
  const budgets = usePlanner<CategoryBudget>(focused ? uid : undefined, "categoryBudgets");
  const recurrences = usePlanner<Recurrence>(focused ? uid : undefined, "recurrences");
  const statements = useFinanceRecords<CardStatement>(focused ? uid : undefined, "cardStatements");
  const ready = !!uid && !!snapshot && snapshot.uid === uid;
  const walletMap = useMemo(() => new Map((ready ? accounts : []).map(wallet => [wallet.id, wallet])), [accounts, ready]);
  const groups = useMemo(() => {
    const result = new Map<CurrencyCode, NonNullable<typeof monthItems>>();
    for (const entry of monthItems ?? []) {
      const code = entryCurrency(entry, walletMap, currency);
      const entries = result.get(code) ?? [];
      entries.push(entry);
      result.set(code, entries);
    }
    return result;
  }, [monthItems, walletMap, currency]);
  const monthCurrencies = useMemo(() => [currency, ...[...groups.keys()].filter(code => code !== currency).sort()], [currency, groups]);
  const selectedCurrency = chartCurrency && monthCurrencies.includes(chartCurrency) ? chartCurrency : currency;
  const monthFlow = useMemo(() => monthCashFlow(groups.get(selectedCurrency) ?? [], month), [groups, selectedCurrency, month]);
  const budget = useMemo(() => budgetReport(
    Array.from(selectBudgetLimits(budgets?.entries ?? [], currency, item => walletCurrency(item, currency)).values()),
    reportEntries(monthItems ?? [], { flow: "outgoing", wallets: walletMap, currency, fallback: currency, owner: uid }),
    month, month,
  ), [budgets?.entries, walletMap, currency, uid, month, monthItems]);
  const monthKnown = monthComplete && !monthError && ready && !snapshot.failed;
  const budgetKnown = monthKnown && !!budgets && !budgets.fromCache && !budgets.error;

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
      tone: (item.type === "income" ? "income" : /\b(sip|investment)\b/i.test(item.title) ? "investment" : "bill") as HomeAgendaItem["tone"],
      walletId: item.walletId,
    })),
    ...dueStatements.map(item => ({
      id: "statement-" + item.id, title: "Card payment", wallet: walletMap.get(item.walletId)?.name,
      date: item.dueOn, amount: remainingStatement(item), currency: item.currency,
      kind: "statement" as const, status: statementStatus(item, today), tone: "card" as const, overdue: item.dueOn < today,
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

  return (
    <View style={styles.screen}>
      <ChromeContent chrome={chrome}>
        <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
          contentContainerStyle={[styles.content, { paddingTop: chrome.topPadding, paddingBottom: chrome.bottomPadding }]}>
          <HomeBudgetHero currency={currency} planned={budget.planned} spent={budget.spent} remaining={budget.remaining}
            known={budgetKnown} error={!!budgets?.error || monthError || !!snapshot?.failed}
            onPress={() => router.navigate("/(tabs)/budgets")} />

          <View style={styles.section}>
            <SectionHeading title="My Wallets"
              action={<Button title="View all" size="sm" variant="tonal" style={styles.viewAll}
                trailingIcon={color => <MaterialCommunityIcons name="chevron-right" size={19} color={color} />}
                onPress={() => router.navigate("/(tabs)/accounts")} />} />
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
                  <MaterialCommunityIcons name="swap-vertical" size={23} color={Colors.secondary.onContainer} />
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

        <HomeMonthWidget month={month} currency={selectedCurrency} currencies={monthCurrencies}
          flow={monthFlow} known={monthKnown} error={monthError || !!snapshot?.failed} onCurrencyChange={setChartCurrency} />
        <HomeAgenda items={upcoming} currency={currency} status={upcomingStatus} onPlanner={() => router.push("/settings/planner")} onItem={item => {
          const entry = upcoming.find(candidate => candidate.id === item.id);
          if (entry?.kind === "statement") openStatements(entry.walletId, entry.statementId);
          else router.push("/settings/planner");
        }} />

      </ScrollView>
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <Image source={require("@/assets/android/play_store_512.png")} style={styles.logo} accessible={false} />
            <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.pageTitle}>Budgett</Text>
          </View>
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
  brand: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  logo: { width: 34, height: 34, borderRadius: 12 },
  pageTitle: { fontFamily: "sans-serif", fontWeight: "700", fontSize: 26, lineHeight: 34, includeFontPadding: false,
    color: Colors.text.primary, letterSpacing: -0.85, flexShrink: 1 },
  viewAll: { paddingHorizontal: Spacing.md, paddingEnd: Spacing.sm },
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
  walletGap: { width: Spacing.md },
  walletFooter: { marginLeft: Spacing.md },
  walletTools: { width: 116, minHeight: 180, gap: Spacing.sm },
  walletTool: { flexGrow: 1, minHeight: 72, borderRadius: Shape.xl, backgroundColor: Colors.surface.containerHigh,
    gap: Spacing.xs, padding: Spacing.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  walletToolIcon: { width: 32, height: 32, borderRadius: Shape.full, backgroundColor: Colors.primary.container,
    alignItems: "center", justifyContent: "center" },
  walletToolLabel: { ...Typography.labelMedium, textAlign: "center", color: Colors.text.primary },
  reorderWallet: { backgroundColor: Colors.secondary.container },
  reorderLabel: { color: Colors.secondary.onContainer },
  pressed: { opacity: 0.75 },
}));
