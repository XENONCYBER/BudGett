import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { BrowseAddFooter } from "@/components/navigation/AddTransactionButton";
import type { BudgettColors } from "@/constants/theme";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Card } from "@/components/ui/GlassCard";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { SearchInput } from "@/components/ui/Input";
import { db } from "@/config/firebase";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useFriendsStore } from "@/store/friends-store";
import { isInboxEventForUser, Notification, useNotificationStore } from "@/store/notification-store";
import { useTransactionStore } from "@/store/transaction-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import React, { useEffect, useMemo, useState } from "react";
import {
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown, FadeOutRight } from "react-native-reanimated";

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

const notificationColors = (Colors: BudgettColors): Record<string, string> => ({
  transaction: Colors.primary.main,
  settlement: Colors.income,
  friend_request: Colors.tertiary.main,
  reminder: Colors.warning,
  system: Colors.text.secondary,
});

function NotificationItem({
  notification,
  onPress,
  onDelete,
}: {
  notification: Notification;
  onPress: () => void;
  onDelete: () => void;
}) {
  const Colors = useColors();
  const styles = useStyles();
  const timeAgo = getTimeAgo(new Date(notification.createdAt));
  const iconColor =
    notificationColors(Colors)[notification.type] || Colors.text.secondary;

  return (
    <Animated.View entering={FadeInDown.springify()} exiting={FadeOutRight}>
      <View>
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

          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${notification.read ? "" : "Unread. "}${notification.title}. ${notification.message}`}
            onPress={onPress} style={styles.contentContainer}>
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
            </View>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Dismiss ${notification.title}`} style={styles.deleteBtn} onPress={onDelete}>
            <MaterialCommunityIcons name="close" size={18} color={Colors.text.muted} />
          </TouchableOpacity>
        </Card>
      </View>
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
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome();
  const uid = useAuthStore(state => state.user?.uid);
  const incoming = useFriendsStore(state => state.incomingRequests);
  const settlements = useTransactionStore(state => state.settlements);
  const snapshot = useTransactionStore(state => state.settlementSnapshot);
  const friendCount = uid ? incoming.filter(item => item.toUid === uid && item.status === "pending").length : 0;
  const settlementCount = uid && snapshot?.uid === uid ? settlements.filter(item =>
    (item.status === "pending" && item.receiverId === uid) || (item.status === "requested" && item.payerId === uid)).length : 0;
  const [activeTab, setActiveTab] = useState<"transactions" | "settlements">(
    "transactions"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activity, setActivity] = useState<{ uid: string; pending: number; failed?: boolean }>();

  useEffect(() => {
    if (!uid) return;
    const recent = query(collection(db, "sharedTransactions"), where("users", "array-contains", uid),
      orderBy("createdAt", "desc"), limit(30));
    return onSnapshot(recent, rows => {
      const pending = rows.docs.filter(row => row.data().participantUid === uid && row.data().status === "pending").length;
      setActivity({ uid, pending });
    }, () => setActivity({ uid, pending: 0, failed: true }));
  }, [uid]);

  const {
    notifications,
    markAsRead,
    removeNotification,
  } = useNotificationStore();
  const inbox = useMemo(() => notifications.filter(item => isInboxEventForUser(item, uid)), [notifications, uid]);
  const unreadCount = inbox.filter(item => !item.read).length;

  const handleNotificationPress = async (notification: Notification) => {
    if (!uid) return;
    markAsRead(notification.id);
    if (notification.type === "transaction") {
      const id = notification.relatedTransactionId;
      const expiry = new Date(notification.expiresAt).getTime();
      if (id && !id.includes("/") && expiry > new Date().getTime() && !notification.data?.sharedTransactionId) {
        const row = await getDoc(doc(db, "transactions", id)).catch(() => undefined);
        if (useAuthStore.getState().user?.uid !== uid) return;
        if (row?.data()?.createdBy === uid) {
          router.push({ pathname: "/transaction/[id]", params: { id } });
          return;
        }
      }
      router.push(notification.data?.sharedTransactionId ? "/(tabs)/friends" : "/(tabs)/activity");
    } else if (notification.type === "friend_request") {
      router.push({ pathname: "/(tabs)/friends", params: { section: "requests" } });
    } else if (notification.type === "settlement") {
      router.push("/settle");
    } else if (notification.type === "reminder") {
      router.push("/settings/planner");
    } else {
      router.push("/settings/notifications");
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
        inbox.filter(
          (n) => n.type !== "settlement"
        )
      ),
      settlementNotifications: filterBySearch(
        inbox.filter((n) => n.type === "settlement")
      ),
    };
  }, [inbox, searchQuery]);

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
    <View style={styles.container}>
      <ChromeContent chrome={chrome}>
        <FlatList onScroll={chrome.onScroll} scrollEventThrottle={32}
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}
          showsVerticalScrollIndicator={false}
          data={displayedNotifications}
          keyExtractor={(notification) => notification.id}
          renderItem={({ item: notification }) => (
            <NotificationItem
              notification={notification}
              onPress={() => void handleNotificationPress(notification)}
              onDelete={() => removeNotification(notification.id)}
            />
        )}
        ListHeaderComponent={!searchQuery.trim() ? <View>
          {activeTab === "transactions" && <FinanceRow title="Friend requests"
            detail={friendCount ? `${friendCount} waiting for you` : "View incoming and sent requests"}
            icon="account-plus-outline" onPress={() => router.push({ pathname: "/(tabs)/friends", params: { section: "requests" } })} />}
          {activeTab === "transactions" && <FinanceRow title="Shared expenses"
            detail={activity?.uid === uid && activity?.failed ? "Recent shared activity is unavailable. Open People to try again."
              : activity?.uid === uid && activity?.pending ? `${activity.pending} recent entries awaiting review` : "Review shared entries in People"}
            icon="receipt-text-outline" onPress={() => router.push("/(tabs)/friends")} />}
          {activeTab === "settlements" && <FinanceRow title="Review settlements"
            detail={settlementCount ? `${settlementCount} waiting for you` : "Open requests, payments and receipt history"}
            icon="cash-check" onPress={() => router.push("/settle")} />}
          <FinanceRow title="Device notifications" detail="Manage lock-screen alerts and scheduled reminders"
            icon="bell-cog-outline" onPress={() => router.push("/settings/notifications")} />
        </View> : undefined}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconHolder}>
              <MaterialCommunityIcons
                name="bell-sleep-outline"
                size={56}
                color={Colors.text.muted}
              />
            </View>
            <Text style={styles.emptyTitle}>{searchQuery.trim() ? "No matching inbox events" : "No recent inbox events"}</Text>
            <Text style={styles.emptySubtext}>
              {activeTab === "transactions"
                ? "Open People to review shared entries and friend requests."
                : "Open Settlements for current requests and payments."}
            </Text>
          </View>
        }
        ListFooterComponent={
          displayedNotifications.length > 0 ? (
            <TouchableOpacity accessibilityRole="button" style={styles.clearAllBtn}
              onPress={() => displayedNotifications.forEach(item => removeNotification(item.id))}>
              <Text style={styles.clearAllText}>Clear shown events</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}
            onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.headerTitle}>Inbox</Text>
          {unreadCount > 0 && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mark all read"
              onPress={() => inbox.forEach(item => markAsRead(item.id))} style={styles.markReadBtn}>
              <MaterialCommunityIcons name="email-check-outline" size={22} color={Colors.primary.main} />
            </TouchableOpacity>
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
          <ConnectedSegments items={[
            { value: "transactions", label: transactionUnread ? `Activity (${transactionUnread})` : "Activity" },
            { value: "settlements", label: settlementUnread ? `Settlements (${settlementUnread})` : "Settlements" },
          ]} value={activeTab} onChange={setActiveTab} fill />
        </View>

        {/* Notification List */}
      </ScrollHeader>
      <BrowseAddFooter />
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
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
    flex: 1,
    ...Typography.headlineSmall,
    color: Colors.text.primary,
  },
  markReadBtn: {
    width: 48, height: 48, borderRadius: Shape.full, alignItems: "center", justifyContent: "center",
  },
  tabsContainer: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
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
  deleteBtn: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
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
}));
