import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { PieChart } from "@/components/charts/PieChart";
import { SpendingChart } from "@/components/charts/SpendingChart";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ChoiceTiles, CurrencyChoices } from "@/components/ui/ChoiceTiles";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { Categories, chartCategoryColor, expressiveColor, Group, groupPositionFor, groupedCorners, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { entryCurrency, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { categoryBreakdown, reportEntries, reportRange, reportTrend, type ReportFlow, type ReportPeriod } from "@/store/spending-report";
import { useCompleteHistory } from "@/store/use-complete-history";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect } from "expo-router";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";

const Calendar = lazy(() => import("react-native-calendars").then(({ Calendar }) => ({ default: Calendar })));
const periods = [
  ["month", "This month"], ["week", "Last 7 days"], ["rollingMonth", "Past month"], ["threeMonths", "Last 3 months"],
  ["sixMonths", "Last 6 months"], ["year", "Last 12 months"], ["all", "All history"], ["custom", "Custom dates"],
] as const;

export default function StatisticsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const { width } = useWindowDimensions();
  const fallback = useSettingsStore(state => state.currency);
  const accounts = useAccountStore(state => state.accounts);
  const customCategories = useCategoryStore(state => state.customCategories);
  const wallets = useMemo(() => new Map(accounts.map(item => [item.id, item])), [accounts]);
  const [chosenCurrency, setCurrency] = useState<CurrencyCode>();
  const currency = chosenCurrency ?? fallback;
  const [flow, setFlow] = useState<ReportFlow>("outgoing");
  const [view, setView] = useState<"categories" | "trend" | "history">("categories");
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [today, setToday] = useState(() => dayKey(new Date()));
  const [custom, setCustom] = useState<{ from: string; to: string }>();
  const [dateDraft, setDateDraft] = useState({ from: "", to: "" });
  const [sheet, setSheet] = useState<"period" | "currency">();
  const [categoryKey, setCategoryKey] = useState<string>();
  const [pointKey, setPointKey] = useState<string>();

  useFocusEffect(useCallback(() => { setToday(dayKey(new Date())); }, []));
  const range = useMemo(() => reportRange(period, today, custom), [period, today, custom]);
  const { transactions, complete, error, retry } = useCompleteHistory(range.start, range.end);
  const currencyOptions = useMemo(() => [...new Set([
    fallback, currency, ...accounts.map(account => walletCurrency(account, fallback)),
    ...transactions.map(entry => entryCurrency(entry, wallets, fallback)),
  ])], [fallback, currency, accounts, transactions, wallets]);
  const directions = useMemo(() => ({
    outgoing: reportEntries(transactions, { ...range, flow: "outgoing", currency, fallback, wallets }),
    incoming: reportEntries(transactions, { ...range, flow: "incoming", currency, fallback, wallets }),
  }), [range, currency, fallback, wallets, transactions]);
  const entries = directions[flow];
  const monthlyHistory = useMemo(() => {
    if (view !== "history") return [];
    const months = new Map<string, { date: Date; count: number; outgoing: number; incoming: number }>();
    for (const direction of ["outgoing", "incoming"] as const) {
      for (const entry of directions[direction]) {
        const date = new Date(entry.date.getFullYear(), entry.date.getMonth(), 1, 12);
        const key = dayKey(date);
        const month = months.get(key) ?? { date, count: 0, incoming: 0, outgoing: 0 };
        month.count++;
        month[direction] += Math.abs(entry.amount);
        months.set(key, month);
      }
    }
    return [...months.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [directions, view]);
  const incoming = useMemo(() => directions.incoming.reduce((sum, item) => sum + Math.abs(item.amount), 0), [directions.incoming]);
  const outgoing = useMemo(() => directions.outgoing.reduce((sum, item) => sum + Math.abs(item.amount), 0), [directions.outgoing]);
  const net = incoming - outgoing;
  const entryCount = directions.incoming.length + directions.outgoing.length;
  const breakdown = useMemo(() => categoryBreakdown(entries), [entries]);
  const categories = useMemo(() => breakdown.categories.map(item => {
    const custom = customCategories.find(category => category.id === item.key);
    const builtIn = Categories[item.key as CategoryKey];
    return { ...item, label: custom?.name ?? builtIn?.label ?? "Other", icon: custom?.icon ?? builtIn?.ionIcon ?? Categories.other.ionIcon,
      tint: chartCategoryColor(colors, item.key, custom?.color) };
  }), [breakdown, customCategories, colors]);
  const highlightedCategory = categories.find(item => item.key === categoryKey);
  const ringData = useMemo(() => {
    const displayed = categories.slice(0, 7).map(item => ({ key: item.key, value: item.amount, label: item.label, color: item.tint, icon: item.icon }));
    const remainder = categories.slice(7);
    if (remainder.length) displayed.push({ key: "", value: remainder.reduce((sum, item) => sum + item.amount, 0),
      label: "More categories", color: colors.outlineInteractive, icon: "dots-horizontal" });
    return displayed;
  }, [categories, colors.outlineInteractive]);
  const trend = useMemo(() => view === "trend" ? reportTrend(entries, range, complete) : [], [view, entries, range, complete]);
  const selectedPoint = trend.find(item => item.key === pointKey) ?? trend[trend.length - 1];
  const selectedRingIndex = highlightedCategory
    ? ringData.findIndex(item => item.key === highlightedCategory.key || item.key === "") : -1;
  const fmt = (value: number) => formatMoney(value, currency);
  const tint = flow === "outgoing" ? colors.expense : colors.income;
  const direction = flow === "outgoing" ? "Spending" : "Income";
  const periodLabel = period === "custom" && custom ? formatDay(custom.from) + " – " + formatDay(custom.to)
    : periods.find(([key]) => key === period)?.[1];
  const liveStatus = error ? "Complete history unavailable. Showing records already loaded."
    : !complete ? "Loading complete history…" : undefined;

  const selectFlow = (next: ReportFlow) => {
    setFlow(next);
    setCategoryKey(undefined);
    setPointKey(undefined);
  };
  const openCategory = (key: string) => router.push({ pathname: "/(tabs)/category/[key]", params: {
    key, flow, currency,
    ...(range.start && { from: range.start.toISOString() }),
    ...(range.end && { to: range.end.toISOString() }),
  } });
  const closeSheet = () => setSheet(undefined);
  const openPeriod = () => {
    setDateDraft(custom ?? { from: "", to: "" });
    setSheet("period");
  };
  const updatePeriod = (next: ReportPeriod) => {
    setPeriod(next);
    setCategoryKey(undefined);
    setPointKey(undefined);
    closeSheet();
  };
  const markedDays = useMemo(() => {
    const marks: Record<string, { startingDay?: boolean; endingDay?: boolean; color: string; textColor: string }> = {};
    if (!dateDraft.from) return marks;
    const cursor = dateForDay(dateDraft.from);
    const end = dateForDay(dateDraft.to || dateDraft.from);
    while (cursor <= end) {
      const key = dayKey(cursor);
      marks[key] = { startingDay: key === dateDraft.from, endingDay: key === (dateDraft.to || dateDraft.from),
        color: colors.primary.main, textColor: colors.primary.onMain };
      cursor.setDate(cursor.getDate() + 1);
    }
    return marks;
  }, [colors, dateDraft]);
  const applyDates = () => {
    setCustom(dateDraft);
    setPeriod("custom");
    setCategoryKey(undefined);
    setPointKey(undefined);
    closeSheet();
  };
  const browseChart = (selected: string) => setCategoryKey(previous => previous === selected ? undefined : selected);
  const ringSize = Math.min(248, Math.max(128, width - 120));
  const ringCenter = highlightedCategory ? fmt(highlightedCategory.amount) : fmt(breakdown.total);

  return <View style={styles.screen}>
    <ChromeContent chrome={chrome}>
      <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
        contentContainerStyle={[styles.content, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}>
        <View style={styles.scope}>
          <GradientButton title={periodLabel ?? "Period"} size="sm" variant="secondary"
            accessibilityLabel={"Report period, " + periodLabel} onPress={openPeriod}
            icon={<MaterialCommunityIcons name="calendar-range-outline" size={19} color={colors.text.primary} />} />
          <GradientButton title={currency} size="sm" variant="secondary" accessibilityLabel={"Report currency, " + currency}
            onPress={() => setSheet("currency")} icon={<MaterialCommunityIcons name="chevron-down" size={18} color={colors.text.primary} />} />
        </View>
        <View style={styles.overview}>
          <View style={[styles.hero, groupedCorners("first", Shape.xxl)]}>
            <Text style={styles.overline}>Net total · {currency}</Text>
            <Text style={styles.amount}>{complete || entryCount ? fmt(net) : "—"}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.heroDetail}>
              {liveStatus ?? `${entryCount} ${entryCount === 1 ? "transaction" : "transactions"}`}
            </Text>
            {error && <GradientButton title="Retry history" size="sm" variant="secondary" onPress={retry} />}
          </View>
          <View style={styles.totals}>
            <ReportTotal title="Spending" amount={complete || directions.outgoing.length ? fmt(outgoing) : "—"}
              color={colors.expense} background={colors.errorContainer} icon="arrow-top-right" />
            <ReportTotal title="Income" amount={complete || directions.incoming.length ? fmt(incoming) : "—"}
              color={colors.income} background={colors.successContainer} icon="arrow-bottom-left" right />
          </View>
        </View>

        <ConnectedSegments items={[{ value: "categories", label: "Categories", icon: "chart-donut" },
          { value: "trend", label: "Trend", icon: "chart-line" }, { value: "history", label: "History", icon: "calendar-month-outline" }]}
          value={view} onChange={setView} fill />
        {view !== "history" && <ConnectedSegments items={[
          { value: "outgoing", label: "Spending", icon: "arrow-top-right", tones: { ink: colors.expense, background: colors.errorContainer } },
          { value: "incoming", label: "Income", icon: "arrow-bottom-left", tones: { ink: colors.income, background: colors.successContainer } },
        ]} value={flow} onChange={selectFlow} fill />}
        <Animated.View key={view} style={styles.analysis} entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}>
          {view === "history" ? <>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Monthly history</Text>
            <View style={styles.rows}>
              {monthlyHistory.map(([key, month], index) => <View key={key}
                style={[styles.monthCard, groupedCorners(groupPositionFor(index, monthlyHistory.length))]}>
                <View style={styles.monthHeader}>
                  <Text style={styles.rowName}>{month.date.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Text>
                  <Text style={styles.detail}>{month.count} {month.count === 1 ? "entry" : "entries"}</Text>
                </View>
                <View style={styles.monthHeader}>
                  <Text accessibilityLabel={"Spending " + fmt(month.outgoing)} style={[styles.rowAmount, { color: colors.expense }]}>↗ {fmt(month.outgoing)}</Text>
                  <Text accessibilityLabel={"Income " + fmt(month.incoming)} style={[styles.rowAmount, { color: colors.income }]}>↙ {fmt(month.incoming)}</Text>
                  <Text accessibilityLabel={"Net " + fmt(month.incoming - month.outgoing)} style={styles.rowAmount}>{fmt(month.incoming - month.outgoing)}</Text>
                </View>
              </View>)}
              {!monthlyHistory.length && <View style={styles.panel}><Text style={styles.detail}>
                {complete ? "No monthly activity in this period." : "Waiting for transaction history…"}
              </Text></View>}
            </View>
          </> : !entries.length ? <View style={styles.panel}>
            <Text style={styles.detail}>{complete ? "No matching transactions for this period and currency." :
              error ? "No matching activity is available yet." : "Checking activity…"}</Text>
          </View> : view === "categories" ? <>
            <View style={[styles.panel, styles.ringPanel]}>
              <PieChart size={ringSize} innerRadius={0.71} data={ringData} showLabels={false} showCenter={false}
                selectedIndex={selectedRingIndex < 0 ? undefined : selectedRingIndex}
                onSelect={index => {
                  const item = ringData[index];
                  if (item?.key) browseChart(item.key);
                  else setCategoryKey(undefined);
                }} />
              <View pointerEvents="none" style={[styles.ringCenter, { width: ringSize * 0.62, height: ringSize }]}>
                <Text style={[styles.selectedAmount, { color: tint }]}>{ringCenter}</Text>
                <Text style={styles.ringLabel}>{highlightedCategory?.label ?? direction}</Text>
              </View>
            </View>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Category breakdown</Text>
            <View style={styles.rows}>
              {categories.map((item, index) => <View key={item.key} style={[styles.categoryRow,
                groupedCorners(groupPositionFor(index, categories.length)), categoryKey === item.key && styles.chosenRow]}>
                <View style={styles.categoryLine}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: categoryKey === item.key }}
                    onPress={() => browseChart(item.key)} style={({ pressed }) => [styles.categorySelect, pressed && styles.pressed]}>
                    <CategoryIcon name={item.icon} color={item.tint} contained containerSize={42} size={22} />
                    <View style={styles.categoryMeta}>
                      <Text style={styles.rowName}>{item.label}</Text>
                      {complete && <Text style={styles.detail}>{(item.share * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}% of {direction.toLowerCase()}</Text>}
                    </View>
                    <Text style={styles.rowAmount}>{fmt(item.amount)}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={"View " + item.label + " transactions"}
                    onPress={() => openCategory(item.key)} style={({ pressed }) => [styles.openCategory, pressed && styles.pressed]}>
                    <MaterialCommunityIcons name="chevron-right" size={22} color={colors.text.primary} />
                  </Pressable>
                </View>
                <View style={styles.progress}><View style={[styles.progressFill, { width: `${item.share * 100}%`, backgroundColor: item.tint }]} /></View>
              </View>)}
            </View>
          </> : <>
            <View style={styles.trendPanel}>
              {selectedPoint && <View style={styles.trendHeadline}>
                <View style={styles.trendAmountBlock}>
                  <Text style={styles.detail}>{direction} · {currency}</Text>
                  <Text style={[styles.trendAmount, { color: tint }]}>{fmt(selectedPoint.amount)}</Text>
                </View>
                <Text style={styles.trendPeriod}>{selectedPoint.label}</Text>
              </View>}
              <SpendingChart data={trend.map(item => item.amount)} labels={trend.map(item => item.label)}
                height={184} color={tint} selectedIndex={selectedPoint ? trend.indexOf(selectedPoint) : undefined}
                onSelect={index => setPointKey(trend[index]?.key)} />
            </View>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Trend breakdown</Text>
            <View style={styles.rows}>
              {trend.slice().reverse().map((item, index) => <Pressable key={item.key} accessibilityRole="button"
                accessibilityState={{ selected: selectedPoint?.key === item.key }} onPress={() => setPointKey(item.key)}
                style={({ pressed }) => [styles.trendRow, groupedCorners(groupPositionFor(index, trend.length)),
                  selectedPoint?.key === item.key && styles.chosenRow, pressed && styles.pressed]}>
                <View style={[styles.trendItemIcon, { backgroundColor: expressiveColor(colors, flow === "outgoing" ? "red" : "green").background }]}>
                  <MaterialCommunityIcons name={flow === "outgoing" ? "arrow-top-right" : "arrow-bottom-left"} size={20} color={tint} />
                </View>
                <Text style={[styles.rowName, styles.periodName]}>{item.label}</Text>
                <Text style={styles.rowAmount}>{fmt(item.amount)} {currency}</Text>
              </Pressable>)}
            </View>
          </>}
        </Animated.View>
      </ScrollView>
    </ChromeContent>
    <ScrollHeader chrome={chrome}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Stats</Text>
      </View>
    </ScrollHeader>

    {sheet === "period" && <OptionSheet visible title="Report period" onClose={closeSheet}
      footer={<GradientButton title="Apply custom range" disabled={!dateDraft.from || !dateDraft.to} onPress={applyDates}
        icon={<MaterialCommunityIcons name="calendar-check" size={18} color={colors.primary.onMain} />} />}>
      <ChoiceTiles items={periods.filter(([key]) => key !== "custom").map(([value, label]) => ({ value, label }))}
        value={period} onChange={updatePeriod} />
      <View style={styles.calendarPanel}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Custom range</Text>
        <Text style={styles.detail}>{dateDraft.from ? formatDay(dateDraft.from) : "Choose the first day"}
          {dateDraft.to ? " – " + formatDay(dateDraft.to) : dateDraft.from ? " · Choose the last day" : ""}</Text>
        <Suspense fallback={<ActivityIndicator accessibilityLabel="Loading calendar" color={colors.primary.main} />}>
          <Calendar initialDate={custom?.from || today} maxDate={today} markingType="period"
            onDayPress={({ dateString }) => setDateDraft(previous => !previous.from || previous.to || dateString < previous.from
              ? { from: dateString, to: "" } : { ...previous, to: dateString })}
            markedDates={markedDays}
            theme={{ calendarBackground: colors.surface.containerHigh, monthTextColor: colors.text.primary,
              dayTextColor: colors.text.primary, textSectionTitleColor: colors.text.secondary,
              textDisabledColor: colors.text.muted, todayTextColor: colors.primary.main, arrowColor: colors.primary.main }} />
        </Suspense>
      </View>
    </OptionSheet>}
    <OptionSheet visible={sheet === "currency"} title="Report currency" onClose={closeSheet}>
      <CurrencyChoices value={currency} options={currencyOptions} onChange={code => {
        setCurrency(code); setCategoryKey(undefined); setPointKey(undefined); closeSheet();
      }} />
    </OptionSheet>
  </View>;
}

function ReportTotal({ title, amount, color, background, icon, right }: {
  title: string; amount: string; color: string; background: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap; right?: boolean;
}) {
  const styles = useStyles();
  return <View style={[styles.total, right ? styles.totalRight : styles.totalLeft, { backgroundColor: background }]}>
    <View style={styles.totalLabel}>
      <MaterialCommunityIcons name={icon} size={21} color={color} />
      <Text style={[styles.overline, { color }]}>{title}</Text>
    </View>
    <Text style={[styles.totalAmount, { color }]} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface.background },
  header: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm, padding: Spacing.lg },
  title: { ...Typography.pageTitle, color: colors.text.primary, flexGrow: 1, flexShrink: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, gap: Spacing.md },
  calendarPanel: { backgroundColor: colors.surface.containerHigh, borderRadius: Shape.lg, marginTop: Spacing.sm,
    padding: Spacing.md, gap: Spacing.xs, overflow: "hidden" },
  scope: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  overview: { gap: Group.gap },
  hero: { minHeight: 145, padding: Spacing.lg, gap: Spacing.xs, justifyContent: "center", backgroundColor: colors.primary.container },
  totals: { flexDirection: "row", gap: Group.gap },
  total: { flex: 1, minWidth: 0, padding: Spacing.md, borderRadius: Shape.xs, gap: Spacing.xs },
  totalLeft: { borderBottomLeftRadius: Shape.xxl },
  totalRight: { borderBottomRightRadius: Shape.xxl },
  totalLabel: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, flexWrap: "wrap" },
  totalAmount: { ...Typography.amountMedium, fontVariant: ["tabular-nums"] },
  overline: { ...Typography.titleMedium, color: colors.primary.onContainer },
  heroDetail: { ...Typography.bodyMedium, color: colors.primary.onContainer },
  amount: { ...Typography.financialTotal, letterSpacing: -1, color: colors.primary.onContainer },
  detail: { ...Typography.bodyMedium, color: colors.text.secondary },
  analysis: { gap: Spacing.md },
  panel: { borderRadius: Shape.lg, backgroundColor: colors.surface.container, padding: Spacing.lg },
  ringPanel: { alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 2 },
  selectedAmount: { ...Typography.financialValue, textAlign: "center" },
  ringLabel: { ...Typography.bodySmall, color: colors.text.secondary, textAlign: "center" },
  trendPanel: { borderRadius: Shape.xxl, backgroundColor: colors.surface.container, padding: Spacing.lg, gap: Spacing.md },
  trendHeadline: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  trendAmountBlock: { flexShrink: 1 },
  trendAmount: { ...Typography.displaySmall, fontVariant: ["tabular-nums"] },
  trendPeriod: { ...Typography.labelLarge, backgroundColor: colors.primary.container, color: colors.primary.onContainer,
    borderRadius: Shape.full, overflow: "hidden", paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md },
  trendItemIcon: { width: 36, height: 36, borderRadius: Shape.md, alignItems: "center", justifyContent: "center" },
  periodName: { flex: 1 },
  sectionTitle: { ...Typography.titleLarge, color: colors.text.primary },
  rows: { gap: Group.gap },
  categoryRow: { overflow: "hidden", backgroundColor: colors.surface.container, padding: Spacing.sm },
  categoryLine: { flexDirection: "row", alignItems: "center" },
  progress: { marginHorizontal: Spacing.sm, marginBottom: Spacing.xs, height: 5, borderRadius: Shape.full,
    backgroundColor: colors.surface.containerHighest, overflow: "hidden" },
  progressFill: { height: 5, borderRadius: Shape.full },
  monthCard: { padding: Spacing.md, gap: Spacing.sm, backgroundColor: colors.surface.container },
  monthHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: Spacing.xs },
  categorySelect: { minHeight: 60, flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.sm },
  categoryMeta: { flex: 1, minWidth: 0 },
  chosenRow: { backgroundColor: colors.primary.container },
  rowName: { ...Typography.titleMedium, color: colors.text.primary, flexShrink: 1 },
  rowAmount: { ...Typography.financialValue, color: colors.text.primary, flexShrink: 1 },
  openCategory: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  trendRow: { minHeight: 48, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center",
    gap: Spacing.sm, borderRadius: Shape.md, backgroundColor: colors.surface.container, padding: Spacing.md },
  pressed: { opacity: 0.76 },
}));
