import { SpendingChart } from "@/components/charts/SpendingChart";
import { Button } from "@/components/ui/Button";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Motion, Shape, Spacing, Typography, expressiveColor, mixColors } from "@/constants/theme";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import type { monthCashFlow } from "@/store/budget-report";
import MaterialCommunityIcons from "@/components/ui/MaterialCommunityIcons";
import { useEffect, useId, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const arcLength = 2 * Math.PI * 76;
const arcSweep = arcLength * 0.46;
const chartShape = "M2 61C3 15 22 -3 69 4C161 20 207 -3 292 2Q359 3 359 65L358 198Q359 263 296 256C190 235 135 271 48 254Q1 245 1 204Z";
const agendaShape = "M1 56Q1 -2 65 4C161 22 226 -4 309 3Q359 4 359 54V203Q360 265 295 257C203 235 130 270 55 256Q1 248 1 201Z";

function WaveSurface({ shape, start, end }: { shape: string; start: string; end: string }) {
  const id = "surface" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
    <Svg width="100%" height="100%" viewBox="0 0 360 260" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0%" y1="15%" x2="100%" y2="90%">
          <Stop offset="0" stopColor={start} />
          <Stop offset="1" stopColor={end} />
        </LinearGradient>
      </Defs>
      <Path d={shape} fill={`url(#${id})`} />
    </Svg>
  </View>;
}

const motion = { duration: Motion.surfaceOpenDuration, easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };

export function HomeBudgetHero({ currency, planned, spent, remaining, known, error, onPress }: {
  currency: CurrencyCode; planned: number; spent: number; remaining: number; known: boolean; error: boolean; onPress: () => void;
}) {
  const styles = useStyles();
  const { primary, secondary, expense, surface } = useColors();
  const hasLimit = known && planned > 0;
  const over = hasLimit && remaining < 0;
  const progress = hasLimit ? Math.max(0, Math.min(1, spent / planned)) : 0;
  const position = useSharedValue(0);
  useEffect(() => { position.set(withTiming(progress, motion)); }, [position, progress]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: arcSweep * (1 - position.get()) }));
  const id = `homeBudget${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const amount = hasLimit ? formatMoney(Math.abs(remaining), currency) : undefined;
  const display = amount ?? (known ? "Set a limit" : "—");
  const { width, fontScale } = useWindowDimensions();
  // Reserve the right edge for the arc, even where automatic text fitting is unavailable.
  const available = (width - Spacing.lg * 2) * 0.7;
  const fontSize = Math.min(46, Math.floor(available / (display.length * 0.62)));
  const inset = Math.max(0, fontScale - 1) * 32;

  return <Pressable accessibilityRole="button" accessibilityLabel={amount
    ? `${over ? "Over budget" : "Budget left"}, ${amount}. Open Budgets` : "Budget left. Open Budgets"}
    onPress={onPress} style={({ pressed }) => [styles.budget, { paddingTop: 49 + inset, paddingBottom: 42 + inset }, pressed && styles.pressed]}>
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Svg width="100%" height="100%" viewBox="0 0 360 200" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0" stopColor={mixColors(primary.container, secondary.container, 0.24)} />
            <Stop offset="1" stopColor={mixColors(primary.container, surface.background, 0.42)} />
          </LinearGradient>
        </Defs>
        <Path d="M2 105C6 45 44 29 100 24C156 19 207 -2 268 4C330 9 359 55 358 112C357 179 320 205 256 196C196 188 162 168 99 180C32 192 -3 167 2 105Z"
          fill={`url(#${id})`} />
        <Path d="M17 30L25 34M31 13L37 22M50 7L52 17" stroke={primary.main} strokeWidth={5} strokeLinecap="round" />
        <G transform="rotate(-110 263 99)">
          <Circle cx={263} cy={99} r={76} stroke={primary.onContainer} strokeOpacity={0.18} strokeWidth={16}
            fill="none" strokeLinecap="round" strokeDasharray={[arcSweep, arcLength]} />
          {hasLimit && spent > 0 && <AnimatedCircle animatedProps={arc} cx={263} cy={99} r={76} stroke={over ? expense : primary.main}
            strokeWidth={16} fill="none" strokeLinecap="round" strokeDasharray={[arcSweep, arcLength]} />}
        </G>
      </Svg>
    </View>
    <View style={styles.budgetHead}>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.heroLabel}>{over ? "Over budget" : "Budget left"}</Text>
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.budgetAmount, { fontSize }]}>
      {display}
    </Text>
    <View style={styles.budgetDetails}>
      {hasLimit ? <>
        <BudgetFact tint={expense} text={`${formatMoney(spent, currency)} spent`} />
        <BudgetFact tint={primary.main} text={`${formatMoney(planned, currency)} limit`} />
      </> : <Text style={styles.budgetDetail}>{error ? "Budget unavailable" : known ? "Add a monthly budget" : "Syncing monthly budget…"}</Text>}
    </View>
  </Pressable>;
}

function BudgetFact({ tint, text }: { tint: string; text: string }) {
  const styles = useStyles();
  return <View style={styles.fact}><View style={[styles.dot, { backgroundColor: tint }]} /><Text style={styles.budgetDetail}>{text}</Text></View>;
}

type MonthFlow = ReturnType<typeof monthCashFlow>;

export function HomeMonthWidget({ month, currency, currencies, flow, known, error, onCurrencyChange }: {
  month: Date; currency: CurrencyCode; currencies: readonly CurrencyCode[]; flow: MonthFlow;
  known: boolean; error: boolean; onCurrencyChange: (code: CurrencyCode) => void;
}) {
  const styles = useStyles();
  const [mode, setMode] = useState<"expense" | "income">("expense");
  const [selected, setSelected] = useState<number>();
  const opacity = useSharedValue(1);
  const chartMotion = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const { primary, secondary, expense, income, errorContainer, successContainer, surface } = useColors();
  const spending = mode === "expense";
  const labels = useMemo(() => {
    const shortMonth = month.toLocaleDateString(undefined, { month: "short" });
    return flow.points.map((_, index) => `${shortMonth} ${index + 1}`);
  }, [flow.points, month]);
  const values = useMemo(() => flow.points.map(point => point[mode]), [flow.points, mode]);
  const selectedValue = selected === undefined ? undefined : values[selected];
  const hasPoints = known && values.some(value => value > 0);
  return <View style={styles.month}>
    <View style={styles.chartCard}>
      <WaveSurface shape={chartShape}
        start={mixColors(primary.container, surface.background, 0.48)}
        end={mixColors(secondary.container, spending ? errorContainer : successContainer, 0.62)} />
      <View style={styles.chartHead}>
        <Text accessibilityRole="header" style={styles.chartTitle}>This month</Text>
        <View accessibilityRole="tablist" style={styles.chartTabs}>
          {(["expense", "income"] as const).map(item => <Pressable key={item} accessibilityRole="tab" aria-selected={mode === item}
            onPress={() => {
              if (mode === item) return;
              setMode(item);
              setSelected(undefined);
              opacity.set(0.68);
              opacity.set(withTiming(1, motion));
            }} style={[styles.chartTab, mode === item && styles.chartTabActive]}>
            <Text style={[styles.chartTabLabel, mode === item && styles.chartTabInk]}>{item === "expense" ? "Spending" : "Income"}</Text>
          </Pressable>)}
        </View>
      </View>
      {currencies.length > 1 && <View style={styles.currencyRow}>
        {currencies.map(code => <Pressable key={code} accessibilityRole="button" aria-selected={currency === code}
          onPress={() => { setSelected(undefined); onCurrencyChange(code); }} style={[styles.currency, currency === code && styles.chartTabActive]}>
          <Text style={[styles.chartTabLabel, currency === code && styles.chartTabInk]}>{code}</Text>
        </Pressable>)}
      </View>}
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.chartAmount}>{known ? formatMoney(flow[mode], currency) : "—"}</Text>
      <Animated.View style={chartMotion}>
        {hasPoints ? <SpendingChart data={values} labels={labels} mode="line" height={112} minimal selectedIndex={selected}
          onSelect={setSelected} labelColor={primary.onContainer} color={spending ? expense : income}
          accessibilityLabel={spending ? "Explore monthly spending" : "Explore monthly income"} /> :
          <Text style={styles.chartStatus}>{error ? "Month unavailable" : !known ? "Syncing this month…" : spending ? "No spending recorded" : "No income recorded"}</Text>}
      </Animated.View>
      {selectedValue !== undefined && hasPoints && <Text accessibilityLiveRegion="polite" style={styles.selectedPoint}>
        {labels[selected ?? 0]} · {formatMoney(selectedValue, currency)} month to date
      </Text>}
    </View>
    <View style={styles.monthTiles}>
      <MonthTile title="Income" icon="arrow-bottom-left" value={known ? formatMoney(flow.income, currency) : "—"} tone="green" />
      <MonthTile title="Net" icon="scale-balance" value={known ? formatMoney(flow.income - flow.expense, currency) : "—"} tone="secondary" />
    </View>
  </View>;
}

function MonthTile({ title, value, icon, tone }: { title: string; value: string; icon: "arrow-bottom-left" | "scale-balance"; tone: "green" | "secondary" }) {
  const styles = useStyles();
  const colors = useColors();
  const tint = tone === "green" ? expressiveColor(colors, tone) :
    { background: colors.secondary.container, ink: colors.secondary.onContainer };
  return <View style={[styles.tile, { backgroundColor: tint.background }]}>
    <View style={[styles.tileIcon, { backgroundColor: tint.ink + "22" }]}>
      <MaterialCommunityIcons name={icon} size={22} color={tint.ink} />
    </View>
    <View style={styles.tileText}>
      <Text style={[styles.tileLabel, { color: tint.ink }]}>{title}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileAmount, { color: tint.ink }]}>{value}</Text>
    </View>
  </View>;
}

export type HomeAgendaItem = {
  id: string; title: string; wallet?: string; status: string; amount: number; currency: CurrencyCode;
  tone: "bill" | "income" | "investment" | "card"; overdue: boolean;
};

const agendaIcons = {
  bill: "calendar-clock-outline", income: "cash-plus", investment: "chart-line", card: "credit-card-outline",
} as const;

export function HomeAgenda({ items, currency, status, onPlanner, onItem }: {
  items: HomeAgendaItem[]; currency: CurrencyCode; status?: string; onPlanner: () => void; onItem: (item: HomeAgendaItem) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { primary, secondary } = colors;
  return <View style={styles.agenda}>
    <WaveSurface shape={agendaShape} start={primary.container} end={mixColors(primary.container, secondary.container, 0.36)} />
    <View style={styles.agendaHead}>
      <Text accessibilityRole="header" style={styles.agendaTitle}>Coming up</Text>
      <Button title="Planner" size="sm" style={styles.planner} onPress={onPlanner}
        icon={color => <MaterialCommunityIcons name="calendar-month-outline" size={18} color={color} />} />
    </View>
    {items.map(item => {
      const tone = expressiveColor(colors, item.tone === "income" ? "green" : item.tone === "investment" ? "yellow" : "red");
      const amount = formatMoney(item.amount, item.currency);
      const description = [item.title, item.wallet, item.status, `${amount} ${item.currency}`].filter(Boolean).join(", ");
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={description}
        onPress={() => onItem(item)} style={({ pressed }) => [styles.agendaRow, { backgroundColor: tone.background }, pressed && styles.pressed]}>
        <View style={[styles.agendaIcon, { backgroundColor: tone.ink }]} aria-hidden>
          <MaterialCommunityIcons name={agendaIcons[item.tone]} size={22} color={tone.background} />
        </View>
        <View style={styles.agendaInfo}>
          <View style={styles.agendaTitleGroup}>
            <Text style={[styles.agendaName, { color: tone.ink }]}>{item.title}</Text>
            {item.wallet && <Text numberOfLines={1} style={[styles.dateText, { color: tone.ink }]}>{item.wallet}</Text>}
          </View>
          <View style={[styles.dateChip, { backgroundColor: mixColors(tone.background, tone.ink, 0.10) }]}>
            <MaterialCommunityIcons name={item.overdue ? "alert-circle-outline" : "calendar-blank-outline"} size={14} color={tone.ink} />
            <Text style={[styles.dateText, { color: tone.ink }]}>{item.status}</Text>
          </View>
        </View>
        <View style={styles.agendaValue}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.agendaAmount, { color: tone.ink }]}>{amount}</Text>
          {item.currency !== currency && <Text style={[styles.dateText, { color: tone.ink }]}>{item.currency}</Text>}
        </View>
      </Pressable>;
    })}
    {!!status && <Text accessibilityLiveRegion="polite" style={styles.agendaStatus}>{status}</Text>}
    {!items.length && !status && <View style={styles.agendaEmpty}>
      <MaterialCommunityIcons name="calendar-check-outline" size={24} color={primary.onContainer} />
      <Text style={styles.agendaName}>Nothing due</Text>
    </View>}
  </View>;
}

const useStyles = createThemedStyles(({ primary, surface, text }) => StyleSheet.create({
  budget: { minHeight: 196, justifyContent: "center", paddingLeft: "11%", paddingRight: "19%", gap: Spacing.xs },
  budgetHead: { paddingEnd: "12%" },
  heroLabel: { ...Typography.titleLarge, color: primary.onContainer },
  budgetAmount: { ...Typography.financialTotal, lineHeight: 54, letterSpacing: -0.6, color: primary.onContainer },
  budgetDetails: { flexDirection: "row", flexWrap: "wrap", columnGap: Spacing.md, rowGap: Spacing.xs },
  fact: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, maxWidth: "100%" },
  dot: { width: 8, height: 8, borderRadius: Shape.full },
  budgetDetail: { ...Typography.labelMedium, color: primary.onContainer, flexShrink: 1 },
  pressed: { opacity: 0.8 },
  month: { gap: Spacing.sm },
  chartCard: { paddingHorizontal: 21, paddingTop: 24, paddingBottom: 28, gap: Spacing.sm },
  chartHead: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: Spacing.sm },
  chartTitle: { ...Typography.titleLarge, color: primary.onContainer, flexShrink: 1 },
  chartTabs: { flexDirection: "row", backgroundColor: surface.container, borderRadius: Shape.full, padding: 2 },
  chartTab: { minHeight: 44, borderRadius: Shape.full, paddingHorizontal: Spacing.sm, justifyContent: "center" },
  chartTabActive: { backgroundColor: primary.main },
  chartTabLabel: { ...Typography.labelMedium, color: text.primary },
  chartTabInk: { color: primary.onMain, fontWeight: "700" },
  currencyRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  currency: { minHeight: 44, justifyContent: "center", borderRadius: Shape.full, paddingHorizontal: Spacing.md, backgroundColor: surface.container },
  chartAmount: { ...Typography.financialTotal, color: primary.onContainer },
  chartStatus: { ...Typography.bodyMedium, color: primary.onContainer, paddingVertical: Spacing.sm },
  selectedPoint: { ...Typography.labelMedium, color: primary.onContainer },
  monthTiles: { flexDirection: "row", gap: Spacing.sm },
  tile: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm, borderRadius: Shape.md, padding: Spacing.md },
  tileIcon: { width: 34, height: 34, borderRadius: Shape.md, alignItems: "center", justifyContent: "center" },
  tileText: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  tileLabel: Typography.labelMedium,
  tileAmount: Typography.titleMedium,
  agenda: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xl, gap: Spacing.sm },
  agendaHead: { paddingHorizontal: Spacing.xs, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: Spacing.sm },
  agendaTitle: { ...Typography.headlineMedium, color: primary.onContainer },
  planner: { marginStart: "auto" },
  agendaRow: { borderRadius: Shape.md, minHeight: 56, padding: Spacing.sm, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  agendaIcon: { width: 36, height: 40, borderRadius: Shape.md, justifyContent: "center", alignItems: "center" },
  agendaInfo: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs },
  agendaTitleGroup: { flexShrink: 1, minWidth: 0 },
  agendaName: { ...Typography.titleMedium, color: primary.onContainer, flexShrink: 1 },
  dateChip: { maxWidth: "100%", flexDirection: "row", gap: Spacing.xs, alignItems: "center",
    paddingHorizontal: Spacing.xs, paddingVertical: 2, borderRadius: Shape.full },
  dateText: { ...Typography.labelSmall, flexShrink: 1 },
  agendaValue: { maxWidth: "36%", flexShrink: 1, alignItems: "flex-end" },
  agendaAmount: { ...Typography.financialValue, textAlign: "right" },
  agendaStatus: { ...Typography.bodySmall, color: primary.onContainer, padding: Spacing.xs },
  agendaEmpty: { minHeight: 64, flexDirection: "row", gap: Spacing.md, alignItems: "center", paddingHorizontal: Spacing.md,
    borderRadius: Shape.xl, backgroundColor: mixColors(primary.container, surface.background, 0.35) },
}));
