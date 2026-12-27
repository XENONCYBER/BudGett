import { MonthPicker } from "@/components/activity/MonthPicker";
import { TransactionCard } from "@/components/transaction/TransactionCard";
import { GradientButton } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { WalletPicker } from "@/components/ui/WalletPicker";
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
} from "@/constants/theme";
import { defaultActivityFilters, filterActivity, getDateRange, type ActivityFilters, type TimePeriod } from "@/store/activity-report";
import { useAccountStore } from "@/store/account-store";
import { entryCurrency, formatCurrencyTotals, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import {
  loadCompleteSettlementHistory,
  loadCompleteTransactionHistory,
  loadSettlementPage,
  loadTransactionPage,
  type Cursor,
  type HistoryCursor,
} from "@/store/transaction-history";
import { useTransactionStore, type Settlement } from "@/store/transaction-store";
import { useMonthTransactions } from "@/store/use-month-transactions";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ActivityScreen() {
  const insets = useSafeAreaInsets();
  const [filters, setFilters] = useState<ActivityFilters>(defaultActivityFilters);
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date());

  const uid = useAuthStore((s) => s.user?.uid);
  const recent = useTransactionStore((s) => s.transactions);
  const recentSettlements = useTransactionStore((s) => s.settlements);
  const currency = useSettingsStore((s) => s.currency);
  const wallets = useAccountStore(state => state.accounts);
  const walletMap = useMemo(() => new Map(wallets.map(wallet => [wallet.id, wallet])), [wallets]);
  const { transactions, settlements, complete: monthComplete, error: monthError } = useMonthTransactions(selectedMonth, true);
  const [history, setHistory] = useState<{
    uid: string;
    dates: Date[];
    transactions: HistoryCursor;
    settlements: Cursor;
  }>();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const exportPending = useRef(false);
  const monthLabel = selectedMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const currentHistory = history?.uid === uid ? history : undefined;
  const historyComplete = currentHistory?.transactions.every((cursor) => cursor === null) &&
    currentHistory.settlements === null;

  const loadOlder = async () => {
    if (!uid || loadingOlder || historyComplete) return;
    setLoadingOlder(true);
    try {
      const [past, payments] = await Promise.all([
        loadTransactionPage(uid, currentHistory?.transactions),
        loadSettlementPage(uid, currentHistory?.settlements),
      ]);
      if (useAuthStore.getState().user?.uid === uid) {
        setHistory({
          uid,
          dates: [...(currentHistory?.dates ?? []), ...past.entries.map((t) => t.date),
            ...payments.entries.map((s) => s.timestamp)],
          transactions: past.next,
          settlements: payments.next,
        });
      }
    } catch {
      Alert.alert("Could not load older activity", "Check your connection and try again.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const customCategories = useCategoryStore(state => state.customCategories);
  const categoryNames = useMemo(() => new Map([
    ...Object.entries(Categories).map(([key, item]) => [key, item.label] as const),
    ...customCategories.map(item => [item.id, item.name] as const),
  ]), [customCategories]);
  const monthFilteredActivity = useMemo(() => filterActivity(
    transactions ?? [], settlements ?? [], filters, searchQuery, categoryNames, selectedMonth,
  ), [transactions, settlements, filters, searchQuery, categoryNames, selectedMonth]);

  const monthlyStats = useMemo(() => {
    const result = new Map<CurrencyCode, { income: number; expense: number; currency: CurrencyCode }>();
    for (const item of monthFilteredActivity) {
      if (item.activityType !== "transaction") continue;
      const code = entryCurrency(item, walletMap, currency);
      const group = result.get(code) ?? { income: 0, expense: 0, currency: code };
      if (item.isExpense) group.expense += Math.abs(item.amount);
      else group.income += Math.abs(item.amount);
      result.set(code, group);
    }
    return result.size ? [...result.values()] : [{ income: 0, expense: 0, currency }];
  }, [monthFilteredActivity, walletMap, currency]);

  const sections = useMemo(() => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const todayKey = today.toDateString();
    const yesterdayKey = yesterday.toDateString();
    const groups = new Map<string, {
      key: string; title: string; data: typeof monthFilteredActivity; expenses: Map<CurrencyCode, number>;
    }>();

    for (const item of monthFilteredActivity) {
      const key = item.date.toDateString();
      let group = groups.get(key);
      if (!group) {
        const title = key === todayKey ? "Today" : key === yesterdayKey ? "Yesterday"
          : item.date.toLocaleDateString("en-US", {
            weekday: "long", month: "long", day: "numeric",
            year: item.date.getFullYear() === today.getFullYear() ? undefined : "numeric",
          });
        group = { key, title, data: [], expenses: new Map() };
        groups.set(key, group);
      }
      group.data.push(item);
      if (item.activityType === "transaction" && item.isExpense) {
        const code = entryCurrency(item, walletMap, currency);
        group.expenses.set(code, (group.expenses.get(code) ?? 0) + Math.abs(item.amount));
      }
    }

    return [...groups.values()];
  }, [monthFilteredActivity, walletMap, currency]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filters.type !== "all") count++;
    if (filters.timePeriod !== "all") count++;
    if (filters.categories.length > 0) count++;
    if (filters.accountId) count++;
    if (filters.minAmount !== null || filters.maxAmount !== null) count++;
    return count;
  }, [filters]);

  const transactionDates = useMemo(() => [
    selectedMonth,
    ...recent.map((item) => item.date),
    ...recentSettlements.map((item) => item.timestamp),
    ...(currentHistory?.dates ?? []),
  ], [selectedMonth, recent, recentSettlements, currentHistory]);

  const clearFilters = () => {
    setFilters(defaultActivityFilters);
    setSearchQuery("");
  };

  const exportToCSV = async (scope: "month" | "history") => {
    if (!uid || exportPending.current || (scope === "month" && (!monthComplete || monthError))) return;
    exportPending.current = true;
    setShowExport(false);
    setExporting(true);
    try {
      const isActive = () => useAuthStore.getState().user?.uid === uid;
      const Sharing = await import("expo-sharing");
      let filteredActivity = monthFilteredActivity;
      if (scope === "history") {
        const [entries, payments] = await Promise.all([
          loadCompleteTransactionHistory(uid, isActive),
          loadCompleteSettlementHistory(uid, isActive),
        ]);
        filteredActivity = filterActivity(entries, payments, filters, searchQuery, categoryNames);
      }
      if (!isActive()) return;
      if (filteredActivity.length === 0) {
        Alert.alert(
          "No Data",
          "No transactions to export with current filters."
        );
        return;
      }

      const headers = ["Date", "Title", "Category", "Type", "Amount", "Currency"];
      const quote = (value: string) => '"' + value.replace(/"/g, '""') + '"';
      const rows = filteredActivity.map((item) => {
        const date = dayKey(item.date);
        const title = item.title || "";
        const category = item.activityType === "transaction"
          ? Categories[item.category as CategoryKey]?.label || categoryNames.get(item.category) || "Other"
          : "Settlement";
        const type = item.activityType === "settlement" ? "Settlement" : item.isExpense ? "Expense" : "Income";
        const code = item.activityType === "transaction" ? entryCurrency(item, walletMap, currency) : walletCurrency(item, currency);
        const safeText = (value: string) => value.replace(/^([\s]*[=+@-])/, "'$1");
        return [date, safeText(title), safeText(category), type, Math.abs(item.amount).toFixed(2), code].map(quote).join(",");
      });
      const csvContent = [headers.join(","), ...rows].join("\r\n");
      if (!await Sharing.isAvailableAsync()) {
        Alert.alert("Sharing unavailable", "File sharing is unavailable on this device.");
        return;
      }

      const { File, Paths } = await import("expo-file-system");
      if (!isActive()) return;
      const dateStr = scope === "month" ? dayKey(selectedMonth).slice(0, 7) : dayKey(new Date());
      const file = new File(Paths.cache, `budgett_activity_${dateStr}.csv`);
      file.write(csvContent);

      // Share file
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        dialogTitle: "Share Activity CSV",
        UTI: "public.comma-separated-values-text",
      });
    } catch (error) {
      console.error("Export error:", error);
      Alert.alert(
        "Export Failed",
        "Unable to export transactions. Please try again."
      );
    } finally {
      exportPending.current = false;
      setExporting(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Activity</Text>
        <GradientButton title={exporting ? "Preparing CSV…" : "Export CSV"} size="sm" variant="secondary"
          disabled={exporting} onPress={() => setShowExport(true)} />
      </View>
      <View style={styles.searchContainer}>
        <View style={styles.searchWrap}>
          <SearchInput accessibilityLabel="Search activity" placeholder="Search activity" value={searchQuery}
            onChangeText={setSearchQuery} onClear={() => setSearchQuery("")} />
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Filters, ${activeFiltersCount} active`}
          style={[styles.filterBtn, activeFiltersCount > 0 && styles.filterBtnActive]}
          onPress={() => setShowFilterModal(true)}>
          <MaterialCommunityIcons name="tune-variant" size={20}
            color={activeFiltersCount ? Colors.primary.onMain : Colors.text.primary} />
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.quickFilters}>
        {(["all", "expenses", "income", "settlements"] as const).map(type => (
          <GradientButton key={type} size="sm" variant={filters.type === type ? "primary" : "secondary"}
            title={type === "all" ? "All activity" : type[0].toUpperCase() + type.slice(1)}
            accessibilityState={{ selected: filters.type === type }}
            onPress={() => setFilters(current => ({ ...current, type }))} />
        ))}
      </ScrollView>
      {(activeFiltersCount > 0 || searchQuery.trim()) && <View style={styles.activeFilters}>
        <Text style={styles.emptySubtext}>
          {activeFiltersCount ? `${activeFiltersCount} active filter${activeFiltersCount === 1 ? "" : "s"}` : "Search active"}
          {filters.accountId ? ` · ${walletMap.get(filters.accountId)?.name ?? "Unavailable account"}` : ""}
        </Text>
        <TouchableOpacity accessibilityRole="button" style={styles.clearFiltersBtn} onPress={clearFilters}>
          <Text style={styles.clearFiltersText}>Clear</Text>
        </TouchableOpacity>
      </View>}

      {/* Month Picker with Summary */}
      <MonthPicker
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
        monthlyStats={!monthError && monthComplete ? monthlyStats : undefined}
        transactionDates={transactionDates}
      />

      {transactions && settlements && !monthComplete && !monthError && (
        <Text style={styles.emptySubtext}>Showing cached activity while the month syncs.</Text>
      )}
      <SectionList
        keyboardShouldPersistTaps="handled"
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        sections={sections}
        extraData={currency}
        keyExtractor={(item) => `${item.activityType}:${item.id}`}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.dateHeader}>
            <Text style={styles.dateLabel}>{section.title}</Text>
            {section.expenses.size > 0 && (
              <View style={styles.dateSummaryChip}>
                <MaterialCommunityIcons
                  name="arrow-top-right"
                  size={14}
                  color={Colors.expense}
                />
                <Text style={styles.dateSummary}>
                  {formatCurrencyTotals(section.expenses, currency)}
                </Text>
              </View>
            )}
          </View>
        )}
        renderSectionFooter={() => <View style={styles.dateGroup} />}
        renderItem={({ item, index, section }) => {
          const pos = groupPositionFor(index, section.data.length);
          return item.activityType === "transaction" ? (
            <TouchableOpacity accessibilityRole="button"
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
                context={[item.accountId ? walletMap.get(item.accountId)?.name : undefined,
                  entryCurrency(item, walletMap, currency)].filter(Boolean).join(" · ")}
                participants={item.participants || []}
                formatCurrency={amount => formatMoney(amount, entryCurrency(item, walletMap, currency))}
                groupPosition={pos}
              />
            </TouchableOpacity>
          ) : (
            <SettlementCard
              item={item}
              incoming={item.receiverId === uid}
              formatCurrency={amount => {
                const code = walletCurrency(item, currency);
                return `${formatMoney(Math.abs(amount), code)} ${code}`;
              }}
              groupPosition={pos}
            />
          );
        }}
        ListEmptyComponent={monthError ? (
          <Text style={styles.emptySubtext}>Could not load this month. Check your connection.</Text>
        ) : !monthComplete ? (
          <ActivityIndicator color={Colors.primary.main} />
        ) : (
          <Card variant="filled" style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="receipt-text-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>{activeFiltersCount || searchQuery ? "No matching activity" : "No activity this month"}</Text>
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
        )}
        ListFooterComponent={historyComplete ? null : (
          <TouchableOpacity style={styles.clearFiltersBtn} onPress={loadOlder} disabled={loadingOlder}>
            <Text style={styles.clearFiltersText}>{loadingOlder ? "Loading…" : "Load older months"}</Text>
          </TouchableOpacity>
        )}
      />

      <OptionSheet visible={showExport} title="Export Activity CSV" onClose={() => setShowExport(false)}>
        <View style={styles.exportOptions}>
          <Text style={styles.emptySubtext}>The file contains matching transaction and settlement rows, with their currencies.</Text>
          <Text style={styles.emptySubtext}>
            {activeFiltersCount ? `${activeFiltersCount} active filter${activeFiltersCount === 1 ? "" : "s"}` : "No filters"}
            {searchQuery.trim() ? ` · Search “${searchQuery.trim()}”` : ""}
          </Text>
          {filters.timePeriod !== "all" && <Text style={styles.emptySubtext}>
            Date filter · {(() => {
              const range = getDateRange(filters.timePeriod, filters.dateRange);
              return [range.start, range.end].filter((date): date is Date => !!date)
                .map(date => formatDay(dayKey(date))).join(" to ");
            })()}
          </Text>}
          <GradientButton title={`Export ${monthLabel} · ${monthFilteredActivity.length} rows`}
            disabled={!monthComplete || monthError} onPress={() => void exportToCSV("month")} />
          {(!monthComplete || monthError) && <Text style={styles.emptySubtext}>Wait for the month to finish loading before exporting it.</Text>}
          <GradientButton title="Export matching rows across all months" variant="secondary"
            onPress={() => void exportToCSV("history")} />
        </View>
      </OptionSheet>
      <FilterModal
        visible={showFilterModal}
        filters={filters}
        onClose={() => setShowFilterModal(false)}
        onApply={(newFilters) => {
          setFilters(newFilters);
          setShowFilterModal(false);
        }}
        onReset={() => {
          setFilters(defaultActivityFilters);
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
  filters: ActivityFilters;
  onClose: () => void;
  onApply: (filters: ActivityFilters) => void;
  onReset: () => void;
}) {
  const [localFilters, setLocalFilters] = useState(filters);
  const wallets = useAccountStore(state => state.accounts);
  const currency = useSettingsStore(state => state.currency);
  const customCategories = useCategoryStore(state => state.customCategories);

  React.useEffect(() => {
    if (visible) {
      setLocalFilters(filters);
    }
  }, [visible, filters]);

  const toggleCategory = (cat: string) => {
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
      animationType="none"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent} accessibilityViewIsModal>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Advanced Filters</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close filters" style={styles.filterBtn} onPress={onClose}>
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

              <WalletPicker label="Account" value={localFilters.accountId} wallets={wallets}
                currency={currency} allOption="All accounts" onChange={accountId => setLocalFilters(state => ({ ...state, accountId }))} />

              {/* Categories */}
              <Text style={styles.filterSectionTitle}>Categories</Text>
              <View style={styles.categoryGrid}>
                {[...Object.entries(Categories), ...customCategories.map(item => [item.id, { label: item.name, ionIcon: item.icon }] as const)].map(([key, cat]) => (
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
  incoming,
  formatCurrency,
  groupPosition = "single",
}: {
  item: Settlement & { title: string };
  incoming: boolean;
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
          <Text style={styles.cardTitle}>{incoming ? item.payerName || "Received payment" : item.receiverName || "Recorded payment"}</Text>
          <Text style={styles.cardSub}>{incoming ? "Incoming" : "Outgoing"} settlement · {item.status}</Text>
        </View>
        <Text style={styles.cardAmount}>
          {incoming ? "+" : "−"}{formatCurrency(item.amount)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { flex: 1 },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  activeFilters: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  exportOptions: { gap: Spacing.md, paddingBottom: Spacing.md },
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
    ...Typography.pageTitle,
    color: Colors.text.primary,
  },
  searchContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBtnActive: {
    backgroundColor: Colors.primary.main,
  },
  quickFilters: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  // M3E connected filter groups — solid tonal segments with 3px seams and
  // big outer corners (same pattern as home Quick/Settle/Stats)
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
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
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
  cardAmount: {
    ...Typography.titleMedium,
    fontWeight: "600",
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
