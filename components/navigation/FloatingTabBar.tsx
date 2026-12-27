import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

const tabs: Record<string, { label: string; active: Icon; inactive: Icon }> = {
  index: { label: "Home", active: "home", inactive: "home-outline" },
  friends: { label: "People", active: "account-group", inactive: "account-group-outline" },
  activity: { label: "Activity", active: "clock", inactive: "clock-outline" },
  stats: { label: "Stats", active: "chart-bar", inactive: "chart-bar" },
  profile: { label: "Profile", active: "account", inactive: "account-outline" },
};

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const { bottom, left, right } = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottom, Spacing.xs), paddingLeft: left, paddingRight: right }]}>
      {state.routes.map((route, index) => {
        const tab = tabs[route.name];
        if (!tab) return null;
        const selected = state.index === index;

        return (
          <Fragment key={route.key}>
            {route.name === "activity" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add transaction"
                onPress={() => router.push("/transaction/create")}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              >
                <View style={styles.addIcon}>
                  <MaterialCommunityIcons name="plus" size={22} color={Colors.primary.onMain} />
                </View>
                <Text style={styles.addLabel}>Add</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              onPress={() => {
                const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <View style={[styles.tabIcon, selected && styles.selectedIcon]}>
                <MaterialCommunityIcons
                  name={selected ? tab.active : tab.inactive}
                  size={21}
                  color={selected ? Colors.primary.onContainer : Colors.text.secondary}
                />
              </View>
              <Text style={[styles.label, selected && styles.selectedLabel]}>{tab.label}</Text>
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingTop: Spacing.xs,
    backgroundColor: Colors.surface.container,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.outline,
  },
  tab: {
    flex: 1,
    minWidth: 48,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: Spacing.xs,
    gap: 2,
  },
  tabIcon: { minWidth: 36, height: 28, borderRadius: Shape.sm, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  selectedIcon: { backgroundColor: Colors.primary.container, borderBottomColor: Colors.primary.main },
  addIcon: { width: 36, height: 28, borderRadius: Shape.xs, backgroundColor: Colors.primary.main, alignItems: "center", justifyContent: "center" },
  label: { ...Typography.labelSmall, color: Colors.text.secondary, textAlign: "center" },
  selectedLabel: { color: Colors.text.primary, fontWeight: "700" },
  addLabel: { ...Typography.labelSmall, color: Colors.primary.main, textAlign: "center" },
  pressed: { opacity: 0.72 },
});
