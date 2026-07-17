import { MonthPicker } from "@/components/activity/MonthPicker";
import { TransactionCard } from "@/components/transaction/TransactionCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Card } from "@/components/ui/GlassCard";
import {
  Categories,
  CategoryKey,
  Colors,
  GroupPosition,
  Shape,
  Spacing,
  Typography,
  groupPositionFor,
  groupedCorners,
  groupedCornersH,
} from "@/constants/theme";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { File, Paths } from "expo-file-system";
import { router } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

type FilterType = "all" | "expenses" | "income" | "settlements";
type TimePeriod = "all" | "today" | "week" | "month" | "year" | "custom";

interface DateRange {
  start: Date | null;
  end: Date | null;
}

interface Filters {
  type: FilterType;
  timePeriod: TimePeriod;
  dateRange: DateRange;
  categories: CategoryKey[];
  minAmount: number | null;
  maxAmount: number | null;
}

const DEFAULT_FILTERS: Filters = {
  type: "all",
  timePeriod: "all",
  dateRange: { start: null, end: null },
  categories: [],
  minAmount: null,
  maxAmount: null,
};

export default function ActivityScreen() {
  const insets = useSafeAreaInsets();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date());

  const { transactions, settlements } = useTransactionStore();
  const { formatCurrency } = useSettingsStore();

  // Calculate date range based on time period
  const getDateRange = (period: TimePeriod): DateRange => {
    const now = new Date();
    const start = new Date();

    switch (period) {
      case "today":
        start.setHours(0, 0, 0, 0);
        return { start, end: now };
      case "week":
        start.setDate(now.getDate() - 7);
        return { start, end: now };
      case "month":
        start.setMonth(now.getMonth() - 1);
        return { start, end: now };
      case "year":
        start.setFullYear(now.getFullYear() - 1);
        return { start, end: now };
      case "custom":
        return filters.dateRange;
      default:
        return { start: null, end: null };
    }
  };

  // Apply all filters
  const filteredActivity = useMemo(() => {
    // Combine transactions and settlements
    let allActivity = [
      ...transactions.map((t) => ({
        ...t,
        activityType: "transaction" as const,
        isExpense: t.amount < 0 || t.type === "expense",
      })),
      ...settlements.map((s) => ({
        ...s,
        activityType: "settlement" as const,
        date: s.timestamp,
        title: `Settlement with ${s.receiverName || "friend"}`,
        category: "other" as CategoryKey,
        isExpense: false,
      })),
    ];

    // Filter by type
    if (filters.type !== "all") {
      allActivity = allActivity.filter((item) => {
        if (filters.type === "expenses")
          return item.activityType === "transaction" && item.isExpense;
        if (filters.type === "income")
          return item.activityType === "transaction" && !item.isExpense;
        if (filters.type === "settlements")
          return item.activityType === "settlement";
        return true;
      });
    }

    // Filter by date range
    const dateRange = getDateRange(filters.timePeriod);
    if (dateRange.start || dateRange.end) {
      allActivity = allActivity.filter((item) => {
        const itemDate = new Date(item.date);
        if (dateRange.start && itemDate < dateRange.start) return false;
        if (dateRange.end && itemDate > dateRange.end) return false;
        return true;
      });
    }

    // Filter by categories
    if (filters.categories.length > 0) {
      allActivity = allActivity.filter((item) => {
        if (item.activityType === "settlement") return true;
        return filters.categories.includes(item.category as CategoryKey);
      });
    }

    // Filter by amount range
    if (filters.minAmount !== null || filters.maxAmount !== null) {
      allActivity = allActivity.filter((item) => {
        const amount = Math.abs(item.amount);
        if (filters.minAmount !== null && amount < filters.minAmount)
          return false;
        if (filters.maxAmount !== null && amount > filters.maxAmount)
          return false;
        return true;
      });
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      allActivity = allActivity.filter((item) => {
        const title = item.title?.toLowerCase() || "";
        const category =
          item.activityType === "transaction"
            ? (
                Categories[item.category as CategoryKey]?.label || ""
              ).toLowerCase()
            : "";
        return title.includes(query) || category.includes(query);
      });
    }

    // Sort by date
    return allActivity.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [transactions, settlements, filters, searchQuery]);

  // Filter by selected month (for month picker mode)
  const monthFilteredActivity = useMemo(() => {
    return filteredActivity.filter((item) => {
      const itemDate = new Date(item.date);
      return (
        itemDate.getMonth() === selectedMonth.getMonth() &&
        itemDate.getFullYear() === selectedMonth.getFullYear()
      );
    });
  }, [filteredActivity, selectedMonth]);

  // Monthly stats for the picker
  const monthlyStats = useMemo(() => {
    const expense = monthFilteredActivity
      .filter((i) => i.activityType === "transaction" && i.isExpense)
      .reduce((sum, i) => sum + Math.abs(i.amount), 0);

    const income = monthFilteredActivity
      .filter((i) => i.activityType === "transaction" && !i.isExpense)
      .reduce((sum, i) => sum + i.amount, 0);

    return { income, expense };
  }, [monthFilteredActivity]);

  // Group by date with better formatting
  const groupedActivity = useMemo(() => {
    const groups: Record<
      string,
      { items: typeof monthFilteredActivity; dateObj: Date; expenseTotal: number }
    > = {};

    monthFilteredActivity.forEach((item) => {
      const date = new Date(item.date);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      // Create a consistent date key for grouping
      const dateStr = date.toDateString();

      // Format display label
      let displayLabel: string;
      if (date.toDateString() === today.toDateString()) {
        displayLabel = "Today";
      } else if (date.toDateString() === yesterday.toDateString()) {
        displayLabel = "Yesterday";
      } else {
        // Format: "Wednesday, January 7"
        displayLabel = date.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year:
            date.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
        });
      }

      if (!groups[displayLabel]) {
        groups[displayLabel] = { items: [], dateObj: date, expenseTotal: 0 };
      }
      groups[displayLabel].items.push(item);
      if (item.activityType === "transaction" && item.isExpense) {
        groups[displayLabel].expenseTotal += Math.abs(item.amount);
      }
    });

    return groups;
  }, [monthFilteredActivity]);

  // Calculate stats
  const stats = useMemo(() => {
    const totalExpense = monthFilteredActivity
      .filter((i) => i.activityType === "transaction" && i.isExpense)
      .reduce((sum, i) => sum + Math.abs(i.amount), 0);

    const totalIncome = monthFilteredActivity
      .filter((i) => i.activityType === "transaction" && !i.isExpense)
      .reduce((sum, i) => sum + i.amount, 0);

    return { totalExpense, totalIncome, count: monthFilteredActivity.length };
  }, [monthFilteredActivity]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filters.type !== "all") count++;
    if (filters.timePeriod !== "all") count++;
    if (filters.categories.length > 0) count++;
    if (filters.minAmount !== null || filters.maxAmount !== null) count++;
    return count;
  }, [filters]);

  // Dates for the month picker markers
  const transactionDates = useMemo(
    () => filteredActivity.map((item) => new Date(item.date)),
    [filteredActivity]
  );

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearchQuery("");
  };

  const exportToCSV = async () => {
    try {
      if (filteredActivity.length === 0) {
        Alert.alert(
          "No Data",
          "No transactions to export with current filters."
        );
        return;
      }

      // Create CSV header
      const headers = ["Date", "Title", "Category", "Type", "Amount"];

      // Create CSV rows
      const rows = filteredActivity.map((item) => {
        const date = new Date(item.date).toLocaleDateString();
        const title = (item.title || "").replace(/,/g, ";"); // Escape commas
        const category =
          item.activityType === "transaction"
            ? Categories[item.category as CategoryKey]?.label || "Other"
            : "Settlement";
        const type = item.isExpense ? "Expense" : "Income";
        const amount = Math.abs(item.amount).toFixed(2);

        return [date, title, category, type, amount].join(",");
      });

      // Combine header and rows
      const csvContent = [headers.join(","), ...rows].join("\n");

      // Generate filename with date
      const dateStr = new Date().toISOString().split("T")[0];
      const filename = `budgett_transactions_${dateStr}.csv`;

      // Create file using new expo-file-system API
      const file = new File(Paths.cache, filename);
      await file.write(csvContent);

      // Check if sharing is available
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert("Error", "Sharing is not available on this device.");
        return;
      }

      // Share file
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        dialogTitle: "Export Transactions",
        UTI: "public.comma-separated-values-text",
      });
    } catch (error) {
      console.error("Export error:", error);
      Alert.alert(
        "Export Failed",
        "Unable to export transactions. Please try again."
      );
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.header}>
        <Text style={styles.title}>Transactions</Text>
        <TouchableOpacity style={styles.exportBtn} onPress={exportToCSV}>
          <MaterialCommunityIcons
            name="download-outline"
            size={22}
            color={Colors.text.primary}
          />
        </TouchableOpacity>
      </Animated.View>

      {/* Search Bar */}
      <Animated.View
        entering={FadeInDown.delay(150).springify()}
        style={styles.searchContainer}
      >
        <View style={styles.searchBar}>
          <MaterialCommunityIcons name="magnify" size={20} color={Colors.text.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search transactions..."
            placeholderTextColor={Colors.text.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <MaterialCommunityIcons
                name="close-circle"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={[
            styles.filterBtn,
            activeFiltersCount > 0 && styles.filterBtnActive,
          ]}
          onPress={() => setShowFilterModal(true)}
        >
          <MaterialCommunityIcons
            name="tune-variant"
            size={20}
            color={activeFiltersCount > 0 ? Colors.primary.onMain : Colors.text.primary}
          />
          {activeFiltersCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFiltersCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>

      {/* Quick Filters — M3E connected button groups (like home Quick/Settle/Stats) */}
      <Animated.View entering={FadeInDown.delay(200).springify()}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickFilters}
        >
          <View style={styles.filterGroup}>
            {(["all", "expenses", "income", "settlements"] as FilterType[]).map(
              (type, i, arr) => {
                const active = filters.type === type;
                return (
                  <TouchableOpacity
                    key={type}
                    onPress={() => setFilters((f) => ({ ...f, type }))}
                    style={[
                      styles.quickFilterBtn,
                      groupedCornersH(groupPositionFor(i, arr.length)),
                      active && styles.quickFilterBtnActive,
                    ]}
                  >
                    {active && (
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color={Colors.secondary.onContainer}
                      />
                    )}
                    <Text
                      style={[
                        styles.quickFilterText,
                        active && styles.quickFilterTextActive,
                      ]}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>

          <View style={styles.filterGroup}>
            {(["today", "week", "month", "year"] as TimePeriod[]).map(
              (period, i, arr) => {
                const active = filters.timePeriod === period;
                return (
                  <TouchableOpacity
                    key={period}
                    onPress={() =>
                      setFilters((f) => ({
                        ...f,
                        timePeriod: period === f.timePeriod ? "all" : period,
                      }))
                    }
                    style={[
                      styles.quickFilterBtn,
                      groupedCornersH(groupPositionFor(i, arr.length)),
                      active && styles.quickFilterBtnActiveTime,
                    ]}
                  >
                    {active && (
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color={Colors.tertiary.onContainer}
                      />
                    )}
                    <Text
                      style={[
                        styles.quickFilterText,
                        active && styles.quickFilterTextActiveTime,
                      ]}
                    >
                      {period.charAt(0).toUpperCase() + period.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>
        </ScrollView>
      </Animated.View>

      {/* Stats Summary */}
      {activeFiltersCount > 0 && (
        <Animated.View entering={FadeInUp.springify()} style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>{stats.count} items</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <MaterialCommunityIcons name="arrow-bottom-left" size={14} color={Colors.income} />
            <Text style={[styles.statValue, { color: Colors.income }]}>
              {formatCurrency(stats.totalIncome)}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <MaterialCommunityIcons name="arrow-top-right" size={14} color={Colors.expense} />
            <Text style={[styles.statValue, { color: Colors.expense }]}>
              {formatCurrency(stats.totalExpense)}
            </Text>
          </View>
          <TouchableOpacity style={styles.clearBtn} onPress={clearFilters}>
            <MaterialCommunityIcons name="close" size={16} color={Colors.text.muted} />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Month Picker with Summary */}
      <MonthPicker
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
        monthlyStats={monthlyStats}
        formatCurrency={formatCurrency}
        transactionDates={transactionDates}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {Object.keys(groupedActivity).length === 0 ? (
          <Card variant="filled" style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="receipt-text-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>No activity this month</Text>
            <Text style={styles.emptySubtext}>
              {activeFiltersCount > 0 || searchQuery
                ? "Try adjusting your filters"
                : "Transactions will appear here"}
            </Text>
            {(activeFiltersCount > 0 || searchQuery) && (
              <TouchableOpacity
                style={styles.clearFiltersBtn}
                onPress={clearFilters}
              >
                <Text style={styles.clearFiltersText}>Clear Filters</Text>
              </TouchableOpacity>
            )}
          </Card>
        ) : (
          Object.entries(groupedActivity).map(([date, group], groupIndex) => (
            <Animated.View
              key={date}
              entering={FadeInDown.delay(100 + Math.min(groupIndex, 5) * 30).springify()}
              style={styles.dateGroup}
            >
              <View style={styles.dateHeader}>
                <Text style={styles.dateLabel}>{date}</Text>
                {group.expenseTotal > 0 && (
                  <View style={styles.dateSummaryChip}>
                    <MaterialCommunityIcons
                      name="arrow-top-right"
                      size={14}
                      color={Colors.expense}
                    />
                    <Text style={styles.dateSummary}>
                      {formatCurrency(group.expenseTotal)}
                    </Text>
                  </View>
                )}
              </View>
              {group.items.map((item, itemIndex) => {
                const pos = groupPositionFor(itemIndex, group.items.length);
                return item.activityType === "transaction" ? (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() =>
                      router.push({
                        pathname: "/transaction/[id]",
                        params: { id: item.id },
                      })
                    }
                  >
                    <TransactionCard
                      title={item.title || "Untitled"}
                      amount={item.amount}
                      category={item.category}
                      date={item.date}
                      isExpense={item.isExpense}
                      note={item.note}
                      participants={item.participants || []}
                      formatCurrency={formatCurrency}
                      groupPosition={pos}
                    />
                  </TouchableOpacity>
                ) : (
                  <SettlementCard
                    key={item.id}
                    item={item as any}
                    formatCurrency={formatCurrency}
                    groupPosition={pos}
                  />
                );
              })}
            </Animated.View>
          ))
        )}
      </ScrollView>

      {/* Advanced Filter Modal */}
      <FilterModal
        visible={showFilterModal}
        filters={filters}
        onClose={() => setShowFilterModal(false)}
        onApply={(newFilters) => {
          setFilters(newFilters);
          setShowFilterModal(false);
        }}
        onReset={() => {
          setFilters(DEFAULT_FILTERS);
          setShowFilterModal(false);
        }}
      />
    </View>
  );
}

function FilterModal({
  visible,
  filters,
  onClose,
  onApply,
  onReset,
}: {
  visible: boolean;
  filters: Filters;
  onClose: () => void;
  onApply: (filters: Filters) => void;
  onReset: () => void;
}) {
  const [localFilters, setLocalFilters] = useState(filters);
  const { formatCurrency } = useSettingsStore();

  React.useEffect(() => {
    if (visible) {
      setLocalFilters(filters);
    }
  }, [visible, filters]);

  const toggleCategory = (cat: CategoryKey) => {
    setLocalFilters((f) => ({
      ...f,
      categories: f.categories.includes(cat)
        ? f.categories.filter((c) => c !== cat)
        : [...f.categories, cat],
    }));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Advanced Filters</Text>
              <TouchableOpacity onPress={onClose}>
                <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Time Period */}
              <Text style={styles.filterSectionTitle}>Time Period</Text>
              <View style={styles.filterGrid}>
                {(
                  ["all", "today", "week", "month", "year"] as TimePeriod[]
                ).map((period) => (
                  <TouchableOpacity
                    key={period}
                    style={[
                      styles.filterChip,
                      localFilters.timePeriod === period &&
                        styles.filterChipActive,
                    ]}
                    onPress={() =>
                      setLocalFilters((f) => ({ ...f, timePeriod: period }))
                    }
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        localFilters.timePeriod === period &&
                          styles.filterChipTextActive,
                      ]}
                    >
                      {period === "all"
                        ? "All Time"
                        : period.charAt(0).toUpperCase() + period.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Categories */}
              <Text style={styles.filterSectionTitle}>Categories</Text>
              <View style={styles.categoryGrid}>
                {Object.entries(Categories).map(([key, cat]) => (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.categoryChip,
                      localFilters.categories.includes(key as CategoryKey) && {
                        backgroundColor: Colors.secondary.container,
                        borderRadius: Shape.lg,
                      },
                    ]}
                    onPress={() => toggleCategory(key as CategoryKey)}
                  >
                    <CategoryIcon
                      name={cat.ionIcon}
                      size={16}
                      color={
                        localFilters.categories.includes(key as CategoryKey)
                          ? Colors.secondary.onContainer
                          : Colors.text.secondary
                      }
                    />
                    <Text
                      style={[
                        styles.categoryLabel,
                        localFilters.categories.includes(
                          key as CategoryKey
                        ) && {
                          color: Colors.secondary.onContainer,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Amount Range */}
              <Text style={styles.filterSectionTitle}>Amount Range</Text>
              <View style={styles.amountRow}>
                <View style={styles.amountInput}>
                  <Text style={styles.amountLabel}>Min</Text>
                  <TextInput
                    style={styles.amountField}
                    placeholder="0"
                    placeholderTextColor={Colors.text.muted}
                    keyboardType="numeric"
                    value={localFilters.minAmount?.toString() || ""}
                    onChangeText={(v) =>
                      setLocalFilters((f) => ({
                        ...f,
                        minAmount: v ? parseFloat(v) : null,
                      }))
                    }
                  />
                </View>
                <Text style={styles.amountSeparator}>to</Text>
                <View style={styles.amountInput}>
                  <Text style={styles.amountLabel}>Max</Text>
                  <TextInput
                    style={styles.amountField}
                    placeholder="∞"
                    placeholderTextColor={Colors.text.muted}
                    keyboardType="numeric"
                    value={localFilters.maxAmount?.toString() || ""}
                    onChangeText={(v) =>
                      setLocalFilters((f) => ({
                        ...f,
                        maxAmount: v ? parseFloat(v) : null,
                      }))
                    }
                  />
                </View>
              </View>
            </ScrollView>

            {/* Actions */}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.resetBtn} onPress={onReset}>
                <Text style={styles.resetBtnText}>Reset All</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => onApply(localFilters)}
              >
                <Text style={styles.applyBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SettlementCard({
  item,
  formatCurrency,
  groupPosition = "single",
}: {
  item: any;
  formatCurrency: (n: number) => string;
  groupPosition?: GroupPosition;
}) {
  return (
    <View style={[styles.card, groupedCorners(groupPosition)]}>
      <View style={styles.cardRow}>
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: Colors.secondary.container },
          ]}
        >
          <MaterialCommunityIcons
            name="handshake"
            size={22}
            color={Colors.secondary.onContainer}
          />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>Settlement</Text>
          <Text style={styles.cardSub}>{item.status}</Text>
        </View>
        <Text style={[styles.cardAmount, { color: Colors.income }]}>
          {formatCurrency(item.amount)}
        </Text>
      </View>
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
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.text.primary,
  },
  exportBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  searchContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.full,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBtnActive: {
    backgroundColor: Colors.primary.main,
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: Colors.error,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: {
    ...Typography.labelSmall,
    color: Colors.primary.onMain,
    fontSize: 10,
  },
  quickFilters: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  // M3E connected filter groups — solid tonal segments with 3px seams and
  // big outer corners (same pattern as home Quick/Settle/Stats)
  filterGroup: {
    flexDirection: "row",
    gap: 3,
  },
  quickFilterBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    height: 44,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  quickFilterBtnActive: {
    backgroundColor: Colors.secondary.container,
  },
  quickFilterBtnActiveTime: {
    backgroundColor: Colors.tertiary.container,
  },
  quickFilterText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  quickFilterTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  quickFilterTextActiveTime: {
    color: Colors.tertiary.onContainer,
    fontWeight: "700",
  },
  statsBar: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  statLabel: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  statValue: {
    ...Typography.labelMedium,
    fontWeight: "600",
  },
  statDivider: {
    width: 1,
    height: 16,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.md,
  },
  clearBtn: {
    marginLeft: "auto",
    padding: Spacing.xs,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 120,
  },
  dateGroup: {
    marginBottom: Spacing.lg,
  },
  // Date header — sits on the bare background so it can't be confused
  // with a transaction card: big bold title + solid tonal expense chip
  dateHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  dateLabel: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "800",
    letterSpacing: -0.25,
  },
  dateSummaryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.errorContainer,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Shape.full,
  },
  dateSummary: {
    ...Typography.labelLarge,
    color: Colors.expense,
    fontWeight: "800",
  },
  card: {
    marginBottom: 3,
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  iconEmoji: {
    fontSize: 22,
  },
  cardInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  cardTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  cardSub: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  cardAmountContainer: {
    alignItems: "flex-end",
  },
  cardAmount: {
    ...Typography.titleMedium,
    fontWeight: "600",
  },
  cardTime: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    marginTop: Spacing.xl,
  },
  emptyText: {
    ...Typography.bodyLarge,
    color: Colors.text.muted,
    marginTop: Spacing.md,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textAlign: "center",
  },
  clearFiltersBtn: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primary.main,
    borderRadius: Shape.full,
  },
  clearFiltersText: {
    ...Typography.labelMedium,
    color: Colors.primary.onMain,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    maxHeight: "80%",
  },
  modalHandle: {
    width: 32,
    height: 4,
    backgroundColor: Colors.outlineVariant,
    borderRadius: Shape.full,
    alignSelf: "center",
    marginTop: Spacing.md,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  modalTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
  },
  modalScroll: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  filterSectionTitle: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.md,
    marginTop: Spacing.lg,
  },
  filterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  filterChip: {
    height: 40,
    justifyContent: "center",
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.sm,
    backgroundColor: Colors.surface.containerHigh,
  },
  filterChipActive: {
    backgroundColor: Colors.secondary.container,
    borderRadius: Shape.lg,
  },
  filterChipText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  filterChipTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    height: 40,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.sm,
    backgroundColor: Colors.surface.containerHigh,
  },
  categoryIcon: {
    fontSize: 16,
  },
  categoryLabel: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  amountInput: {
    flex: 1,
  },
  amountLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: Spacing.xs,
  },
  amountField: {
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  amountSeparator: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.lg,
  },
  modalActions: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  resetBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
  },
  resetBtnText: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
  },
  applyBtn: {
    flex: 2,
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
  },
  applyBtnText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "600",
  },
});
