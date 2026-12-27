import { Card } from "@/components/ui/GlassCard";
import { SearchInput } from "@/components/ui/Input";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { Notification, useNotificationStore } from "@/store/notification-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown, FadeOutRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const NOTIFICATION_ICONS: Record<
  string,
  keyof typeof MaterialCommunityIcons.glyphMap
> = {
  transaction: "receipt-text-outline",
  settlement: "cash-check",
  friend_request: "account-plus",
  reminder: "bell-ring-outline",
  system: "bell-outline",
};

const NOTIFICATION_COLORS: Record<string, string> = {
  transaction: Colors.primary.main,
  settlement: Colors.income,
  friend_request: Colors.tertiary.main,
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

  // Check if this is a pending transaction notification that needs approval
  const isPendingTransaction =
    notification.type === "transaction" &&
    notification.status === "pending" &&
    notification.relatedTransactionId;

  return (
    <Animated.View entering={FadeInDown.springify()} exiting={FadeOutRight}>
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
              { backgroundColor: iconColor },
            ]}
          >
            <MaterialCommunityIcons
              name={NOTIFICATION_ICONS[notification.type] || "bell-outline"}
              size={22}
              color={Colors.surface.background}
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
              {isPendingTransaction && (
                <Text style={styles.pendingText}>Pending approval</Text>
              )}
            </View>

            {/* Show approved status */}
            {notification.type === "transaction" &&
              notification.status === "approved" && (
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: Colors.successContainer,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="check"
                    size={12}
                    color={Colors.income}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: Colors.income,
                      },
                    ]}
                  >
                    Approved
                  </Text>
                </View>
              )}
          </View>

          <TouchableOpacity style={styles.deleteBtn} onPress={onDelete}>
            <MaterialCommunityIcons name="close" size={18} color={Colors.text.muted} />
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
  const [activeTab, setActiveTab] = useState<"transactions" | "settlements">(
    "transactions"
  );
  const [searchQuery, setSearchQuery] = useState("");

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
    if (notification.type === "transaction" && notification.relatedTransactionId && !notification.data?.sharedTransactionId) {
      router.push({ pathname: "/transaction/[id]", params: { id: notification.relatedTransactionId } });
      return;
    }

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
      router.push({ pathname: "/(tabs)/friends", params: { section: "requests" } });
    } else if (notification.type === "settlement") {
      router.push("/settle");
    }
  };

  // Filter notifications by tab and search
  const { transactionNotifications, settlementNotifications } = useMemo(() => {
    const filterBySearch = (items: Notification[]) => {
      if (!searchQuery.trim()) return items;
      const query = searchQuery.toLowerCase();
      return items.filter(
        (n) =>
          n.title.toLowerCase().includes(query) ||
          n.message.toLowerCase().includes(query)
      );
    };

    return {
      transactionNotifications: filterBySearch(
        notifications.filter(
          (n) => n.type === "transaction" || n.type === "friend_request"
        )
      ),
      settlementNotifications: filterBySearch(
        notifications.filter((n) => n.type === "settlement")
      ),
    };
  }, [notifications, searchQuery]);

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
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.headerTitle}>Inbox</Text>
        {unreadCount > 0 ? (
          <TouchableOpacity onPress={markAllAsRead} style={styles.markReadBtn}>
            <Text style={styles.markReadText}>Mark all read</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <SearchInput
          accessibilityLabel="Search inbox" placeholder="Search inbox"
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery("")}
        />
      </View>

      {/* Tabs — M3 segmented button */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "transactions" && styles.tabActive]}
          accessibilityRole="tab" accessibilityState={{ selected: activeTab === "transactions" }}
          onPress={() => setActiveTab("transactions")}
        >
          {activeTab === "transactions" && (
            <MaterialCommunityIcons
              name="check"
              size={16}
              color={Colors.secondary.onContainer}
            />
          )}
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
          accessibilityRole="tab" accessibilityState={{ selected: activeTab === "settlements" }}
          onPress={() => setActiveTab("settlements")}
        >
          {activeTab === "settlements" && (
            <MaterialCommunityIcons
              name="check"
              size={16}
              color={Colors.secondary.onContainer}
            />
          )}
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
      <FlatList
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        data={displayedNotifications}
        keyExtractor={(notification) => notification.id}
        renderItem={({ item: notification }) => (
          <NotificationItem
            notification={notification}
            onPress={() => handleNotificationPress(notification)}
            onDelete={() => removeNotification(notification.id)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconHolder}>
              <MaterialCommunityIcons
                name="bell-sleep-outline"
                size={56}
                color={Colors.text.muted}
              />
            </View>
            <Text style={styles.emptyTitle}>All caught up!</Text>
            <Text style={styles.emptySubtext}>
              {activeTab === "transactions"
                ? "Transaction updates and friend requests will appear here"
                : "Settlement requests will appear here"}
            </Text>
          </View>
        }
        ListFooterComponent={
          displayedNotifications.length > 0 ? (
            <TouchableOpacity style={styles.clearAllBtn} onPress={clearAll}>
              <Text style={styles.clearAllText}>Clear All</Text>
            </TouchableOpacity>
          ) : null
        }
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
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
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
    alignSelf: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: 4,
    marginBottom: Spacing.md,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    height: 40,
    paddingHorizontal: Spacing.xl,
    borderRadius: Shape.full,
  },
  tabActive: {
    backgroundColor: Colors.secondary.container,
  },
  tabText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  tabTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  tabBadge: {
    backgroundColor: Colors.primary.main,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 18,
    alignItems: "center",
  },
  tabBadgeText: {
    ...Typography.labelSmall,
    color: Colors.primary.onMain,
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
    borderRadius: Shape.lg,
  },
  unreadCard: {
    backgroundColor: Colors.surface.containerHigh,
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
  pendingText: {
    ...Typography.labelSmall,
    color: Colors.warning,
    fontStyle: "italic",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.full,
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
  emptyIconHolder: {
    width: 96,
    height: 96,
    borderRadius: Shape.xl,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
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
