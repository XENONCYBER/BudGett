import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { TransactionCard } from "@/components/transaction/TransactionCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { GradientButton } from "@/components/ui/Button";
import {
    Categories,
    CategoryKey,
    chartCategoryColor,
    Group,
    Shape,
    Spacing,
    Typography,
    groupPositionFor,
} from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { useAccountStore } from "@/store/account-store";
import { formatMoney, isCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { dayKey, formatDay } from "@/store/planner-dates";
import { categoryBreakdown, reportCategory, reportEntries, type ReportFlow } from "@/store/spending-report";
import { useCompleteHistory } from "@/store/use-complete-history";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";


type CategoryScope = { key: string; flow?: string; currency?: string; from?: string; to?: string; owned?: string };

export default function CategoryRoute() {
  const scope = useLocalSearchParams<CategoryScope>();
  const screen = [scope.key, scope.flow, scope.currency, scope.from, scope.to, scope.owned].join("|");
  return <CategoryDetailScreen key={screen} scope={scope} />;
}

function CategoryDetailScreen({ scope }: { scope: CategoryScope }) {
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const { key, flow, currency: requestedCurrency, from, to, owned } = scope;
  const uid = useAuthStore(state => state.user?.uid);
  const rangeStart = useMemo(() => from && Number.isFinite(Date.parse(from)) ? new Date(from) : undefined, [from]);
  const rangeEnd = useMemo(() => to && Number.isFinite(Date.parse(to)) ? new Date(to) : undefined, [to]);
  const { transactions, complete, error: historyError, retry } = useCompleteHistory(rangeStart, rangeEnd);
  const period = rangeStart && rangeEnd ? `${formatDay(dayKey(rangeStart))} to ${formatDay(dayKey(rangeEnd))}`
    : rangeEnd ? `Through ${formatDay(dayKey(rangeEnd))}` : rangeStart ? `From ${formatDay(dayKey(rangeStart))}` : "All history";
  const fallback = useSettingsStore(state => state.currency);
  const accounts = useAccountStore(state => state.accounts);
  const walletMap = useMemo(() => new Map(accounts.map(wallet => [wallet.id, wallet])), [accounts]);
  const currency = isCurrency(requestedCurrency) ? requestedCurrency : fallback;
  const formatCurrency = (value: number) => formatMoney(value, currency);
  const getCategoryById = useCategoryStore((s) => s.getCategoryById);

  const [flowType, setFlowType] = useState<ReportFlow>(
    flow === "incoming" ? "incoming" : "outgoing"
  );
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    setCalendarDate(new Date());
  }, []));

  // Resolve category (built-in or custom)
  const isCustom = typeof key === "string" && key.startsWith("custom_");
  const customCat = isCustom ? getCategoryById(key) : null;
  const builtInCat = !isCustom ? Categories[key as CategoryKey] : null;
  const catIcon = customCat?.icon || builtInCat?.ionIcon || "dots-hexagon";
  const catColor = chartCategoryColor(Colors, key, customCat?.color);
  const catLabel = customCat?.name || builtInCat?.label || "Other";

  const scopedEntries = useMemo(() => reportEntries(transactions, {
    start: rangeStart, end: rangeEnd, flow: flowType, currency, fallback, wallets: walletMap, owner: owned === "1" ? uid : undefined,
  }), [transactions, flowType, currency, fallback, walletMap, rangeStart, rangeEnd, owned, uid]);
  const categoryTransactions = useMemo(() => scopedEntries.filter(entry => reportCategory(entry) === key)
    .sort((a, b) => b.date.getTime() - a.date.getTime()), [scopedEntries, key]);
  const summary = useMemo(() => categoryBreakdown(scopedEntries).categories.find(item => item.key === key), [scopedEntries, key]);
  const total = summary?.amount ?? 0;

  // Group by date — same-date cards share M3E connected seams
  const groupedByDate = useMemo(() => {
    const groups: {
      label: string;
      items: typeof categoryTransactions;
    }[] = [];
    const today = calendarDate.toDateString();
    const previousDate = new Date(calendarDate);
    previousDate.setDate(previousDate.getDate() - 1);
    const yesterday = previousDate.toDateString();

    categoryTransactions.forEach((t) => {
      const d = new Date(t.date);
      const ds = d.toDateString();
      const label =
        ds === today
          ? "Today"
          : ds === yesterday
          ? "Yesterday"
          : d.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year:
                d.getFullYear() !== calendarDate.getFullYear()
                  ? "numeric"
                  : undefined,
            });

      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(t);
      } else {
        groups.push({ label, items: [t] });
      }
    });
    return groups;
  }, [calendarDate, categoryTransactions]);

  const isOutgoing = flowType === "outgoing";

  return (
    <View style={styles.container}>
      <ChromeContent chrome={chrome}>
      <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
        contentContainerStyle={[styles.content, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}
        showsVerticalScrollIndicator={false}
      >
        {!complete && <Text accessibilityLiveRegion="polite" style={styles.share}>
          {historyError ? "Complete history unavailable. Showing records already loaded." : "Loading complete history…"}
        </Text>}
        {historyError && <GradientButton title="Retry history" size="sm" variant="secondary" onPress={retry} />}
        {/* Hero — M3E connected group: identity strip + total block */}
        <View style={styles.heroGroup}
        >
          <View style={styles.heroIdentity}>
            <CategoryIcon
              name={catIcon}
              color={catColor}
              size={26}
              contained
              containerSize={52}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroLabel}>{catLabel}</Text>
              <Text style={styles.heroMeta}>
                {period} · {currency}
              </Text>
            </View>
          </View>
          {complete && summary && <View style={styles.sharePill}>
            <MaterialCommunityIcons name="chart-donut" size={17} color={Colors.primary.onContainer} />
            <Text style={styles.share}>
              {(summary.share * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}% of {isOutgoing ? "spending" : "income"} in this period
            </Text>
          </View>}

          <View
            style={[
              styles.heroTotal,
              {
                backgroundColor: isOutgoing
                  ? Colors.errorContainer
                  : Colors.successContainer,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={isOutgoing ? "arrow-top-right" : "arrow-bottom-left"}
              size={24}
              color={isOutgoing ? Colors.expense : Colors.income}
            />
            <Text
              style={[
                styles.heroAmount,
                { color: isOutgoing ? Colors.expense : Colors.income },
              ]}
            >
              {complete || categoryTransactions.length ? formatCurrency(total) : "—"}
            </Text>
          </View>
        </View>

        {/* Outgoing / Incoming toggle */}
        <View style={styles.flowToggleContainer}
        >
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: isOutgoing }}
            style={[styles.flowTab, isOutgoing && styles.flowTabActiveExpense]}
            onPress={() => setFlowType("outgoing")}
          >
            <MaterialCommunityIcons
              name={isOutgoing ? "check" : "arrow-top-right"}
              size={16}
              color={isOutgoing ? Colors.expense : Colors.text.muted}
            />
            <Text
              style={[
                styles.flowTabText,
                isOutgoing && { color: Colors.expense, fontWeight: "700" },
              ]}
            >
              Spending
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: !isOutgoing }}
            style={[styles.flowTab, !isOutgoing && styles.flowTabActiveIncome]}
            onPress={() => setFlowType("incoming")}
          >
            <MaterialCommunityIcons
              name={!isOutgoing ? "check" : "arrow-bottom-left"}
              size={16}
              color={!isOutgoing ? Colors.income : Colors.text.muted}
            />
            <Text
              style={[
                styles.flowTabText,
                !isOutgoing && { color: Colors.income, fontWeight: "700" },
              ]}
            >
              Income
            </Text>
          </TouchableOpacity>
        </View>

        {/* Transactions grouped by date */}
        {groupedByDate.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="receipt-text-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>
              {complete ? `No ${flowType === "outgoing" ? "expenses" : "income"} in this category for the selected period` : "Category history is still incomplete."}
            </Text>
          </View>
        ) : (
          groupedByDate.map(group => (
            <View key={group.label} style={styles.dateGroup}>
              <Text style={styles.dateLabel}>{group.label}</Text>
              {group.items.map((t, i) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() =>
                    router.push({
                      pathname: "/transaction/[id]",
                      params: { id: t.id },
                    })
                  }
                >
                  <TransactionCard
                    title={t.title}
                    amount={t.amount}
                    category={t.category}
                    date={t.date}
                    isExpense={t.amount < 0 || t.type === "expense"}
                    note={t.note}
                    participants={t.participants || []}
                    formatCurrency={formatCurrency}
                    groupPosition={groupPositionFor(i, group.items.length)}
                  />
                </TouchableOpacity>
              ))}
            </View>
          ))
        )}
      </ScrollView>
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
            onPress={() => router.canGoBack() ? router.back() : router.replace(owned === "1" ? "/(tabs)/budgets" : "/(tabs)/stats")} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.headerTitle}>{catLabel}</Text>
        </View>
      </ScrollHeader>
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  sharePill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Spacing.xs,
    borderRadius: Shape.full, backgroundColor: Colors.primary.container, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md },
  share: { ...Typography.labelLarge, color: Colors.primary.onContainer, flexShrink: 1 },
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
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  // Hero — connected group
  heroGroup: {
    gap: Group.gap,
    marginBottom: Spacing.lg,
  },
  heroIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    borderBottomLeftRadius: Shape.xs,
    borderBottomRightRadius: Shape.xs,
  },
  heroLabel: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  heroMeta: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  heroTotal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    borderTopLeftRadius: Shape.xs,
    borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xxl,
    borderBottomRightRadius: Shape.xxl,
  },
  heroAmount: {
    ...Typography.amountMedium,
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
  dateGroup: {
    marginBottom: Spacing.lg,
  },
  dateLabel: {
    ...Typography.titleSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
  },
  emptyText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
    textAlign: "center",
  },
}));
