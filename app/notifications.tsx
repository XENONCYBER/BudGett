import { Card } from "@/components/ui/GlassCard";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { Notification, useNotificationStore } from "@/store/notification-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeOutRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const NOTIFICATION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  transaction: "receipt-outline",
  settlement: "swap-horizontal-outline",
  friend_request: "person-add-outline",
  reminder: "alarm-outline",
  system: "information-circle-outline",
};

const NOTIFICATION_COLORS: Record<string, string> = {
  transaction: Colors.primary.main,
  settlement: Colors.income,
  friend_request: Colors.secondary.main,
  reminder: Colors.warning,
  system: Colors.text.secondary,
};

function NotificationItem({
  notification,
  onPress,
  onDelete,
}: {
  notification: Notification;
  onPress: () => void;
  onDelete: () => void;
}) {
  const timeAgo = getTimeAgo(new Date(notification.createdAt));
  const iconColor =
    NOTIFICATION_COLORS[notification.type] || Colors.text.secondary;

  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutRight}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        <Card
          variant="filled"
          style={[
            styles.notificationCard,
            !notification.read && styles.unreadCard,
          ]}
        >
          <View
            style={[
              styles.iconContainer,
              { backgroundColor: iconColor + "20" },
            ]}
          >
            <Ionicons
              name={NOTIFICATION_ICONS[notification.type]}
              size={22}
              color={iconColor}
            />
          </View>

          <View style={styles.contentContainer}>
            <View style={styles.headerRow}>
              <Text style={styles.title} numberOfLines={1}>
                {notification.title}
              </Text>
              {!notification.read && <View style={styles.unreadDot} />}
            </View>
            <Text style={styles.message} numberOfLines={2}>
              {notification.message}
            </Text>
            <Text style={styles.time}>{timeAgo}</Text>
          </View>

          <TouchableOpacity style={styles.deleteBtn} onPress={onDelete}>
            <Ionicons name="close" size={18} color={Colors.text.muted} />
          </TouchableOpacity>
        </Card>
      </TouchableOpacity>
    </Animated.View>
  );
}

function getTimeAgo(date: Date): string {
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString();
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearAll,
  } = useNotificationStore();

  const handleNotificationPress = (notification: Notification) => {
    markAsRead(notification.id);

    // Navigate based on notification type
    if (
      notification.type === "transaction" &&
      notification.data?.transactionId
    ) {
      router.push({
        pathname: "/transaction/[id]",
        params: { id: notification.data.transactionId },
      });
    } else if (notification.type === "friend_request") {
      router.push("/(tabs)/friends");
    } else if (
      notification.type === "settlement" &&
      notification.data?.friendId
    ) {
      router.push({
        pathname: "/settle/[friendId]",
        params: { friendId: notification.data.friendId },
      });
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        {unreadCount > 0 ? (
          <TouchableOpacity onPress={markAllAsRead} style={styles.markReadBtn}>
            <Text style={styles.markReadText}>Mark all read</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      {/* Notification List */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {notifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="notifications-off-outline"
              size={64}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.emptySubtext}>
              You'll see transaction updates, friend requests, and reminders
              here
            </Text>
          </View>
        ) : (
          <>
            {notifications.map((notification, index) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onPress={() => handleNotificationPress(notification)}
                onDelete={() => removeNotification(notification.id)}
              />
            ))}

            {notifications.length > 0 && (
              <TouchableOpacity style={styles.clearAllBtn} onPress={clearAll}>
                <Text style={styles.clearAllText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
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
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 20,
    backgroundColor: Colors.surface.container,
  },
  headerTitle: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
  },
  markReadBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  markReadText: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 100,
  },
  notificationCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  unreadCard: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary.main,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  contentContainer: {
    flex: 1,
    marginLeft: Spacing.md,
    marginRight: Spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  title: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary.main,
  },
  message: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    marginTop: 2,
  },
  time: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  deleteBtn: {
    padding: Spacing.xs,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: Spacing.xxl * 2,
  },
  emptyTitle: {
    ...Typography.titleMedium,
    color: Colors.text.muted,
    marginTop: Spacing.lg,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textAlign: "center",
    paddingHorizontal: Spacing.xl,
  },
  clearAllBtn: {
    alignItems: "center",
    paddingVertical: Spacing.lg,
    marginTop: Spacing.md,
  },
  clearAllText: {
    ...Typography.labelMedium,
    color: Colors.error,
  },
});
