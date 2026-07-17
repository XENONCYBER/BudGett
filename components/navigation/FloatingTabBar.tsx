import { Colors, Motion, Shape } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import React, { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
    interpolateColor,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Tab configuration with labels
const TAB_CONFIG: Record<
  string,
  {
    label: string;
    active: keyof typeof MaterialCommunityIcons.glyphMap;
    inactive: keyof typeof MaterialCommunityIcons.glyphMap;
  }
> = {
  index: { label: "Home", active: "home", inactive: "home-outline" },
  friends: { label: "Friends", active: "account-group", inactive: "account-group-outline" },
  activity: { label: "Activity", active: "clock", inactive: "clock-outline" },
  stats: {
    label: "Stats",
    active: "chart-bar",
    inactive: "chart-bar",
  },
  profile: { label: "Profile", active: "account", inactive: "account-outline" },
};

// Order of tabs to display
const TAB_ORDER = ["index", "friends", "activity", "stats", "profile"];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Dimensions
const NAVBAR_HEIGHT = 64;
const FAB_SIZE = 56;
const NAVBAR_HORIZONTAL_PADDING = 12;
const FAB_GAP = 10;

function TabButton({
  route,
  isFocused,
  onPress,
}: {
  route: string;
  isFocused: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const progress = useSharedValue(isFocused ? 1 : 0);

  const config = TAB_CONFIG[route] || {
    label: "Tab",
    active: "circle",
    inactive: "circle-outline",
  };

  useEffect(() => {
    // M3E: springy (not timed) selection transition
    progress.value = withSpring(isFocused ? 1 : 0, Motion.spring);
  }, [isFocused]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  // Active tab becomes a tonal primary-container pill that springs open
  const bgStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      ["transparent", Colors.primary.main]
    );
    return {
      backgroundColor,
      paddingHorizontal: 10 + progress.value * 6,
    };
  });

  const labelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    maxWidth: progress.value * 60,
    marginLeft: progress.value * 5,
  }));

  const handlePressIn = () => {
    scale.value = withSpring(Motion.pressScaleSmall, Motion.springFast);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, Motion.springBouncy);
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.tab, containerStyle]}
    >
      <Animated.View style={[styles.tabInner, bgStyle]}>
        <MaterialCommunityIcons
          name={isFocused ? config.active : config.inactive}
          size={20}
          color={isFocused ? Colors.primary.onMain : Colors.text.secondary}
        />
        <Animated.Text style={[styles.tabLabel, labelStyle]} numberOfLines={1}>
          {config.label}
        </Animated.Text>
      </Animated.View>
    </AnimatedPressable>
  );
}

function AddButton() {
  const pressed = useSharedValue(0);

  // M3E FAB shape-morph: rounded square that softens + shrinks on press
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withSpring(pressed.value ? Motion.pressScaleSmall : 1, Motion.springFast),
      },
      {
        rotate: withSpring(pressed.value ? "45deg" : "0deg", Motion.springBouncy),
      },
    ],
    borderRadius: withSpring(
      pressed.value ? Shape.morph.fab.pressed : Shape.morph.fab.rest,
      Motion.springBouncy
    ),
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: withSpring(pressed.value ? "-45deg" : "0deg", Motion.springBouncy) },
    ],
  }));

  return (
    <AnimatedPressable
      onPress={() => router.push("/transaction/create")}
      onPressIn={() => {
        pressed.value = 1;
      }}
      onPressOut={() => {
        pressed.value = 0;
      }}
      style={[styles.fab, animatedStyle]}
    >
      <Animated.View style={iconStyle}>
        <MaterialCommunityIcons name="plus" size={26} color={Colors.primary.onMain} />
      </Animated.View>
    </AnimatedPressable>
  );
}

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = state.routes;

  // Sort routes according to TAB_ORDER
  const orderedRoutes = TAB_ORDER.map((name) =>
    routes.find((r) => r.name === name)
  ).filter(Boolean);

  return (
    <View
      style={[styles.container, { paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      <View style={styles.bottomBar}>
        {/* Tonal navbar surface (M3E: solid container, no glass) */}
        <View style={styles.navbarWrapper}>
          <View style={styles.navbar}>
            {orderedRoutes.map((route) => {
              if (!route) return null;
              const routeIndex = routes.findIndex((r) => r.name === route.name);
              return (
                <TabButton
                  key={route.key}
                  route={route.name}
                  isFocused={state.index === routeIndex}
                  onPress={() => navigation.navigate(route.name)}
                />
              );
            })}
          </View>
        </View>

        {/* Separate FAB button on the right */}
        <AddButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: NAVBAR_HORIZONTAL_PADDING,
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: FAB_GAP,
    width: "100%",
  },
  navbarWrapper: {
    flex: 1,
    height: NAVBAR_HEIGHT,
    borderRadius: NAVBAR_HEIGHT / 2,
    overflow: "hidden",
    backgroundColor: Colors.surface.containerHigh,
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  navbar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 4,
  },
  tab: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 1,
  },
  tabInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 44,
    borderRadius: 22,
    overflow: "hidden",
    minWidth: 44,
  },
  tabLabel: {
    fontSize: 12,
    color: Colors.primary.onMain,
    fontWeight: "700",
    letterSpacing: 0.2,
    overflow: "hidden",
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: Shape.morph.fab.rest,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    // M3 elevation — neutral shadow, no neon glow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
});
