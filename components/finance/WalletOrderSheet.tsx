import { moveWallet, walletDropIndex } from "@/components/finance/wallet-order";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Button } from "@/components/ui/Button";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { Motion, Shape, Spacing, Typography, foregroundOnTint, groupedCorners, groupPositionFor } from "@/constants/theme";
import { accountTypeLabels } from "@/store/account-overview";
import { getValidAccountIcon, type Account } from "@/store/account-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

type Drag = {
  index: number; target: number; startY: number; startScroll: number; distance: number;
  viewport?: { top: number; height: number };
};
type DragMotion = { offset: SharedValue<number>; origin: SharedValue<number>; target: SharedValue<number> };

export function WalletOrderSheet({ wallets, onClose, onSave }: {
  wallets: Account[]; onClose: () => void; onSave: (ids: string[]) => void;
}) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const rowHeight = Math.max(68, Math.ceil(42 * fontScale) + 20);
  const stride = rowHeight + Spacing.xs;
  const [draft, setDraft] = useState(wallets);
  const [dragging, setDragging] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const offsetY = useRef(0);
  const contentHeight = useRef(0);
  const drag = useRef<Drag | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const offset = useSharedValue(0);
  const origin = useSharedValue(-1);
  const target = useSharedValue(-1);

  useEffect(() => () => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
  }, []);

  const follow = useCallback((current: Drag) => {
    const distance = current.distance + offsetY.current - current.startScroll;
    const clamped = Math.max(-current.index * stride, Math.min((draft.length - 1 - current.index) * stride, distance));
    current.target = walletDropIndex(current.index, clamped, stride, draft.length);
    offset.set(clamped);
    target.set(current.target);
  }, [draft.length, offset, stride, target]);

  const start = useCallback((index: number, pageY: number) => {
    const current: Drag = { index, target: index, startY: pageY, startScroll: offsetY.current, distance: 0 };
    drag.current = current;
    offset.set(0);
    target.set(index);
    origin.set(index);
    setDragging(true);
    scroll.current?.getNativeScrollRef()?.measure((_x, _y, _width, height, _pageX, top) => {
      if (drag.current === current && height > 0) current.viewport = { top, height };
    });
  }, [offset, origin, target]);

  const move = useCallback((distance: number) => {
    const current = drag.current;
    if (!current) return;
    current.distance = distance;
    follow(current);
    if (frame.current !== undefined) return;
    const scrollNearEdge = () => {
      frame.current = undefined;
      if (drag.current !== current || !current.viewport) return;
      const { top, height } = current.viewport;
      const edge = Math.min(44, height / 4);
      const y = current.startY + current.distance - top;
      const pressure = Math.max(0, y - (height - edge)) - Math.max(0, edge - y);
      const speed = Math.max(-10, Math.min(10, 10 * pressure / edge));
      const next = Math.max(0, Math.min(contentHeight.current - height, offsetY.current + speed));
      if (next === offsetY.current) return;
      offsetY.current = next;
      scroll.current?.scrollTo({ y: next, animated: false });
      follow(current);
      frame.current = requestAnimationFrame(scrollNearEdge);
    };
    frame.current = requestAnimationFrame(scrollNearEdge);
  }, [follow]);

  const end = useCallback((commit: boolean) => {
    const current = drag.current;
    drag.current = undefined;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    origin.set(-1);
    setDragging(false);
    if (current && commit) setDraft(previous => moveWallet(previous, current.index, current.target));
  }, [origin]);

  return <OptionSheet visible title="Reorder wallets" tonal onClose={onClose}
    scrollView={{ ref: scroll, scrollEnabled: !dragging,
      onScroll: event => { if (!drag.current) offsetY.current = event.nativeEvent.contentOffset.y; },
      onContentSizeChange: (_width, height) => { contentHeight.current = height; } }}
    footer={<View style={styles.footer}>
      <Button title="Cancel" size="sm" variant="tonal" disabled={dragging} onPress={onClose} />
      <Button title="Save order" size="sm" style={styles.save} disabled={dragging}
        icon={color => <MaterialCommunityIcons name="check" size={20} color={color} />}
        onPress={() => onSave(draft.map(wallet => wallet.id))} />
    </View>}>
    <Text style={styles.hint}>Drag the handles or use the arrows to change the order on Home.</Text>
    <View style={styles.list}>
      {draft.map((wallet, index) => <WalletOrderRow key={wallet.id} wallet={wallet} index={index} count={draft.length}
        height={rowHeight} stride={stride} dragging={dragging} motion={{ offset, origin, target }}
        onStart={start} onMove={move} onEnd={end}
        onArrow={direction => setDraft(previous => moveWallet(previous, index, index + direction))} />)}
    </View>
  </OptionSheet>;
}

function WalletOrderRow({ wallet, index, count, height, stride, dragging, motion, onStart, onMove, onEnd, onArrow }: {
  wallet: Account; index: number; count: number; height: number; stride: number; dragging: boolean; motion: DragMotion;
  onStart: (index: number, pageY: number) => void; onMove: (distance: number) => void;
  onEnd: (commit: boolean) => void; onArrow: (direction: number) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { offset, origin, target } = motion;
  const gesture = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: event => onStart(index, event.nativeEvent.pageY),
    onPanResponderMove: (_event, state) => onMove(state.dy),
    onPanResponderRelease: () => onEnd(true),
    onPanResponderTerminationRequest: () => false,
    onPanResponderTerminate: () => onEnd(false),
  }), [index, onEnd, onMove, onStart]);

  const neighborOffset = useDerivedValue(() => {
    const from = origin.get();
    const to = target.get();
    const shift = from < index && index <= to ? -stride : to <= index && index < from ? stride : 0;
    return from < 0 ? 0 : withTiming(shift, { duration: Motion.selectionDuration, reduceMotion: ReduceMotion.System });
  });
  const position = useAnimatedStyle(() => {
    const from = origin.get();
    const active = from === index;
    return {
      zIndex: active ? 2 : 0,
      elevation: active ? 4 : 0,
      backgroundColor: active ? colors.primary.container : colors.surface.container,
      transform: [{ translateY: active ? offset.get() : from < 0 ? 0 : neighborOffset.get() }],
    };
  });

  const tint = /^#[\da-f]{6}$/i.test(wallet.color) ? wallet.color : colors.primary.container;
  return <Animated.View style={[styles.row, groupedCorners(groupPositionFor(index, count), Shape.xl), { height }, position]}>
    <View {...gesture.panHandlers} style={styles.grip} accessible={false}>
      <MaterialCommunityIcons name="drag-vertical" size={24} color={colors.text.secondary} />
    </View>
    <View style={[styles.icon, { backgroundColor: tint }]}>
      <MaterialCommunityIcons name={getValidAccountIcon(wallet.icon) as keyof typeof MaterialCommunityIcons.glyphMap}
        size={20} color={foregroundOnTint(tint, colors.text.primary)} />
    </View>
    <View style={styles.identity}>
      <Text numberOfLines={1} style={styles.name}>{wallet.name}</Text>
      <Text numberOfLines={1} style={styles.type}>{accountTypeLabels[wallet.type]}</Text>
    </View>
    {([-1, 1] as const).map(direction => <Pressable key={direction} accessibilityRole="button"
      accessibilityLabel={`Move ${wallet.name} ${direction < 0 ? "up" : "down"}`}
      disabled={dragging || index + direction < 0 || index + direction >= count}
      onPress={() => onArrow(direction)} style={({ pressed }) => [styles.arrow,
        (index + direction < 0 || index + direction >= count) && styles.disabled, pressed && styles.pressed]}>
      <View style={styles.arrowFace}>
        <MaterialCommunityIcons name={direction < 0 ? "chevron-up" : "chevron-down"} size={22} color={colors.primary.onContainer} />
      </View>
    </Pressable>)}
  </Animated.View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  hint: { ...Typography.bodyMedium, color: colors.text.secondary, marginBottom: Spacing.sm },
  list: { gap: Spacing.xs },
  row: { flexDirection: "row", alignItems: "center", paddingEnd: Spacing.xs },
  grip: { width: 44, alignSelf: "stretch", alignItems: "center", justifyContent: "center", touchAction: "none" },
  icon: { width: 32, height: 32, borderRadius: Shape.md, alignItems: "center", justifyContent: "center" },
  identity: { flex: 1, minWidth: 0, marginHorizontal: Spacing.sm },
  name: { ...Typography.titleMedium, color: colors.text.primary },
  type: { ...Typography.labelMedium, color: colors.text.secondary },
  arrow: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: Shape.full },
  arrowFace: { width: 36, height: 36, borderRadius: Shape.full, backgroundColor: colors.primary.container,
    alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.38 },
  pressed: { opacity: 0.7 },
  footer: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  save: { flexGrow: 1 },
}));
