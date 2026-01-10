import { Colors } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import { router } from "expo-router";
import React, { useEffect } from "react";
import { Platform, StyleSheet, TouchableOpacity, View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Tab configuration with labels
const TAB_CONFIG: Record<
  string,
  {
    label: string;
    active: keyof typeof Ionicons.glyphMap;
    inactive: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: { label: "Home", active: "home", inactive: "home-outline" },
  friends: { label: "Friends", active: "people", inactive: "people-outline" },
  activity: { label: "Activity", active: "time", inactive: "time-outline" },
  stats: {
    label: "Stats",
    active: "stats-chart",
    inactive: "stats-chart-outline",
  },
  profile: { label: "Profile", active: "person", inactive: "person-outline" },
};

// Order of tabs to display
const TAB_ORDER = ["index", "friends", "activity", "stats", "profile"];

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

// Dimensions
const NAVBAR_HEIGHT = 60;
const FAB_SIZE = 52;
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
    active: "ellipse",
    inactive: "ellipse-outline",
  };

  useEffect(() => {
    progress.value = withTiming(isFocused ? 1 : 0, { duration: 150 });
  }, [isFocused]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const bgStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      ["transparent", Colors.primary.main]
    );
    return {
      backgroundColor,
      paddingHorizontal: withTiming(progress.value === 1 ? 14 : 10, {
        duration: 150,
      }),
    };
  });

  const labelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    width: withTiming(progress.value === 1 ? 45 : 0, { duration: 150 }),
    marginLeft: withTiming(progress.value === 1 ? 4 : 0, { duration: 150 }),
  }));

  const handlePressIn = () => {
    scale.value = withTiming(0.95, { duration: 100 });
  };

  const handlePressOut = () => {
    scale.value = withTiming(1, { duration: 100 });
  };

  return (
    <AnimatedTouchable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.tab, containerStyle]}
      activeOpacity={1}
    >
      <Animated.View style={[styles.tabInner, bgStyle]}>
        <Ionicons
          name={isFocused ? config.active : config.inactive}
          size={20}
          color={isFocused ? "#FFFFFF" : "rgba(255, 255, 255, 0.5)"}
        />
        <Animated.Text style={[styles.tabLabel, labelStyle]} numberOfLines={1}>
          {config.label}
        </Animated.Text>
      </Animated.View>
    </AnimatedTouchable>
  );
}

function AddButton() {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withTiming(0.92, { duration: 100 });
  };

  const handlePressOut = () => {
    scale.value = withTiming(1, { duration: 100 });
  };

  return (
    <AnimatedTouchable
      onPress={() => router.push("/transaction/create")}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.fabTouchable, animatedStyle]}
      activeOpacity={1}
    >
      <View style={styles.fab}>
        <Ionicons name="add" size={24} color="#FFFFFF" />
      </View>
    </AnimatedTouchable>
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
        {/* Main navbar with glassmorphism */}
        <View style={styles.navbarWrapper}>
          <BlurView
            intensity={Platform.OS === "ios" ? 40 : 100}
            tint="dark"
            style={styles.blurView}
          />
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
    // Border glow
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  blurView: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(24, 24, 27, 0.75)",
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
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    minWidth: 40,
  },
  tabLabel: {
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: "600",
    letterSpacing: 0.2,
    overflow: "hidden",
  },
  fabTouchable: {
    flexShrink: 0,
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
    // Glow effect
    shadowColor: Colors.primary.main,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
});
