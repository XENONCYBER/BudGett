import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { expressiveColor, Shape, Spacing, Typography, type ExpressiveTone } from "@/constants/theme";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type PressableProps } from "react-native";

export type BudgetCardItem = {
  category: string;
  name: string;
  icon: string;
  tint: string;
  tone: ExpressiveTone;
  amount: number;
  spent: number;
  remaining: number;
};
const holdDuration = 450;

export function BudgetCategoryRail({ items, currency, ready, onOpen, onManage }: {
  items: readonly BudgetCardItem[];
  currency: CurrencyCode;
  ready: boolean;
  onOpen: (item: BudgetCardItem) => void;
  onManage: (item: BudgetCardItem) => void;
}) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const viewport = measuredWidth || Math.max(1, width - 2 * Spacing.lg);
  const gap = Spacing.sm;
  const peek = items.length > 2 ? Spacing.xl : 0;
  const tileWidth = Math.min(234, Math.max(120, 126 * fontScale, (viewport - gap - (peek ? peek + gap : 0)) / 2));
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
    snapToInterval={tileWidth + gap} onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
    contentContainerStyle={styles.rail} accessibilityLabel="Category budgets">
    {items.map(item => <BudgetCategoryCard key={item.category} item={item} width={tileWidth} currency={currency}
      ready={ready} onOpen={() => onOpen(item)} onManage={() => onManage(item)} />)}
  </ScrollView>;
}

function BudgetCategoryCard({ item, width, currency, ready, onOpen, onManage }: {
  item: BudgetCardItem; width: number; currency: CurrencyCode; ready: boolean; onOpen: () => void; onManage: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const gesture = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined>(undefined);
  const openedDetails = useRef(false);
  useEffect(() => () => {
    if (gesture.current) clearTimeout(gesture.current.timer);
  }, []);

  // Cancel a web hold when the pointer moves far enough to scroll the rail.
  const cancelHold = () => {
    if (gesture.current) clearTimeout(gesture.current.timer);
    gesture.current = undefined;
  };
  const manageWeb = () => {
    cancelHold();
    if (openedDetails.current) return;
    openedDetails.current = true;
    onManage();
  };
  const webActions: PressableProps & { onContextMenu?: (event: { preventDefault(): void }) => void } = Platform.OS === "web" ? {
    onPointerDown: ({ nativeEvent: { button, clientX, clientY } }) => {
      cancelHold();
      openedDetails.current = false;
      if (button !== 0) return;
      gesture.current = { x: clientX, y: clientY, timer: setTimeout(manageWeb, holdDuration) };
    },
    onPointerMove: ({ nativeEvent: { clientX, clientY } }) => {
      const start = gesture.current;
      if (start && Math.hypot(clientX - start.x, clientY - start.y) > 10) cancelHold();
    },
    onPointerCancel: cancelHold,
    onPointerLeave: cancelHold,
    onPointerUp: cancelHold,
    onContextMenu: event => {
      event.preventDefault();
      manageWeb();
    },
    onKeyDown: event => {
      const { key, shiftKey } = event.nativeEvent;
      openedDetails.current = false;
      if (key === "ContextMenu" || (shiftKey && key === "F10")) {
        event.preventDefault();
        manageWeb();
      }
    },
  } : { onLongPress: onManage, delayLongPress: holdDuration };
  const used = ready ? Math.round(item.spent / item.amount * 100) : undefined;
  const tint = expressiveColor(colors, item.tone);
  const limit = formatMoney(item.amount, currency);
  const spent = ready ? formatMoney(item.spent, currency) : "—";

  return <Pressable accessibilityRole="button" accessibilityLabel={
    `${item.name}, ${ready ? spent + " spent" : "spending syncing"}, ${limit} limit`}
    accessibilityHint="Opens category spending. Touch and hold for budget details, edit, or delete."
    accessibilityActions={[{ name: "longpress", label: "Manage budget" }]}
    onAccessibilityAction={event => { if (event.nativeEvent.actionName === "longpress") onManage(); }}
    onPress={() => { if (!openedDetails.current) onOpen(); }} {...webActions}
    style={({ pressed }) => [styles.tile, { width, minHeight: width }, pressed && styles.pressed]}>
    <View style={styles.tileTop}>
      <CategoryIcon name={item.icon} color={tint.background} size={19} contained containerSize={36} style={styles.roundIcon} />
      <Text style={styles.limit} numberOfLines={1} adjustsFontSizeToFit>{limit}</Text>
    </View>
    <View style={styles.amountBlock}>
      <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
      <Text style={styles.spent} numberOfLines={1} adjustsFontSizeToFit>{spent}</Text>
    </View>
    <BudgetProgress label={item.name} used={used} color={ready && item.remaining < 0 ? colors.expense : tint.ink} />
  </Pressable>;
}

export function BudgetProgress({ label, used, color }: { label: string; used?: number; color: string }) {
  const styles = useStyles();
  const bounded = Math.max(0, Math.min(100, used ?? 0));
  const split = bounded > 0 && bounded < 100;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label + " budget used"}
    accessibilityValue={used === undefined ? { text: "Spending syncing" } : { min: 0, max: 100, now: bounded, text: used + "% used" }}>
    <View style={styles.scale}>
      <Text style={styles.scaleLabel}>0%</Text>
      {used !== undefined && used !== 0 && used !== 100 && <Text numberOfLines={1} style={[styles.current, { color, left: `${Math.max(25, Math.min(75, bounded))}%` }]}>
        {used}%
      </Text>}
      <Text style={styles.scaleLabel}>100%</Text>
    </View>
    <View style={styles.progress}>
      {bounded > 0 && <View style={[styles.segment, { flex: bounded, backgroundColor: color }]} />}
      {split && <View style={styles.marker} />}
      {bounded < 100 && <View style={[styles.segment, styles.track, { flex: 100 - bounded }]} />}
    </View>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  rail: { gap: Spacing.sm, paddingBottom: Spacing.xs },
  tile: { borderRadius: Shape.xxl, padding: Spacing.md, backgroundColor: colors.surface.container,
    justifyContent: "space-between", gap: Spacing.xs, overflow: "hidden", userSelect: "none" },
  pressed: { opacity: 0.76 },
  roundIcon: { borderRadius: Shape.full },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.xs },
  limit: { ...Typography.labelMedium, color: colors.text.muted, minWidth: 0, flexShrink: 1 },
  amountBlock: { gap: 2 },
  name: { ...Typography.labelLarge, color: colors.text.secondary },
  spent: { ...Typography.headlineLarge, fontVariant: ["tabular-nums"], color: colors.text.primary },
  scale: { minHeight: 16, flexDirection: "row", justifyContent: "space-between" },
  scaleLabel: { fontSize: 10, fontWeight: "600", color: colors.text.secondary },
  current: { position: "absolute", width: 40, marginLeft: -20, textAlign: "center", fontSize: 10, fontWeight: "700" },
  progress: { height: 15, flexDirection: "row", alignItems: "stretch", gap: 3 },
  segment: { borderRadius: Shape.full },
  marker: { width: 1, borderRadius: Shape.full, backgroundColor: colors.outlineInteractive },
  track: { backgroundColor: colors.surface.containerHighest },
}));
