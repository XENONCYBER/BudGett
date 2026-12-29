import { BudgetCategoryRail, BudgetProgress, type BudgetCardItem } from "@/components/finance/BudgetCategoryRail";
import { SpendingChart } from "@/components/charts/SpendingChart";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ChoiceTiles, CurrencyChoices } from "@/components/ui/ChoiceTiles";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { Categories, chartCategoryColor, expressiveColor, Group, groupedCornersH, Shape, Spacing, Typography, type ExpressiveTone } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { budgetReport } from "@/store/budget-report";
import { useCategoryStore } from "@/store/category-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { parseMoneyInput } from "@/store/ledger-math";
import { removeBudget, saveBudget, usePlanner, type CategoryBudget } from "@/store/planner";
import { useSettingsStore } from "@/store/settings-store";
import { reportEntries } from "@/store/spending-report";
import { useMonthTransactions } from "@/store/use-month-transactions";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const categoryTones: ExpressiveTone[] = ["yellow", "blue", "green", "violet", "red"];

export default function BudgetsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const page = useSettingsPageStyles();
  const uid = useAuthStore(state => state.user?.uid);
  const focused = useIsFocused();
  const fallback = useSettingsStore(state => state.currency);
  const walletList = useAccountStore(state => state.accounts);
  const wallets = useMemo(() => new Map(walletList.map(wallet => [wallet.id, wallet])), [walletList]);
  const custom = useCategoryStore(state => state.customCategories);
  const saved = usePlanner<CategoryBudget>(focused ? uid : undefined, "categoryBudgets");
  const [currencyChoice, setCurrency] = useState<CurrencyCode>();
  const currency = currencyChoice ?? fallback;
  const [now, setNow] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState<number>();
  const [sheet, setSheet] = useState<"limit" | "currency" | "details" | "remove">();
  const [category, selectCategory] = useState("food");
  const [limit, setLimit] = useState("");
  const [managedCategory, setManagedCategory] = useState<string>();
  const { run, busy, error } = useFinanceAction();
  const { transactions, complete, error: historyError } = useMonthTransactions(month);
  useFocusEffect(useCallback(() => { setNow(new Date()); }, []));

  const categories = useMemo(() => [
    ...Object.entries(Categories).map(([id, item]) => ({ id, name: item.label, icon: item.ionIcon, color: undefined })),
    ...custom.map(item => ({ id: item.id, name: item.name, icon: item.icon, color: item.color })),
  ], [custom]);
  const byCategory = useMemo(() => {
    const result = new Map<string, CategoryBudget & { id: string }>();
    for (const item of saved?.entries ?? []) {
      if (walletCurrency(item, fallback) !== currency || !Number.isFinite(item.amount) || item.amount <= 0) continue;
      if (!result.has(item.category) || item.id === currency + "_" + item.category) result.set(item.category, item);
    }
    return result;
  }, [saved?.entries, fallback, currency]);
  const limits = useMemo(() => [...byCategory.values()], [byCategory]);
  const report = useMemo(() => {
    const entries = reportEntries(transactions ?? [], { flow: "outgoing", wallets, currency, fallback, owner: uid });
    return budgetReport(limits, entries, month, now);
  }, [transactions, wallets, currency, fallback, uid, limits, month, now]);
  const limitsKnown = !!saved && !saved.fromCache && !saved.error;
  const spendingKnown = complete && !historyError;
  const ready = limitsKnown && spendingKnown;
  const current = byCategory.get(category);
  const paceValues = useMemo(() => report.pace.map(item => item.amount), [report.pace]);
  const paceLabels = useMemo(() => report.pace.map(item => String(item.day)), [report.pace]);
  const point = report.pace.find(item => item.day === day) ?? report.pace.at(-1);
  const format = (value: number) => formatMoney(value, currency);
  const moveMonth = (offset: number) => {
    setDay(undefined);
    setMonth(previous => new Date(previous.getFullYear(), previous.getMonth() + offset, 1));
  };
  const chooseLimit = (id: string) => {
    selectCategory(id);
    setLimit(byCategory.get(id)?.amount.toString() ?? "");
  };
  const openLimit = (id?: string) => {
    const unused = categories.find(item => !byCategory.has(item.id));
    chooseLimit(id ?? unused?.id ?? category);
    setSheet("limit");
  };
  const close = () => { if (!busy) setSheet(undefined); };
  const hero = expressiveColor(colors, report.remaining < 0 && ready ? "red" : "green");
  const remainingTint = expressiveColor(colors, ready && report.remaining < 0 ? "red" : "green");
  const accent = { background: colors.primary.container, ink: colors.primary.onContainer };
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const cards: BudgetCardItem[] = report.categories.map((item, index) => {
    const entry = categories.find(option => option.id === item.category);
    return {
      ...item,
      name: entry?.name ?? "Custom category",
      icon: entry?.icon ?? Categories.other.ionIcon,
      tint: chartCategoryColor(colors, item.category, entry?.color),
      tone: categoryTones[index % categoryTones.length],
    };
  });
  const managed = cards.find(item => item.category === managedCategory);
  const manage = (item: BudgetCardItem) => {
    setManagedCategory(item.category);
    setSheet("details");
  };
  const openSpending = (item: BudgetCardItem) => router.push({
    pathname: "/(tabs)/category/[key]",
    params: { key: item.category, flow: "outgoing", currency,
      from: new Date(month.getFullYear(), month.getMonth(), 1).toISOString(),
      to: new Date(month.getFullYear(), month.getMonth() + 1, 1, 0, 0, 0, -1).toISOString(), owned: "1" },
  });
  const saveLimit = () => {
    if (!uid) return;
    void run(async () => {
      const amount = parseMoneyInput(limit);
      if (!amount) throw new Error("Enter a positive monthly limit.");
      await saveBudget(uid, { category, amount, currency }, current?.id);
      setSheet(undefined);
    });
  };
  const removeLimit = () => {
    if (!managed || !uid) return;
    void run(async () => {
      await removeBudget(uid, managed.category, currency);
      setManagedCategory(undefined);
      setSheet(undefined);
    });
  };
  const used = managed && spendingKnown ? Math.round(managed.spent / managed.amount * 100) : undefined;

  return <SettingsPage title="Budgets" tabScreen headerAction={
    <HeaderAction label="Set category limit" icon="plus" filled onPress={() => openLimit()} disabled={!uid || busy} />
  }>
    <View style={styles.period}>
      <HeaderAction label="Previous month" icon="chevron-left" onPress={() => moveMonth(-1)} />
      <Text accessibilityRole="header" style={styles.month}>{monthLabel}</Text>
      <HeaderAction label="Next month" icon="chevron-right" onPress={() => moveMonth(1)} />
      <Pressable accessibilityRole="button" accessibilityLabel={"Budget currency, " + currency} onPress={() => setSheet("currency")}
        style={({ pressed }) => [styles.currency, pressed && styles.pressed]}>
        <Text style={styles.currencyText}>{currency}</Text>
        <MaterialCommunityIcons name="chevron-down" size={16} color={colors.primary.onContainer} />
      </Pressable>
    </View>

    <View style={styles.overview}>
      <View style={[styles.remaining, { backgroundColor: hero.background }]}>
        <View style={styles.line}>
          <MaterialCommunityIcons name="wallet-outline" size={23} color={hero.ink} />
          <Text style={[styles.label, { color: hero.ink }]}>Total budget</Text>
        </View>
        <Text style={[Typography.financialTotal, { color: hero.ink }]}>
          {limitsKnown ? format(report.planned) : "—"}
        </Text>
        <View style={styles.line}>
          <MaterialCommunityIcons name="calendar-today-outline" size={19} color={hero.ink} />
          <Text style={[styles.daily, { color: hero.ink }]}>{ready && limits.length && report.daily !== undefined
            ? `${format(report.daily)} per day · ${report.daysRemaining} ${report.daysRemaining === 1 ? "day" : "days"} left`
            : ready && limits.length ? "Month ended" : "Set limits to see your daily allowance"}</Text>
        </View>
      </View>
      <View style={styles.metrics}>
        <Metric title="Spent" value={spendingKnown ? format(report.spent) : "—"} tone={accent} position="first" icon="arrow-top-right" />
        <Metric title={ready && report.remaining < 0 ? "Over budget" : "Remaining"} position="last"
          value={ready && limits.length ? format(Math.abs(report.remaining)) : "—"} tone={remainingTint} icon="wallet-outline" />
      </View>
    </View>

    {(saved?.error || historyError || (!sheet && error)) && <Text accessibilityRole="alert" style={page.error}>
      {saved?.error || (!sheet && error) || "Monthly spending could not be loaded."}
    </Text>}
    {!ready && !saved?.error && !historyError && <Text accessibilityLiveRegion="polite" style={page.detail}>
      Syncing limits and recorded spending…
    </Text>}

    {spendingKnown && !!point && report.spent > 0 && <View style={styles.chart}>
      <View style={styles.line}>
        <Text accessibilityLabel={`Spending pace: ${format(point.amount)}`} style={styles.chartValue}>{format(point.amount)}</Text>
        <Text style={styles.periodTag}>{new Date(month.getFullYear(), month.getMonth(), point.day).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</Text>
      </View>
      <SpendingChart mode="line" color={colors.primary.main} height={150} target={limitsKnown ? report.planned : undefined}
        data={paceValues} labels={paceLabels}
        selectedIndex={point.day - 1} onSelect={index => setDay(index + 1)} />
    </View>}

    <Text accessibilityRole="header" style={styles.heading}>Category budgets</Text>
    {!limits.length && limitsKnown && <View style={styles.chart}>
      <Text style={styles.label}>Start with one category</Text>
      <Text style={page.detail}>Set a monthly limit for groceries, transport, or another category you track.</Text>
      <GradientButton title="Add a category budget" variant="secondary" onPress={() => openLimit()} disabled={busy} />
    </View>}
    {!!cards.length && <BudgetCategoryRail items={cards} currency={currency} ready={spendingKnown}
      onOpen={openSpending} onManage={manage} />}
    {spendingKnown && report.unbudgeted > 0 && <View style={styles.misc}>
      <Text accessibilityRole="header" style={styles.heading}>Miscellaneous</Text>
      <FinanceRow title="Unbudgeted spending" icon="dots-grid" tone="blue" value={format(report.unbudgeted)} />
    </View>}

    <OptionSheet visible={!!sheet}
      title={sheet === "currency" ? "Budget currency" : sheet === "limit" ? "Monthly category limit"
        : sheet === "remove" ? "Delete category budget?" : "Category budget details"}
      onClose={close}
      footer={sheet === "limit" ? <GradientButton title="Save limit" loading={busy} disabled={!uid || !category} onPress={saveLimit} />
        : sheet === "details" && managed ? <View style={styles.editorActions}>
          <GradientButton title="Edit limit" variant="secondary" onPress={() => openLimit(managed.category)}
            icon={<MaterialCommunityIcons name="pencil-outline" size={19} color={colors.text.primary} />} />
          <GradientButton title="Delete budget" variant="errorTonal" onPress={() => setSheet("remove")}
            icon={<MaterialCommunityIcons name="trash-can-outline" size={19} color={colors.expense} />} />
        </View> : sheet === "remove" ? <View style={styles.editorActions}>
          <GradientButton title="Cancel" variant="secondary" disabled={busy} onPress={() => setSheet("details")} />
          <GradientButton title="Delete budget" variant="error" loading={busy} onPress={removeLimit} />
        </View> : undefined}>
      {sheet === "currency" && <CurrencyChoices value={currency} onChange={code => { setCurrency(code); setDay(undefined); close(); }} />}
      {sheet === "limit" && <>
        <Input label={`Monthly limit (${currency})`} value={limit} onChangeText={setLimit} keyboardType="decimal-pad" editable={!busy} />
        <Text style={page.detail}>This limit repeats every month.</Text>
        <ChoiceTiles value={category} onChange={id => { if (!busy) chooseLimit(id); }} items={categories.map(item => ({
          value: item.id, label: item.name, art: <CategoryIcon name={item.icon}
            color={chartCategoryColor(colors, item.id, item.color)} size={20} contained />,
        }))} />
      </>}
      {sheet === "details" && managed && <>
        <View style={styles.detailCard}>
          <View style={styles.detailHeader}>
            <CategoryIcon name={managed.icon} color={managed.tint} size={24} contained containerSize={48} />
            <View style={styles.detailTitle}>
              <Text accessibilityRole="header" style={styles.heading}>{managed.name}</Text>
              <Text style={page.detail}>{monthLabel} · {currency}</Text>
            </View>
          </View>
          <Text style={styles.chartValue}>{spendingKnown ? format(managed.spent) : "—"}</Text>
          <Text style={page.detail}>Spent in {monthLabel}</Text>
          <BudgetProgress label={managed.name} used={used}
            color={spendingKnown && managed.remaining < 0 ? colors.expense : expressiveColor(colors, managed.tone).ink} />
        </View>
        <FinanceRow title="Monthly limit" value={format(managed.amount)} icon="target" tone="violet" />
        <FinanceRow title={spendingKnown && managed.remaining < 0 ? "Amount over" : "Remaining"}
          value={spendingKnown ? format(Math.abs(managed.remaining)) : "—"}
          icon={spendingKnown && managed.remaining < 0 ? "alert-circle-outline" : "wallet-outline"}
          tone={spendingKnown && managed.remaining < 0 ? "red" : "green"} />
      </>}
      {sheet === "remove" && <FinanceRow title={managed?.name ?? "Monthly limit"} icon="trash-can-outline"
        detail="This removes the repeating limit. Your transactions stay in Activity." />}
      {!!error && (sheet === "limit" || sheet === "remove") && <Text accessibilityRole="alert" style={page.error}>{error}</Text>}
    </OptionSheet>
  </SettingsPage>;
}

function Metric({ title, value, tone, position, icon }: {
  title: string; value: string; tone: { background: string; ink: string }; position: "first" | "last";
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}) {
  const styles = useStyles();
  return <View style={[styles.metric, groupedCornersH(position, Shape.xl), { backgroundColor: tone.background }]}>
    <MaterialCommunityIcons name={icon} size={22} color={tone.ink} />
    <Text style={[Typography.labelLarge, { color: tone.ink }]}>{title}</Text>
    <Text style={[Typography.amountMedium, { color: tone.ink }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  period: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: Spacing.xs },
  month: { ...Typography.titleLarge, color: colors.text.primary, flex: 1, minWidth: 104, textAlign: "center" },
  currency: { flexDirection: "row", alignItems: "center", minHeight: 48, gap: 2, paddingHorizontal: Spacing.sm,
    borderRadius: Shape.full, backgroundColor: colors.primary.container },
  currencyText: { ...Typography.labelLarge, color: colors.primary.onContainer },
  overview: { gap: Group.gap },
  remaining: { borderRadius: Shape.xxl, padding: Spacing.xl, gap: Spacing.sm },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: Spacing.sm },
  daily: { ...Typography.labelLarge, flex: 1 },
  label: { ...Typography.titleMedium, color: colors.text.primary, flexShrink: 1 },
  metrics: { flexDirection: "row", gap: Group.gap, marginBottom: Spacing.xs },
  metric: { flex: 1, minWidth: 0, padding: Spacing.md, gap: Spacing.xs },
  chart: { padding: Spacing.lg, gap: Spacing.sm, borderRadius: Shape.xxl, backgroundColor: colors.surface.container },
  heading: { ...Typography.headlineSmall, color: colors.text.primary, flexShrink: 1 },
  periodTag: { ...Typography.titleMedium, color: colors.primary.onContainer, backgroundColor: colors.primary.container,
    borderRadius: Shape.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, overflow: "hidden" },
  misc: { gap: Spacing.sm },
  chartValue: { ...Typography.displaySmall, color: colors.text.primary },
  detailCard: { backgroundColor: colors.surface.containerHigh, borderRadius: Shape.xxl, padding: Spacing.lg, gap: Spacing.sm },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  detailTitle: { flex: 1, minWidth: 0 },
  editorActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: Spacing.sm },
  pressed: { opacity: 0.72 },
}));
