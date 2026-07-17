import {
    Colors,
    Group,
    GroupPosition,
    Shape,
    Spacing,
    Typography,
    groupedCorners,
} from "@/constants/theme";
import { useSettingsStore } from "@/store/settings-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React from "react";
import {
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const {
    notificationsEnabled,
    setNotificationsEnabled,
  } = useSettingsStore();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Notifications</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Push Notifications */}
        <Animated.View entering={FadeInDown.delay(100).springify()}>
          <Text style={styles.sectionTitle}>Push Notifications</Text>
          <View style={styles.group}>
            <NotificationToggle
              icon="bell"
              container={Colors.primary.container}
              onContainer={Colors.primary.onContainer}
              title="Enable Notifications"
              subtitle="Receive updates about splits and settlements"
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              position="single"
            />
          </View>
        </Animated.View>

        {/* Notification Types — M3E connected group */}
        <Animated.View entering={FadeInDown.delay(200).springify()}>
          <Text style={styles.sectionTitle}>Notification Types</Text>
          <View style={styles.group}>
            <NotificationToggle
              icon="cash-plus"
              container={Colors.secondary.container}
              onContainer={Colors.secondary.onContainer}
              title="Expense Added"
              subtitle="When someone adds you to an expense"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
              position="first"
            />
            <NotificationToggle
              icon="handshake"
              container={Colors.tertiary.container}
              onContainer={Colors.tertiary.onContainer}
              title="Settlement Received"
              subtitle="When someone settles up with you"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
              position="middle"
            />
            <NotificationToggle
              icon="account-plus"
              container={Colors.primary.container}
              onContainer={Colors.primary.onContainer}
              title="Friend Requests"
              subtitle="When someone sends you a friend request"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
              position="last"
            />
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

function NotificationToggle({
  icon,
  container,
  onContainer,
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
  position = "single",
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  container: string;
  onContainer: string;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  position?: GroupPosition;
}) {
  return (
    <View
      style={[
        styles.toggleItem,
        groupedCorners(position),
        disabled && styles.toggleItemDisabled,
      ]}
    >
      <View style={[styles.toggleIcon, { backgroundColor: container }]}>
        <MaterialCommunityIcons name={icon} size={20} color={onContainer} />
      </View>
      <View style={styles.toggleContent}>
        <Text
          style={[styles.toggleTitle, disabled && styles.toggleTitleDisabled]}
        >
          {title}
        </Text>
        <Text style={styles.toggleSubtitle}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{
          false: Colors.surface.containerHighest,
          true: Colors.primary.main,
        }}
        thumbColor={value ? Colors.primary.onMain : Colors.text.muted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  // M3E connected list group
  group: {
    gap: Group.gap,
  },
  toggleItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    gap: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  toggleItemDisabled: {
    opacity: 0.5,
  },
  toggleIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleContent: {
    flex: 1,
  },
  toggleTitle: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  toggleTitleDisabled: {
    color: Colors.text.muted,
  },
  toggleSubtitle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
});
