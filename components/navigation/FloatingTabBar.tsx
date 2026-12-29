import { ChromeBlur, useDockBlurTarget } from "@/components/navigation/ScrollChrome";
import { AddTransactionButton, useBrowseKeyboardVisible } from "@/components/navigation/AddTransactionButton";
import { ACTIVE_LABEL_SPACE, ADD_BUTTON_SIZE, dockSlotGeometry, DOCK_GAP, DOCK_HEIGHT, shouldStackDock, TRACK_PADDING } from "@/components/navigation/dock-layout";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Motion, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

const tabs = [
  ["index", "Home", "home", "home-outline"],
  ["friends", "People", "account-group", "account-group-outline"],
  ["activity", "Activity", "clock", "clock-outline"],
  ["stats", "Stats", "chart-bar", "chart-bar"],
  ["budgets", "Budgets", "chart-donut", "chart-donut-variant"],
] satisfies [string, string, Icon, Icon][];

const AnimatedTab = Animated.createAnimatedComponent(Pressable);
const dockMotion = { duration: Motion.selectionDuration, easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };
const pressMotion = { duration: Motion.addPressDuration, easing: dockMotion.easing, reduceMotion: ReduceMotion.System };

function allocationFor(active: number): number[] {
  return tabs.map((_, index) => index === active ? 1 : 0);
}

function TabButton({ index, label, active, inactive, selected, iconWidth, labelWidth, allocation, onPress, onLongPress }: {
  index: number; label: string; active: Icon; inactive: Icon; selected: boolean;
  iconWidth: number; labelWidth: number; allocation: SharedValue<number[]>;
  onPress: () => void; onLongPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const scale = useSharedValue(1);
  const position = useAnimatedStyle(() => {
    const slot = dockSlotGeometry(index, iconWidth, labelWidth, allocation.get());
    return { width: slot.width, transform: [{ translateX: slot.left }] };
  });
  const pill = useAnimatedStyle(() => ({ opacity: allocation.get()[index] }));
  const activeIcon = useAnimatedStyle(() => ({ opacity: allocation.get()[index] }));
  const inactiveIcon = useAnimatedStyle(() => ({ opacity: 1 - allocation.get()[index] }));
  const labelStyle = useAnimatedStyle(() => {
    const progress = allocation.get()[index];
    return {
      opacity: Math.max(0, (progress - 0.25) / 0.75),
      transform: [{ translateX: -5 * (1 - progress) }],
    };
  });
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <AnimatedTab accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected}
    onPress={onPress} onLongPress={onLongPress} pressRetentionOffset={16} style={[styles.tab, position]}
    onPressIn={() => scale.set(withTiming(Motion.pressScale, pressMotion))}
    onPressOut={() => scale.set(withTiming(1, pressMotion))}>
    <Animated.View pointerEvents="none" style={[styles.face, press]}>
      <Animated.View style={[styles.pill, pill]} />
      <View style={[styles.icon, { width: iconWidth }]}>
        <Animated.View style={[styles.iconGlyph, inactiveIcon]}>
          <MaterialCommunityIcons name={inactive} size={21} color={colors.text.secondary} />
        </Animated.View>
        <Animated.View style={[styles.iconGlyph, activeIcon]}>
          <MaterialCommunityIcons name={active} size={21} color={colors.primary.onMain} />
        </Animated.View>
      </View>
      {labelWidth > 9 && <Animated.Text aria-hidden
        style={[styles.label, { left: iconWidth, width: labelWidth - 8 }, labelStyle]}
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86}>{label}</Animated.Text>}
    </Animated.View>
  </AnimatedTab>;
}

export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom, left, right } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const keyboardVisible = useBrowseKeyboardVisible();
  const styles = useStyles();
  const blurTarget = useDockBlurTarget();
  const activeRoute = state.routes[state.index];
  const activeName = activeRoute?.name;
  const selectedName = activeName === "category/[key]"
    ? (activeRoute.params as { owned?: string } | undefined)?.owned === "1" ? "budgets" : "stats"
    : activeName?.startsWith("person/") || activeName?.startsWith("settle/") ? "friends" : activeName;
  const selectedIndex = Math.max(0, tabs.findIndex(([name]) => name === selectedName));
  const allocation = useSharedValue(allocationFor(selectedIndex));
  useEffect(() => {
    allocation.set(withTiming(allocationFor(selectedIndex), dockMotion));
  }, [allocation, selectedIndex]);

  const available = Math.min(560, width - left - right - 2 * Spacing.sm);
  const stacked = shouldStackDock(available, fontScale, tabs.length);
  const trackWidth = stacked ? available : available - DOCK_GAP - ADD_BUTTON_SIZE;
  const innerWidth = trackWidth - 2 * TRACK_PADDING;
  const labelWidth = Math.max(0, Math.min((ACTIVE_LABEL_SPACE + 10) * Math.max(1, fontScale), innerWidth - 44 * tabs.length));
  const iconWidth = (innerWidth - labelWidth) / tabs.length;
  if (keyboardVisible) return null;

  return <View pointerEvents="box-none" style={[styles.frame, { paddingBottom: Math.max(bottom, Spacing.sm), paddingLeft: left, paddingRight: right }]}>
    <View pointerEvents="box-none" style={[styles.dockRow, { width: available }, stacked && styles.stacked]}>
      {stacked && <AddTransactionButton />}
      <View style={[styles.dock, { width: trackWidth }]} accessibilityRole="tablist">
        <ChromeBlur target={blurTarget} />
        {tabs.map(([name, label, active, inactive], index) => {
          const route = state.routes.find(item => item.name === name);
          if (!route) return null;
          return <TabButton key={route.key} index={index} label={label} active={active} inactive={inactive}
            selected={index === selectedIndex} iconWidth={iconWidth} labelWidth={labelWidth} allocation={allocation}
            onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
            onPress={() => {
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (name !== activeName && !event.defaultPrevented) navigateToTab(route.key);
            }} />;
        })}
      </View>
      {!stacked && <AddTransactionButton />}
    </View>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  frame: { position: "absolute", zIndex: 4, bottom: 0, left: 0, right: 0, alignItems: "center", paddingTop: Spacing.xs },
  dockRow: { flexDirection: "row", alignItems: "center", gap: DOCK_GAP },
  stacked: { flexDirection: "column", alignItems: "flex-end" },
  dock: { height: DOCK_HEIGHT, borderRadius: Shape.dock, overflow: "hidden" },
  tab: { position: "absolute", top: (DOCK_HEIGHT - 48) / 2, left: 0, height: 48, justifyContent: "center" },
  face: { height: 44, justifyContent: "center", overflow: "hidden" },
  pill: { ...StyleSheet.absoluteFill, marginHorizontal: 1, borderRadius: Shape.full, backgroundColor: colors.primary.main },
  icon: { position: "absolute", left: 0, height: 44 },
  iconGlyph: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  label: { position: "absolute", ...Typography.labelLarge, fontSize: 16, lineHeight: 22, color: colors.primary.onMain, fontWeight: "700" },
}));
