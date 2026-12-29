import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { MonthPicker } from "@/components/activity/MonthPicker";
import { TransactionCard } from "@/components/transaction/TransactionCard";
import { GradientButton } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { BrowseBackButton } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Card } from "@/components/ui/GlassCard";
import {
  Categories,
  CategoryKey,
  GroupPosition,
  Shape,
  Spacing,
  Typography,
  groupPositionFor,
  groupedCorners,
} from "@/constants/theme";
import { defaultActivityFilters, encodeActivityCsv, filterActivity, getDateRange, type ActivityFilters } from "@/store/activity-report";
import { useAccountStore } from "@/store/account-store";
import { entryCurrency, formatCurrencyTotals, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { parseMoneyInput } from "@/store/ledger-math";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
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
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";


const typeLabels = { all: "All activity", expenses: "Expenses", income: "Income", settlements: "Settlements" };
type ActivityRow = ReturnType<typeof filterActivity>[number];

function linkedMonth(value?: string) {
  if (!value) return undefined;
  try {
    const date = dateForDay(value);
    return new Date(date.getFullYear(), date.getMonth(), 1);
  } catch {
    return undefined;
  }
}

export default function ActivityScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const { account, month } = useLocalSearchParams<{ account?: string; month?: string }>();
  const accountScope = typeof account === "string" ? account : undefined;
  const [filters, setFilters] = useState<ActivityFilters>(() => ({ ...defaultActivityFilters, accountId: accountScope ?? "" }));
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => linkedMonth(month) ?? new Date());
  const list = useRef<SectionList<ActivityRow>>(null);
  const jump = useMemo(() => linkedMonth(month), [month]);
  const [previousLink, setPreviousLink] = useState({ month, account: accountScope });
  if (previousLink.month !== month || previousLink.account !== accountScope) {
    setPreviousLink({ month, account: accountScope });
    if (jump) setSelectedMonth(jump);
    if (jump || accountScope) {
      setFilters({ ...defaultActivityFilters, accountId: accountScope ?? "" });
      setSearchQuery("");
    }
  }
  useEffect(() => {
    if (!jump && !accountScope) return;
    list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false });
    if (jump) router.setParams({ month: undefined });
  }, [jump, accountScope]);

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
  const loadingHistory = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [exportDate, setExportDate] = useState<Date>();
  const exportPending = useRef(false);
  const monthLabel = selectedMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const currentHistory = history?.uid === uid ? history : undefined;
  const historyComplete = currentHistory?.transactions.every((cursor) => cursor === null) &&
    currentHistory.settlements === null;

  const loadOlder = async () => {
    if (!uid || loadingHistory.current || historyComplete) return;
    loadingHistory.current = true;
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
      loadingHistory.current = false;
      setLoadingOlder(false);
    }
  };

  const customCategories = useCategoryStore(state => state.customCategories);
  const categoryNames = useMemo(() => new Map([
    ...Object.entries(Categories).map(([key, item]) => [key, item.label] as const),
    ...customCategories.map(item => [item.id, item.name] as const),
  ]), [customCategories]);
  const monthFilteredActivity = useMemo(() => filterActivity(
    transactions ?? [], settlements ?? [], filters, searchQuery, categoryNames, selectedMonth, { uid, now: exportDate },
  ), [transactions, settlements, filters, searchQuery, categoryNames, selectedMonth, uid, exportDate]);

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

  const closeExport = () => { setShowExport(false); setExportDate(undefined); };
  const openExport = () => {
    Keyboard.dismiss();
    setExportDate(new Date());
    setShowExport(true);
  };

  const exportToCSV = async (scope: "month" | "history") => {
    if (!uid || exportPending.current || (scope === "month" && (!monthComplete || monthError))) return;
    exportPending.current = true;
    closeExport();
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
        filteredActivity = filterActivity(entries, payments, filters, searchQuery, categoryNames, undefined, { uid, now: exportDate });
      }
      if (!isActive()) return;
      if (filteredActivity.length === 0) {
        Alert.alert(
          "No matching activity",
          scope === "month" ? `No rows match these filters in ${monthLabel}.` : "No rows match these filters across your history.",
        );
        return;
      }

      const csvContent = encodeActivityCsv(filteredActivity, item => ({
        date: dayKey(item.date),
        category: item.activityType === "transaction" ? categoryNames.get(item.category) ?? "Other" : "Settlement",
        currency: item.activityType === "transaction" ? entryCurrency(item, walletMap, currency) : walletCurrency(item, currency),
      }));
      if (!await Sharing.isAvailableAsync()) {
        Alert.alert("Sharing unavailable", "File sharing is unavailable on this device.");
        return;
      }

      const { File, Paths } = await import("expo-file-system");
      if (!isActive()) return;
      const scopeLabel = scope === "month" ? dayKey(selectedMonth).slice(0, 7) : `history_${dayKey(exportDate ?? new Date())}`;
      const file = new File(Paths.cache, `budgett_activity_${scopeLabel}_${Date.now()}.csv`);
      file.create();
      file.write(csvContent);

      // Share file
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        dialogTitle: "Share Activity CSV",
        UTI: "public.comma-separated-values-text",
      });
    } catch (error) {
      console.error("Export error:", error);
      if (useAuthStore.getState().user?.uid === uid) Alert.alert("Could not export activity",
        scope === "history" ? "Export needs complete matching history. Check your connection and try again."
          : "Check file sharing on your device and try again.");
    } finally {
      exportPending.current = false;
      setExporting(false);
    }
  };

  const listHeader = <>
    <View style={styles.searchContainer}>
      <View style={styles.searchWrap}>
        <SearchInput accessibilityLabel="Search activity" placeholder="Search activity" value={searchQuery}
          onChangeText={setSearchQuery} onClear={() => setSearchQuery("")} />
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Filters, ${activeFiltersCount} active`}
        style={[styles.filterBtn, activeFiltersCount > 0 && styles.filterBtnActive]}
        onPress={() => { Keyboard.dismiss(); setShowFilterModal(true); }}>
        <MaterialCommunityIcons name="tune-variant" size={20}
          color={activeFiltersCount ? Colors.primary.onMain : Colors.text.primary} />
      </TouchableOpacity>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.quickFilters}>
      <ConnectedSegments items={(Object.keys(typeLabels) as (keyof typeof typeLabels)[]).map(value => ({ value, label: typeLabels[value] }))}
        value={filters.type} onChange={type => setFilters(current => ({ ...current, type }))} />
    </ScrollView>
    {(activeFiltersCount > 0 || !!searchQuery.trim()) && <View style={styles.activeFilters}>
      <Text style={styles.emptySubtext}>
        {activeFiltersCount ? `${activeFiltersCount} active filter${activeFiltersCount === 1 ? "" : "s"}` : "Search active"}
        {filters.accountId ? ` · ${walletMap.get(filters.accountId)?.name ?? "Unavailable account"}` : ""}
      </Text>
      <TouchableOpacity accessibilityRole="button" style={styles.clearFiltersBtn} onPress={clearFilters}>
        <Text style={styles.clearFiltersText}>Clear</Text>
      </TouchableOpacity>
    </View>}

    <MonthPicker
      selectedMonth={selectedMonth}
      onMonthChange={setSelectedMonth}
      monthlyStats={!monthError && monthComplete ? monthlyStats : undefined}
      transactionDates={transactionDates}
    />

    {transactions && settlements && !monthComplete && !monthError && (
      <Text accessibilityLiveRegion="polite" style={styles.syncMessage}>Showing cached activity while the month syncs.</Text>
    )}
    {monthError && sections.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.syncMessage}>
      Could not verify all activity for this month.
    </Text>}
  </>;

  const reportRange = getDateRange(filters.timePeriod, filters.dateRange, exportDate);
  const filterSummary = [
    filters.type !== "all" ? typeLabels[filters.type] : undefined,
    filters.accountId ? `Account · ${walletMap.get(filters.accountId)?.name ?? "Unavailable account"}` : undefined,
    filters.categories.length ? `Categories · ${filters.categories.map(key => categoryNames.get(key) ?? "Other").join(", ")}` : undefined,
    filters.minAmount !== null || filters.maxAmount !== null
      ? `Amount · ${filters.minAmount ?? 0} to ${filters.maxAmount ?? "any amount"} in each row’s currency` : undefined,
    searchQuery.trim() ? `Search · “${searchQuery.trim()}”` : undefined,
    reportRange.start || reportRange.end ? `Date · ${[reportRange.start, reportRange.end].filter((date): date is Date => !!date)
      .map(date => formatDay(dayKey(date))).join(" to ")}` : undefined,
  ].filter((item): item is string => !!item);

  return (
    <View style={styles.container}>
      <ChromeContent chrome={chrome}>
        <SectionList
          onScroll={chrome.onScroll} scrollEventThrottle={32}
          ref={list}
          ListHeaderComponent={listHeader}
          keyboardShouldPersistTaps="handled"
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { paddingTop: chrome.topPadding, paddingBottom: chrome.bottomPadding }]}
          sections={sections}
          extraData={currency}
          keyExtractor={(item) => `${item.activityType}:${item.id}`}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={styles.dateHeader}>
              <Text accessibilityRole="header" style={styles.dateLabel}>{section.title}</Text>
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
            {(activeFiltersCount > 0 || !!searchQuery) && (
              <TouchableOpacity
                style={styles.clearFiltersBtn}
                onPress={clearFilters}
              >
                <Text style={styles.clearFiltersText}>Clear Filters</Text>
              </TouchableOpacity>
            )}
          </Card>
        )}
        ListFooterComponent={historyComplete ? undefined : (
          <View style={styles.olderFooter}>
            <GradientButton size="sm" variant="secondary" title={loadingOlder ? "Loading…" : "Load older months"}
              loading={loadingOlder} onPress={loadOlder}
              icon={<MaterialCommunityIcons name="history" size={19} color={Colors.text.primary} />} />
          </View>
        )}
      />
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        <View style={styles.header}>
          {!!accountScope && <BrowseBackButton fallback={{ pathname: "/settings/accounts/[id]", params: { id: accountScope } }} />}
          <Text accessibilityRole="header" style={styles.title}>Activity</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Stats" style={styles.filterBtn}
              onPress={() => router.navigate("/(tabs)/stats")}>
              <MaterialCommunityIcons name="chart-box-outline" size={22} color={Colors.text.primary} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Export CSV" accessibilityState={{ busy: exporting }}
              disabled={exporting} onPress={openExport} style={styles.filterBtn}>
              {exporting ? <ActivityIndicator size="small" color={Colors.primary.main} /> :
                <MaterialCommunityIcons name="file-export-outline" size={22} color={Colors.text.primary} />}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollHeader>

      <OptionSheet visible={showExport} title="Export Activity CSV" onClose={closeExport}>
        <View style={styles.exportOptions}>
          <Text accessibilityRole="header" style={styles.exportHeading}>Applied filters</Text>
          {filterSummary.length ? filterSummary.map(line => <Text key={line} style={styles.exportDetail}>{line}</Text>) :
            <Text style={styles.exportDetail}>All transactions and settlements.</Text>}
          <Text accessibilityRole="header" style={styles.exportHeading}>{monthLabel}</Text>
          <Text style={styles.exportDetail}>{monthError ? "This month could not be verified." : !monthComplete
            ? "Waiting for the complete month…" : monthFilteredActivity.length === 0 ? "No rows match this month."
              : `${monthFilteredActivity.length} matching rows`}</Text>
          <GradientButton title="Export selected month"
            disabled={!monthComplete || monthError || !monthFilteredActivity.length} onPress={() => void exportToCSV("month")} />
          <Text accessibilityRole="header" style={styles.exportHeading}>All months</Text>
          <Text style={styles.exportDetail}>Uses the same filters across your complete history.</Text>
          <GradientButton title="Export matching history" variant="secondary"
            onPress={() => void exportToCSV("history")} />
        </View>
      </OptionSheet>
      {showFilterModal && <FilterModal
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
      />}
    </View>
  );
}

function FilterModal({
  filters,
  onClose,
  onApply,
  onReset,
}: {
  filters: ActivityFilters;
  onClose: () => void;
  onApply: (filters: ActivityFilters) => void;
  onReset: () => void;
}) {
  const Colors = useColors();
  const styles = useStyles();
  const [localFilters, setLocalFilters] = useState(filters);
  const [min, setMin] = useState(filters.minAmount?.toString() ?? "");
  const [max, setMax] = useState(filters.maxAmount?.toString() ?? "");
  const [amountError, setAmountError] = useState("");
  const wallets = useAccountStore(state => state.accounts);
  const currency = useSettingsStore(state => state.currency);
  const customCategories = useCategoryStore(state => state.customCategories);

  const toggleCategory = (cat: string) => {
    setLocalFilters((f) => ({
      ...f,
      categories: f.categories.includes(cat)
        ? f.categories.filter((c) => c !== cat)
        : [...f.categories, cat],
    }));
  };

  const apply = () => {
    const minAmount = min.trim() ? parseMoneyInput(min) : null;
    const maxAmount = max.trim() ? parseMoneyInput(max) : null;
    if (minAmount === undefined || maxAmount === undefined) {
      setAmountError("Enter amounts with up to two decimal places.");
      return;
    }
    if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) {
      setAmountError("The minimum must be at most the maximum.");
      return;
    }
    Keyboard.dismiss();
    onApply({ ...localFilters, minAmount, maxAmount });
  };

  return (
    <OptionSheet visible title="Advanced filters" closeLabel="Close filters" onClose={onClose} footer={
      <View style={styles.modalActions}>
        <TouchableOpacity accessibilityRole="button" style={styles.resetBtn} onPress={() => { Keyboard.dismiss(); onReset(); }}>
          <Text style={styles.resetBtnText}>Reset All</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.applyBtn}
          accessibilityRole="button"
          onPress={apply}
        >
          <Text style={styles.applyBtnText}>Apply Filters</Text>
        </TouchableOpacity>
      </View>
    }>
      {/* Time Period */}
      <Text style={styles.filterSectionTitle}>Time Period</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <ConnectedSegments items={(["all", "today", "week", "month", "year"] as const).map(value => ({
          value, label: value === "all" ? "All time" : value.charAt(0).toUpperCase() + value.slice(1),
        }))} value={localFilters.timePeriod} onChange={timePeriod => setLocalFilters(current => ({ ...current, timePeriod }))} />
      </ScrollView>

      <AccountDropdown label="Account" value={localFilters.accountId} wallets={wallets}
        currency={currency} allOption="All accounts" onChange={accountId => setLocalFilters(state => ({ ...state, accountId }))} />

      {/* Categories */}
      <Text style={styles.filterSectionTitle}>Categories</Text>
      <View style={styles.categoryGrid}>
        {[...Object.entries(Categories), ...customCategories.map(item => [item.id, { label: item.name, ionIcon: item.icon }] as const)].map(([key, cat]) => (
          <TouchableOpacity
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: localFilters.categories.includes(key) }}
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
            keyboardType="decimal-pad"
            accessibilityLabel="Minimum amount"
            value={min}
            onChangeText={value => { setMin(value); setAmountError(""); }}
          />
        </View>
        <Text style={styles.amountSeparator}>to</Text>
        <View style={styles.amountInput}>
          <Text style={styles.amountLabel}>Max</Text>
          <TextInput
            style={styles.amountField}
            placeholder="∞"
            placeholderTextColor={Colors.text.muted}
            keyboardType="decimal-pad"
            accessibilityLabel="Maximum amount"
            value={max}
            onChangeText={value => { setMax(value); setAmountError(""); }}
          />
        </View>
      </View>
      {!!amountError && <Text accessibilityLiveRegion="polite" style={styles.filterError}>{amountError}</Text>}
    </OptionSheet>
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
  const Colors = useColors();
  const styles = useStyles();
  const status = { completed: "Confirmed", pending: "Pending", rejected: "Declined", requested: "Requested" }[item.status];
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
          <Text style={styles.cardSub}>{incoming ? "Incoming" : "Outgoing"} settlement · {status}</Text>
        </View>
        <Text style={styles.cardAmount}>
          {item.status === "completed" || item.status === "pending" ? incoming ? "+" : "−" : ""}{formatCurrency(item.amount)}
        </Text>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  searchWrap: { flex: 1 },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  activeFilters: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm, marginBottom: Spacing.sm },
  exportOptions: { gap: Spacing.sm, paddingBottom: Spacing.md },
  exportHeading: { ...Typography.titleMedium, color: Colors.text.primary, marginTop: Spacing.sm },
  exportDetail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  syncMessage: { ...Typography.bodyMedium, color: Colors.text.secondary, marginBottom: Spacing.md },
  filterError: { ...Typography.bodyMedium, color: Colors.error, paddingVertical: Spacing.sm },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.md },
  title: {
    ...Typography.pageTitle,
    color: Colors.text.primary,
    flex: 1,
  },
  searchContainer: {
    flexDirection: "row",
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
    paddingBottom: Spacing.xl,
  },
  olderFooter: { alignItems: "center", paddingVertical: Spacing.lg },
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
  filterSectionTitle: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.md,
    marginTop: Spacing.lg,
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
}));
