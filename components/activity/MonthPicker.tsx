import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Group, groupedCornersH, Shape, Spacing, Typography } from "@/constants/theme";
import { monthIndexAtOffset } from "@/store/activity-report";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { useIsFocused } from "expo-router";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

type MonthTotals = { income: number; expense: number; currency: CurrencyCode };

export function MonthPicker({ selectedMonth, onMonthChange, monthlyStats, transactionDates }: {
  selectedMonth: Date;
  onMonthChange: (date: Date) => void;
  monthlyStats?: MonthTotals[];
  transactionDates?: Date[];
}) {
  const colors = useColors();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const { width, fontScale } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const viewport = measuredWidth || Math.max(1, width - 2 * Spacing.lg);
  const itemWidth = Math.min(viewport, Math.max(108, Math.ceil(108 * fontScale)));
  const padding = (viewport - itemWidth) / 2;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const swipe = useRef<"idle" | "dragging" | "released">("idle");
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const animateMonth = useRef<number | undefined>(undefined);

  const selectedTime = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1).getTime();
  const now = new Date();
  const currentTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const months = useMemo(() => {
    const known = new Set([selectedTime, currentTime]);
    for (const date of transactionDates ?? []) {
      const time = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
      if (Number.isFinite(time)) known.add(time);
    }
    return [...known].sort((a, b) => a - b);
  }, [selectedTime, currentTime, transactionDates]);
  const selectedIndex = months.indexOf(selectedTime);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  useLayoutEffect(() => {
    const x = selectedIndex * itemWidth;
    // Native and web both clamp scrollTo until the new months are laid out.
    if (!focused || !measuredWidth || contentWidth + 1 < measuredWidth + x) return;
    const frame = requestAnimationFrame(() => {
      if (swipe.current !== "idle") return;
      const animated = animateMonth.current === selectedTime && !reduceMotion;
      animateMonth.current = undefined;
      scrollRef.current?.scrollTo({ x, animated });
    });
    return () => cancelAnimationFrame(frame);
  }, [contentWidth, focused, itemWidth, measuredWidth, reduceMotion, selectedIndex, selectedTime]);

  function select(index: number, animate: boolean) {
    clearTimeout(settleTimer.current);
    swipe.current = "idle";
    const month = months[index];
    if (month !== selectedTime) {
      animateMonth.current = animate ? month : undefined;
      onMonthChange(new Date(month));
    } else {
      scrollRef.current?.scrollTo({ x: index * itemWidth, animated: animate && !reduceMotion });
    }
  }

  function settle(x: number) {
    if (swipe.current === "released") select(monthIndexAtOffset(x, itemWidth, months.length), false);
  }

  return <View style={styles.container}>
    <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false}
      onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
      onContentSizeChange={nextWidth => setContentWidth(nextWidth)}
      contentContainerStyle={[styles.track, { paddingHorizontal: padding }]}
      snapToInterval={itemWidth} decelerationRate="fast" scrollEventThrottle={16}
      onScroll={event => { offset.current = event.nativeEvent.contentOffset.x; }}
      onScrollBeginDrag={() => {
        clearTimeout(settleTimer.current);
        animateMonth.current = undefined;
        swipe.current = "dragging";
      }}
      onScrollEndDrag={event => {
        if (swipe.current !== "dragging") return;
        swipe.current = "released";
        offset.current = event.nativeEvent.contentOffset.x;
        // A slow touch can finish without a momentum event.
        settleTimer.current = setTimeout(() => settle(offset.current), 140);
      }}
      onMomentumScrollBegin={() => {
        if (swipe.current === "released") clearTimeout(settleTimer.current);
      }}
      onMomentumScrollEnd={event => settle(event.nativeEvent.contentOffset.x)}>
      {months.map((time, index) => {
        const month = new Date(time);
        const selected = time === selectedTime;
        const text = month.toLocaleDateString(undefined, { month: "long" });
        return <Pressable key={time} accessibilityRole="tab" aria-selected={selected}
          accessibilityLabel={text + " " + month.getFullYear()} onPress={() => select(index, true)}
          style={({ pressed }) => [styles.monthItem, { width: itemWidth }, pressed && styles.pressed]}>
          <View style={[styles.pill, selected && styles.selected]}>
            <Text style={[styles.month, selected && styles.selectedText]}>{text}</Text>
            <Text style={[styles.year, selected && styles.selectedYear]}>{month.getFullYear()}</Text>
          </View>
          {time === currentTime && !selected && <View style={styles.currentDot} />}
        </Pressable>;
      })}
    </ScrollView>
    {monthlyStats?.map(stats => {
      const net = stats.income - stats.expense;
      return <View key={stats.currency} style={styles.summary}>
        {monthlyStats.length > 1 && <Text style={styles.code}>{stats.currency}</Text>}
        <View style={styles.metrics}>
          <Metric position="first" icon="arrow-top-right" label="Spending" value={formatMoney(stats.expense, stats.currency)} tone={colors.expense}
            background={colors.errorContainer} />
          <Metric position="middle" icon="arrow-bottom-left" label="Income" value={formatMoney(stats.income, stats.currency)} tone={colors.income}
            background={colors.successContainer} />
          <Metric position="last" icon="equal" label="Net" value={formatMoney(net, stats.currency)} tone={net >= 0 ? colors.income : colors.expense}
            background={colors.surface.containerHigh} />
        </View>
      </View>;
    })}
  </View>;
}

function Metric({ label, value, tone, background, position, icon }: {
  label: string; value: string; tone: string; background: string; position: "first" | "middle" | "last";
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}) {
  const styles = useStyles();
  return <View accessible accessibilityLabel={label + " " + value}
    style={[styles.metric, groupedCornersH(position, Shape.lg), position === "first" && styles.heroMetric, { backgroundColor: background }]}>
    <MaterialCommunityIcons name={icon} size={position === "first" ? 20 : 16} color={tone} />
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.metricValue, position === "first" && styles.heroAmount, { color: tone }]}>{value}</Text>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  container: { backgroundColor: colors.surface.container, marginBottom: Spacing.md, borderRadius: Shape.xl,
    overflow: "hidden", paddingTop: Spacing.sm },
  track: { alignItems: "center" },
  monthItem: { minHeight: 58, justifyContent: "center", paddingHorizontal: Spacing.xs },
  pill: { alignItems: "center", paddingHorizontal: Spacing.xs, paddingVertical: Spacing.sm,
    borderRadius: Shape.full, backgroundColor: "transparent", overflow: "hidden" },
  selected: { backgroundColor: colors.secondary.container },
  month: { ...Typography.bodySmall, color: colors.text.secondary, textAlign: "center" },
  year: { ...Typography.labelSmall, color: colors.text.secondary, marginTop: 1 },
  selectedText: { ...Typography.titleSmall, color: colors.secondary.onContainer, fontWeight: "700" },
  selectedYear: { color: colors.secondary.onContainer },
  currentDot: { position: "absolute", alignSelf: "center", bottom: 1, width: 4, height: 4, borderRadius: 2,
    backgroundColor: colors.secondary.main },
  pressed: { opacity: 0.7 },
  summary: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.xs },
  code: { ...Typography.labelMedium, color: colors.text.secondary, paddingHorizontal: Spacing.xs },
  metrics: { flexDirection: "row", gap: Group.gap },
  metric: { flex: 1, minWidth: 0, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center",
    padding: Spacing.xs, gap: Spacing.xs },
  heroMetric: { flex: 1.25 },
  metricValue: { ...Typography.financialValue, flexShrink: 1 },
  heroAmount: { ...Typography.headlineMedium, fontWeight: "800", letterSpacing: -0.5 },
}));
