import { GradientButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, {
    FadeInDown,
    useAnimatedStyle,
    withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");
const CARD_WIDTH = width - 48;
const CARD_HEIGHT = 180;

function AccountCard({
  account,
  index,
  totalCards,
  isExpanded,
  onPress,
  onDelete,
  formatCurrency,
}: {
  account: any;
  index: number;
  totalCards: number;
  isExpanded: boolean;
  onPress: () => void;
  onDelete: () => void;
  formatCurrency: (n: number) => string;
}) {
  // Stack offset when collapsed
  const stackOffset = isExpanded ? index * (CARD_HEIGHT + 16) : index * 40;
  const scale = isExpanded ? 1 : 1 - index * 0.02;
  // Lower cards (higher index) should be on top to be visible
  const zIndex = index + 1;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withSpring(stackOffset, { damping: 25, stiffness: 300 }) },
      { scale: withSpring(scale, { damping: 25, stiffness: 300 }) },
    ],
  }));

  return (
    <Animated.View style={[styles.cardWrapper, { zIndex }, animatedStyle]}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        onLongPress={onDelete}
      >
        {/* M3E wallet card — solid tonal surface, accent-colored icon block */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View
              style={[styles.cardIconContainer, { backgroundColor: account.color }]}
            >
              <MaterialCommunityIcons
                name={getValidAccountIcon(account.icon) as any}
                size={26}
                color={Colors.surface.background}
              />
            </View>
            <View style={styles.cardTypeChip}>
              <Text style={styles.cardType}>{account.type.toUpperCase()}</Text>
            </View>
          </View>

          <View style={styles.cardBody}>
            <Text style={styles.cardName}>{account.name}</Text>
            <Text
              style={[styles.cardBalance, { color: account.color }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCurrency(account.balance)}
            </Text>
          </View>

          <View style={styles.cardFooter}>
            <Text style={styles.cardHint}>
              Tap to edit • Long press to delete
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function AccountsListScreen() {
  const insets = useSafeAreaInsets();
  const { accounts, deleteAccount } = useAccountStore();
  const { formatCurrency } = useSettingsStore();
  const [isExpanded, setIsExpanded] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMinAccountAlert, setShowMinAccountAlert] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleDelete = (id: string, name: string) => {
    if (accounts.length <= 1) {
      setShowMinAccountAlert(true);
      return;
    }
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setLoading(true);
    try {
      await deleteAccount(deleteTarget.id);
      setShowDeleteConfirm(false);
      setDeleteTarget(null);
    } finally {
      setLoading(false);
    }
  };

  const handleCardPress = (accountId: string) => {
    if (isExpanded) {
      router.push({
        pathname: "/settings/accounts/[id]",
        params: { id: accountId },
      });
    } else {
      setIsExpanded(true);
    }
  };

  // Calculate total balance
  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete Account"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        icon="trash-outline"
        iconColor={Colors.expense}
        confirmText="Delete"
        confirmColor={Colors.expense}
        onConfirm={confirmDelete}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setDeleteTarget(null);
        }}
        loading={loading}
      />

      {/* Minimum Account Alert */}
      <ConfirmDialog
        visible={showMinAccountAlert}
        title="Cannot Delete"
        message="You must have at least one account."
        icon="information-circle-outline"
        iconColor={Colors.primary.main}
        confirmText="OK"
        confirmColor={Colors.primary.main}
        onConfirm={() => setShowMinAccountAlert(false)}
        onCancel={() => setShowMinAccountAlert(false)}
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>My Accounts</Text>
        <TouchableOpacity
          onPress={() => setIsExpanded(!isExpanded)}
          style={styles.backBtn}
        >
          <MaterialCommunityIcons
            name={isExpanded ? "layers" : "layers-outline"}
            size={22}
            color={Colors.text.primary}
          />
        </TouchableOpacity>
      </View>

      {/* Total Balance */}
      <Animated.View
        entering={FadeInDown.delay(100).springify()}
        style={styles.totalSection}
      >
        <Text style={styles.totalLabel}>Total Balance</Text>
        <Text style={styles.totalAmount}>{formatCurrency(totalBalance)}</Text>
        <Text style={styles.accountCount}>
          {accounts.length} account{accounts.length !== 1 ? "s" : ""}
        </Text>
      </Animated.View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: isExpanded ? 200 : 200 + accounts.length * 40,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Stacked Cards */}
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => !isExpanded && setIsExpanded(true)}
          style={[
            styles.cardsContainer,
            {
              height: isExpanded
                ? accounts.length * (CARD_HEIGHT + 16)
                : CARD_HEIGHT + (accounts.length - 1) * 40,
            },
          ]}
        >
          {accounts.map((account, index) => (
            <AccountCard
              key={account.id}
              account={account}
              index={index}
              totalCards={accounts.length}
              isExpanded={isExpanded}
              onPress={() => handleCardPress(account.id)}
              onDelete={() => handleDelete(account.id, account.name)}
              formatCurrency={formatCurrency}
            />
          ))}
        </TouchableOpacity>

        {accounts.length === 0 && (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="wallet-outline"
              size={64}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>No accounts yet</Text>
            <Text style={styles.emptySubtext}>
              Add your first account to get started
            </Text>
          </View>
        )}

        {/* Tap hint when collapsed */}
        {!isExpanded && accounts.length > 1 && (
          <Animated.View entering={FadeInDown.springify()} style={styles.tapHint}>
            <MaterialCommunityIcons
              name="hand-back-left-outline"
              size={16}
              color={Colors.text.muted}
            />
            <Text style={styles.tapHintText}>Tap to expand cards</Text>
          </Animated.View>
        )}
      </ScrollView>

      {/* FAB to Add Account */}
      <View
        style={[
          styles.fabContainer,
          { paddingBottom: insets.bottom + Spacing.lg },
        ]}
      >
        <GradientButton
          title="Add New Account"
          icon={<MaterialCommunityIcons name="plus" size={24} color={Colors.primary.onMain} />}
          onPress={() =>
            router.push({
              pathname: "/settings/accounts/[id]",
              params: { id: "new" },
            })
          }
        />
      </View>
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
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
  },
  title: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
  },
  totalSection: {
    alignItems: "center",
    paddingVertical: Spacing.lg,
  },
  totalLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  totalAmount: {
    ...Typography.displaySmall,
    color: Colors.text.primary,
    fontWeight: "700",
    marginTop: Spacing.xs,
  },
  accountCount: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  cardsContainer: {
    position: "relative",
    marginTop: Spacing.md,
  },
  cardWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: Shape.xl,
    padding: Spacing.lg,
    overflow: "hidden",
    backgroundColor: Colors.surface.container,
    // Hairline so stacked cards stay distinguishable when collapsed
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardIconContainer: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTypeChip: {
    backgroundColor: Colors.surface.containerHighest,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Shape.full,
  },
  cardType: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    fontWeight: "700",
    letterSpacing: 1,
  },
  cardBody: {
    flex: 1,
    justifyContent: "center",
  },
  cardName: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  cardBalance: {
    ...Typography.amountMedium,
    marginTop: 2,
  },
  cardFooter: {
    alignItems: "center",
  },
  cardHint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: Spacing.xxl * 2,
  },
  emptyText: {
    ...Typography.titleMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  tapHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    marginTop: Spacing.lg,
  },
  tapHintText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  fabContainer: {
    paddingHorizontal: Spacing.lg,
  },
});
