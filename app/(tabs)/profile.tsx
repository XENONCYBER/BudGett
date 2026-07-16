import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useUserStore } from "@/store/user-store";
import Ionicons from "@expo/vector-icons/Ionicons";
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
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);

  const handleSignOut = async () => {
    setShowSignOutDialog(false);
    await signOut();
    router.replace("/(auth)/welcome");
  };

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
        <Animated.View entering={FadeInDown.delay(100).springify()}>
          <View style={styles.profileCard}>
            <Avatar
              name={displayName}
              size="xl"
              imageUrl={profile?.avatarUrl}
              color={profile?.avatarColor}
            />
            <Text style={styles.displayName}>{displayName}</Text>
            <Text style={styles.username}>@{username}</Text>
          </View>
        </Animated.View>

        {/* Account Section */}
        <Animated.View entering={FadeInDown.delay(200).springify()} style={styles.section}>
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
        <Animated.View entering={FadeInDown.delay(300).springify()} style={styles.section}>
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
        <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.section}>
          <TouchableOpacity onPress={() => setShowSignOutDialog(true)}>
            <Card variant="filled" style={styles.signOutCard}>
              <Ionicons
                name="log-out-outline"
                size={20}
                color={Colors.primary.onContainer}
              />
              <Text style={styles.signOutText}>Sign Out</Text>
            </Card>
          </TouchableOpacity>
        </Animated.View>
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
    borderRadius: Shape.xxl,
    backgroundColor: Colors.tertiary.container,
  },
  displayName: {
    ...Typography.headlineMedium,
    color: Colors.tertiary.onContainer,
    marginTop: Spacing.lg,
  },
  username: {
    ...Typography.bodyMedium,
    color: Colors.tertiary.onContainer,
    opacity: 0.8,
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
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  menuCard: {
    padding: 0,
    overflow: "hidden",
    borderRadius: Shape.xl,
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
    backgroundColor: Colors.outlineVariant,
    marginHorizontal: Spacing.lg,
  },
  signOutCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
    borderRadius: Shape.full,
    backgroundColor: Colors.errorContainer,
  },
  signOutText: {
    ...Typography.labelLarge,
    color: Colors.primary.onContainer,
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
