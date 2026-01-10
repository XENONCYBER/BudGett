import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import React, { useEffect, useMemo, useRef } from "react";
import {
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const MONTH_WIDTH = 100;
// Calculate padding to center the months
// Account for container's marginHorizontal (Spacing.lg * 2 = 32px)
const CONTAINER_MARGIN = 32;
const CONTENT_WIDTH = SCREEN_WIDTH - CONTAINER_MARGIN;
const HORIZONTAL_PADDING = (CONTENT_WIDTH - MONTH_WIDTH) / 2;

interface MonthPickerProps {
  selectedMonth: Date;
  onMonthChange: (date: Date) => void;
  monthlyStats?: {
    income: number;
    expense: number;
  };
  formatCurrency: (n: number) => string;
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
  formatCurrency,
  transactionDates = [],
}: MonthPickerProps) {
  const scrollRef = useRef<ScrollView>(null);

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
    if (scrollRef.current && selectedIndex >= 0) {
      // Use InteractionManager to wait for layout to complete
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({
          x: selectedIndex * MONTH_WIDTH,
          animated: false,
        });
      }, 150);
      
      return () => clearTimeout(timer);
    }
  }, [selectedIndex, months.length]);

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

  const netAmount = monthlyStats
    ? monthlyStats.income - monthlyStats.expense
    : 0;

  return (
    <Animated.View entering={FadeIn} style={styles.container}>
      {/* Month Scroll */}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: HORIZONTAL_PADDING },
        ]}
        snapToInterval={MONTH_WIDTH}
        decelerationRate="fast"
      >
        {months.map((month, index) => (
          <TouchableOpacity
            key={index}
            style={[
              styles.monthItem,
              isSelected(month) && styles.monthItemSelected,
            ]}
            onPress={() => onMonthChange(month)}
          >
            <Text
              style={[
                styles.monthText,
                isSelected(month) && styles.monthTextSelected,
                isCurrentMonth(month) &&
                  !isSelected(month) &&
                  styles.monthTextCurrent,
              ]}
            >
              {MONTH_NAMES[month.getMonth()]}
            </Text>
            <Text
              style={[
                styles.yearText,
                isSelected(month) && styles.yearTextSelected,
              ]}
            >
              {month.getFullYear()}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Indicator line under selected */}
      <View style={styles.indicatorBar} />

      {/* Monthly Summary */}
      {monthlyStats && (
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryArrow}>▼</Text>
            <Text style={[styles.summaryAmount, { color: Colors.expense }]}>
              {formatCurrency(monthlyStats.expense)}
            </Text>
          </View>

          <View style={styles.summaryItem}>
            <Text style={[styles.summaryArrow, { color: Colors.income }]}>
              ▲
            </Text>
            <Text style={[styles.summaryAmount, { color: Colors.income }]}>
              {formatCurrency(monthlyStats.income)}
            </Text>
          </View>

          <View style={styles.summaryItem}>
            <Text style={styles.summaryEquals}>=</Text>
            <Text
              style={[
                styles.summaryAmount,
                { color: netAmount >= 0 ? Colors.income : Colors.expense },
              ]}
            >
              {netAmount >= 0 ? "" : "-"}
              {formatCurrency(Math.abs(netAmount))}
            </Text>
          </View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    overflow: "hidden",
  },
  scrollContent: {
    paddingVertical: Spacing.sm,
  },
  monthItem: {
    width: MONTH_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xs,
  },
  monthItemSelected: {},
  monthText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    fontWeight: "500",
  },
  monthTextSelected: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  monthTextCurrent: {
    color: Colors.primary.main,
  },
  yearText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 1,
    fontSize: 10,
  },
  yearTextSelected: {
    color: Colors.text.secondary,
  },
  indicatorBar: {
    height: 3,
    backgroundColor: Colors.primary.main,
    width: 40,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: Spacing.xs,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.outline,
  },
  summaryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  summaryArrow: {
    fontSize: 14,
    color: Colors.expense,
  },
  summaryEquals: {
    ...Typography.titleMedium,
    color: Colors.text.muted,
    fontWeight: "600",
  },
  summaryAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
});
