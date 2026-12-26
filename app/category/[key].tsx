import { TransactionCard } from "@/components/transaction/TransactionCard";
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
} from "@/constants/theme";
import { useCategoryStore } from "@/store/category-store";
import { useSettingsStore } from "@/store/settings-store";
import { useCompleteHistory } from "@/store/use-complete-history";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type FlowType = "outgoing" | "incoming";

export default function CategoryDetailScreen() {
  const insets = useSafeAreaInsets();
  const { key, flow } = useLocalSearchParams<{ key: string; flow?: string }>();
  const { transactions, complete, error: historyError } = useCompleteHistory();
  const { formatCurrency } = useSettingsStore();
  const getCategoryById = useCategoryStore((s) => s.getCategoryById);

  const [flowType, setFlowType] = useState<FlowType>(
    flow === "incoming" ? "incoming" : "outgoing"
  );

  // Resolve category (built-in or custom)
  const isCustom = typeof key === "string" && key.startsWith("custom_");
  const customCat = isCustom ? getCategoryById(key) : null;
  const builtInCat = !isCustom ? Categories[key as CategoryKey] : null;
  const catIcon = customCat?.icon || builtInCat?.ionIcon || "dots-hexagon";
  const catColor = customCat?.color || builtInCat?.color || Colors.text.muted;
  const catLabel = customCat?.name || builtInCat?.label || "Other";

  // All transactions for this category & flow, newest first
  const categoryTransactions = useMemo(() => {
    return transactions
      .filter((t) => {
        if ((t.category || "other") !== key) return false;
        const isExpense = t.amount < 0 || t.type === "expense";
        return flowType === "outgoing" ? isExpense : !isExpense;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, key, flowType]);

  const total = useMemo(
    () => categoryTransactions.reduce((sum, t) => sum + Math.abs(t.amount), 0),
    [categoryTransactions]
  );

  // Group by date — same-date cards share M3E connected seams
  const groupedByDate = useMemo(() => {
    const groups: {
      label: string;
      items: typeof categoryTransactions;
    }[] = [];
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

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
                d.getFullYear() !== new Date().getFullYear()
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
  }, [categoryTransactions]);

  const isOutgoing = flowType === "outgoing";

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{catLabel}</Text>
        <View style={styles.backBtn} />
      </View>

      {!complete && <Text style={{ color: Colors.text.secondary, paddingHorizontal: 16 }}>
        {historyError ? "Full history unavailable. Showing recent data only." : "Loading complete history…"}
      </Text>}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero — M3E connected group: identity strip + total block */}
        <Animated.View
          entering={FadeInDown.delay(100).springify()}
          style={styles.heroGroup}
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
                {categoryTransactions.length} transaction
                {categoryTransactions.length !== 1 ? "s" : ""}
              </Text>
            </View>
          </View>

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
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCurrency(total)}
            </Text>
          </View>
        </Animated.View>

        {/* Outgoing / Incoming toggle */}
        <Animated.View
          entering={FadeInDown.delay(150).springify()}
          style={styles.flowToggleContainer}
        >
          <TouchableOpacity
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
              Outgoing
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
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
              Incoming
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Transactions grouped by date */}
        {groupedByDate.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="receipt-text-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>
              No {flowType} transactions in this category
            </Text>
          </View>
        ) : (
          groupedByDate.map((group, groupIndex) => (
            <Animated.View
              key={group.label}
              entering={FadeInDown.delay(
                200 + Math.min(groupIndex, 5) * 40
              ).springify()}
              style={styles.dateGroup}
            >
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
            </Animated.View>
          ))
        )}
      </ScrollView>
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
    width: 44,
    height: 44,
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
    paddingBottom: 100,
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
});
