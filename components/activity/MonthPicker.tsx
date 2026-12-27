import { formatMoney, type CurrencyCode } from "@/store/currency";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React, { useEffect, useMemo, useRef } from "react";
import {
    NativeScrollEvent,
    NativeSyntheticEvent,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from "react-native";

const MONTH_WIDTH = 108;
const BORDER_WIDTH = StyleSheet.hairlineWidth;

interface MonthPickerProps {
  selectedMonth: Date;
  onMonthChange: (date: Date) => void;
  monthlyStats?: { income: number; expense: number; currency: CurrencyCode }[];
  transactionDates?: Date[]; // Array of transaction dates to filter months
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function MonthPicker({
  selectedMonth,
  onMonthChange,
  monthlyStats,
  transactionDates = [],
}: MonthPickerProps) {
  const { width } = useWindowDimensions();
  const horizontalPadding = Math.max(0, (width - 2 * (Spacing.lg + BORDER_WIDTH) - MONTH_WIDTH) / 2);
  const scrollRef = useRef<ScrollView>(null);
  // Suppress the programmatic scroll that follows a scroll-selection
  const skipNextAutoScroll = useRef(false);

  // Generate months based on transaction dates, or default to current month if no transactions
  const months = useMemo(() => {
    if (transactionDates.length === 0) {
      // No transactions - just show current month
      return [new Date(new Date().getFullYear(), new Date().getMonth(), 1)];
    }

    // Get unique months from transaction dates
    const monthSet = new Set<string>();
    transactionDates.forEach((date) => {
      const d = new Date(date);
      monthSet.add(`${d.getFullYear()}-${d.getMonth()}`);
    });

    // Also always include current month
    const now = new Date();
    monthSet.add(`${now.getFullYear()}-${now.getMonth()}`);

    // Convert to sorted array of dates
    return Array.from(monthSet)
      .map((key) => {
        const [year, month] = key.split("-").map(Number);
        return new Date(year, month, 1);
      })
      .sort((a, b) => a.getTime() - b.getTime());
  }, [transactionDates]);

  // Find index of selected month
  const selectedIndex = months.findIndex(
    (m) =>
      m.getMonth() === selectedMonth.getMonth() &&
      m.getFullYear() === selectedMonth.getFullYear()
  );

  // Scroll to selected month on mount and when selectedMonth changes
  useEffect(() => {
    if (skipNextAutoScroll.current) {
      // Selection came from the user's own scroll — already centered
      skipNextAutoScroll.current = false;
      return;
    }
    if (scrollRef.current && selectedIndex >= 0) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({
          x: selectedIndex * MONTH_WIDTH,
          animated: true,
        });
      }, 150);

      return () => clearTimeout(timer);
    }
  }, [selectedIndex, months.length]);

  // Auto-select the month that lands in the center after a scroll
  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / MONTH_WIDTH);
    const clamped = Math.max(0, Math.min(months.length - 1, index));
    const month = months[clamped];
    if (!month) return;
    if (
      month.getMonth() !== selectedMonth.getMonth() ||
      month.getFullYear() !== selectedMonth.getFullYear()
    ) {
      skipNextAutoScroll.current = true;
      onMonthChange(month);
    }
  };

  const isSelected = (date: Date) => {
    return (
      date.getMonth() === selectedMonth.getMonth() &&
      date.getFullYear() === selectedMonth.getFullYear()
    );
  };

  const isCurrentMonth = (date: Date) => {
    const now = new Date();
    return (
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear()
    );
  };

  return (
    <View style={styles.container}>
      {/* Month Scroll — swipe to change month, centered item is selected */}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        snapToInterval={MONTH_WIDTH}
        decelerationRate="fast"
        onMomentumScrollEnd={handleMomentumEnd}
      >
        {months.map((month, index) => {
          const selected = isSelected(month);
          return (
            <TouchableOpacity
              key={index}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={styles.monthItem}
              onPress={() => onMonthChange(month)}
            >
              <View style={[styles.monthPillBase, selected && styles.monthPillSelected]}>
                <Text
                  style={[
                    styles.monthText,
                    selected && styles.monthTextSelected,
                  ]}
                  numberOfLines={1}
                >
                  {MONTH_NAMES[month.getMonth()]}
                </Text>
                <Text
                  style={[
                    styles.yearText,
                    selected && styles.yearTextSelected,
                  ]}
                >
                  {month.getFullYear()}
                </Text>
              </View>
              {/* Dot marks the current month when it isn’t selected */}
              {isCurrentMonth(month) && !selected && (
                <View style={styles.currentDot} />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Monthly Summary — M3E connected group, expense is the hero */}
      {monthlyStats?.map(stats => {
        const netAmount = stats.income - stats.expense;
        return (
        <View key={stats.currency} style={styles.summaryRow}>
          <View style={[styles.summaryChip, styles.summaryChipFirst]}>
            <MaterialCommunityIcons
              name="arrow-top-right"
              size={20}
              color={Colors.expense}
            />
            <Text
              style={[styles.summaryAmountHero, { color: Colors.expense }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatMoney(stats.expense, stats.currency)}
            </Text>
          </View>

          <View style={[styles.summaryChip, styles.summaryChipMiddle]}>
            <MaterialCommunityIcons
              name="arrow-bottom-left"
              size={16}
              color={Colors.income}
            />
            <Text
              style={[styles.summaryAmount, { color: Colors.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatMoney(stats.income, stats.currency)}
            </Text>
          </View>

          <View style={[styles.summaryChip, styles.summaryChipLast]}>
            <Text style={styles.summaryEquals}>=</Text>
            <Text
              style={[
                styles.summaryAmount,
                { color: netAmount >= 0 ? Colors.income : Colors.expense },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {netAmount >= 0 ? "" : "−"}
              {formatMoney(Math.abs(netAmount), stats.currency)}
            </Text>
          </View>
        </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xxl,
    borderWidth: BORDER_WIDTH,
    borderColor: Colors.outline,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    overflow: "hidden",
    paddingTop: Spacing.sm,
  },
  scrollContent: {
    alignItems: "center",
  },
  monthItem: {
    width: MONTH_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  monthPillBase: {
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    borderWidth: BORDER_WIDTH,
    borderColor: "transparent",
    minWidth: 96,
  },
  monthPillSelected: {
    backgroundColor: Colors.secondary.container,
    borderColor: Colors.secondary.main,
  },
  monthText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    fontWeight: "500",
  },
  monthTextSelected: {
    ...Typography.titleSmall,
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  yearText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 1,
    fontSize: 10,
  },
  yearTextSelected: {
    color: Colors.secondary.onContainer,
  },
  currentDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.secondary.main,
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: Spacing.xs,
    padding: Spacing.md,
    marginTop: Spacing.sm,
  },
  summaryChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Shape.md,
  },
  summaryChipFirst: {
    flex: 1.3,
    backgroundColor: Colors.errorContainer,
  },
  summaryChipMiddle: {
    flex: 1,
    backgroundColor: Colors.successContainer,
  },
  summaryChipLast: {
    flex: 1,
    backgroundColor: Colors.surface.containerHighest,
  },
  summaryEquals: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
    fontWeight: "600",
  },
  summaryAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
  // Expense hero — big, bold, expressive
  summaryAmountHero: {
    ...Typography.headlineMedium,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
});
