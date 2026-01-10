import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/GlassCard";
import {
  Categories,
  Colors,
  Shape,
  Spacing,
  Typography,
} from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useFriendsStore } from "@/store/friends-store";
import { useNotificationStore } from "@/store/notification-store";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const { transactions, settlements } = useTransactionStore();
  const { friends } = useFriendsStore();
  const { accounts } = useAccountStore();
  const { formatCurrency, getCurrencySymbol } = useSettingsStore();
  const { profile } = useUserStore();
  const { unreadCount } = useNotificationStore();

  // Total account balance
  const totalAccountBalance = accounts.reduce((sum, a) => sum + a.balance, 0);

  // Sort transactions by date descending
  const recentTransactions = [...transactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    setRefreshing(false);
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary.main}
          />
        }
      >
        {/* Header - Avatar & Bell */}
        <Animated.View entering={FadeInDown.delay(100)} style={styles.header}>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/profile")}
            activeOpacity={0.8}
          >
            <View style={styles.userInfo}>
              <Avatar
                name={profile?.displayName || "User"}
                size="md"
                imageUrl={profile?.photoURL || undefined}
              />
              <View style={styles.userText}>
                <Text style={styles.greeting}>
                  Hello, {profile?.displayName?.split(" ")[0] || "User"}
                </Text>
                <Text style={styles.subtitle}>Welcome back!</Text>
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

        {/* Total Balance Card (Subtle style as requested) */}
        <Animated.View entering={FadeInDown.delay(200)}>
          <LinearGradient
            colors={["rgba(255, 0, 84, 0.15)", "rgba(255, 0, 84, 0.05)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.balanceCard}
          >
            <View style={styles.balanceHeader}>
              <Text style={styles.balanceLabel}>Total Balance</Text>
              <View style={styles.currencyBadge}>
                <Text style={styles.currencyText}>{getCurrencySymbol()}</Text>
              </View>
            </View>
            <Text style={styles.balanceAmount}>
              {formatCurrency(totalAccountBalance)}
            </Text>

            {/* Glassmorphic Stats Row */}
            <View style={styles.glassStatsContainer}>
              <View style={styles.statItem}>
                <View
                  style={[
                    styles.statIcon,
                    { backgroundColor: "rgba(74, 222, 128, 0.15)" },
                  ]}
                >
                  <Ionicons name="arrow-down" size={16} color="#4ADE80" />
                </View>
                <View>
                  <Text style={styles.statLabel}>Income</Text>
                  <Text style={[styles.statValue, { color: "#4ADE80" }]}>
                    {formatCurrency(periodIncome)}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.statItem}>
                <View
                  style={[
                    styles.statIcon,
                    { backgroundColor: "rgba(255, 0, 84, 0.15)" },
                  ]}
                >
                  <Ionicons name="arrow-up" size={16} color="#FF0054" />
                </View>
                <View>
                  <Text style={styles.statLabel}>Expense</Text>
                  <Text style={[styles.statValue, { color: "#FF0054" }]}>
                    {formatCurrency(periodExpense)}
                  </Text>
                </View>
              </View>
            </View>
          </LinearGradient>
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
            <LinearGradient
              key={acc.id}
              colors={[acc.color + "80", acc.color + "20"]} // Tinted Glass
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.walletCard}
            >
              <View style={styles.walletHeader}>
                <View style={styles.walletIconGlass}>
                  <Text style={{ fontSize: 24 }}>{acc.icon}</Text>
                </View>
                <Text style={styles.walletType}>{acc.type.toUpperCase()}</Text>
              </View>

              <View style={styles.walletBody}>
                <Text style={styles.walletName}>{acc.name}</Text>
                <Text style={styles.walletBalance}>
                  {formatCurrency(acc.balance)}
                </Text>
              </View>

              <View style={styles.walletDecor}>
                <Ionicons
                  name="wallet-outline"
                  size={100}
                  color="rgba(255,255,255,0.1)"
                />
              </View>
            </LinearGradient>
          ))}
          <TouchableOpacity
            style={styles.addWalletCard}
            onPress={() => router.push("/settings/accounts")}
          >
            <Ionicons name="add" size={32} color={Colors.text.muted} />
            <Text style={styles.addWalletText}>Add Wallet</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Quick Actions - Cashew Style */}
        <Animated.View
          entering={FadeInDown.delay(350)}
          style={styles.quickActionsContainer}
        >
          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => router.push("/transaction/create")}
          >
            <View
              style={[
                styles.quickActionIcon,
                { backgroundColor: Colors.expense + "20" },
              ]}
            >
              <Ionicons name="arrow-up" size={20} color={Colors.expense} />
            </View>
            <Text style={styles.quickActionText}>Expense</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => router.push("/transaction/create")}
          >
            <View
              style={[
                styles.quickActionIcon,
                { backgroundColor: Colors.income + "20" },
              ]}
            >
              <Ionicons name="arrow-down" size={20} color={Colors.income} />
            </View>
            <Text style={styles.quickActionText}>Income</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => router.push("/settle")}
          >
            <View
              style={[
                styles.quickActionIcon,
                { backgroundColor: Colors.secondary.main + "20" },
              ]}
            >
              <Ionicons
                name="swap-horizontal"
                size={20}
                color={Colors.secondary.main}
              />
            </View>
            <Text style={styles.quickActionText}>Settle</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickAction}
            onPress={() => router.push("/(tabs)/stats")}
          >
            <View
              style={[
                styles.quickActionIcon,
                { backgroundColor: Colors.primary.main + "20" },
              ]}
            >
              <Ionicons
                name="pie-chart"
                size={20}
                color={Colors.primary.main}
              />
            </View>
            <Text style={styles.quickActionText}>Stats</Text>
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
              size={12}
              color={Colors.primary.main}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.transactionsList}>
          {recentTransactions.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() =>
                router.push({
                  pathname: "/transaction/[id]",
                  params: { id: t.id },
                })
              }
            >
              <Card variant="filled" style={styles.transactionCard}>
                <View
                  style={[
                    styles.catIcon,
                    {
                      backgroundColor:
                        (
                          Categories[t.category as keyof typeof Categories] ||
                          Categories.other
                        ).color + "20",
                    },
                  ]}
                >
                  <Text style={{ fontSize: 18 }}>
                    {
                      (
                        Categories[t.category as keyof typeof Categories] ||
                        Categories.other
                      ).icon
                    }
                  </Text>
                </View>
                <View style={styles.transInfo}>
                  <Text style={styles.transTitle}>{t.title}</Text>
                  <Text style={styles.transDate}>
                    {new Date(t.date).toLocaleDateString()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.transAmount,
                    {
                      color:
                        t.type === "expense" ? Colors.expense : Colors.income,
                    },
                  ]}
                >
                  {t.type === "expense" ? "-" : "+"}
                  {formatCurrency(Math.abs(t.amount))}
                </Text>
              </Card>
            </TouchableOpacity>
          ))}
          {recentTransactions.length === 0 && (
            <Text style={styles.emptyText}>No recent activity</Text>
          )}
        </View>
      </ScrollView>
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
    borderRadius: 22,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.outline,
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
    borderWidth: 1,
    borderColor: "rgba(255, 0, 84, 0.2)", // Subtle border
  },
  balanceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  balanceLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  currencyBadge: {
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  currencyText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
  },
  balanceAmount: {
    ...Typography.displaySmall,
    color: Colors.text.primary,
    marginBottom: Spacing.xl,
    letterSpacing: -0.5,
  },
  glassStatsContainer: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.03)", // Very subtle glass
    borderRadius: Shape.xl,
    padding: Spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  divider: {
    width: 1,
    height: "60%",
    backgroundColor: "rgba(255,255,255,0.1)",
    marginHorizontal: Spacing.lg,
  },
  statItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  statLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  statValue: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.surface.container,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  actionChipText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "500",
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
    color: "#FFF",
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
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    overflow: "hidden",
  },
  walletHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  walletIconGlass: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    backdropFilter: "blur(10px)", // Works on web, ignored on RN but useful intent
  },
  walletType: {
    ...Typography.labelSmall,
    color: "rgba(255,255,255,0.8)",
    backgroundColor: "rgba(0,0,0,0.2)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
  walletBody: {
    gap: 4,
  },
  walletName: {
    ...Typography.bodyMedium,
    color: "rgba(255,255,255,0.9)",
    fontSize: 16,
  },
  walletBalance: {
    ...Typography.headlineMedium,
    color: "#FFFFFF",
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  walletDecor: {
    position: "absolute",
    bottom: -20,
    right: -20,
    transform: [{ rotate: "-15deg" }],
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
    justifyContent: "space-around",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
  },
  quickAction: {
    alignItems: "center",
    gap: Spacing.xs,
  },
  quickActionIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  quickActionText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
});
