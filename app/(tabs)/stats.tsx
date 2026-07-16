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
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    Dimensions,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

type MainTab = "current" | "history";
type TimeRange = "1W" | "1M" | "3M" | "6M" | "1Y" | "ALL" | "CUSTOM";
type FlowType = "outgoing" | "incoming";

const TIME_LABELS: Record<TimeRange, string> = {
  "1W": "1 week",
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  "1Y": "1 year",
  ALL: "All Time",
  CUSTOM: "Custom range",
};

// Parse DD/MM/YYYY into a Date (null if invalid)
function parseDMY(value: string): Date | null {
  const m = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
  return isNaN(d.getTime()) ? null : d;
}

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();
  const { transactions } = useTransactionStore();
  const { formatCurrency } = useSettingsStore();

  const [mainTab, setMainTab] = useState<MainTab>("current");
  const [selectedRange, setSelectedRange] = useState<TimeRange>("1M");
  const [flowType, setFlowType] = useState<FlowType>("outgoing");
  const [showTimeModal, setShowTimeModal] = useState(false);
  // Custom range (DD/MM/YYYY strings + parsed dates once applied)
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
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
  }, [transactions, rangeStart, rangeEnd]);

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
  }, [transactions, rangeStart, rangeEnd]);

  const customValid = (() => {
    const from = parseDMY(customFrom);
    const to = parseDMY(customTo);
    return !!(from && to && from <= to);
  })();

  const applyCustomRange = () => {
    const from = parseDMY(customFrom);
    const to = parseDMY(customTo);
    if (from && to && from <= to) {
      setCustomRange({ from, to });
      setSelectedRange("CUSTOM");
      setShowTimeModal(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>All Spending</Text>
        <View style={styles.filterBtn} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Tabs: Current / History — M3 segmented button */}
        <Animated.View entering={FadeInDown.delay(50).springify()} style={styles.mainTabsContainer}>
          <TouchableOpacity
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
          <TouchableOpacity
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
        </Animated.View>

        {/* Time Selector — M3E tonal dropdown trigger */}
        <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.timeSelectorRow}>
          <TouchableOpacity
            style={styles.timeSelector}
            onPress={() => setShowTimeModal(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="calendar-range"
              size={20}
              color={Colors.primary.onContainer}
            />
            <Text style={styles.timeSelectorText} numberOfLines={1}>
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
        </Animated.View>

        {mainTab === "current" ? (
          <>
            {/* Net Total + Expense/Income — M3E vertical connected group */}
            <Animated.View entering={FadeInDown.delay(150).springify()} style={styles.overviewGroup}>
              <View style={[styles.netTotalCard, groupedCorners("first", Shape.xxl)]}>
                <Text style={styles.netTotalLabel}>Net Total</Text>
                <Text
                  style={styles.netTotalAmount}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {netTotal >= 0 ? "+" : "−"}{formatCurrency(Math.abs(netTotal))}
                </Text>
                <View style={styles.netCountChip}>
                  <MaterialCommunityIcons
                    name="swap-vertical"
                    size={14}
                    color={Colors.secondary.onContainer}
                  />
                  <Text style={styles.transactionCount}>
                    {totalTransactions} transactions
                  </Text>
                </View>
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
            </Animated.View>

            {/* Outgoing / Incoming — M3 segmented button */}
            <Animated.View entering={FadeInDown.delay(250).springify()} style={styles.flowToggleContainer}>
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
            </Animated.View>

            {/* Pie Chart — shown for the active flow */}
            {pieChartData.length > 0 && (
              <Animated.View
                key={flowType}
                entering={FadeIn.delay(100)}
                style={styles.pieChartContainer}
              >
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
              </Animated.View>
            )}

            {/* Category List — M3E connected group with rounded progress bars */}
            <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.categoryGroup}>
              {categoryData.length === 0 && (
                <View style={styles.emptyChartCard}>
                  <MaterialCommunityIcons
                    name="chart-donut"
                    size={48}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.emptyChartText}>
                    No {flowType} transactions for this period
                  </Text>
                </View>
              )}
              {categoryData.map((cat, index) => (
                <TouchableOpacity
                  key={cat.key}
                  style={[
                    styles.categoryRow,
                    groupedCorners(groupPositionFor(index, categoryData.length)),
                  ]}
                  activeOpacity={0.8}
                  onPress={() =>
                    router.push({
                      pathname: "/category/[key]",
                      params: { key: cat.key, flow: flowType },
                    } as any)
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
            </Animated.View>
          </>
        ) : (
          // History Tab - Monthly breakdown
          <Animated.View entering={FadeIn} style={styles.historyContainer}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Monthly History</Text>
              <Text style={styles.historyCount}>
                {monthlyHistory.length} month{monthlyHistory.length !== 1 ? "s" : ""}
              </Text>
            </View>
            {monthlyHistory.length === 0 ? (
              <View style={styles.emptyHistoryCard}>
                <Ionicons name="calendar-outline" size={48} color={Colors.text.muted} />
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
                        groupedCorners(groupPositionFor(index, monthlyHistory.length)),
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
          </Animated.View>
        )}
      </ScrollView>

      {/* Time Selection — bottom sheet */}
      <Modal visible={showTimeModal} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTimeModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalContent}
            onPress={() => {}}
          >
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Time period</Text>
            {(["1W", "1M", "3M", "6M", "1Y", "ALL"] as TimeRange[]).map((range) => (
              <TouchableOpacity
                key={range}
                style={[
                  styles.modalOption,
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
                >
                  {TIME_LABELS[range]}
                </Text>
                {selectedRange === range && (
                  <MaterialCommunityIcons
                    name="check"
                    size={20}
                    color={Colors.secondary.onContainer}
                  />
                )}
              </TouchableOpacity>
            ))}

            {/* Custom range */}
            <View style={styles.customDivider} />
            <Text style={styles.customTitle}>Custom range</Text>
            <View style={styles.customRow}>
              <TextInput
                style={styles.customInput}
                placeholder="From (DD/MM/YYYY)"
                placeholderTextColor={Colors.text.muted}
                value={customFrom}
                onChangeText={setCustomFrom}
                keyboardType="numbers-and-punctuation"
              />
              <TextInput
                style={styles.customInput}
                placeholder="To (DD/MM/YYYY)"
                placeholderTextColor={Colors.text.muted}
                value={customTo}
                onChangeText={setCustomTo}
                keyboardType="numbers-and-punctuation"
              />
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
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 100,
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
    marginBottom: Spacing.sm,
  },
  netCountChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: "rgba(0,0,0,0.15)",
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Shape.full,
  },
  transactionCount: {
    ...Typography.labelMedium,
    color: Colors.secondary.onContainer,
    fontWeight: "600",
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
    ...Typography.labelMedium,
    fontWeight: "700",
    opacity: 0.8,
  },
  breakdownAmount: {
    ...Typography.headlineMedium,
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
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.full,
  },
  modalOptionActive: {
    backgroundColor: Colors.secondary.container,
  },
  modalOptionText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
  },
  modalOptionTextActive: {
    color: Colors.secondary.onContainer,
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
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  customInput: {
    flex: 1,
    backgroundColor: Colors.surface.containerHighest,
    borderRadius: Shape.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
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
