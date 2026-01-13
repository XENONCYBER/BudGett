import { PieChart, PieChartData } from "@/components/charts/PieChart";
import { SpendingChart } from "@/components/charts/SpendingChart";
import { Card } from "@/components/ui/GlassCard";
import {
    Categories,
    CategoryKey,
    Colors,
    Shape,
    Spacing,
    Typography,
} from "@/constants/theme";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    Dimensions,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

type MainTab = "current" | "history";
type TimeRange = "1W" | "1M" | "3M" | "6M" | "1Y" | "ALL";
type SubTab = "overview" | "trends" | "categories";
type FlowType = "outgoing" | "incoming";

const TIME_LABELS: Record<TimeRange, string> = {
  "1W": "1 week",
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  "1Y": "1 year",
  ALL: "All Time",
};

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();
  const { transactions } = useTransactionStore();
  const { formatCurrency } = useSettingsStore();
  
  const [mainTab, setMainTab] = useState<MainTab>("current");
  const [selectedRange, setSelectedRange] = useState<TimeRange>("1M");
  const [subTab, setSubTab] = useState<SubTab>("overview");
  const [flowType, setFlowType] = useState<FlowType>("outgoing");
  const [showTimeModal, setShowTimeModal] = useState(false);

  // Calculate analytics data
  const analyticsData = useMemo(() => {
    const now = new Date();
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
      case "ALL":
        startDate.setFullYear(2000);
        break;
    }

    const categoryTotals: Record<string, { amount: number; count: number }> = {};
    const dailyTotals: Record<string, { income: number; expense: number }> = {};
    let expenseTotal = 0;
    let incomeTotal = 0;
    let expenseCount = 0;
    let incomeCount = 0;

    transactions.forEach((t) => {
      const tDate = new Date(t.date);
      if (tDate >= startDate && tDate <= now) {
        const dateKey = tDate.toISOString().split("T")[0];
        const cat = t.category || "other";

        if (!dailyTotals[dateKey]) {
          dailyTotals[dateKey] = { income: 0, expense: 0 };
        }

        if (t.amount < 0) {
          const amount = Math.abs(t.amount);
          if (!categoryTotals[cat]) {
            categoryTotals[cat] = { amount: 0, count: 0 };
          }
          categoryTotals[cat].amount += amount;
          categoryTotals[cat].count += 1;
          expenseTotal += amount;
          expenseCount += 1;
          dailyTotals[dateKey].expense += amount;
        } else {
          incomeTotal += t.amount;
          incomeCount += 1;
          dailyTotals[dateKey].income += t.amount;
        }
      }
    });

    // Category data sorted by amount
    const catData = Object.entries(categoryTotals)
      .map(([key, data]) => ({
        key,
        amount: data.amount,
        count: data.count,
        percentage: expenseTotal > 0 ? (data.amount / expenseTotal) * 100 : 0,
        ...(Categories[key as CategoryKey] || Categories.other),
      }))
      .sort((a, b) => b.amount - a.amount);

    // Pie chart data
    const pieData: PieChartData[] = catData.slice(0, 8).map((cat) => ({
      label: cat.label,
      value: cat.amount,
      color: cat.color,
      icon: cat.ionIcon,
    }));

    // Daily data for chart
    const daily = Object.entries(dailyTotals)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      categoryData: catData,
      totalExpense: expenseTotal,
      totalIncome: incomeTotal,
      expenseCount,
      incomeCount,
      netTotal: incomeTotal - expenseTotal,
      totalTransactions: expenseCount + incomeCount,
      pieChartData: pieData,
      dailyData: daily,
    };
  }, [transactions, selectedRange]);

  const {
    categoryData,
    totalExpense,
    totalIncome,
    expenseCount,
    incomeCount,
    netTotal,
    totalTransactions,
    pieChartData,
    dailyData,
  } = analyticsData;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>All Spending</Text>
        <TouchableOpacity style={styles.filterBtn}>
          <Ionicons name="filter" size={22} color={Colors.text.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Tabs: Current / History */}
        <Animated.View entering={FadeInDown.delay(50)} style={styles.mainTabsContainer}>
          <TouchableOpacity
            style={[styles.mainTab, mainTab === "current" && styles.mainTabActive]}
            onPress={() => setMainTab("current")}
          >
            <Ionicons
              name="calendar-outline"
              size={18}
              color={mainTab === "current" ? Colors.text.primary : Colors.text.muted}
            />
            <Text style={[styles.mainTabText, mainTab === "current" && styles.mainTabTextActive]}>
              Current
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.mainTab, mainTab === "history" && styles.mainTabActive]}
            onPress={() => setMainTab("history")}
          >
            <Ionicons
              name="time-outline"
              size={18}
              color={mainTab === "history" ? Colors.text.primary : Colors.text.muted}
            />
            <Text style={[styles.mainTabText, mainTab === "history" && styles.mainTabTextActive]}>
              History
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Time Selector */}
        <Animated.View entering={FadeInDown.delay(100)} style={styles.timeSelectorRow}>
          <TouchableOpacity
            style={styles.timeSelector}
            onPress={() => setShowTimeModal(true)}
          >
            <Ionicons name="time-outline" size={20} color={Colors.text.secondary} />
            <Text style={styles.timeSelectorText}>{TIME_LABELS[selectedRange]}</Text>
            <Ionicons name="chevron-down" size={16} color={Colors.text.muted} />
          </TouchableOpacity>
        </Animated.View>

        {mainTab === "current" ? (
          <>
            {/* Net Total Card */}
            <Animated.View entering={FadeInDown.delay(150)}>
              <Card variant="filled" style={styles.netTotalCard}>
                <Text style={styles.netTotalLabel}>Net Total</Text>
                <Text
                  style={[
                    styles.netTotalAmount,
                    { color: netTotal >= 0 ? Colors.income : Colors.expense },
                  ]}
                >
                  {netTotal >= 0 ? "+" : "-"}{formatCurrency(Math.abs(netTotal))}
                </Text>
                <Text style={styles.transactionCount}>
                  {totalTransactions} transactions
                </Text>
              </Card>
            </Animated.View>

            {/* Expense / Income Breakdown */}
            <Animated.View entering={FadeInDown.delay(200)}>
              <Card variant="filled" style={styles.breakdownCard}>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>Expense</Text>
                  <Text style={styles.breakdownCount}>(×{expenseCount})</Text>
                  <View style={styles.breakdownLine} />
                  <Text style={[styles.breakdownAmount, { color: Colors.expense }]}>
                    ₹{totalExpense.toLocaleString()}
                  </Text>
                </View>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>Income</Text>
                  <Text style={styles.breakdownCount}>(×{incomeCount})</Text>
                  <View style={styles.breakdownLine} />
                  <Text style={[styles.breakdownAmount, { color: Colors.income }]}>
                    ₹{totalIncome.toLocaleString()}
                  </Text>
                </View>
              </Card>
            </Animated.View>

            {/* Spending Chart */}
            {dailyData.length > 0 ? (
              <Animated.View entering={FadeInDown.delay(250)}>
                <Card variant="filled" style={styles.chartCard}>
                  <SpendingChart 
                    data={dailyData.map(d => d.expense)} 
                    labels={dailyData.map(d => d.date.slice(5))}
                    height={180} 
                  />
                </Card>
              </Animated.View>
            ) : (
              <Animated.View entering={FadeInDown.delay(250)}>
                <Card variant="outlined" style={styles.emptyChartCard}>
                  <Ionicons name="bar-chart-outline" size={48} color={Colors.text.muted} />
                  <Text style={styles.emptyChartText}>No spending data for this period</Text>
                  <Text style={styles.emptyChartSubtext}>Add transactions to see your trends</Text>
                </Card>
              </Animated.View>
            )}

            {/* Outgoing / Incoming Toggle */}
            <Animated.View entering={FadeInDown.delay(300)} style={styles.flowToggleContainer}>
              <TouchableOpacity
                style={[styles.flowTab, flowType === "outgoing" && styles.flowTabActive]}
                onPress={() => setFlowType("outgoing")}
              >
                <Ionicons
                  name="arrow-down"
                  size={14}
                  color={flowType === "outgoing" ? Colors.expense : Colors.text.muted}
                />
                <Text style={[styles.flowTabText, flowType === "outgoing" && styles.flowTabTextActive]}>
                  Outgoing
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.flowTab, flowType === "incoming" && styles.flowTabActive]}
                onPress={() => setFlowType("incoming")}
              >
                <Ionicons
                  name="arrow-up"
                  size={14}
                  color={flowType === "incoming" ? Colors.income : Colors.text.muted}
                />
                <Text style={[styles.flowTabText, flowType === "incoming" && styles.flowTabTextActive]}>
                  Incoming
                </Text>
              </TouchableOpacity>
            </Animated.View>

            {/* Pie Chart */}
            {pieChartData.length > 0 && flowType === "outgoing" && (
              <Animated.View entering={FadeIn.delay(350)} style={styles.pieChartContainer}>
                <PieChart
                  data={pieChartData}
                  size={width * 0.5}
                  innerRadius={0.55}
                  showLabels={false}
                  showCenter={false}
                  showIcons={true}
                />
              </Animated.View>
            )}

            {/* Category List */}
            <Animated.View entering={FadeInDown.delay(400)}>
              {categoryData.map((cat, index) => (
                <TouchableOpacity
                  key={cat.key}
                  style={styles.categoryRow}
                  onPress={() => router.push(`/category/${cat.key}` as any)}
                >
                  <View style={styles.categoryLeft}>
                    <View style={[styles.categoryIconRing, { borderColor: cat.color }]}>
                      <View style={[styles.categoryIconInner, { backgroundColor: cat.color + "20" }]}>
                        <Ionicons name={cat.ionIcon as any} size={20} color={cat.color} />
                      </View>
                    </View>
                    <View style={styles.categoryInfo}>
                      <Text style={styles.categoryName}>{cat.label}</Text>
                      <Text style={styles.categoryPercent}>
                        {cat.percentage.toFixed(0)}% of outgoing
                      </Text>
                    </View>
                  </View>
                  <View style={styles.categoryRight}>
                    <Text style={[styles.categoryAmount, { color: Colors.expense }]}>
                      ▼ ₹{cat.amount.toLocaleString()}
                    </Text>
                    <Text style={styles.categoryCount}>
                      {cat.count} transaction{cat.count !== 1 ? "s" : ""}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </Animated.View>
          </>
        ) : (
          // History Tab - Monthly breakdown
          <Animated.View entering={FadeIn} style={styles.historyContainer}>
            <Text style={styles.historyTitle}>Monthly History</Text>
            {(() => {
              // Calculate monthly totals from all transactions
              const monthlyData: Record<string, { income: number; expense: number; count: number }> = {};
              
              transactions.forEach((t) => {
                const date = new Date(t.date);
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
              
              const months = Object.entries(monthlyData)
                .sort(([a], [b]) => b.localeCompare(a)) // Sort newest first
                .slice(0, 12); // Last 12 months
              
              if (months.length === 0) {
                return (
                  <Card variant="outlined" style={styles.emptyHistoryCard}>
                    <Ionicons name="calendar-outline" size={48} color={Colors.text.muted} />
                    <Text style={styles.emptyHistoryText}>No transaction history yet</Text>
                  </Card>
                );
              }
              
              return months.map(([monthKey, data]) => {
                const [year, month] = monthKey.split('-');
                const date = new Date(parseInt(year), parseInt(month) - 1);
                const monthName = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                const net = data.income - data.expense;
                
                return (
                  <Card key={monthKey} variant="filled" style={styles.monthCard}>
                    <View style={styles.monthHeader}>
                      <Text style={styles.monthName}>{monthName}</Text>
                      <Text style={styles.monthCount}>{data.count} transactions</Text>
                    </View>
                    <View style={styles.monthStats}>
                      <View style={styles.monthStat}>
                        <Ionicons name="arrow-down" size={14} color={Colors.income} />
                        <Text style={[styles.monthAmount, { color: Colors.income }]}>
                          ₹{data.income.toLocaleString()}
                        </Text>
                      </View>
                      <View style={styles.monthStat}>
                        <Ionicons name="arrow-up" size={14} color={Colors.expense} />
                        <Text style={[styles.monthAmount, { color: Colors.expense }]}>
                          ₹{data.expense.toLocaleString()}
                        </Text>
                      </View>
                      <View style={styles.monthStat}>
                        <Text style={[styles.monthNet, { color: net >= 0 ? Colors.income : Colors.expense }]}>
                          {net >= 0 ? '+' : ''}₹{net.toLocaleString()}
                        </Text>
                      </View>
                    </View>
                  </Card>
                );
              });
            })()}
          </Animated.View>
        )}
      </ScrollView>

      {/* Time Selection Modal */}
      <Modal visible={showTimeModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTimeModal(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Time Period</Text>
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
                  <Ionicons name="checkmark" size={20} color={Colors.primary.main} />
                )}
              </TouchableOpacity>
            ))}
          </View>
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
    borderRadius: 20,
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
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 100,
  },
  mainTabsContainer: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: 4,
    marginBottom: Spacing.md,
  },
  mainTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
  },
  mainTabActive: {
    backgroundColor: Colors.surface.containerHigh,
  },
  mainTabText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  mainTabTextActive: {
    color: Colors.text.primary,
    fontWeight: "600",
  },
  timeSelectorRow: {
    marginBottom: Spacing.lg,
  },
  timeSelector: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.surface.container,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    alignSelf: "flex-start",
  },
  timeSelectorText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    flex: 1,
  },
  netTotalCard: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    marginBottom: Spacing.md,
  },
  netTotalLabel: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
    marginBottom: Spacing.xs,
  },
  netTotalAmount: {
    fontSize: 32,
    fontWeight: "700",
    marginBottom: Spacing.xs,
  },
  transactionCount: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  breakdownCard: {
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.md,
  },
  breakdownRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  breakdownLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
    minWidth: 70,
  },
  breakdownCount: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginLeft: Spacing.xs,
  },
  breakdownLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.md,
  },
  breakdownAmount: {
    ...Typography.bodyLarge,
    fontWeight: "600",
  },
  chartCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  flowToggleContainer: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: 4,
    marginBottom: Spacing.lg,
  },
  flowTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
  },
  flowTabActive: {
    backgroundColor: Colors.surface.containerHigh,
  },
  flowTabText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  flowTabTextActive: {
    color: Colors.text.primary,
    fontWeight: "600",
  },
  pieChartContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  categoryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  categoryIconRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryIconInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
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
    fontWeight: "600",
  },
  categoryCount: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  historyTitle: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    marginTop: Spacing.xl,
    textAlign: "center",
  },
  historySubtitle: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
    width: "100%",
    maxWidth: 320,
  },
  modalTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: Shape.md,
  },
  modalOptionActive: {
    backgroundColor: Colors.primary.main + "20",
  },
  modalOptionText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
  },
  modalOptionTextActive: {
    color: Colors.primary.main,
    fontWeight: "600",
  },
  // History Tab Styles
  historyContainer: {
    paddingBottom: Spacing.xl,
  },
  monthCard: {
    marginBottom: Spacing.md,
    padding: Spacing.lg,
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
    fontWeight: "600",
  },
  monthCount: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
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
    fontWeight: "700",
  },
  emptyHistoryCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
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
  },
  emptyChartText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
    textAlign: "center",
  },
  emptyChartSubtext: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textAlign: "center",
  },
});
