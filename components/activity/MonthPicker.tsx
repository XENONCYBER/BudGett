import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React, { useEffect, useMemo, useRef } from "react";
import {
    Dimensions,
    NativeScrollEvent,
    NativeSyntheticEvent,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const MONTH_WIDTH = 108;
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

  const netAmount = monthlyStats
    ? monthlyStats.income - monthlyStats.expense
    : 0;

  return (
    <Animated.View entering={FadeIn} style={styles.container}>
      {/* Month Scroll — swipe to change month, centered item is selected */}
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
        onMomentumScrollEnd={handleMomentumEnd}
      >
        {months.map((month, index) => {
          const selected = isSelected(month);
          return (
            <TouchableOpacity
              key={index}
              style={styles.monthItem}
              onPress={() => onMonthChange(month)}
            >
              {/* Single complete style per state — merging a background-only
                  style over the base makes Android drop borderRadius after
                  re-renders inside the snapping ScrollView */}
              <View style={selected ? styles.monthPillSelected : styles.monthPill}>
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
              {/* Dot marks the current month when it isn't selected */}
              {isCurrentMonth(month) && !selected && (
                <View style={styles.currentDot} />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Monthly Summary — M3E connected group, expense is the hero */}
      {monthlyStats && (
        <View style={styles.summaryRow}>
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
              {formatCurrency(monthlyStats.expense)}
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
              {formatCurrency(monthlyStats.income)}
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
    borderRadius: Shape.xl,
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
  monthPill: {
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.lg,
    minWidth: 96,
  },
  monthPillSelected: {
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    // Fixed radius — Shape.full (9999) collapses to 0 on Android after
    // re-render inside the snapping ScrollView
    borderRadius: Shape.lg,
    minWidth: 96,
    backgroundColor: Colors.secondary.container,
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
    backgroundColor: Colors.primary.main,
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 3,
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
    borderRadius: Shape.xs,
  },
  // Connected group: hero expense gets the big rounded left end
  summaryChipFirst: {
    flex: 1.3,
    backgroundColor: Colors.errorContainer,
    borderTopLeftRadius: Shape.lg,
    borderBottomLeftRadius: Shape.lg,
  },
  summaryChipMiddle: {
    flex: 1,
    backgroundColor: Colors.successContainer,
  },
  summaryChipLast: {
    flex: 1,
    backgroundColor: Colors.surface.containerHighest,
    borderTopRightRadius: Shape.lg,
    borderBottomRightRadius: Shape.lg,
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
