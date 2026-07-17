import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useFriendsStore } from "@/store/friends-store";
import { useNotificationStore } from "@/store/notification-store";
import { useSettingsStore } from "@/store/settings-store";
import { Settlement, useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SettleUpScreen() {
  const insets = useSafeAreaInsets();
  const { friendId } = useLocalSearchParams<{ friendId?: string }>();
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(
    friendId === "new" ? null : friendId || null
  );
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [showFriendPicker, setShowFriendPicker] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);

  const { friends, updateFriendBalance } = useFriendsStore();
  const { addSettlement } = useTransactionStore();
  const { getCurrencySymbol, defaultAccountId } = useSettingsStore();
  const { accounts, updateBalance: updateAccountBalance } = useAccountStore();
  const { user } = useAuthStore();
  const { profile } = useUserStore();
  const { addNotification } = useNotificationStore();

  // Default account from settings or first account
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    defaultAccountId || accounts[0]?.id || null
  );
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);

  const symbol = getCurrencySymbol();

  // Find selected friend data
  const selectedFriend = friends.find((f) => f.uid === selectedFriendId);

  // Calculate balance logic
  const balance = selectedFriend?.balance || 0;
  const youOwe = balance < 0;
  const theyOwe = balance > 0;
  const isSettled = balance === 0;

  // Current user info
  const myUid = user?.uid || "unknown";
  const myName = profile?.displayName || "You";

  // Auto-fill amount if empty and I owe them
  React.useEffect(() => {
    if (selectedFriend && !amount && youOwe && balance !== 0) {
      setAmount(Math.abs(balance).toString());
    }
  }, [selectedFriend, youOwe]);

  const handleSettle = async () => {
    if (!selectedFriendId || !selectedFriend) {
      Alert.alert("Error", "Please select a friend");
      return;
    }

    // If they owe me, I'm just sending a request (no amount needed from me)
    if (theyOwe) {
      setLoading(true);
      try {
        // Create a settlement request notification for the friend
        const newSettlement: Settlement = {
          id: "settle-" + Date.now(),
          payerId: selectedFriendId, // They will pay
          payerName: selectedFriend.displayName,
          receiverId: myUid, // I will receive
          receiverName: myName,
          amount: balance, // Request the full owed amount
          status: "requested", // This is just a request
          note: `Settlement request for ${symbol}${balance.toFixed(2)}`,
          timestamp: new Date(),
        };

        await addSettlement(newSettlement);

        // Send notification to friend about the settlement request
        addNotification({
          type: "settlement",
          title: "Settlement Request",
          message: `${myName} is requesting you to settle ${symbol}${balance.toFixed(
            2
          )}`,
          data: {
            friendId: myUid,
            amount: balance,
          },
          fromUid: myUid,
        });

        setLoading(false);

        Alert.alert(
          "Request Sent",
          `Settlement request sent to ${selectedFriend.displayName}. They will enter the amount and confirm.`,
          [{ text: "OK", onPress: () => router.back() }]
        );
        return;
      } catch (error) {
        setLoading(false);
        Alert.alert("Error", "Failed to send request");
        return;
      }
    }

    // If I owe them, I need to enter amount and record payment
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }

    setLoading(true);

    try {
      const settleAmount = parseFloat(amount);

      // Create settlement that syncs to both users
      // Status is "pending" - auto-accepted after 15 days
      const newSettlement: Settlement = {
        id: "settle-" + Date.now(),
        payerId: myUid, // I am paying
        payerName: myName,
        receiverId: selectedFriendId,
        receiverName: selectedFriend.displayName,
        amount: settleAmount,
        status: "pending", // Auto-accepted after 15 days
        note: note.trim() || undefined,
        timestamp: new Date(),
        accountId: selectedAccountId || undefined,
      };

      await addSettlement(newSettlement);

      // Update friend balance - I paid, so add to my negative balance (makes it less negative)
      const currentBalance = selectedFriend.balance || 0;
      const newBalance = currentBalance + settleAmount;
      await updateFriendBalance(selectedFriendId, newBalance);

      // Update account balance - subtract from my account since I paid
      if (selectedAccountId) {
        await updateAccountBalance(selectedAccountId, settleAmount, "subtract");
      }

      // Send notification to friend about the payment
      // This payment is auto-accepted after 15 days
      addNotification({
        type: "settlement",
        title: "Payment Received",
        message: `${myName} paid you ${symbol}${settleAmount.toFixed(2)}${
          note.trim() ? ` - ${note.trim()}` : ""
        }`,
        data: {
          friendId: myUid,
          amount: settleAmount,
          settlementId: newSettlement.id,
        },
        fromUid: myUid,
      });

      setLoading(false);

      Alert.alert(
        "Payment Recorded",
        `Payment of ${symbol}${settleAmount.toFixed(2)} recorded and sent to ${
          selectedFriend.displayName
        }. Auto-accepted after 15 days.`,
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch (error) {
      setLoading(false);
      Alert.alert("Error", "Failed to create settlement");
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settle Up</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.flex}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Friend Selector */}
          <Animated.View
            entering={FadeInDown.delay(100).springify()}
            style={styles.section}
          >
            <Text style={styles.label}>With</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowFriendPicker(true)}
            >
              <View style={styles.userInfo}>
                {selectedFriend ? (
                  <>
                    <Avatar name={selectedFriend.displayName} size="sm" />
                    <Text style={styles.selectorText}>
                      {selectedFriend.displayName}
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={styles.avatarPlaceholder} />
                    <Text style={styles.selectorPlaceholder}>
                      Select a friend...
                    </Text>
                  </>
                )}
              </View>
              <MaterialCommunityIcons
                name="chevron-down"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          </Animated.View>

          {/* Balance Context */}
          {selectedFriend && (
            <Animated.View
              entering={FadeIn.duration(300)}
              style={styles.contextContainer}
            >
              {isSettled ? (
                <View
                  style={[
                    styles.contextBadge,
                    { backgroundColor: Colors.successContainer },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={16}
                    color={Colors.success}
                  />
                  <Text style={[styles.contextText, { color: Colors.success }]}>
                    You are all settled up!
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.contextBadge,
                    youOwe
                      ? { backgroundColor: Colors.errorContainer }
                      : { backgroundColor: Colors.successContainer },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={youOwe ? "arrow-up-circle" : "arrow-down-circle"}
                    size={16}
                    color={youOwe ? Colors.expense : Colors.income}
                  />
                  <Text
                    style={[
                      styles.contextText,
                      youOwe
                        ? { color: Colors.expense }
                        : { color: Colors.income },
                    ]}
                  >
                    {youOwe
                      ? `You owe ${symbol}${Math.abs(balance).toFixed(2)}`
                      : `${
                          selectedFriend.displayName
                        } owes you ${symbol}${balance.toFixed(2)}`}
                  </Text>
                </View>
              )}
            </Animated.View>
          )}

          {/* Amount Input - Only show if I owe them */}
          {selectedFriend && youOwe && (
            <Animated.View
              entering={FadeInDown.delay(200).springify()}
              style={styles.amountSection}
            >
              <Text style={styles.label}>Amount</Text>
              <View style={styles.amountRow}>
                <Text style={styles.currencySymbol}>{symbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  placeholder="0.00"
                  placeholderTextColor={Colors.text.muted}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  autoFocus={!selectedFriendId}
                />
              </View>
            </Animated.View>
          )}

          {/* Info text for when they owe me */}
          {selectedFriend && theyOwe && (
            <Animated.View
              entering={FadeInDown.delay(200).springify()}
              style={styles.requestInfoContainer}
            >
              <MaterialCommunityIcons
                name="information-outline"
                size={24}
                color={Colors.primary.onContainer}
              />
              <Text style={styles.requestInfoText}>
                Send a settlement request to {selectedFriend.displayName}. They
                will enter the amount and confirm the payment.
              </Text>
            </Animated.View>
          )}

          {/* Note Input - Only show if I owe them */}
          {selectedFriend && youOwe && (
            <Animated.View
              entering={FadeInDown.delay(300).springify()}
              style={styles.section}
            >
              <Text style={styles.label}>Note (optional)</Text>
              <View style={styles.noteContainer}>
                <TextInput
                  style={styles.noteInput}
                  placeholder="What is this for?"
                  placeholderTextColor={Colors.text.muted}
                  value={note}
                  onChangeText={setNote}
                  multiline
                />
              </View>
            </Animated.View>
          )}

          {/* Account Selector - Only show if I owe them (I'm paying) */}
          {selectedFriend && youOwe && (
            <Animated.View
              entering={FadeInDown.delay(400).springify()}
              style={styles.section}
            >
              <Text style={styles.label}>Pay from Account</Text>
              <TouchableOpacity
                style={styles.selector}
                onPress={() => setShowAccountPicker(true)}
              >
                <View style={styles.userInfo}>
                  {selectedAccount ? (
                    <>
                      <View
                        style={[
                          styles.accountIconWrap,
                          {
                            backgroundColor:
                              (selectedAccount.color || Colors.primary.main) +
                              "20",
                          },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={
                            getValidAccountIcon(selectedAccount.icon) as any
                          }
                          size={18}
                          color={selectedAccount.color || Colors.primary.main}
                        />
                      </View>
                      <Text style={styles.selectorText}>
                        {selectedAccount.name}
                      </Text>
                    </>
                  ) : (
                    <>
                      <View style={styles.avatarPlaceholder} />
                      <Text style={styles.selectorPlaceholder}>
                        Select account...
                      </Text>
                    </>
                  )}
                </View>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={20}
                  color={Colors.text.muted}
                />
              </TouchableOpacity>
            </Animated.View>
          )}
        </ScrollView>

        {/* Action Button */}
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <GradientButton
            title={
              !selectedFriend
                ? "Select Friend"
                : youOwe
                ? `Record Payment to ${
                    selectedFriend.displayName.split(" ")[0]
                  }`
                : `Request from ${selectedFriend.displayName.split(" ")[0]}`
            }
            size="lg"
            disabled={!selectedFriend}
            loading={loading}
            onPress={handleSettle}
          />
        </View>
      </KeyboardAvoidingView>

      {/* Friend Picker Modal */}
      <Modal visible={showFriendPicker} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowFriendPicker(false)}
        >
          <Animated.View entering={FadeInDown.springify()} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Settle with...</Text>
            <ScrollView style={styles.friendsList}>
              {friends.map((friend) => (
                <TouchableOpacity
                  key={friend.uid}
                  style={[
                    styles.friendItem,
                    selectedFriendId === friend.uid &&
                      styles.friendItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedFriendId(friend.uid);
                    setShowFriendPicker(false);
                  }}
                >
                  <View style={styles.friendConfig}>
                    <Avatar name={friend.displayName} size="md" />
                    <View style={styles.friendInfo}>
                      <Text style={styles.friendName}>
                        {friend.displayName}
                      </Text>
                      {friend.balance !== 0 && (
                        <Text
                          style={[
                            styles.friendBalance,
                            friend.balance > 0
                              ? { color: Colors.income }
                              : { color: Colors.expense },
                          ]}
                        >
                          {friend.balance > 0 ? "owes you" : "you owe"} {symbol}
                          {Math.abs(friend.balance)}
                        </Text>
                      )}
                    </View>
                  </View>
                  {selectedFriendId === friend.uid && (
                    <MaterialCommunityIcons
                      name="check"
                      size={24}
                      color={Colors.primary.main}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      {/* Account Picker Modal */}
      <Modal visible={showAccountPicker} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowAccountPicker(false)}
        >
          <Animated.View entering={FadeInDown.springify()} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Account</Text>
            <ScrollView style={styles.friendsList}>
              {accounts.map((account) => (
                <TouchableOpacity
                  key={account.id}
                  style={[
                    styles.friendItem,
                    selectedAccountId === account.id &&
                      styles.friendItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedAccountId(account.id);
                    setShowAccountPicker(false);
                  }}
                >
                  <View style={styles.friendConfig}>
                    <View
                      style={[
                        styles.accountIconWrap,
                        {
                          backgroundColor:
                            account.color || Colors.primary.main,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={getValidAccountIcon(account.icon) as any}
                        size={20}
                        color={Colors.surface.background}
                      />
                    </View>
                    <Text style={styles.friendName}>{account.name}</Text>
                  </View>
                  {selectedAccountId === account.id && (
                    <MaterialCommunityIcons
                      name="check"
                      size={24}
                      color={Colors.primary.main}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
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
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  section: {
    marginBottom: Spacing.xl,
  },
  label: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    padding: Spacing.md,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  selectorText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  selectorPlaceholder: {
    ...Typography.bodyLarge,
    color: Colors.text.muted,
  },
  avatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface.containerHigh,
  },
  contextContainer: {
    marginBottom: Spacing.xl,
    alignItems: "center",
  },
  contextBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.full,
    gap: Spacing.sm,
  },
  contextText: {
    ...Typography.labelMedium,
    fontWeight: "600",
  },
  requestInfoContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    backgroundColor: Colors.primary.container,
    padding: Spacing.lg,
    borderRadius: Shape.xl,
    marginBottom: Spacing.xl,
  },
  requestInfoText: {
    ...Typography.bodyMedium,
    color: Colors.primary.onContainer,
    flex: 1,
  },
  amountSection: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  currencySymbol: {
    ...Typography.amountLarge,
    color: Colors.text.primary,
    marginRight: Spacing.xs,
  },
  amountInput: {
    ...Typography.amountLarge,
    color: Colors.text.primary,
    minWidth: 100,
  },
  noteContainer: {
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    padding: Spacing.md,
    minHeight: 100,
  },
  noteInput: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    textAlignVertical: "top",
    flex: 1,
  },
  bottomBar: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    backgroundColor: Colors.surface.background,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: "70%",
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  friendsList: {
    maxHeight: 400,
  },
  friendItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outlineVariant,
  },
  friendItemSelected: {
    backgroundColor: Colors.primary.container,
  },
  friendConfig: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  friendInfo: {
    justifyContent: "center",
  },
  friendName: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  friendBalance: {
    ...Typography.bodySmall,
    marginTop: 2,
  },
  accountIconWrap: {
    width: 32,
    height: 32,
    borderRadius: Shape.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
