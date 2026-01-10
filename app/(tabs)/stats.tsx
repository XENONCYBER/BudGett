import { BarChart } from "@/components/charts/BarChart";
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
import { LinearGradient } from "expo-linear-gradient";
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
import Animated, {
    FadeIn,
    FadeInDown,
    FadeInUp,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

type TimeRange = "1W" | "1M" | "3M" | "6M" | "1Y" | "ALL";
type ViewMode = "expenses" | "income" | "both";
type AnalyticsTab = "overview" | "trends" | "categories" | "comparison";

interface FilterState {
  categories: CategoryKey[];
  viewMode: ViewMode;
  compareWithPrevious: boolean;
}

export default function StatisticsScreen() {
  const insets = useSafeAreaInsets();
  const { transactions } = useTransactionStore();
  const { formatCurrency } = useSettingsStore();
  const [selectedRange, setSelectedRange] = useState<TimeRange>("1M");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    categories: [],
    viewMode: "both",
    compareWithPrevious: false,
  });
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("overview");

  // Calculate time-filtered data
  const {
    categoryData,
    totalExpense,
    totalIncome,
    pieChartData,
    dailyData,
    previousPeriodData,
  } = useMemo(() => {
    const now = new Date();
    const startDate = new Date();
    const prevStartDate = new Date();
    const prevEndDate = new Date();

    // Determine start date based on range
    switch (selectedRange) {
      case "1W":
        startDate.setDate(now.getDate() - 7);
        prevStartDate.setDate(now.getDate() - 14);
        prevEndDate.setDate(now.getDate() - 7);
        break;
      case "1M":
        startDate.setMonth(now.getMonth() - 1);
        prevStartDate.setMonth(now.getMonth() - 2);
        prevEndDate.setMonth(now.getMonth() - 1);
        break;
      case "3M":
        startDate.setMonth(now.getMonth() - 3);
        prevStartDate.setMonth(now.getMonth() - 6);
        prevEndDate.setMonth(now.getMonth() - 3);
        break;
      case "6M":
        startDate.setMonth(now.getMonth() - 6);
        prevStartDate.setMonth(now.getMonth() - 12);
        prevEndDate.setMonth(now.getMonth() - 6);
        break;
      case "1Y":
        startDate.setFullYear(now.getFullYear() - 1);
        prevStartDate.setFullYear(now.getFullYear() - 2);
        prevEndDate.setFullYear(now.getFullYear() - 1);
        break;
      case "ALL":
        startDate.setFullYear(2000);
        prevStartDate.setFullYear(1990);
        prevEndDate.setFullYear(2000);
        break;
    }

    // Aggregate data
    const categoryTotals: Record<string, number> = {};
    const dailyTotals: Record<string, { income: number; expense: number }> = {};
    let expenseTotal = 0;
    let incomeTotal = 0;

    // Previous period totals for comparison
    let prevExpenseTotal = 0;
    let prevIncomeTotal = 0;

    transactions.forEach((t) => {
      const tDate = new Date(t.date);
      const cat = t.category || "other";

      // Check category filter
      if (
        filters.categories.length > 0 &&
        !filters.categories.includes(cat as CategoryKey)
      ) {
        return;
      }

      // Current period
      if (tDate >= startDate && tDate <= now) {
        const dateKey = tDate.toISOString().split("T")[0];

        if (!dailyTotals[dateKey]) {
          dailyTotals[dateKey] = { income: 0, expense: 0 };
        }

        if (
          t.amount < 0 &&
          (filters.viewMode === "expenses" || filters.viewMode === "both")
        ) {
          // Expense
          const amount = Math.abs(t.amount);
          categoryTotals[cat] = (categoryTotals[cat] || 0) + amount;
          expenseTotal += amount;
          dailyTotals[dateKey].expense += amount;
        } else if (
          t.amount > 0 &&
          (filters.viewMode === "income" || filters.viewMode === "both")
        ) {
          // Income
          incomeTotal += t.amount;
          dailyTotals[dateKey].income += t.amount;
        }
      }

      // Previous period (for comparison)
      if (
        filters.compareWithPrevious &&
        tDate >= prevStartDate &&
        tDate < prevEndDate
      ) {
        if (t.amount < 0) {
          prevExpenseTotal += Math.abs(t.amount);
        } else {
          prevIncomeTotal += t.amount;
        }
      }
    });

    // Convert category totals to array
    const catData = Object.keys(categoryTotals)
      .map((catKey) => ({
        key: catKey,
        amount: categoryTotals[catKey],
        percentage:
          expenseTotal > 0 ? (categoryTotals[catKey] / expenseTotal) * 100 : 0,
        ...(Categories[catKey as keyof typeof Categories] || Categories.other),
      }))
      .sort((a, b) => b.amount - a.amount);

    // Pie chart data
    const pieData: PieChartData[] = catData.slice(0, 6).map((cat) => ({
      label: cat.label,
      value: cat.amount,
      color: cat.color,
    }));

    // If there are more than 6 categories, combine the rest as "Other"
    if (catData.length > 6) {
      const otherAmount = catData
        .slice(6)
        .reduce((sum, c) => sum + c.amount, 0);
      pieData.push({
        label: "Other",
        value: otherAmount,
        color: "#888888",
      });
    }

    // Daily data for trend
    const daily = Object.entries(dailyTotals)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      categoryData: catData,
      totalExpense: expenseTotal,
      totalIncome: incomeTotal,
      pieChartData: pieData,
      dailyData: daily,
      previousPeriodData: {
        expense: prevExpenseTotal,
        income: prevIncomeTotal,
      },
    };
  }, [transactions, selectedRange, filters]);

  // Filter transactions by selected category
  const filteredTransactions = useMemo(() => {
    if (!selectedCategory) return [];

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

    return transactions
      .filter((t) => {
        const tDate = new Date(t.date);
        return (
          t.category === selectedCategory &&
          tDate >= startDate &&
          tDate <= now &&
          t.amount < 0
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [transactions, selectedCategory, selectedRange]);

  const netAmount = totalIncome - totalExpense;

  // Calculate percentage change from previous period
  const expenseChange =
    previousPeriodData.expense > 0
      ? ((totalExpense - previousPeriodData.expense) /
          previousPeriodData.expense) *
        100
      : 0;
  const incomeChange =
    previousPeriodData.income > 0
      ? ((totalIncome - previousPeriodData.income) /
          previousPeriodData.income) *
        100
      : 0;

  const activeFilterCount =
    filters.categories.length +
    (filters.viewMode !== "both" ? 1 : 0) +
    (filters.compareWithPrevious ? 1 : 0);

  const toggleCategoryFilter = (cat: CategoryKey) => {
    setFilters((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const resetFilters = () => {
    setFilters({
      categories: [],
      viewMode: "both",
      compareWithPrevious: false,
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <Animated.View entering={FadeInDown.delay(50)} style={styles.header}>
        <Text style={styles.title}>Analytics</Text>
        <TouchableOpacity
          style={[
            styles.filterIconBtn,
            activeFilterCount > 0 && styles.filterIconBtnActive,
          ]}
          onPress={() => setShowFilterModal(true)}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={
              activeFilterCount > 0 ? Colors.primary.main : Colors.text.primary
            }
          />
          {activeFilterCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Time Range Filters */}
        <Animated.View entering={FadeInDown.delay(100)}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {(["1W", "1M", "3M", "6M", "1Y", "ALL"] as TimeRange[]).map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.filterChip,
                  selectedRange === r && styles.filterChipActive,
                ]}
                onPress={() => setSelectedRange(r)}
              >
                <Text
                  style={[
                    styles.filterText,
                    selectedRange === r && styles.filterTextActive,
                  ]}
                >
                  {r === "ALL" ? "All Time" : r}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </Animated.View>

        {/* Analytics Tab Selector */}
        <Animated.View entering={FadeInDown.delay(120)}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabRow}
          >
            {(["overview", "trends", "categories", "comparison"] as AnalyticsTab[]).map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.tabBtn,
                  activeTab === tab && styles.tabBtnActive,
                ]}
                onPress={() => setActiveTab(tab)}
              >
                <Ionicons
                  name={
                    tab === "overview"
                      ? "pie-chart"
                      : tab === "trends"
                      ? "trending-up"
                      : tab === "categories"
                      ? "bar-chart"
                      : "git-compare"
                  }
                  size={16}
                  color={activeTab === tab ? "#FFF" : Colors.text.muted}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab && styles.tabTextActive,
                  ]}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </Animated.View>

        {/* Summary Cards */}
        <Animated.View
          entering={FadeInDown.delay(150)}
          style={styles.summaryRow}
        >
          <LinearGradient
            colors={["rgba(74, 222, 128, 0.15)", "rgba(74, 222, 128, 0.05)"]}
            style={styles.summaryCard}
          >
            <Ionicons
              name="arrow-down-circle"
              size={24}
              color={Colors.income}
            />
            <Text style={styles.summaryLabel}>Income</Text>
            <Text style={[styles.summaryAmount, { color: Colors.income }]}>
              {formatCurrency(totalIncome)}
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={["rgba(255, 0, 84, 0.15)", "rgba(255, 0, 84, 0.05)"]}
            style={styles.summaryCard}
          >
            <Ionicons name="arrow-up-circle" size={24} color={Colors.expense} />
            <Text style={styles.summaryLabel}>Expense</Text>
            <Text style={[styles.summaryAmount, { color: Colors.expense }]}>
              {formatCurrency(totalExpense)}
            </Text>
          </LinearGradient>
        </Animated.View>

        {/* Net Amount */}
        <Animated.View entering={FadeInDown.delay(200)}>
          <Card variant="filled" style={styles.netCard}>
            <View style={styles.netRow}>
              <Text style={styles.netLabel}>Net Balance</Text>
              <Text
                style={[
                  styles.netAmount,
                  { color: netAmount >= 0 ? Colors.income : Colors.expense },
                ]}
              >
                {netAmount >= 0 ? "+" : ""}
                {formatCurrency(netAmount)}
              </Text>
            </View>
            <View style={styles.savingsBar}>
              <View
                style={[
                  styles.savingsProgress,
                  {
                    width:
                      totalIncome > 0
                        ? `${Math.min(
                            (totalExpense / totalIncome) * 100,
                            100
                          )}%`
                        : "0%",
                    backgroundColor:
                      totalExpense / totalIncome > 0.8
                        ? Colors.expense
                        : Colors.income,
                  },
                ]}
              />
            </View>
            <Text style={styles.savingsText}>
              {totalIncome > 0
                ? `${((1 - totalExpense / totalIncome) * 100).toFixed(
                    0
                  )}% savings rate`
                : "No income recorded"}
            </Text>
          </Card>
        </Animated.View>

        {/* Pie Chart */}
        {pieChartData.length > 0 && (
          <Animated.View entering={FadeInDown.delay(250)}>
            <Card variant="filled" style={styles.chartCard}>
              <Text style={styles.sectionTitle}>Spending Distribution</Text>
              <View style={styles.pieContainer}>
                <PieChart
                  data={pieChartData}
                  size={width * 0.5}
                  innerRadius={width * 0.15}
                />
              </View>
            </Card>
          </Animated.View>
        )}

        {/* Trends Tab - Spending Over Time */}
        {activeTab === "trends" && dailyData.length > 0 && (
          <Animated.View entering={FadeInDown.delay(250)}>
            <Card variant="filled" style={styles.card}>
              <Text style={styles.sectionTitle}>Spending Trend</Text>
              <View style={{ marginTop: Spacing.md }}>
                <SpendingChart
                  data={dailyData.map((d) => d.expense)}
                  labels={dailyData.map((d) => {
                    const date = new Date(d.date);
                    return date.getDate().toString();
                  })}
                  height={150}
                />
              </View>
              <View style={styles.trendLegend}>
                <View style={styles.trendLegendItem}>
                  <View style={[styles.trendDot, { backgroundColor: Colors.primary.main }]} />
                  <Text style={styles.trendLegendText}>Daily Expenses</Text>
                </View>
              </View>
            </Card>
          </Animated.View>
        )}

        {/* Categories Tab - Bar Chart Comparison */}
        {activeTab === "categories" && categoryData.length > 0 && (
          <Animated.View entering={FadeInDown.delay(250)}>
            <Card variant="filled" style={styles.card}>
              <Text style={styles.sectionTitle}>Category Comparison</Text>
              <View style={{ marginTop: Spacing.md }}>
                <BarChart
                  data={categoryData.slice(0, 8).map((cat) => ({
                    label: cat.label.length > 10 ? cat.label.slice(0, 8) + "..." : cat.label,
                    value: cat.amount,
                    color: cat.color,
                  }))}
                  height={250}
                  horizontal
                  formatValue={(v) => formatCurrency(v)}
                />
              </View>
            </Card>
          </Animated.View>
        )}

        {/* Comparison Tab */}
        {activeTab === "comparison" && (
          <Animated.View entering={FadeInDown.delay(250)}>
            <Card variant="filled" style={styles.card}>
              <Text style={styles.sectionTitle}>Period Comparison</Text>
              
              <View style={styles.comparisonGrid}>
                <View style={styles.comparisonItem}>
                  <Text style={styles.comparisonLabel}>Current Expenses</Text>
                  <Text style={[styles.comparisonValue, { color: Colors.expense }]}>
                    {formatCurrency(totalExpense)}
                  </Text>
                </View>
                <View style={styles.comparisonItem}>
                  <Text style={styles.comparisonLabel}>Previous Period</Text>
                  <Text style={[styles.comparisonValue, { color: Colors.text.muted }]}>
                    {formatCurrency(previousPeriodData.expense)}
                  </Text>
                </View>
              </View>

              {previousPeriodData.expense > 0 && (
                <View style={styles.changeIndicator}>
                  <Ionicons
                    name={totalExpense > previousPeriodData.expense ? "arrow-up" : "arrow-down"}
                    size={20}
                    color={totalExpense > previousPeriodData.expense ? Colors.expense : Colors.income}
                  />
                  <Text
                    style={[
                      styles.changeText,
                      { color: totalExpense > previousPeriodData.expense ? Colors.expense : Colors.income },
                    ]}
                  >
                    {Math.abs(
                      ((totalExpense - previousPeriodData.expense) / previousPeriodData.expense) * 100
                    ).toFixed(1)}
                    % {totalExpense > previousPeriodData.expense ? "more" : "less"} than last period
                  </Text>
                </View>
              )}
            </Card>
          </Animated.View>
        )}

        {/* Category Breakdown */}
        <Animated.View entering={FadeInUp.delay(300)}>
          <Card variant="filled" style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Category Breakdown</Text>
              {selectedCategory && (
                <TouchableOpacity onPress={() => setSelectedCategory(null)}>
                  <Text style={styles.clearFilter}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>

            {categoryData.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons
                  name="pie-chart-outline"
                  size={48}
                  color={Colors.text.muted}
                />
                <Text style={styles.emptyText}>No expenses in this period</Text>
              </View>
            ) : (
              categoryData.map((cat, index) => (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() =>
                    setSelectedCategory(
                      selectedCategory === cat.key ? null : cat.key
                    )
                  }
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.catRow,
                      selectedCategory === cat.key && styles.catRowSelected,
                    ]}
                  >
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: cat.color + "20" },
                      ]}
                    >
                      <Ionicons
                        name={cat.ionIcon as any}
                        size={24}
                        color={cat.color}
                      />
                    </View>

                    <View style={styles.catInfo}>
                      <View style={styles.catHeader}>
                        <Text style={styles.catName}>{cat.label}</Text>
                        <Text style={styles.catAmount}>
                          {formatCurrency(cat.amount)}
                        </Text>
                      </View>

                      {/* Progress Bar */}
                      <View style={styles.progressContainer}>
                        <View
                          style={[
                            styles.progressBar,
                            {
                              width: `${cat.percentage}%`,
                              backgroundColor: cat.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.percentage}>
                        {cat.percentage.toFixed(1)}%
                      </Text>
                    </View>
                  </View>

                  {index < categoryData.length - 1 && (
                    <View style={styles.divider} />
                  )}
                </TouchableOpacity>
              ))
            )}
          </Card>
        </Animated.View>

        {/* Selected Category Transactions */}
        {selectedCategory && filteredTransactions.length > 0 && (
          <Animated.View entering={FadeInUp.delay(100)}>
            <Card variant="outlined" style={styles.card}>
              <Text style={styles.sectionTitle}>
                Recent{" "}
                {Categories[selectedCategory as keyof typeof Categories]
                  ?.label || "Other"}{" "}
                Transactions
              </Text>
              {filteredTransactions.map((t, index) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => router.push(`/transaction/${t.id}`)}
                  style={styles.transactionRow}
                >
                  <View style={styles.transactionInfo}>
                    <Text style={styles.transactionTitle}>{t.title}</Text>
                    <Text style={styles.transactionDate}>
                      {new Date(t.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </Text>
                  </View>
                  <Text style={styles.transactionAmount}>
                    {formatCurrency(Math.abs(t.amount))}
                  </Text>
                </TouchableOpacity>
              ))}
            </Card>
          </Animated.View>
        )}

        {/* Spacer for bottom navigation */}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Advanced Filter Modal */}
      <Modal visible={showFilterModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowFilterModal(false)}
        >
          <Animated.View
            entering={FadeIn}
            style={styles.modalContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter Analytics</Text>
              <TouchableOpacity onPress={resetFilters}>
                <Text style={styles.resetText}>Reset</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* View Mode */}
              <Text style={styles.filterSectionTitle}>View Mode</Text>
              <View style={styles.viewModeRow}>
                {(["both", "expenses", "income"] as ViewMode[]).map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    style={[
                      styles.viewModeBtn,
                      filters.viewMode === mode && styles.viewModeBtnActive,
                    ]}
                    onPress={() =>
                      setFilters((prev) => ({ ...prev, viewMode: mode }))
                    }
                  >
                    <Text
                      style={[
                        styles.viewModeText,
                        filters.viewMode === mode && styles.viewModeTextActive,
                      ]}
                    >
                      {mode === "both"
                        ? "Both"
                        : mode === "expenses"
                        ? "Expenses"
                        : "Income"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Compare with Previous Period */}
              <TouchableOpacity
                style={styles.compareRow}
                onPress={() =>
                  setFilters((prev) => ({
                    ...prev,
                    compareWithPrevious: !prev.compareWithPrevious,
                  }))
                }
              >
                <View style={styles.compareInfo}>
                  <Ionicons
                    name="git-compare-outline"
                    size={20}
                    color={Colors.text.primary}
                  />
                  <Text style={styles.compareText}>
                    Compare with previous period
                  </Text>
                </View>
                <View
                  style={[
                    styles.checkbox,
                    filters.compareWithPrevious && styles.checkboxActive,
                  ]}
                >
                  {filters.compareWithPrevious && (
                    <Ionicons name="checkmark" size={14} color="#FFF" />
                  )}
                </View>
              </TouchableOpacity>

              {/* Category Filters */}
              <Text style={styles.filterSectionTitle}>Categories</Text>
              <View style={styles.categoryGrid}>
                {(Object.keys(Categories) as CategoryKey[]).map((catKey) => {
                  const cat = Categories[catKey];
                  const isSelected = filters.categories.includes(catKey);
                  return (
                    <TouchableOpacity
                      key={catKey}
                      style={[
                        styles.categoryChip,
                        isSelected && {
                          backgroundColor: cat.color + "30",
                          borderColor: cat.color,
                        },
                      ]}
                      onPress={() => toggleCategoryFilter(catKey)}
                    >
                      <Ionicons
                        name={cat.ionIcon as any}
                        size={16}
                        color={isSelected ? cat.color : Colors.text.muted}
                      />
                      <Text
                        style={[
                          styles.categoryLabel,
                          isSelected && { color: cat.color },
                        ]}
                      >
                        {cat.label}
                      </Text>
                      {isSelected && (
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={cat.color}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            {/* Apply Button */}
            <TouchableOpacity
              style={styles.applyBtn}
              onPress={() => setShowFilterModal(false)}
            >
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </Animated.View>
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
  filterIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.text.primary,
  },
  content: {
    padding: Spacing.lg,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.xs,
  },
  filterChip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.container,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  filterChipActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  filterText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  filterTextActive: {
    color: "#FFF",
    fontWeight: "600",
  },
  tabRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.xs,
  },
  tabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  tabBtnActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  tabText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  tabTextActive: {
    color: "#FFF",
    fontWeight: "600",
  },
  // Trend chart styles
  trendLegend: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.md,
    gap: Spacing.lg,
  },
  trendLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  trendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  trendLegendText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  // Comparison tab styles
  comparisonGrid: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  comparisonItem: {
    flex: 1,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
    alignItems: "center",
  },
  comparisonLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: Spacing.xs,
  },
  comparisonValue: {
    ...Typography.headlineMedium,
    fontWeight: "700",
  },
  changeIndicator: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
  },
  changeText: {
    ...Typography.bodyMedium,
    fontWeight: "600",
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  summaryCard: {
    flex: 1,
    padding: Spacing.lg,
    borderRadius: Shape.lg,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
  },
  summaryLabel: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    marginTop: Spacing.sm,
  },
  summaryAmount: {
    ...Typography.titleLarge,
    fontWeight: "700",
    marginTop: Spacing.xs,
  },
  netCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  netRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  netLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
  },
  netAmount: {
    ...Typography.headlineSmall,
    fontWeight: "700",
  },
  savingsBar: {
    height: 6,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: Spacing.sm,
  },
  savingsProgress: {
    height: "100%",
    borderRadius: 3,
  },
  savingsText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    textAlign: "center",
  },
  chartCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    alignItems: "center",
  },
  pieContainer: {
    marginTop: Spacing.md,
  },
  card: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  clearFilter: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
  },
  catRow: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: Shape.md,
  },
  catRowSelected: {
    backgroundColor: Colors.primary.main + "15",
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: {
    fontSize: 24,
  },
  catInfo: {
    flex: 1,
    justifyContent: "center",
  },
  catHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  catName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  catAmount: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  progressContainer: {
    height: 4,
    backgroundColor: Colors.surface.containerHighest,
    borderRadius: 2,
    overflow: "hidden",
    marginBottom: 2,
  },
  progressBar: {
    height: "100%",
    borderRadius: 2,
  },
  percentage: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    textAlign: "right",
  },
  divider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginVertical: Spacing.sm,
    marginLeft: 64,
  },
  emptyText: {
    textAlign: "center",
    color: Colors.text.muted,
    ...Typography.bodyMedium,
    marginTop: Spacing.md,
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  transactionInfo: {
    flex: 1,
  },
  transactionTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  transactionDate: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  transactionAmount: {
    ...Typography.bodyMedium,
    color: Colors.expense,
    fontWeight: "600",
  },
  // Filter Modal Styles
  filterIconBtnActive: {
    borderWidth: 1,
    borderColor: Colors.primary.main,
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: {
    ...Typography.labelSmall,
    color: "#FFF",
    fontSize: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  resetText: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
  },
  modalScroll: {
    paddingHorizontal: Spacing.xl,
    maxHeight: 400,
  },
  filterSectionTitle: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  viewModeRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  viewModeBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  viewModeBtnActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  viewModeText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  viewModeTextActive: {
    color: "#FFF",
    fontWeight: "600",
  },
  compareRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
    padding: Spacing.lg,
    marginTop: Spacing.lg,
  },
  compareInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  compareText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
    borderWidth: 1,
    borderColor: Colors.outline,
    gap: Spacing.xs,
  },
  categoryIcon: {
    fontSize: 16,
  },
  categoryLabel: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  applyBtn: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.lg,
    backgroundColor: Colors.primary.main,
    paddingVertical: Spacing.lg,
    borderRadius: Shape.lg,
    alignItems: "center",
  },
  applyBtnText: {
    ...Typography.labelLarge,
    color: "#FFF",
    fontWeight: "600",
  },
});
