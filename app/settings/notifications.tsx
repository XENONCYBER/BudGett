import { Card } from "@/components/ui/GlassCard";
import { Colors, Spacing, Typography } from "@/constants/theme";
import { useSettingsStore } from "@/store/settings-store";
import { Ionicons } from "@expo/vector-icons";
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
    hapticEnabled,
    setHapticEnabled,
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
        <Animated.View entering={FadeInDown.delay(100)}>
          <Text style={styles.sectionTitle}>Push Notifications</Text>
          <Card variant="filled" style={styles.card}>
            <NotificationToggle
              icon="notifications-outline"
              title="Enable Notifications"
              subtitle="Receive updates about splits and settlements"
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
            />
          </Card>
        </Animated.View>

        {/* Notification Types */}
        <Animated.View entering={FadeInDown.delay(200)}>
          <Text style={styles.sectionTitle}>Notification Types</Text>
          <Card variant="filled" style={styles.card}>
            <NotificationToggle
              icon="cash-outline"
              title="Expense Added"
              subtitle="When someone adds you to an expense"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
            />
            <View style={styles.divider} />
            <NotificationToggle
              icon="checkmark-circle-outline"
              title="Settlement Received"
              subtitle="When someone settles up with you"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
            />
            <View style={styles.divider} />
            <NotificationToggle
              icon="person-add-outline"
              title="Friend Requests"
              subtitle="When someone sends you a friend request"
              value={notificationsEnabled}
              onValueChange={() => {}}
              disabled={!notificationsEnabled}
            />
          </Card>
        </Animated.View>

        {/* Haptic Feedback */}
        <Animated.View entering={FadeInDown.delay(300)}>
          <Text style={styles.sectionTitle}>Feedback</Text>
          <Card variant="filled" style={styles.card}>
            <NotificationToggle
              icon="phone-portrait-outline"
              title="Haptic Feedback"
              subtitle="Vibration feedback for actions"
              value={hapticEnabled}
              onValueChange={setHapticEnabled}
            />
          </Card>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

function NotificationToggle({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.toggleItem, disabled && styles.toggleItemDisabled]}>
      <Ionicons
        name={icon}
        size={22}
        color={disabled ? Colors.text.muted : Colors.text.secondary}
      />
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
          false: Colors.surface.containerHigh,
          true: Colors.primary.main,
        }}
        thumbColor={value ? "#fff" : Colors.text.muted}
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  sectionTitle: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  card: {
    padding: 0,
    overflow: "hidden",
  },
  toggleItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  toggleItemDisabled: {
    opacity: 0.5,
  },
  toggleContent: {
    flex: 1,
  },
  toggleTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  toggleTitleDisabled: {
    color: Colors.text.muted,
  },
  toggleSubtitle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.lg,
  },
});
