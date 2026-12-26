import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Colors, Group, Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { transactionFilters } from "@/store/transaction-store";
import { db } from "@/config/firebase";
import { collection, getCountFromServer, or, query } from "firebase/firestore";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Alert,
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
  const { contacts } = useContactsStore();
  const uid = useAuthStore(s => s.user?.uid);
  const [count, setCount] = useState<{ uid: string; value: number }>();
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let active = true;
    const mine = query(collection(db, "transactions"), or(...transactionFilters(uid)));
    void getCountFromServer(mine).then(result => {
      if (active) setCount({ uid, value: result.data().count });
    }).catch(() => {
      if (active) setCount(undefined);
    });
    return () => { active = false; };
  }, [uid]));
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);

  const handleSignOut = async () => {
    setShowSignOutDialog(false);
    try {
      await signOut();
    } catch {
      Alert.alert("Sign out failed", "Please try again.");
    }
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
        {/* Profile Hero — M3E connected group: identity + stats */}
        <Animated.View
          entering={FadeInDown.delay(100).springify()}
          style={styles.heroGroup}
        >
          {/* Identity block — top segment */}
          <View style={styles.heroIdentity}>
            <Avatar
              name={displayName}
              size="xl"
              imageUrl={profile?.avatarUrl}
              color={profile?.avatarColor}
            />
            <Text style={styles.displayName}>{displayName}</Text>
            <Text style={styles.username}>@{username}</Text>
          </View>

          {/* Stats block — bottom segment */}
          <View style={styles.heroStats}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: Colors.primary.main }]}>
                {friends.length}
              </Text>
              <Text style={styles.statLabel}>Friends</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text
                style={[styles.statValue, { color: Colors.secondary.main }]}
              >
                {contacts.length}
              </Text>
              <Text style={styles.statLabel}>Contacts</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text
                style={[styles.statValue, { color: Colors.tertiary.main }]}
              >
                {count && count.uid === uid ? count.value : "—"}
              </Text>
              <Text style={styles.statLabel}>Transactions</Text>
            </View>
          </View>
        </Animated.View>

        {/* Account Section */}
        <Animated.View
          entering={FadeInDown.delay(200).springify()}
          style={styles.section}
        >
          <Text style={styles.sectionLabel}>ACCOUNT</Text>
          <View style={styles.menuGroup}>
            <SettingsItem
              icon="account-edit"
              container={Colors.primary.container}
              onContainer={Colors.primary.onContainer}
              title="Edit Profile"
              onPress={() => router.push("/settings/profile")}
              position="first"
            />
            <SettingsItem
              icon="wallet"
              container={Colors.secondary.container}
              onContainer={Colors.secondary.onContainer}
              title="Manage Accounts"
              onPress={() => router.push("/settings/accounts")}
              position="last"
            />
          </View>
        </Animated.View>

        {/* Preferences Section */}
        <Animated.View
          entering={FadeInDown.delay(300).springify()}
          style={styles.section}
        >
          <Text style={styles.sectionLabel}>PREFERENCES</Text>
          <View style={styles.menuGroup}>
            <SettingsItem
              icon="tune-variant"
              container={Colors.tertiary.container}
              onContainer={Colors.tertiary.onContainer}
              title="Defaults"
              subtitle="Default account, category"
              onPress={() => router.push("/settings/defaults")}
              position="first"
            />
            <SettingsItem
              icon="shape"
              container={Colors.primary.container}
              onContainer={Colors.primary.onContainer}
              title="Custom Categories"
              subtitle="Create your own categories"
              onPress={() => router.push("/settings/categories")}
              position="middle"
            />
            <SettingsItem
              icon="lightning-bolt"
              container={Colors.secondary.container}
              onContainer={Colors.secondary.onContainer}
              title="Quick Transactions"
              subtitle="One-tap expense templates"
              onPress={() => router.push("/settings/quick-transactions")}
              position="middle"
            />
            <SettingsItem
              icon="bell"
              container={Colors.tertiary.container}
              onContainer={Colors.tertiary.onContainer}
              title="Notifications"
              onPress={() => router.push("/settings/notifications")}
              position="last"
            />
          </View>
        </Animated.View>

        {/* Sign Out */}
        <Animated.View
          entering={FadeInDown.delay(400).springify()}
          style={styles.section}
        >
          <TouchableOpacity
            onPress={() => setShowSignOutDialog(true)}
            activeOpacity={0.7}
          >
            <View style={styles.signOutCard}>
              <MaterialCommunityIcons
                name="logout"
                size={20}
                color={Colors.error}
              />
              <Text style={styles.signOutText}>Sign Out</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* App Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Budgett</Text>
          <Text style={styles.footerVersion}>Material 3 Expressive</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function SettingsItem({
  icon,
  container,
  onContainer,
  title,
  subtitle,
  onPress,
  position = "single",
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  container: string;
  onContainer: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
  position?: "single" | "first" | "middle" | "last";
}) {
  const cornerStyle = (() => {
    switch (position) {
      case "first":
        return {
          borderTopLeftRadius: Shape.xl,
          borderTopRightRadius: Shape.xl,
          borderBottomLeftRadius: Shape.xs,
          borderBottomRightRadius: Shape.xs,
        };
      case "last":
        return {
          borderTopLeftRadius: Shape.xs,
          borderTopRightRadius: Shape.xs,
          borderBottomLeftRadius: Shape.xl,
          borderBottomRightRadius: Shape.xl,
        };
      case "middle":
        return { borderRadius: Shape.xs };
      default:
        return { borderRadius: Shape.xl };
    }
  })();

  return (
    <TouchableOpacity
      style={[styles.menuItem, cornerStyle]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.menuItemIcon, { backgroundColor: container }]}>
        <MaterialCommunityIcons name={icon} size={20} color={onContainer} />
      </View>
      <View style={styles.menuItemContent}>
        <Text style={styles.menuItemText}>{title}</Text>
        {subtitle && <Text style={styles.menuItemSubtitle}>{subtitle}</Text>}
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={20}
        color={Colors.text.muted}
      />
    </TouchableOpacity>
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

  // Hero — M3E connected group
  heroGroup: {
    gap: Group.gap,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  heroIdentity: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    borderBottomLeftRadius: Shape.xs,
    borderBottomRightRadius: Shape.xs,
  },
  displayName: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    marginTop: Spacing.lg,
  },
  username: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  heroStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xs,
    borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xxl,
    borderBottomRightRadius: Shape.xxl,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    ...Typography.headlineSmall,
    fontWeight: "800",
  },
  statLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: Colors.outlineVariant,
  },

  // Sections
  section: {
    marginTop: Spacing.xl,
  },
  sectionLabel: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
    letterSpacing: 1,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  // M3E connected menu group
  menuGroup: {
    gap: Group.gap,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surface.container,
    gap: Spacing.md,
  },
  menuItemIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  menuItemContent: {
    flex: 1,
  },
  menuItemText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  menuItemSubtitle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },

  // Sign out
  signOutCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.lg,
    borderRadius: Shape.full,
    backgroundColor: Colors.errorContainer,
  },
  signOutText: {
    ...Typography.labelLarge,
    color: Colors.error,
  },

  // Footer
  footer: {
    alignItems: "center",
    marginTop: Spacing.xxxl,
    gap: 2,
  },
  footerText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
    fontWeight: "600",
  },
  footerVersion: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    opacity: 0.6,
  },
});
