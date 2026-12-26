import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/GlassCard';
import { Colors, Shape, Spacing, Typography } from '@/constants/theme';
import { useAuthStore } from '@/store/auth-store';
import { useSettingsStore } from '@/store/settings-store';
import { useTransactionStore } from '@/store/transaction-store';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TabType = 'pending' | 'completed';

export default function SettlementsScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabType>('pending');

  const { settlements, updateSettlement } = useTransactionStore();
  const uid = useAuthStore(s => s.user?.uid);
  const { formatCurrency } = useSettingsStore();

  const pendingSettlements = useMemo(
    () => settlements.filter(s => s.status === 'pending' || s.status === 'requested'),
    [settlements]
  );
  const completedSettlements = useMemo(
    () => settlements.filter(s => s.status === 'completed' || s.status === 'rejected'),
    [settlements]
  );

  const handleApprove = (settlementId: string) => {
    const settlement = settlements.find(s => s.id === settlementId);
    if (!settlement) return;
    Alert.alert(
      "Confirm Payment",
      `Confirm receipt of ${formatCurrency(settlement.amount)} from ${settlement.payerName}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: async () => {
          try {
            await updateSettlement(settlementId, { status: "completed" });
            Alert.alert("Payment confirmed");
          } catch (error: any) {
            Alert.alert("Error", error.message || "Could not confirm payment");
          }
        } },
      ],
    );
  };

  const handleReject = (settlementId: string) => {
    Alert.alert("Reject", "Reject this settlement or request?", [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: async () => {
        try {
          await updateSettlement(settlementId, { status: "rejected" });
        } catch (error: any) {
          Alert.alert("Error", error.message || "Could not reject settlement");
        }
      } },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.title}>Settlements</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push({ pathname: '/settle/[friendId]', params: { friendId: 'new' } })}
          style={styles.addBtn}
        >
          <MaterialCommunityIcons name="plus" size={24} color={Colors.primary.onMain} />
        </TouchableOpacity>
      </View>

      {/* Tabs — M3 segmented button */}
      <View style={styles.tabs}>
        <TouchableOpacity
          onPress={() => setActiveTab('pending')}
          style={[styles.tab, activeTab === 'pending' && styles.tabActive]}
        >
          {activeTab === 'pending' && (
            <MaterialCommunityIcons
              name="check"
              size={16}
              color={Colors.secondary.onContainer}
            />
          )}
          <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
            Pending
          </Text>
          {pendingSettlements.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingSettlements.length}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab('completed')}
          style={[styles.tab, activeTab === 'completed' && styles.tabActive]}
        >
          {activeTab === 'completed' && (
            <MaterialCommunityIcons
              name="check"
              size={16}
              color={Colors.secondary.onContainer}
            />
          )}
          <Text style={[styles.tabText, activeTab === 'completed' && styles.tabTextActive]}>
            History
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {activeTab === 'pending' ? (
          pendingSettlements.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <MaterialCommunityIcons name="check-circle-outline" size={48} color={Colors.text.muted} />
              <Text style={styles.emptyText}>All settled up!</Text>
              <Text style={styles.emptySubtext}>No pending settlement requests</Text>
            </Card>
          ) : (
            pendingSettlements.map((settlement) => (
              <Animated.View
                key={settlement.id}
                entering={FadeInDown.springify()}
              >
                <Card variant="filled" style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.userInfo}>
                      <Avatar name={settlement.payerId === uid ? settlement.receiverName : settlement.payerName} size="md" />
                      <View style={styles.userText}>
                        <Text style={styles.userName}>
                          {settlement.status === 'requested'
                            ? settlement.payerId === uid
                              ? `${settlement.receiverName} requested payment`
                              : `You requested payment from ${settlement.payerName}`
                            : settlement.payerId === uid
                              ? `You paid ${settlement.receiverName}`
                              : `${settlement.payerName} paid you`}
                        </Text>
                        <Text style={styles.timestamp}>
                          {new Date(settlement.timestamp).toLocaleDateString()}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.amount}>
                      {formatCurrency(settlement.amount)}
                    </Text>
                  </View>

                  {settlement.note && (
                    <View style={styles.noteContainer}>
                      <Text style={styles.noteText}>{settlement.note}</Text>
                    </View>
                  )}

                  {/* Actions - Only if someone paid YOU, you need to confirm */}
                  {settlement.status === 'pending' && settlement.receiverId === uid && (
                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={styles.approveBtn}
                        onPress={() => handleApprove(settlement.id)}
                      >
                        <Text style={styles.btnTextWhite}>Confirm</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.rejectBtn}
                        onPress={() => handleReject(settlement.id)}
                      >
                        <Text style={styles.btnTextMuted}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {settlement.status === "requested" && (
                    <View style={styles.actions}>
                      {settlement.payerId === uid && (
                        <TouchableOpacity style={styles.approveBtn} onPress={() =>
                          router.push({ pathname: "/settle/[friendId]", params: { friendId: settlement.receiverId, requestId: settlement.id } })
                        }>
                          <Text style={styles.btnTextWhite}>Record payment</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity style={styles.rejectBtn} onPress={() => handleReject(settlement.id)}>
                        <Text style={styles.btnTextMuted}>Dismiss request</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Status for sent payments */}
                  {settlement.status === 'pending' && settlement.payerId === uid && (
                    <View style={styles.statusContainer}>
                      <MaterialCommunityIcons name="clock-outline" size={16} color={Colors.text.muted} />
                      <Text style={styles.statusText}>Waiting for confirmation</Text>
                    </View>
                  )}
                </Card>
              </Animated.View>
            ))
          )
        ) : (
          completedSettlements.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <MaterialCommunityIcons name="clock-outline" size={48} color={Colors.text.muted} />
              <Text style={styles.emptyText}>No history yet</Text>
            </Card>
          ) : (
             completedSettlements.map((settlement) => (
              <Animated.View
                key={settlement.id}
                entering={FadeInDown.springify()}
              >
                <Card variant="outlined" style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.userInfo}>
                      <Avatar name={settlement.payerId === uid ? settlement.receiverName : settlement.payerName} size="sm" />
                      <View style={styles.userText}>
                        <Text style={styles.userName}>
                          {settlement.payerId === uid
                            ? `Paid ${settlement.receiverName}`
                            : `Received from ${settlement.payerName}`}
                        </Text>
                        <Text style={styles.timestamp}>
                          {new Date(settlement.timestamp).toLocaleDateString()}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.rightSide}>
                      <Text style={[styles.amount, { fontSize: 16 }]}>
                        {formatCurrency(settlement.amount)}
                      </Text>
                      <View style={[
                        styles.statusBadge,
                        settlement.status === 'rejected' ? { backgroundColor: Colors.errorContainer } : { backgroundColor: Colors.successContainer }
                      ]}>
                        <Text style={[
                          styles.statusBadgeText,
                          settlement.status === 'rejected' ? { color: Colors.expense } : { color: Colors.income }
                        ]}>
                          {settlement.status.charAt(0).toUpperCase() + settlement.status.slice(1)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </Card>
              </Animated.View>
            ))
          )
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.container,
    gap: Spacing.sm,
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
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Shape.full,
    backgroundColor: Colors.error,
  },
  badgeText: {
    ...Typography.labelSmall,
    color: Colors.primary.onMain,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 100,
  },
  card: {
    marginBottom: Spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userText: {
    marginLeft: Spacing.md,
  },
  userName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: '500',
  },
  timestamp: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  amount: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  noteContainer: {
    marginTop: Spacing.md,
    padding: Spacing.sm,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
  },
  noteText: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  approveBtn: {
    flex: 1,
    backgroundColor: Colors.success,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    alignItems: 'center',
  },
  rejectBtn: {
    flex: 1,
    backgroundColor: Colors.surface.containerHigh,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    alignItems: 'center',
  },
  btnTextWhite: {
    ...Typography.labelMedium,
    color: Colors.text.inverse,
    fontWeight: '600',
  },
  btnTextMuted: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  statusText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  rightSide: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Shape.full,
    marginTop: 4,
  },
  statusBadgeText: {
    ...Typography.labelSmall,
    fontWeight: '600',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyText: {
    ...Typography.bodyLarge,
    color: Colors.text.muted,
    marginTop: Spacing.md,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
});
