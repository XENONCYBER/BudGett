import { TransactionCard } from "@/components/transaction/TransactionCard";
import { Avatar } from "@/components/ui/Avatar";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
  Categories,
  CategoryKey,
  Colors,
  GroupPosition,
  Shape,
  Spacing,
  Typography,
} from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useFriendsStore } from "@/store/friends-store";
import { useNotificationStore } from "@/store/notification-store";
import { useQuickTransactionStore } from "@/store/quick-transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const [showQuickModal, setShowQuickModal] = useState(false);

  const { transactions, addTransaction } = useTransactionStore();
  const { friends } = useFriendsStore();
  const { accounts } = useAccountStore();
  const { formatCurrency, getCurrencySymbol } = useSettingsStore();
  const { profile } = useUserStore();
  const { unreadCount } = useNotificationStore();
  const { quickTransactions, recordUsage } = useQuickTransactionStore();
  const { getCategoryById } = useCategoryStore();

  // Total account balance
  const totalAccountBalance = useMemo(
    () => accounts.reduce((sum, a) => sum + a.balance, 0),
    [accounts]
  );

  // Sort transactions by date descending
  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 20),
    [transactions]
  );

  // Income/Expense for period (defaulting to current month for stats)
  const { periodIncome, periodExpense } = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    return transactions.reduce(
      (acc, t) => {
        const tDate = new Date(t.date);
        if (
          tDate.getMonth() === currentMonth &&
          tDate.getFullYear() === currentYear
        ) {
          if (t.amount > 0) {
            acc.periodIncome += t.amount;
          } else {
            acc.periodExpense += Math.abs(t.amount);
          }
        }
        return acc;
      },
      { periodIncome: 0, periodExpense: 0 }
    );
  }, [transactions]);

  // Handle quick transaction selection
  const handleQuickTransaction = async (
    quickTx: (typeof quickTransactions)[0]
  ) => {
    try {
      const accountId =
        quickTx.accountId ||
        accounts.find((a) => a.isDefault)?.id ||
        accounts[0]?.id;
      if (!accountId) {
        Alert.alert("Error", "No account available");
        return;
      }

      await addTransaction({
        title: quickTx.title,
        amount: quickTx.type === "expense" ? -quickTx.amount : quickTx.amount,
        category: quickTx.category as CategoryKey,
        date: new Date(),
        createdBy: profile?.uid || "unknown",
        createdByName: profile?.displayName || "You",
        participants: [],
        accountId,
        type: quickTx.type,
        note: quickTx.note || null,
      });

      recordUsage(quickTx.id);
      setShowQuickModal(false);
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Failed to add transaction");
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header - Avatar & Bell */}
        <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.header}>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/profile")}
            activeOpacity={0.8}
          >
            <View style={styles.userInfo}>
              <Avatar
                name={profile?.displayName || "User"}
                size="md"
                imageUrl={profile?.avatarUrl || undefined}
                color={profile?.avatarColor}
              />
              <View style={styles.userText}>
                <Text style={styles.greeting}>
                  {profile?.displayName?.split(" ")[0] || "User"}
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push("/notifications")}
          >
            <Ionicons
              name="notifications-outline"
              size={24}
              color={Colors.text.primary}
            />
            {unreadCount > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
        </Animated.View>

        {/* Total Balance Card — M3E tonal color block */}
        <Animated.View entering={FadeInDown.delay(200).springify()}>
          <View style={styles.balanceCard}>
            <View style={styles.balanceHeader}>
              <Text style={styles.balanceLabel}>Total Balance</Text>
            </View>
            <Text style={styles.balanceAmount}>
              {formatCurrency(totalAccountBalance)}
            </Text>

            {/* Income / Expense — M3E connected pair, solid tonal colors,
                icon + big bold amount only */}
            <View style={styles.statsGroup}>
              <View style={[styles.statSegment, styles.statSegmentLeft]}>
                <MaterialCommunityIcons
                  name="arrow-bottom-left"
                  size={22}
                  color={Colors.secondary.onMain}
                />
                <Text
                  style={[styles.statValue, { color: Colors.secondary.onMain }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatCurrency(periodIncome)}
                </Text>
              </View>

              <View style={[styles.statSegment, styles.statSegmentRight]}>
                <MaterialCommunityIcons
                  name="arrow-top-right"
                  size={22}
                  color={Colors.tertiary.onMain}
                />
                <Text
                  style={[styles.statValue, { color: Colors.tertiary.onMain }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatCurrency(periodExpense)}
                </Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* Accounts Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My Wallets</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.accountsScroll}
          decelerationRate="fast"
          snapToInterval={width * 0.85 + Spacing.md}
        >
          {accounts.map((acc) => (
            <TouchableOpacity
              key={acc.id}
              style={styles.walletCard}
              activeOpacity={0.85}
              onPress={() => router.push("/settings/accounts")}
            >
              <View style={styles.walletHeader}>
                <View
                  style={[
                    styles.walletIcon,
                    { backgroundColor: acc.color },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={getValidAccountIcon(acc.icon) as any}
                    size={24}
                    color={Colors.surface.background}
                  />
                </View>
                <View style={styles.walletTypeChip}>
                  <Text style={styles.walletType}>{acc.type.toUpperCase()}</Text>
                </View>
              </View>

              <View style={styles.walletBody}>
                <Text style={styles.walletName}>{acc.name}</Text>
                <Text
                  style={[styles.walletBalance, { color: acc.color }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatCurrency(acc.balance)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.addWalletCard}
            onPress={() => router.push("/settings/accounts")}
          >
            <Ionicons name="add" size={32} color={Colors.text.muted} />
            <Text style={styles.addWalletText}>Add Wallet</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Quick Actions — M3E connected button group */}
        <Animated.View
          entering={FadeInDown.delay(350).springify()}
          style={styles.quickActionsContainer}
        >
          <TouchableOpacity
            style={[styles.segment, styles.segmentLeft]}
            activeOpacity={0.7}
            onPress={() => setShowQuickModal(true)}
          >
            <MaterialCommunityIcons
              name="lightning-bolt"
              size={24}
              color={Colors.secondary.onContainer}
            />
            <Text
              style={[
                styles.segmentLabel,
                { color: Colors.secondary.onContainer },
              ]}
            >
              Quick
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segment, styles.segmentMiddle]}
            activeOpacity={0.7}
            onPress={() => router.push("/settle")}
          >
            <MaterialCommunityIcons
              name="swap-horizontal"
              size={24}
              color={Colors.tertiary.onContainer}
            />
            <Text
              style={[
                styles.segmentLabel,
                { color: Colors.tertiary.onContainer },
              ]}
            >
              Settle
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segment, styles.segmentRight]}
            activeOpacity={0.7}
            onPress={() => router.push("/(tabs)/stats")}
          >
            <MaterialCommunityIcons
              name="chart-donut"
              size={24}
              color={Colors.primary.onContainer}
            />
            <Text
              style={[
                styles.segmentLabel,
                { color: Colors.primary.onContainer },
              ]}
            >
              Stats
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Recent Transactions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent</Text>
          <TouchableOpacity
            style={styles.actionChip}
            onPress={() => router.push("/(tabs)/activity")}
          >
            <Text style={styles.actionChipText}>See All</Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={Colors.primary.main}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.transactionsList}>
          {recentTransactions.map((t, i) => {
            // M3E connected grouping — cards on the same date share tight seams
            const dayKey = new Date(t.date).toDateString();
            const prevSame =
              i > 0 &&
              new Date(recentTransactions[i - 1].date).toDateString() === dayKey;
            const nextSame =
              i < recentTransactions.length - 1 &&
              new Date(recentTransactions[i + 1].date).toDateString() === dayKey;
            const pos: GroupPosition =
              prevSame && nextSame
                ? "middle"
                : prevSame
                ? "last"
                : nextSame
                ? "first"
                : "single";
            return (
              <View key={t.id} style={!nextSame && { marginBottom: Spacing.sm }}>
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: "/transaction/[id]",
                      params: { id: t.id },
                    })
                  }
                >
                  <TransactionCard
                    title={t.title}
                    amount={t.amount}
                    category={t.category}
                    date={t.date}
                    isExpense={t.type === "expense" || t.amount < 0}
                    note={t.note}
                    participants={t.participants || []}
                    formatCurrency={formatCurrency}
                    groupPosition={pos}
                  />
                </TouchableOpacity>
              </View>
            );
          })}
          {recentTransactions.length === 0 && (
            <Text style={styles.emptyText}>No recent activity</Text>
          )}
        </View>
      </ScrollView>

      {/* Quick Transaction Modal */}
      <Modal visible={showQuickModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowQuickModal(false)}
        >
          <Animated.View
            entering={FadeIn}
            style={styles.quickModalContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.quickModalHeader}>
              <Text style={styles.quickModalTitle}>Quick Add</Text>
              <TouchableOpacity onPress={() => setShowQuickModal(false)}>
                <Ionicons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.quickModalScroll}
              showsVerticalScrollIndicator={false}
            >
              {quickTransactions.length === 0 ? (
                <View style={styles.emptyQuick}>
                  <Ionicons
                    name="flash-outline"
                    size={48}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.emptyQuickText}>
                    No quick transactions
                  </Text>
                  <Text style={styles.emptyQuickSubtext}>
                    Create presets in Settings → Quick Transactions
                  </Text>
                </View>
              ) : (
                quickTransactions.map((qt) => {
                  const isCustomCat = qt.category.startsWith("custom_");
                  const customCat = isCustomCat
                    ? getCategoryById(qt.category)
                    : null;
                  const builtInCat = !isCustomCat
                    ? Categories[qt.category as CategoryKey]
                    : null;
                  const catIcon =
                    customCat?.icon || builtInCat?.ionIcon || "receipt-outline";
                  const catColor =
                    customCat?.color || builtInCat?.color || Colors.text.muted;
                  const catLabel =
                    customCat?.name || builtInCat?.label || "Other";

                  return (
                    <TouchableOpacity
                      key={qt.id}
                      style={styles.quickItem}
                      onPress={() => handleQuickTransaction(qt)}
                    >
                      <CategoryIcon
                        name={catIcon}
                        color={catColor}
                        size={22}
                        contained
                        style={{ marginRight: Spacing.md }}
                      />
                      <View style={styles.quickItemInfo}>
                        <Text style={styles.quickItemTitle}>{qt.title}</Text>
                        <Text style={styles.quickItemMeta}>{catLabel}</Text>
                      </View>
                      <Text
                        style={[
                          styles.quickItemAmount,
                          {
                            color:
                              qt.type === "expense"
                                ? Colors.expense
                                : Colors.income,
                          },
                        ]}
                      >
                        {qt.type === "expense" ? "-" : "+"}
                        {formatCurrency(qt.amount)}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.manageQuickBtn}
              onPress={() => {
                setShowQuickModal(false);
                router.push("/settings/quick-transactions");
              }}
            >
              <Ionicons
                name="settings-outline"
                size={18}
                color={Colors.primary.main}
              />
              <Text style={styles.manageQuickText}>
                Manage Quick Transactions
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>
    </View>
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
    paddingBottom: 100,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.sm,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  userText: {
    gap: 2,
  },
  greeting: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 10,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.error,
    borderWidth: 1,
    borderColor: Colors.surface.container,
  },
  balanceCard: {
    marginHorizontal: Spacing.lg,
    padding: Spacing.xl,
    borderRadius: Shape.xxl,
    marginBottom: Spacing.xl,
    backgroundColor: Colors.primary.container,
  },
  balanceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  balanceLabel: {
    ...Typography.labelMedium,
    color: Colors.primary.onContainer,
    opacity: 0.8,
  },
  currencyBadge: {
    backgroundColor: Colors.surface.containerHigh,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Shape.full,
  },
  currencyText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
  },
  balanceAmount: {
    ...Typography.amountLarge,
    color: Colors.primary.onContainer,
    marginBottom: Spacing.xl,
  },
  statsGroup: {
    flexDirection: "row",
    gap: 3,
  },
  statSegment: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    borderRadius: Shape.xs,
  },
  // Connected pair — outward-facing corners rounded big
  statSegmentLeft: {
    backgroundColor: Colors.income,
    borderTopLeftRadius: Shape.lg,
    borderBottomLeftRadius: Shape.lg,
  },
  statSegmentRight: {
    backgroundColor: Colors.expense,
    borderTopRightRadius: Shape.lg,
    borderBottomRightRadius: Shape.lg,
  },
  statValue: {
    ...Typography.titleLarge,
    fontWeight: "800",
    letterSpacing: -0.25,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  actionChipText: {
    ...Typography.labelLarge,
    color: Colors.primary.main,
  },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surface.container,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  filterChipActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  filterText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  filterTextActive: {
    color: Colors.primary.onMain,
  },
  chartCard: {
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.xl,
    padding: Spacing.md,
  },
  accountsScroll: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    gap: Spacing.md,
  },
  walletCard: {
    width: width * 0.85,
    height: 180,
    marginRight: Spacing.md,
    borderRadius: Shape.xl,
    padding: Spacing.xl,
    justifyContent: "space-between",
    overflow: "hidden",
    backgroundColor: Colors.surface.container,
  },
  walletHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  walletIcon: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  walletTypeChip: {
    backgroundColor: Colors.surface.containerHighest,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Shape.full,
  },
  walletType: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
  },
  walletBody: {
    gap: 2,
  },
  walletName: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  walletBalance: {
    ...Typography.amountMedium,
  },
  addWalletCard: {
    width: 100,
    height: 180,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.outline,
    borderStyle: "dashed",
    gap: Spacing.sm,
  },
  addWalletText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    textAlign: "center",
  },
  transactionsList: {
    paddingHorizontal: Spacing.lg,
  },
  transactionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  catIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  transInfo: {
    flex: 1,
  },
  transTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  transDate: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  transAmount: {
    ...Typography.titleMedium,
    fontWeight: "600",
  },
  emptyText: {
    textAlign: "center",
    color: Colors.text.muted,
    marginTop: Spacing.lg,
  },
  quickActionsContainer: {
    flexDirection: "row",
    gap: 3,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
    borderRadius: Shape.xs,
  },
  segmentLeft: {
    backgroundColor: Colors.secondary.container,
    borderTopLeftRadius: Shape.lg,
    borderBottomLeftRadius: Shape.lg,
  },
  segmentMiddle: {
    backgroundColor: Colors.tertiary.container,
  },
  segmentRight: {
    backgroundColor: Colors.primary.container,
    borderTopRightRadius: Shape.lg,
    borderBottomRightRadius: Shape.lg,
  },
  segmentLabel: {
    ...Typography.labelMedium,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  quickModalContent: {
    backgroundColor: Colors.surface.background,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    maxHeight: "70%",
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  quickModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
  },
  quickModalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  quickModalScroll: {
    paddingHorizontal: Spacing.xl,
    maxHeight: 400,
  },
  emptyQuick: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
  },
  emptyQuickText: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    marginTop: Spacing.md,
  },
  emptyQuickSubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    textAlign: "center",
    marginTop: Spacing.xs,
  },
  quickItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  quickItemInfo: {
    flex: 1,
  },
  quickItemTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  quickItemMeta: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  quickItemAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
  manageQuickBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.sm,
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.lg,
  },
  manageQuickText: {
    ...Typography.labelMedium,
    color: Colors.primary.onContainer,
    fontWeight: "600",
  },
});
