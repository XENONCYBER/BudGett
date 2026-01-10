import { Card } from "@/components/ui/GlassCard";
import { Toast } from "@/components/ui/Toast";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { Notification, useNotificationStore } from "@/store/notification-store";
import { useSharedTransactionStore } from "@/store/shared-transaction-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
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
  onApprove,
  onDecline,
  loading,
}: {
  notification: Notification;
  onPress: () => void;
  onDelete: () => void;
  onApprove?: () => void;
  onDecline?: () => void;
  loading?: boolean;
}) {
  const timeAgo = getTimeAgo(new Date(notification.createdAt));
  const iconColor =
    NOTIFICATION_COLORS[notification.type] || Colors.text.secondary;

  // Check if this is a pending transaction notification that needs approval
  const showApprovalButtons =
    notification.type === "transaction" &&
    notification.status === "pending" &&
    notification.relatedTransactionId;

  // Calculate days remaining until expiry
  const daysRemaining = notification.expiresAt
    ? Math.ceil(
        (new Date(notification.expiresAt).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
      )
    : 0;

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
            <View style={styles.metaRow}>
              <Text style={styles.time}>{timeAgo}</Text>
              {showApprovalButtons && daysRemaining > 0 && (
                <Text style={styles.expiryText}>
                  {daysRemaining}d left to decline
                </Text>
              )}
            </View>

            {/* Approval Buttons */}
            {showApprovalButtons && (
              <View style={styles.approvalRow}>
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.primary.main} />
                ) : (
                  <>
                    <TouchableOpacity
                      style={[styles.approvalBtn, styles.declineBtn]}
                      onPress={onDecline}
                    >
                      <Ionicons name="close" size={16} color={Colors.expense} />
                      <Text
                        style={[
                          styles.approvalBtnText,
                          { color: Colors.expense },
                        ]}
                      >
                        Decline
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.approvalHint}>
                      Auto-approved if not declined
                    </Text>
                  </>
                )}
              </View>
            )}

            {/* Show approved/declined status */}
            {notification.type === "transaction" &&
              notification.status !== "pending" && (
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor:
                        notification.status === "approved"
                          ? Colors.income + "20"
                          : notification.status === "declined"
                          ? Colors.expense + "20"
                          : Colors.warning + "20",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          notification.status === "approved"
                            ? Colors.income
                            : notification.status === "declined"
                            ? Colors.expense
                            : Colors.warning,
                      },
                    ]}
                  >
                    {notification.status === "approved"
                      ? "✓ Approved"
                      : notification.status === "declined"
                      ? "✗ Declined"
                      : "Expired"}
                  </Text>
                </View>
              )}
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
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"transactions" | "settlements">(
    "transactions"
  );
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
  }>({ visible: false, message: "", type: "info" });

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearAll,
    declineNotification,
  } = useNotificationStore();

  const { declineTransaction } = useSharedTransactionStore();

  const showToast = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info"
  ) => {
    setToast({ visible: true, message, type });
  };

  const handleDecline = async (notification: Notification) => {
    if (!notification.relatedTransactionId) return;

    setLoadingId(notification.id);
    try {
      // Decline the shared transaction
      await declineTransaction(notification.relatedTransactionId);

      // Update notification status
      await declineNotification(notification.id);

      showToast("Transaction declined", "success");
    } catch (error) {
      console.error("Failed to decline:", error);
      showToast("Failed to decline transaction", "error");
    } finally {
      setLoadingId(null);
    }
  };

  const handleNotificationPress = (notification: Notification) => {
    markAsRead(notification.id);

    // Navigate based on notification type
    if (
      notification.type === "transaction" &&
      notification.data?.sharedTransactionId
    ) {
      // Navigate to the friend's detail page
      if (notification.fromUid) {
        router.push({
          pathname: "/person/[id]",
          params: { id: notification.fromUid, type: "friend" },
        });
      }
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

  // Filter notifications by tab
  const transactionNotifications = notifications.filter(
    (n) => n.type === "transaction" || n.type === "friend_request"
  );
  const settlementNotifications = notifications.filter(
    (n) => n.type === "settlement"
  );
  const displayedNotifications =
    activeTab === "transactions"
      ? transactionNotifications
      : settlementNotifications;

  const transactionUnread = transactionNotifications.filter(
    (n) => !n.read
  ).length;
  const settlementUnread = settlementNotifications.filter(
    (n) => !n.read
  ).length;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Toast */}
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast({ ...toast, visible: false })}
      />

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

      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "transactions" && styles.tabActive]}
          onPress={() => setActiveTab("transactions")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "transactions" && styles.tabTextActive,
            ]}
          >
            Transactions
          </Text>
          {transactionUnread > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{transactionUnread}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "settlements" && styles.tabActive]}
          onPress={() => setActiveTab("settlements")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "settlements" && styles.tabTextActive,
            ]}
          >
            Settlements
          </Text>
          {settlementUnread > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{settlementUnread}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Notification List */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {displayedNotifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="notifications-off-outline"
              size={64}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyTitle}>
              No {activeTab === "transactions" ? "transactions" : "settlements"}{" "}
              yet
            </Text>
            <Text style={styles.emptySubtext}>
              {activeTab === "transactions"
                ? "You'll see transaction updates and friend requests here"
                : "Settlement requests will appear here"}
            </Text>
          </View>
        ) : (
          <>
            {displayedNotifications.map((notification, index) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onPress={() => handleNotificationPress(notification)}
                onDelete={() => removeNotification(notification.id)}
                onDecline={() => handleDecline(notification)}
                loading={loadingId === notification.id}
              />
            ))}

            {displayedNotifications.length > 0 && (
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
  tabsContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.container,
  },
  tabActive: {
    backgroundColor: Colors.primary.main,
  },
  tabText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  tabTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  tabBadge: {
    backgroundColor: Colors.expense,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 18,
    alignItems: "center",
  },
  tabBadgeText: {
    ...Typography.labelSmall,
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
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
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
    gap: Spacing.md,
  },
  expiryText: {
    ...Typography.labelSmall,
    color: Colors.warning,
  },
  approvalRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  approvalBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.sm,
  },
  declineBtn: {
    backgroundColor: Colors.expense + "15",
  },
  approvalBtnText: {
    ...Typography.labelSmall,
    fontWeight: "600",
  },
  approvalHint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    fontStyle: "italic",
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.sm,
    marginTop: Spacing.sm,
  },
  statusText: {
    ...Typography.labelSmall,
    fontWeight: "600",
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
