import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { Colors, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuthStore();
  const { profile } = useUserStore();
  const { friends } = useFriendsStore();
  const { formatCurrency } = useSettingsStore();
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);

  const handleSignOut = async () => {
    setShowSignOutDialog(false);
    await signOut();
    router.replace("/(auth)/welcome");
  };

  const totalOwed = friends.reduce(
    (sum, f) => (f.balance > 0 ? sum + f.balance : sum),
    0
  );
  const totalOwe = friends.reduce(
    (sum, f) => (f.balance < 0 ? sum + Math.abs(f.balance) : sum),
    0
  );

  const displayName = profile?.displayName || "User";
  const username = profile?.username || "user";

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Sign Out Confirmation Dialog */}
      <ConfirmDialog
        visible={showSignOutDialog}
        onClose={() => setShowSignOutDialog(false)}
        onConfirm={handleSignOut}
        title="Sign Out"
        message="Are you sure you want to sign out of your account?"
        confirmText="Sign Out"
        cancelText="Cancel"
        variant="danger"
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <Animated.View entering={FadeInDown.delay(100)}>
          <Card variant="outlined" style={styles.profileCard}>
            <Avatar
              name={displayName}
              size="xl"
              imageUrl={profile?.avatarUrl}
            />
            <Text style={styles.displayName}>{displayName}</Text>
            <Text style={styles.username}>@{username}</Text>

            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: Colors.income }]}>
                  {formatCurrency(totalOwed)}
                </Text>
                <Text style={styles.statLabel}>Owed to you</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: Colors.expense }]}>
                  {formatCurrency(totalOwe)}
                </Text>
                <Text style={styles.statLabel}>You owe</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text
                  style={[styles.statValue, { color: Colors.primary.main }]}
                >
                  {friends.length}
                </Text>
                <Text style={styles.statLabel}>Friends</Text>
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Account Section */}
        <Animated.View entering={FadeInDown.delay(200)} style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Card variant="filled" style={styles.menuCard}>
            <SettingsItem
              icon="person-outline"
              title="Edit Profile"
              onPress={() => router.push("/settings/profile")}
            />
            <SettingsItem
              icon="wallet-outline"
              title="Manage Accounts"
              onPress={() => router.push("/settings/accounts")}
              showDivider={false}
            />
          </Card>
        </Animated.View>

        {/* Preferences Section */}
        <Animated.View entering={FadeInDown.delay(300)} style={styles.section}>
          <Text style={styles.sectionTitle}>Preferences</Text>
          <Card variant="filled" style={styles.menuCard}>
            <SettingsItem
              icon="options-outline"
              title="Defaults"
              subtitle="Default account, category"
              onPress={() => router.push("/settings/defaults")}
            />
            <SettingsItem
              icon="grid-outline"
              title="Custom Categories"
              subtitle="Create your own categories"
              onPress={() => router.push("/settings/categories")}
            />
            <SettingsItem
              icon="flash-outline"
              title="Quick Transactions"
              subtitle="One-tap expense templates"
              onPress={() => router.push("/settings/quick-transactions")}
            />
            <SettingsItem
              icon="notifications-outline"
              title="Notifications"
              onPress={() => router.push("/settings/notifications")}
              showDivider={false}
            />
          </Card>
        </Animated.View>

        {/* Sign Out */}
        <Animated.View entering={FadeInDown.delay(400)} style={styles.section}>
          <TouchableOpacity onPress={() => setShowSignOutDialog(true)}>
            <Card variant="filled" style={styles.signOutCard}>
              <Ionicons
                name="log-out-outline"
                size={20}
                color={Colors.expense}
              />
              <Text style={styles.signOutText}>Sign Out</Text>
            </Card>
          </TouchableOpacity>
        </Animated.View>

        {/* Version */}
        <View style={styles.version}>
          <Text style={styles.versionText}>Budgett v1.0.0</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function SettingsItem({
  icon,
  title,
  subtitle,
  onPress,
  showDivider = true,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  onPress: () => void;
  showDivider?: boolean;
}) {
  return (
    <>
      <TouchableOpacity style={styles.menuItem} onPress={onPress}>
        <Ionicons name={icon} size={20} color={Colors.text.secondary} />
        <View style={styles.menuItemContent}>
          <Text style={styles.menuItemText}>{title}</Text>
          {subtitle && <Text style={styles.menuItemSubtitle}>{subtitle}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.text.muted} />
      </TouchableOpacity>
      {showDivider && <View style={styles.menuDivider} />}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 120,
  },
  // Profile Card
  profileCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    marginTop: Spacing.lg,
  },
  displayName: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    marginTop: Spacing.lg,
  },
  username: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xl,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.outline,
    width: "100%",
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    ...Typography.titleLarge,
    fontWeight: "700",
  },
  statLabel: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.outline,
  },
  // Sections
  section: {
    marginTop: Spacing.xl,
  },
  sectionTitle: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  menuCard: {
    padding: 0,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  menuItemContent: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  menuItemText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  menuItemSubtitle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  menuDivider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.lg,
  },
  signOutCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
  },
  signOutText: {
    ...Typography.labelLarge,
    color: Colors.expense,
    marginLeft: Spacing.sm,
  },
  version: {
    alignItems: "center",
    marginTop: Spacing.xxl,
  },
  versionText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
});
