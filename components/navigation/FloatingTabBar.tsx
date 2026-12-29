import { ChromeBlur, useDockBlurTarget } from "@/components/navigation/ScrollChrome";
import { AddTransactionButton, useBrowseKeyboardVisible } from "@/components/navigation/AddTransactionButton";
import { ACTIVE_LABEL_SPACE, ADD_BUTTON_SIZE, DOCK_GAP, DOCK_HEIGHT, shouldStackDock, TRACK_PADDING } from "@/components/navigation/dock-layout";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Motion, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

const tabs = [
  ["index", "Home", "home", "home-outline"],
  ["friends", "People", "account-group", "account-group-outline"],
  ["activity", "Activity", "clock", "clock-outline"],
  ["stats", "Stats", "chart-bar", "chart-bar"],
  ["budgets", "Budgets", "chart-donut", "chart-donut-variant"],
] satisfies [string, string, Icon, Icon][];

function TabButton({ label, active, inactive, selected, labelWidth, onPress, onLongPress }: {
  label: string; active: Icon; inactive: Icon; selected: boolean; labelWidth: number;
  onPress: () => void; onLongPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const progress = useSharedValue(selected ? 1 : 0);
  const scale = useSharedValue(1);
  useEffect(() => {
    progress.set(withSpring(selected ? 1 : 0, { ...Motion.spring, overshootClamping: true }));
  }, [progress, selected]);
  const pill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], ["transparent", colors.primary.main]),
    width: 44 + progress.get() * labelWidth,
    transform: [{ scale: scale.get() }],
  }), [colors.primary.main, labelWidth]);
  const labelStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    width: Math.max(0, (labelWidth - 9) * progress.get()),
    marginLeft: 8 * progress.get(),
  }), [labelWidth]);
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected}
    onPress={onPress} onLongPress={onLongPress} style={styles.tab}
    onPressIn={() => scale.set(withSpring(Motion.pressScaleSmall, Motion.springFast))}
    onPressOut={() => scale.set(withSpring(1, Motion.springBouncy))}>
    <Animated.View style={[styles.pill, pill]}>
      <MaterialCommunityIcons name={selected ? active : inactive} size={21}
        color={selected ? colors.primary.onMain : colors.text.secondary} />
      <Animated.Text style={[styles.label, labelStyle]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86}>{label}</Animated.Text>
    </Animated.View>
  </Pressable>;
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
  const available = Math.min(560, width - left - right - 2 * Spacing.sm);
  const stacked = shouldStackDock(available, fontScale, tabs.length);
  const trackWidth = stacked ? available : available - DOCK_GAP - ADD_BUTTON_SIZE;
  const labelWidth = Math.max(0, Math.min((ACTIVE_LABEL_SPACE + 10) * Math.max(1, fontScale), trackWidth - 44 * tabs.length - 2 * TRACK_PADDING - 2));
  if (keyboardVisible) return null;

  return <View pointerEvents="box-none" style={[styles.frame, { paddingBottom: Math.max(bottom, Spacing.sm), paddingLeft: left, paddingRight: right }]}>
    <View pointerEvents="box-none" style={[styles.dockRow, { width: available }, stacked && styles.stacked]}>
      {stacked && <AddTransactionButton />}
      <View style={[styles.dock, stacked && styles.fullDock]} accessibilityRole="tablist">
        <ChromeBlur target={blurTarget} />
        {tabs.map(([name, label, active, inactive]) => {
          const route = state.routes.find(item => item.name === name);
          if (!route) return null;
          const selected = name === selectedName;
          return <TabButton key={route.key} label={label} active={active} inactive={inactive} selected={selected} labelWidth={labelWidth}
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
  dock: { flex: 1, height: DOCK_HEIGHT, paddingHorizontal: TRACK_PADDING, flexDirection: "row", alignItems: "center",
    justifyContent: "space-around", borderRadius: Shape.dock, overflow: "hidden" },
  fullDock: { flex: 0, alignSelf: "stretch" },
  tab: { minWidth: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  pill: { height: 44, borderRadius: Shape.full, flexDirection: "row", justifyContent: "center", alignItems: "center", overflow: "hidden" },
  label: { ...Typography.labelLarge, fontSize: 16, lineHeight: 22, color: colors.primary.onMain, fontWeight: "700" },
}));
