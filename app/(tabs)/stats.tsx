import { GradientButton } from "@/components/ui/Button";
import { PieChart, PieChartData } from "@/components/charts/PieChart";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
  Categories,
  CategoryKey,
  Colors,
  Group,
  Shape,
  Spacing,
  Typography,
  groupPositionFor,
  groupedCorners,
} from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { entryCurrency, formatMoney, type CurrencyCode } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { useCompleteHistory } from "@/store/use-complete-history";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { lazy, Suspense, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type { DateData } from "react-native-calendars";

import { useSafeAreaInsets } from "react-native-safe-area-context";

const Calendar = lazy(() => import("react-native-calendars").then(({ Calendar }) => ({ default: Calendar })));

const { width } = Dimensions.get("window");

type MainTab = "current" | "history";
type TimeRange = "1W" | "1M" | "3M" | "6M" | "1Y" | "ALL" | "CUSTOM";
type FlowType = "outgoing" | "incoming";

const TIME_LABELS: Record<TimeRange, string> = {
  "1W": "1\u00A0week",
  "1M": "1\u00A0month",
  "3M": "3\u00A0months",
  "6M": "6\u00A0months",
  "1Y": "1\u00A0year",
  ALL: "All\u00A0Time",
  CUSTOM: "Custom\u00A0range",
};

// Helper for M3E connected grid corners
function getGridCorners(index: number, total: number, columns: number = 3) {
  const isFirstRow = index < columns;
  const isLastRow = Math.floor(index / columns) === Math.floor((total - 1) / columns);
  const isFirstCol = index % columns === 0;
  const isLastCol = index % columns === columns - 1 || index === total - 1;

  return {
    borderTopLeftRadius: isFirstRow && isFirstCol ? Shape.xl : Shape.xs,
    borderTopRightRadius: isFirstRow && isLastCol ? Shape.xl : Shape.xs,
    borderBottomLeftRadius: isLastRow && isFirstCol ? Shape.xl : Shape.xs,
    borderBottomRightRadius: isLastRow && isLastCol ? Shape.xl : Shape.xs,
  };
}

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();

  const fallback = useSettingsStore(state => state.currency);
  const accounts = useAccountStore(state => state.accounts);
  const walletMap = useMemo(() => new Map(accounts.map(wallet => [wallet.id, wallet])), [accounts]);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>();
  const currency = selectedCurrency ?? fallback;
  const formatCurrency = (value: number) => formatMoney(value, currency);

  const [mainTab, setMainTab] = useState<MainTab>("current");
  const [selectedRange, setSelectedRange] = useState<TimeRange>("1M");
  const [flowType, setFlowType] = useState<FlowType>("outgoing");
  const [showTimeModal, setShowTimeModal] = useState(false);
  // Custom range (YYYY-MM-DD strings from calendar)
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [customRange, setCustomRange] = useState<{ from: Date; to: Date } | null>(null);

  // Resolved [start, end] window for the selected range — shared by both tabs
  const { rangeStart, rangeEnd } = useMemo(() => {
    const now = new Date();
    if (selectedRange === "CUSTOM" && customRange) {
      const end = new Date(customRange.to);
      end.setHours(23, 59, 59, 999);
      return { rangeStart: customRange.from, rangeEnd: end };
    }
    const startDate = new Date();
    switch (selectedRange) {
      case "1W":
        startDate.setDate(now.getDate() - 7);
        break;
      case "1M":
        startDate.setMonth(now.getMonth() - 1);
        break;
      case "3M":
        startDate.setMonth(now.getMonth() - 3);
        break;
      case "6M":
        startDate.setMonth(now.getMonth() - 6);
        break;
      case "1Y":
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      default: // ALL (and CUSTOM without an applied range)
        startDate.setFullYear(2000);
        break;
    }
    return { rangeStart: startDate, rangeEnd: now };
  }, [selectedRange, customRange]);

  const { transactions, complete, error: historyError } = useCompleteHistory(rangeStart, rangeEnd);

  const currencyOptions = [...new Set([fallback, currency,
    ...transactions.map(entry => entryCurrency(entry, walletMap, fallback))])];
  const rangeLabel =
    selectedRange === "CUSTOM" && customRange
      ? `${customRange.from.toLocaleDateString("en-GB")} – ${customRange.to.toLocaleDateString("en-GB")}`
      : TIME_LABELS[selectedRange];

  // Calculate analytics data
  const analyticsData = useMemo(() => {
    const startDate = rangeStart;
    const now = rangeEnd;

    const expenseCatTotals: Record<string, { amount: number; count: number }> = {};
    const incomeCatTotals: Record<string, { amount: number; count: number }> = {};
    let expenseTotal = 0;
    let incomeTotal = 0;
    let expenseCount = 0;
    let incomeCount = 0;

    transactions.forEach((t) => {
      if (entryCurrency(t, walletMap, fallback) !== currency) return;
      const tDate = new Date(t.date);
      if (tDate >= startDate && tDate <= now) {
        const cat = t.category || "other";

        if (t.amount < 0) {
          const amount = Math.abs(t.amount);
          if (!expenseCatTotals[cat]) {
            expenseCatTotals[cat] = { amount: 0, count: 0 };
          }
          expenseCatTotals[cat].amount += amount;
          expenseCatTotals[cat].count += 1;
          expenseTotal += amount;
          expenseCount += 1;
        } else {
          if (!incomeCatTotals[cat]) {
            incomeCatTotals[cat] = { amount: 0, count: 0 };
          }
          incomeCatTotals[cat].amount += t.amount;
          incomeCatTotals[cat].count += 1;
          incomeTotal += t.amount;
          incomeCount += 1;
        }
      }
    });

    const buildCatData = (
      totals: Record<string, { amount: number; count: number }>,
      flowTotal: number
    ) =>
      Object.entries(totals)
        .map(([key, data]) => ({
          key,
          amount: data.amount,
          count: data.count,
          percentage: flowTotal > 0 ? (data.amount / flowTotal) * 100 : 0,
          ...(Categories[key as CategoryKey] || Categories.other),
        }))
        .sort((a, b) => b.amount - a.amount);

    const expenseCatData = buildCatData(expenseCatTotals, expenseTotal);
    const incomeCatData = buildCatData(incomeCatTotals, incomeTotal);

    const buildPieData = (catData: typeof expenseCatData): PieChartData[] =>
      catData.slice(0, 8).map((cat) => ({
        label: cat.label,
        value: cat.amount,
        color: cat.color,
        icon: cat.ionIcon,
      }));

    return {
      expenseCatData,
      incomeCatData,
      expensePieData: buildPieData(expenseCatData),
      incomePieData: buildPieData(incomeCatData),
      totalExpense: expenseTotal,
      totalIncome: incomeTotal,
      expenseCount,
      incomeCount,
      netTotal: incomeTotal - expenseTotal,
      totalTransactions: expenseCount + incomeCount,
    };
  }, [transactions, rangeStart, rangeEnd, currency, fallback, walletMap]);

  const {
    expenseCatData,
    incomeCatData,
    expensePieData,
    incomePieData,
    totalExpense,
    totalIncome,
    expenseCount,
    incomeCount,
    netTotal,
    totalTransactions,
  } = analyticsData;

  // Data for the active flow
  const categoryData = flowType === "outgoing" ? expenseCatData : incomeCatData;
  const pieChartData = flowType === "outgoing" ? expensePieData : incomePieData;

  // Monthly history aggregation (History tab) — respects the selected time range
  const monthlyHistory = useMemo(() => {
    const monthlyData: Record<string, { income: number; expense: number; count: number }> = {};

    transactions.forEach((t) => {
      if (entryCurrency(t, walletMap, fallback) !== currency) return;
      const date = new Date(t.date);
      if (date < rangeStart || date > rangeEnd) return;
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = { income: 0, expense: 0, count: 0 };
      }

      if (t.amount < 0) {
        monthlyData[monthKey].expense += Math.abs(t.amount);
      } else {
        monthlyData[monthKey].income += t.amount;
      }
      monthlyData[monthKey].count++;
    });

    return Object.entries(monthlyData)
      .sort(([a], [b]) => b.localeCompare(a)) // Sort newest first
      .slice(0, 24);
  }, [transactions, rangeStart, rangeEnd, currency, fallback, walletMap]);

  const customValid = (() => {
    return !!(customStart && customEnd);
  })();

  const applyCustomRange = () => {
    if (customStart && customEnd) {
      setCustomRange({ 
        from: new Date(`${customStart}T00:00:00`),
        to: new Date(`${customEnd}T00:00:00`)
      });
      setSelectedRange("CUSTOM");
      setShowTimeModal(false);
    }
  };

  const onDayPress = (day: DateData) => {
    if (customStart && !customEnd) {
      if (day.dateString < customStart) {
        setCustomStart(day.dateString);
        setCustomEnd("");
      } else {
        setCustomEnd(day.dateString);
      }
    } else {
      setCustomStart(day.dateString);
      setCustomEnd("");
    }
  };

  const markedDates = useMemo(() => {
    const dates: Record<string, { startingDay?: boolean; endingDay?: boolean; color: string; textColor: string }> = {};
    if (!showTimeModal || !customStart) return dates;
    dates[customStart] = {
      startingDay: true,
      endingDay: customStart === customEnd,
      color: Colors.primary.main,
      textColor: Colors.primary.onMain,
    };
    if (customEnd && customEnd !== customStart) {
      const current = new Date(customStart);
      const end = new Date(customEnd);
      current.setUTCDate(current.getUTCDate() + 1);
      while (current < end) {
        dates[current.toISOString().slice(0, 10)] = { color: Colors.primary.container, textColor: Colors.text.primary };
        current.setUTCDate(current.getUTCDate() + 1);
      }
      dates[customEnd] = { endingDay: true, color: Colors.primary.main, textColor: Colors.primary.onMain };
    }
    return dates;
  }, [customStart, customEnd, showTimeModal]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Stats</Text>
        <GradientButton title="Budgets" variant="secondary" size="sm"
          onPress={() => router.push({ pathname: "/settings/planner", params: { tab: "budgets" } })} />
      </View>
      <View style={styles.reportCurrency}>
        <Text style={styles.reportScope}>Currency · {currency}</Text>
        {currencyOptions.length > 1 && <View style={styles.currencyOptions}>
          {currencyOptions.map(code => <GradientButton key={code} size="sm" title={code}
            variant={code === currency ? "primary" : "secondary"} accessibilityState={{ selected: code === currency }}
            onPress={() => setSelectedCurrency(code)} />)}
        </View>}
      </View>

      {!complete && <Text style={{ color: Colors.text.secondary, paddingHorizontal: 16 }}>
        {historyError ? "Full history unavailable. Showing recent data only." : "Loading complete history…"}
      </Text>}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Tabs: Current / History — M3 segmented button */}
        <View style={styles.mainTabsContainer}>
          <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: mainTab === "current" }}
            style={[styles.mainTab, mainTab === "current" && styles.mainTabActive]}
            onPress={() => setMainTab("current")}
          >
            {mainTab === "current" && (
              <MaterialCommunityIcons
                name="check"
                size={16}
                color={Colors.secondary.onContainer}
              />
            )}
            <Text style={[styles.mainTabText, mainTab === "current" && styles.mainTabTextActive]}>
              Current
            </Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: mainTab === "history" }}
            style={[styles.mainTab, mainTab === "history" && styles.mainTabActive]}
            onPress={() => setMainTab("history")}
          >
            {mainTab === "history" && (
              <MaterialCommunityIcons
                name="check"
                size={16}
                color={Colors.secondary.onContainer}
              />
            )}
            <Text style={[styles.mainTabText, mainTab === "history" && styles.mainTabTextActive]}>
              History
            </Text>
          </TouchableOpacity>
        </View>

        {/* Time Selector — M3E tonal dropdown trigger */}
        <View style={styles.timeSelectorRow}>
          <TouchableOpacity
            style={styles.timeSelector}
            accessibilityRole="button"
            accessibilityLabel={`Report period, ${rangeLabel}`}
            onPress={() => setShowTimeModal(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="calendar-range"
              size={20}
              color={Colors.primary.onContainer}
            />
            <Text style={styles.timeSelectorText}>
              {rangeLabel}
            </Text>
            <View style={styles.timeSelectorChevron}>
              <MaterialCommunityIcons
                name="chevron-down"
                size={18}
                color={Colors.primary.onMain}
              />
            </View>
          </TouchableOpacity>
        </View>

        {mainTab === "current" ? (
          <>
            {/* Net Total + Expense/Income — M3E vertical connected group */}
            <View style={styles.overviewGroup}>
              <View style={[styles.netTotalCard, groupedCorners("first", Shape.xxl)]}>
                <Text style={styles.netTotalLabel}>Net Total</Text>
                <Text
                  style={styles.netTotalAmount}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {netTotal >= 0 ? "+" : "−"}{formatCurrency(Math.abs(netTotal))}
                </Text>
                <Text style={styles.transactionCount}>
                  {totalTransactions} transactions
                </Text>
              </View>

              {/* Expense / Income breakdown — connected pair below net total */}
              <View style={styles.breakdownRowGroup}>
                <View style={[styles.breakdownCell, styles.breakdownCellLeft]}>
                  <View style={styles.breakdownHeader}>
                    <MaterialCommunityIcons
                      name="arrow-top-right"
                      size={18}
                      color={Colors.expense}
                    />
                    <Text style={[styles.breakdownCountTag, { color: Colors.expense }]}>
                      ×{expenseCount}
                    </Text>
                  </View>
                  <Text
                    style={[styles.breakdownAmount, { color: Colors.expense }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatCurrency(totalExpense)}
                  </Text>
                </View>
                <View style={[styles.breakdownCell, styles.breakdownCellRight]}>
                  <View style={styles.breakdownHeader}>
                    <MaterialCommunityIcons
                      name="arrow-bottom-left"
                      size={18}
                      color={Colors.income}
                    />
                    <Text style={[styles.breakdownCountTag, { color: Colors.income }]}>
                      ×{incomeCount}
                    </Text>
                  </View>
                  <Text
                    style={[styles.breakdownAmount, { color: Colors.income }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatCurrency(totalIncome)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Outgoing / Incoming — M3 segmented button */}
            <View style={styles.flowToggleContainer}>
              <TouchableOpacity
                style={[styles.flowTab, flowType === "outgoing" && styles.flowTabActiveExpense]}
                onPress={() => setFlowType("outgoing")}
              >
                <MaterialCommunityIcons
                  name={flowType === "outgoing" ? "check" : "arrow-top-right"}
                  size={16}
                  color={flowType === "outgoing" ? Colors.expense : Colors.text.muted}
                />
                <Text style={[styles.flowTabText, flowType === "outgoing" && { color: Colors.expense, fontWeight: "700" }]}>
                  Outgoing
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.flowTab, flowType === "incoming" && styles.flowTabActiveIncome]}
                onPress={() => setFlowType("incoming")}
              >
                <MaterialCommunityIcons
                  name={flowType === "incoming" ? "check" : "arrow-bottom-left"}
                  size={16}
                  color={flowType === "incoming" ? Colors.income : Colors.text.muted}
                />
                <Text style={[styles.flowTabText, flowType === "incoming" && { color: Colors.income, fontWeight: "700" }]}>
                  Incoming
                </Text>
              </TouchableOpacity>
            </View>

            {/* Pie Chart — shown for the active flow */}
            {pieChartData.length > 0 && (
              <View key={flowType} style={styles.pieChartContainer}
                accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <PieChart
                  data={pieChartData}
                  size={width * 0.5}
                  innerRadius={0.58}
                  showLabels={false}
                  showCenter
                  centerLabel={flowType === "outgoing" ? "Spent" : "Earned"}
                  centerValue={formatCurrency(
                    flowType === "outgoing" ? totalExpense : totalIncome
                  )}
                  showIcons={true}
                />
              </View>
            )}

            {/* Category List — M3E connected group with rounded progress bars */}
            <View style={styles.categoryGroup}>
              {categoryData.length === 0 && (
                <View style={styles.emptyChartCard}>
                  <MaterialCommunityIcons
                    name="chart-donut"
                    size={48}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.emptyChartText}>
                    {complete ? `No ${flowType === "outgoing" ? "expenses" : "income"} in this period`
                      : "A complete category breakdown is unavailable."}
                  </Text>
                </View>
              )}
              {categoryData.map((cat, index) => (
                <TouchableOpacity
                  key={cat.key} accessibilityRole="button"
                  style={[
                    styles.categoryRow,
                    groupedCorners(groupPositionFor(index, categoryData.length)),
                  ]}
                  activeOpacity={0.8}
                  onPress={() =>
                    router.push({
                      pathname: "/category/[key]",
                      params: { key: cat.key, flow: flowType, currency, from: rangeStart.toISOString(), to: rangeEnd.toISOString() },
                    })
                  }
                >
                  <View style={styles.categoryTopRow}>
                    <View style={styles.categoryLeft}>
                      <CategoryIcon
                        name={cat.ionIcon}
                        color={cat.color}
                        size={20}
                        contained
                        containerSize={40}
                      />
                      <View style={styles.categoryInfo}>
                        <Text style={styles.categoryName}>{cat.label}</Text>
                        <Text style={styles.categoryPercent}>
                          {cat.count} transaction{cat.count !== 1 ? "s" : ""}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.categoryRight}>
                      <Text style={styles.categoryAmount}>
                        {formatCurrency(cat.amount)}
                      </Text>
                      <Text style={styles.categoryPercentValue}>
                        {cat.percentage.toFixed(0)}%
                      </Text>
                    </View>
                  </View>
                  {/* Progress bar */}
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, cat.percentage)}%`,
                          backgroundColor: cat.color,
                        },
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : (
          // History Tab - Monthly breakdown
          <View style={styles.historyContainer}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Monthly History</Text>
              <Text style={styles.historyCount}>
                {monthlyHistory.length} month{monthlyHistory.length !== 1 ? "s" : ""}
              </Text>
            </View>
            {monthlyHistory.length === 0 ? (
              <View style={styles.emptyHistoryCard}>
                <MaterialCommunityIcons name="calendar-outline" size={48} color={Colors.text.muted} />
                <Text style={styles.emptyHistoryText}>
                  No transactions in this period
                </Text>
              </View>
            ) : (
              <View style={styles.historyGroup}>
                {monthlyHistory.map(([monthKey, data], index) => {
                  const [year, month] = monthKey.split('-');
                  const date = new Date(parseInt(year), parseInt(month) - 1);
                  const monthName = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
                  const net = data.income - data.expense;

                  return (
                    <View
                      key={monthKey}
                      style={[
                        styles.monthCard,
                        { borderRadius: Shape.lg } // Fallback for simple rounded corners
                      ]}
                    >
                      <View style={styles.monthHeader}>
                        <Text style={styles.monthName}>{monthName}</Text>
                        <View style={styles.monthCountChip}>
                          <Text style={styles.monthCount}>{data.count}</Text>
                        </View>
                      </View>
                      <View style={styles.monthStats}>
                        <View style={styles.monthStat}>
                          <MaterialCommunityIcons name="arrow-top-right" size={14} color={Colors.expense} />
                          <Text style={[styles.monthAmount, { color: Colors.expense }]}>
                            {formatCurrency(data.expense)}
                          </Text>
                        </View>
                        <View style={styles.monthStat}>
                          <MaterialCommunityIcons name="arrow-bottom-left" size={14} color={Colors.income} />
                          <Text style={[styles.monthAmount, { color: Colors.income }]}>
                            {formatCurrency(data.income)}
                          </Text>
                        </View>
                        <Text style={[styles.monthNet, { color: net >= 0 ? Colors.income : Colors.expense }]}>
                          {net >= 0 ? '+' : '−'}{formatCurrency(Math.abs(net))}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Time Selection — bottom sheet */}
      <Modal visible={showTimeModal} transparent animationType="none" onRequestClose={() => setShowTimeModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTimeModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalContent}
            onPress={() => { }}
          >
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Time period</Text>
            <View style={styles.periodGrid}>
              {(["1W", "1M", "3M", "6M", "1Y", "ALL"] as TimeRange[]).map((range, index, arr) => (
                <TouchableOpacity
                  key={range}
                  style={[
                    styles.modalOption,
                    getGridCorners(index, arr.length, 3),
                    selectedRange === range && styles.modalOptionActive,
                  ]}
                  onPress={() => {
                    setSelectedRange(range);
                    setShowTimeModal(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      selectedRange === range && styles.modalOptionTextActive,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {TIME_LABELS[range]}
                  </Text>
                  {selectedRange === range && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={16}
                      color={Colors.primary.onContainer}
                      style={{ position: "absolute", top: Spacing.sm, right: Spacing.sm }}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {/* Custom range */}
            <View style={styles.customDivider} />
            <Text style={styles.customTitle}>Custom range</Text>
            <View style={styles.customRow}>
              {showTimeModal && <Suspense fallback={<ActivityIndicator color={Colors.primary.main} />}>
                <Calendar
                  markingType={'period'}
                  markedDates={markedDates}
                  onDayPress={onDayPress}
                  theme={{
                    calendarBackground: Colors.surface.containerHigh,
                    textSectionTitleColor: Colors.text.secondary,
                    selectedDayBackgroundColor: Colors.primary.main,
                    selectedDayTextColor: Colors.primary.onMain,
                    todayTextColor: Colors.primary.main,
                    dayTextColor: Colors.text.primary,
                    textDisabledColor: Colors.text.muted,
                    monthTextColor: Colors.text.primary,
                    arrowColor: Colors.primary.main,
                  }}
                  style={styles.calendar}
                />
              </Suspense>}
            </View>
            <TouchableOpacity
              style={[
                styles.customApplyBtn,
                !customValid && styles.customApplyDisabled,
              ]}
              disabled={!customValid}
              onPress={applyCustomRange}
            >
              <MaterialCommunityIcons
                name="calendar-check"
                size={18}
                color={
                  customValid ? Colors.primary.onMain : Colors.text.muted
                }
              />
              <Text
                style={[
                  styles.customApplyText,
                  !customValid && { color: Colors.text.muted },
                ]}
              >
                Apply custom range
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  reportCurrency: { gap: Spacing.xs, paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm },
  reportScope: { ...Typography.labelLarge, color: Colors.text.secondary },
  currencyOptions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  mainTabsContainer: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: 4,
    marginBottom: Spacing.md,
  },
  mainTab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    height: 40,
    paddingHorizontal: Spacing.xl,
    borderRadius: Shape.full,
  },
  mainTabActive: {
    backgroundColor: Colors.secondary.container,
  },
  mainTabText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  mainTabTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  timeSelectorRow: {
    marginBottom: Spacing.lg,
  },
  // Dropdown trigger — tonal primary container, expressive pill
  timeSelector: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.primary.container,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  timeSelectorText: {
    ...Typography.labelLarge,
    color: Colors.primary.onContainer,
    fontWeight: "700",
    flexShrink: 1,
  },
  timeSelectorChevron: {
    width: 28,
    height: 28,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
  },
  // Overview — connected group
  overviewGroup: {
    gap: Group.gap,
    marginBottom: Spacing.lg,
  },
  netTotalCard: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.secondary.container,
  },
  netTotalLabel: {
    ...Typography.labelMedium,
    color: Colors.secondary.onContainer,
    opacity: 0.8,
    marginBottom: Spacing.xs,
  },
  netTotalAmount: {
    ...Typography.amountLarge,
    color: Colors.secondary.onContainer,
    marginBottom: Spacing.xs,
  },
  transactionCount: {
    ...Typography.labelMedium,
    color: Colors.secondary.onContainer,
    opacity: 0.7,
  },
  breakdownRowGroup: {
    flexDirection: "row",
    gap: Group.gap,
  },
  breakdownCell: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.xs,
    borderRadius: Shape.xs,
  },
  breakdownCellLeft: {
    backgroundColor: Colors.errorContainer,
    borderBottomLeftRadius: Shape.xxl,
  },
  breakdownCellRight: {
    backgroundColor: Colors.successContainer,
    borderBottomRightRadius: Shape.xxl,
  },
  breakdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  breakdownCountTag: {
    ...Typography.titleLarge,
    fontWeight: "800",
  },
  breakdownAmount: {
    ...Typography.pageTitle,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  flowToggleContainer: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: 4,
    marginBottom: Spacing.lg,
  },
  flowTab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    height: 40,
    paddingHorizontal: Spacing.xl,
    borderRadius: Shape.full,
  },
  flowTabActiveExpense: {
    backgroundColor: Colors.errorContainer,
  },
  flowTabActiveIncome: {
    backgroundColor: Colors.successContainer,
  },
  flowTabText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  pieChartContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  categoryGroup: {
    gap: Group.gap,
  },
  categoryRow: {
    backgroundColor: Colors.surface.container,
    padding: Spacing.md,
  },
  categoryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  categoryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  categoryPercent: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  categoryRight: {
    alignItems: "flex-end",
  },
  categoryAmount: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  categoryPercentValue: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  progressTrack: {
    height: 8,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: Shape.full,
  },
  // History Tab
  historyContainer: {
    paddingBottom: Spacing.xl,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  historyTitle: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  historyCount: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  historyGroup: {
    gap: Group.gap,
  },
  monthCard: {
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
  },
  monthHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  monthName: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  monthCountChip: {
    minWidth: 28,
    height: 24,
    paddingHorizontal: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  monthCount: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
  },
  monthStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  monthStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  monthAmount: {
    ...Typography.bodyMedium,
    fontWeight: "600",
  },
  monthNet: {
    ...Typography.titleSmall,
    fontWeight: "800",
  },
  emptyHistoryCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
  },
  emptyHistoryText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
  },
  // Empty chart styles
  emptyChartCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    marginBottom: Spacing.md,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
  },
  emptyChartText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
    textAlign: "center",
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    width: "100%",
  },
  modalHandle: {
    width: 32,
    height: 4,
    backgroundColor: Colors.outline,
    borderRadius: Shape.full,
    alignSelf: "center",
    marginBottom: Spacing.md,
  },
  modalTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    marginBottom: Spacing.md,
    fontWeight: "700",
  },
  periodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
  },
  modalOption: {
    width: "32%",
    flexGrow: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surface.containerHighest,
    position: "relative",
  },
  modalOptionActive: {
    backgroundColor: Colors.primary.container,
  },
  modalOptionText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    fontWeight: "600",
    textAlign: "center",
  },
  modalOptionTextActive: {
    color: Colors.primary.onContainer,
    fontWeight: "700",
  },
  customDivider: {
    height: 1,
    backgroundColor: Colors.outlineVariant,
    marginVertical: Spacing.lg,
  },
  customTitle: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  customRow: {
    marginBottom: Spacing.md,
  },
  calendar: {
    borderRadius: Shape.xl,
    overflow: "hidden",
    backgroundColor: Colors.surface.containerHighest,
    paddingBottom: Spacing.md,
  },
  customApplyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
  },
  customApplyDisabled: {
    backgroundColor: Colors.surface.containerHighest,
  },
  customApplyText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "700",
  },
});
