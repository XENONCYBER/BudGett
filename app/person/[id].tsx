import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { Toast } from "@/components/ui/Toast";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { ContactTransaction, useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import {
    SharedTransaction,
    useSharedTransactionStore,
} from "@/store/shared-transaction-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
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

type PersonType = "friend" | "contact";

interface PersonData {
  id: string;
  name: string;
  type: PersonType;
  balance: number;
  avatarColor?: string;
  photoURL?: string;
  email?: string;
  phone?: string;
}

export default function PersonDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();

  const { friends, updateFriendBalance } = useFriendsStore();
  const {
    contacts,
    addTransaction,
    markMultipleSettled,
    deleteMultipleTransactions,
  } = useContactsStore();
  const { settlements } = useTransactionStore();
  const { getCurrencySymbol, formatCurrency } = useSettingsStore();
  const { user } = useAuthStore();
  const { profile } = useUserStore();
  const {
    sharedTransactions,
    approveTransaction,
    deleteTransaction,
    createSharedTransaction,
  } = useSharedTransactionStore();

  const symbol = getCurrencySymbol();

  // State
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showSettleConfirm, setShowSettleConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [transactionType, setTransactionType] = useState<"gave" | "received">(
    "gave"
  );
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedForSettle, setSelectedForSettle] = useState<string[]>([]);
  const [selectedFromHistory, setSelectedFromHistory] = useState<string[]>([]);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
  }>({ visible: false, message: "", type: "info" });
  
  // Transaction detail popup state
  const [selectedTransaction, setSelectedTransaction] = useState<ContactTransaction | SharedTransaction | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editNote, setEditNote] = useState("");

  const showToast = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info"
  ) => {
    setToast({ visible: true, message, type });
  };

  // Determine if this is a friend or contact
  const personData = useMemo<PersonData | null>(() => {
    // First check if explicitly typed
    if (type === "contact") {
      const contact = contacts.find((c) => c.id === id);
      if (contact) {
        return {
          id: contact.id,
          name: contact.name,
          type: "contact",
          balance: contact.balance,
          avatarColor: contact.avatarColor,
          email: contact.email,
          phone: contact.phone,
        };
      }
    } else if (type === "friend") {
      const friend = friends.find((f) => f.uid === id);
      if (friend) {
        return {
          id: friend.uid,
          name: friend.displayName,
          type: "friend",
          balance: friend.balance || 0,
          photoURL: friend.avatarUrl || undefined,
        };
      }
    }

    const friend = friends.find((f) => f.uid === id);
    if (friend) {
      return {
        id: friend.uid,
        name: friend.displayName,
        type: "friend",
        balance: friend.balance || 0,
        photoURL: friend.avatarUrl || undefined,
      };
    }

    const contact = contacts.find((c) => c.id === id);
    if (contact) {
      return {
        id: contact.id,
        name: contact.name,
        type: "contact",
        balance: contact.balance,
        avatarColor: contact.avatarColor,
        email: contact.email,
        phone: contact.phone,
      };
    }

    return null;
  }, [id, type, friends, contacts]);

  // Get transactions for contacts
  const { transactions: contactTransactions } = useContactsStore();

  // Separate active and settled transactions, sorted by date (latest first)
  const { activeTransactions, settledTransactions } = useMemo(() => {
    if (personData?.type === "contact") {
      const contactTxs = contactTransactions
        .filter((t) => t.contactId === id)
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );

      return {
        activeTransactions: contactTxs.filter((t) => !t.settled),
        settledTransactions: contactTxs.filter((t) => t.settled),
      };
    }
    // For friends, use sharedTransactions
    const friendSharedTxs = sharedTransactions
      .filter((t) => t.creatorUid === id || t.participantUid === id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    return {
      activeTransactions: friendSharedTxs.filter(
        (t) => t.status === "pending" || t.status === "approved"
      ),
      settledTransactions: [], // Declined feature removed
    };
  }, [personData, id, contactTransactions, sharedTransactions]);

  if (!personData) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Person Not Found</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="person-outline" size={64} color={Colors.text.muted} />
          <Text style={styles.emptyText}>This person could not be found.</Text>
        </View>
      </View>
    );
  }

  const balance = personData.balance;
  const youOwe = balance < 0;
  const theyOwe = balance > 0;
  const isSettled = balance === 0;

  // Evaluate arithmetic expression in amount
  const evaluateAmount = (expr: string): number | null => {
    try {
      // Only allow numbers and basic operators
      const sanitized = expr.replace(/[^0-9+\-*/.()\s]/g, "");
      if (!sanitized) return null;
      // Use Function constructor for safe evaluation
      const result = new Function(`return ${sanitized}`)();
      if (typeof result === "number" && !isNaN(result) && result > 0) {
        return result;
      }
      return null;
    } catch (_) {
      return null;
    }
  };

  const handleAddTransaction = async () => {
    const parsedAmount = evaluateAmount(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    if (!description.trim()) {
      showToast("Please enter a description", "error");
      return;
    }

    setLoading(true);

    try {
      if (personData.type === "contact") {
        await addTransaction(id, {
          type: transactionType,
          amount: parsedAmount,
          description: description.trim(),
          note: note.trim() || undefined,
        });
      } else {
        // For friends, create a shared transaction
        if (!user || !profile) {
          showToast("User not authenticated", "error");
          setLoading(false);
          return;
        }

        const friend = friends.find((f) => f.uid === id);
        if (!friend) {
          showToast("Friend not found", "error");
          setLoading(false);
          return;
        }

        // transactionType: "gave" means I gave money (they owe me)
        // transactionType: "received" means I received money (I owe them)
        const isGave = transactionType === "gave";

        await createSharedTransaction({
          title: description.trim(),
          amount: parsedAmount,
          category: "general",
          note: note.trim() || undefined,
          // If I gave money, I'm the creator (payer) and they're the participant (receiver)
          // If I received money, they're the creator (payer) and I'm the participant (receiver)
          creatorUid: user.uid,
          creatorName: profile.displayName,
          creatorAmount: 0, // The person recording doesn't owe anything
          participantUid: friend.uid,
          participantName: friend.displayName,
          participantAmount: isGave ? parsedAmount : -parsedAmount, // positive = they owe me, negative = I owe them
        });

        // Update friend balance
        // If I gave money (transactionType === "gave"), they owe me more (balance increases)
        // If I received money, I owe them more (balance decreases)
        const currentBalance = friend.balance || 0;
        const newBalance = isGave
          ? currentBalance + parsedAmount
          : currentBalance - parsedAmount;
        await updateFriendBalance(friend.uid, newBalance);
      }

      setShowAddModal(false);
      setAmount("");
      setDescription("");
      setNote("");
      showToast("Transaction added successfully", "success");
    } catch (error) {
      console.error(error);
      showToast("Failed to add transaction", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSettleUp = async () => {
    if (personData.type === "contact") {
      // Show custom confirm dialog
      setShowSettleConfirm(true);
    } else {
      // Navigate to friend settle screen
      router.push(`/settle/${id}`);
    }
  };

  const confirmSettleUp = async () => {
    setLoading(true);
    try {
      // Mark all active transactions as settled - this also updates the balance
      const activeIds = activeTransactions.map(
        (t) => (t as ContactTransaction).id
      );
      if (activeIds.length > 0) {
        await markMultipleSettled(activeIds, true);
      }
      setShowSettleConfirm(false);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkSelectedAsSettled = async () => {
    if (selectedForSettle.length === 0) return;
    setLoading(true);
    try {
      await markMultipleSettled(selectedForSettle, true);
      setSelectedForSettle([]);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreFromHistory = async () => {
    if (selectedFromHistory.length === 0) return;
    setLoading(true);
    try {
      await markMultipleSettled(selectedFromHistory, false);
      setSelectedFromHistory([]);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedForSettle.length === 0) return;
    setLoading(true);
    try {
      await deleteMultipleTransactions(selectedForSettle);
      setSelectedForSettle([]);
      setSelectionMode(false);
      setShowDeleteConfirm(false);
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Failed to delete transactions");
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectForSettle = (txId: string) => {
    if (!selectionMode) return;
    setSelectedForSettle((prev) =>
      prev.includes(txId) ? prev.filter((id) => id !== txId) : [...prev, txId]
    );
  };

  const handleLongPress = (txId: string) => {
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedForSettle([txId]);
    }
  };

  const cancelSelectionMode = () => {
    setSelectionMode(false);
    setSelectedForSettle([]);
  };

  const toggleSelectFromHistory = (txId: string) => {
    setSelectedFromHistory((prev) =>
      prev.includes(txId) ? prev.filter((id) => id !== txId) : [...prev, txId]
    );
  };

  // Open transaction detail popup
  const openTransactionDetail = (transaction: ContactTransaction | SharedTransaction) => {
    setSelectedTransaction(transaction);
    setShowDetailModal(true);
  };

  // Open edit modal with transaction data
  const openEditModal = () => {
    if (!selectedTransaction) return;
    if ('description' in selectedTransaction) {
      // Contact transaction
      const tx = selectedTransaction as ContactTransaction;
      setEditAmount(tx.amount.toString());
      setEditDescription(tx.description || "");
      setEditNote(tx.note || "");
    } else {
      // Shared transaction
      const tx = selectedTransaction as SharedTransaction;
      setEditAmount(Math.abs(tx.participantAmount).toString());
      setEditDescription(tx.title || "");
      setEditNote(tx.note || "");
    }
    setShowDetailModal(false);
    setShowEditModal(true);
  };

  // Handle transaction card press
  const handleTransactionPress = (transaction: ContactTransaction | SharedTransaction) => {
    if (selectionMode) {
      // In selection mode, toggle selection
      if ('description' in transaction) {
        toggleSelectForSettle(transaction.id);
      }
    } else {
      // Not in selection mode, show detail popup
      openTransactionDetail(transaction);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Custom Settle Confirm Dialog */}
      <ConfirmDialog
        visible={showSettleConfirm}
        title="Settle Up"
        message={`Mark all active transactions with ${personData.name} as settled? This will move ${activeTransactions.length} transaction(s) to history.`}
        icon="checkmark-done"
        iconColor={Colors.success}
        confirmText="Settle All"
        confirmColor={Colors.success}
        onConfirm={confirmSettleUp}
        onCancel={() => setShowSettleConfirm(false)}
        loading={loading}
      />

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete Entries"
        message={`Are you sure you want to delete ${selectedForSettle.length} entry(s)? This action cannot be undone.`}
        icon="trash-outline"
        iconColor={Colors.expense}
        confirmText="Delete"
        confirmColor={Colors.expense}
        onConfirm={handleDeleteSelected}
        onCancel={() => setShowDeleteConfirm(false)}
        loading={loading}
      />

      {/* Toast for feedback */}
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
        <Text style={styles.headerTitle}>{personData.name}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Profile Card */}
        <Animated.View
          entering={FadeInDown.delay(100)}
          style={styles.profileCard}
        >
          <View style={styles.profileTop}>
            <Avatar
              name={personData.name}
              imageUrl={personData.photoURL}
              size="xl"
            />
            <View style={styles.profileBadge}>
              <Text style={styles.badgeText}>
                {personData.type === "friend" ? "👤" : "📇"}
              </Text>
            </View>
          </View>

          <Text style={styles.profileName}>{personData.name}</Text>

          {/* Contact info for contacts */}
          {personData.type === "contact" && (
            <View style={styles.contactInfo}>
              {personData.phone && (
                <View style={styles.infoRow}>
                  <Ionicons
                    name="call-outline"
                    size={16}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.infoText}>{personData.phone}</Text>
                </View>
              )}
              {personData.email && (
                <View style={styles.infoRow}>
                  <Ionicons
                    name="mail-outline"
                    size={16}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.infoText}>{personData.email}</Text>
                </View>
              )}
            </View>
          )}

          {/* Balance Display */}
          <View
            style={[
              styles.balanceContainer,
              isSettled
                ? styles.balanceSettled
                : youOwe
                ? styles.balanceOwe
                : styles.balanceOwed,
            ]}
          >
            {isSettled ? (
              <>
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={Colors.success}
                />
                <Text style={[styles.balanceText, { color: Colors.success }]}>
                  All settled up!
                </Text>
              </>
            ) : youOwe ? (
              <>
                <Ionicons
                  name="arrow-up-circle"
                  size={24}
                  color={Colors.expense}
                />
                <Text style={[styles.balanceText, { color: Colors.expense }]}>
                  You owe {symbol}
                  {Math.abs(balance).toFixed(2)}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="arrow-down-circle"
                  size={24}
                  color={Colors.income}
                />
                <Text style={[styles.balanceText, { color: Colors.income }]}>
                  Owes you {symbol}
                  {balance.toFixed(2)}
                </Text>
              </>
            )}
          </View>
        </Animated.View>

        {/* Action Buttons */}
        <Animated.View
          entering={FadeInDown.delay(200)}
          style={styles.actionsRow}
        >
          {/* Add Entry - works for both contacts and friends */}
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setShowAddModal(true)}
          >
            <View
              style={[
                styles.actionIcon,
                { backgroundColor: Colors.primary.main + "20" },
              ]}
            >
              <Ionicons name="add" size={24} color={Colors.primary.main} />
            </View>
            <Text style={styles.actionLabel}>Add Entry</Text>
          </TouchableOpacity>

          {!isSettled && (
            <TouchableOpacity style={styles.actionBtn} onPress={handleSettleUp}>
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: Colors.success + "20" },
                ]}
              >
                <Ionicons
                  name="checkmark-done"
                  size={24}
                  color={Colors.success}
                />
              </View>
              <Text style={styles.actionLabel}>Settle Up</Text>
            </TouchableOpacity>
          )}

          {settledTransactions.length > 0 && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => setShowHistoryModal(true)}
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: Colors.text.muted + "20" },
                ]}
              >
                <Ionicons
                  name="time-outline"
                  size={24}
                  color={Colors.text.secondary}
                />
              </View>
              <Text style={styles.actionLabel}>
                History{" "}
                {settledTransactions.length > 0 &&
                  `(${settledTransactions.length})`}
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>

        {/* Transaction History */}
        <Animated.View
          entering={FadeInDown.delay(300)}
          style={styles.historySection}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleLarge}>Active Transactions</Text>
            {selectionMode && (
              <Animated.View
                entering={FadeIn.duration(200)}
                style={styles.selectionActions}
              >
                {selectedForSettle.length > 0 && (
                  <>
                    <TouchableOpacity
                      style={styles.deleteSelectedBtn}
                      onPress={() => setShowDeleteConfirm(true)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={Colors.expense}
                      />
                      <Text style={styles.deleteSelectedText}>Delete</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.markSettledBtn}
                      onPress={async () => {
                        await handleMarkSelectedAsSettled();
                        setSelectionMode(false);
                      }}
                    >
                      <Ionicons
                        name="checkmark-done"
                        size={16}
                        color={Colors.success}
                      />
                      <Text style={styles.markSettledText}>Settle</Text>
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity
                  style={styles.cancelSelectionBtn}
                  onPress={cancelSelectionMode}
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={Colors.text.secondary}
                  />
                </TouchableOpacity>
              </Animated.View>
            )}
          </View>

          {activeTransactions.length === 0 ? (
            <Card variant="outlined" style={styles.emptyCard}>
              <Ionicons
                name="receipt-outline"
                size={48}
                color={Colors.text.muted}
              />
              <Text style={styles.emptyHistoryText}>
                No active transactions
              </Text>
              {personData.type === "contact" && (
                <TouchableOpacity
                  style={styles.addFirstBtn}
                  onPress={() => setShowAddModal(true)}
                >
                  <Text style={styles.addFirstBtnText}>
                    Add your first entry
                  </Text>
                </TouchableOpacity>
              )}
            </Card>
          ) : personData.type === "friend" ? (
            // Friend shared transactions
            (activeTransactions as SharedTransaction[]).map(
              (transaction, index) => {
                const isCreator = transaction.creatorUid === user?.uid;
                const isPending = transaction.status === "pending";
                // Amount from my perspective:
                // If I'm the creator: participantAmount > 0 means they owe me (positive/green)
                // If I'm the participant: participantAmount > 0 means I owe them (negative/red)
                const myAmount = Math.abs(transaction.participantAmount);
                const theyOweMe = isCreator
                  ? transaction.participantAmount > 0
                  : transaction.participantAmount < 0;

                return (
                  <Card
                    key={transaction.id}
                    variant="filled"
                    style={styles.transactionCard}
                  >
                    <View style={styles.transactionRow}>
                      {/* Status Icon - green arrow up if they owe me, red arrow down if I owe them */}
                      <View
                        style={[
                          styles.typeIcon,
                          {
                            backgroundColor: theyOweMe
                              ? Colors.income + "20"
                              : Colors.expense + "20",
                          },
                        ]}
                      >
                        <Ionicons
                          name={theyOweMe ? "arrow-up" : "arrow-down"}
                          size={18}
                          color={theyOweMe ? Colors.income : Colors.expense}
                        />
                      </View>

                      {/* Content */}
                      <View style={styles.transactionContent}>
                        <Text style={styles.transactionTitle} numberOfLines={1}>
                          {transaction.title}
                        </Text>
                        <View style={styles.transactionMeta}>
                          <Text style={styles.transactionDate}>
                            {new Date(transaction.createdAt).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                              }
                            )}
                          </Text>
                          {isPending && (
                            <>
                              <Text style={styles.metaDot}>•</Text>
                              <View
                                style={[
                                  styles.statusBadge,
                                  { backgroundColor: Colors.warning + "20" },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusBadgeText,
                                    { color: Colors.warning },
                                  ]}
                                >
                                  Pending
                                </Text>
                              </View>
                            </>
                          )}
                        </View>
                      </View>

                      {/* Amount */}
                      <Text
                        style={[
                          styles.transactionAmount,
                          { color: theyOweMe ? Colors.income : Colors.expense },
                        ]}
                      >
                        {theyOweMe ? "+" : "-"}
                        {formatCurrency(myAmount)}
                      </Text>

                      {/* Delete button - only visible to creator */}
                      {isCreator && (
                        <TouchableOpacity
                          style={styles.deleteTransactionBtn}
                          onPress={() => {
                            deleteTransaction(transaction.id, user?.uid || "");
                          }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={Colors.expense}
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </Card>
                );
              }
            )
          ) : (
            // Contact transactions
            (activeTransactions as ContactTransaction[]).map(
              (transaction, index) => {
                const isGave = transaction.type === "gave";
                const isSelected = selectedForSettle.includes(transaction.id);

                return (
                  <TouchableOpacity
                    key={transaction.id}
                    onPress={() => handleTransactionPress(transaction)}
                    onLongPress={() => handleLongPress(transaction.id)}
                    activeOpacity={0.7}
                    delayLongPress={300}
                  >
                    <Card
                      variant="filled"
                      style={[
                        styles.transactionCard,
                        isSelected && styles.transactionCardSelected,
                      ]}
                    >
                      <View style={styles.transactionRow}>
                        {/* Selection checkbox */}
                        {selectionMode && (
                          <View
                            style={[
                              styles.checkbox,
                              isSelected && styles.checkboxSelected,
                            ]}
                          >
                            {isSelected && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFF"
                              />
                            )}
                          </View>
                        )}

                        {/* Type Icon - INVERTED: gave=green (they owe), received=red (you owe) */}
                        <View
                          style={[
                            styles.typeIcon,
                            {
                              backgroundColor: isGave
                                ? Colors.income + "20"
                                : Colors.expense + "20",
                            },
                          ]}
                        >
                          <Ionicons
                            name={isGave ? "arrow-up" : "arrow-down"}
                            size={18}
                            color={isGave ? Colors.income : Colors.expense}
                          />
                        </View>

                        {/* Content */}
                        <View style={styles.transactionContent}>
                          <Text
                            style={styles.transactionTitle}
                            numberOfLines={1}
                          >
                            {transaction.description ||
                              (isGave ? "You gave" : "You received")}
                          </Text>
                          <View style={styles.transactionMeta}>
                            <Text style={styles.transactionDate}>
                              {new Date(transaction.date).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                }
                              )}
                            </Text>
                            {transaction.note && (
                              <>
                                <Text style={styles.metaDot}>•</Text>
                                <Ionicons
                                  name="document-text"
                                  size={12}
                                  color={Colors.text.muted}
                                />
                              </>
                            )}
                          </View>
                        </View>

                        {/* Amount - INVERTED: gave=+/green, received=-/red */}
                        <Text
                          style={[
                            styles.transactionAmount,
                            { color: isGave ? Colors.income : Colors.expense },
                          ]}
                        >
                          {isGave ? "+" : "-"}
                          {formatCurrency(transaction.amount)}
                        </Text>
                      </View>
                    </Card>
                  </TouchableOpacity>
                );
              }
            )
          )}
        </Animated.View>
      </ScrollView>

      {/* History Modal */}
      <Modal visible={showHistoryModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            setShowHistoryModal(false);
            setSelectedFromHistory([]);
          }}
        >
          <Animated.View
            entering={FadeIn}
            style={styles.historyModalContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.historyModalHeader}>
              <Text style={styles.modalTitle}>Settled Transactions</Text>
              {selectedFromHistory.length > 0 && (
                <TouchableOpacity
                  style={styles.restoreBtn}
                  onPress={handleRestoreFromHistory}
                >
                  <Ionicons
                    name="arrow-undo"
                    size={16}
                    color={Colors.primary.main}
                  />
                  <Text style={styles.restoreBtnText}>
                    Restore {selectedFromHistory.length}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <ScrollView style={styles.historyModalScroll}>
              {settledTransactions.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <Ionicons
                    name="archive-outline"
                    size={48}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.emptyHistoryText}>
                    No settled transactions
                  </Text>
                </View>
              ) : (
                (settledTransactions as ContactTransaction[]).map(
                  (transaction, index) => {
                    const isGave = transaction.type === "gave";
                    const isSelected = selectedFromHistory.includes(
                      transaction.id
                    );

                    return (
                      <TouchableOpacity
                        key={transaction.id}
                        onPress={() => toggleSelectFromHistory(transaction.id)}
                        activeOpacity={0.7}
                      >
                        <View
                          style={[
                            styles.historyItem,
                            isSelected && styles.historyItemSelected,
                            { opacity: 0.7 },
                          ]}
                        >
                          {/* Selection checkbox */}
                          <View
                            style={[
                              styles.checkbox,
                              isSelected && styles.checkboxSelected,
                            ]}
                          >
                            {isSelected && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFF"
                              />
                            )}
                          </View>
                          <View
                            style={[
                              styles.historyIcon,
                              {
                                backgroundColor: isGave
                                  ? Colors.income + "20"
                                  : Colors.expense + "20",
                              },
                            ]}
                          >
                            <Ionicons
                              name={isGave ? "arrow-up" : "arrow-down"}
                              size={16}
                              color={isGave ? Colors.income : Colors.expense}
                            />
                          </View>
                          <View style={styles.historyTextContainer}>
                            {transaction.description ? (
                              <Text
                                style={styles.historyTitle}
                                numberOfLines={1}
                              >
                                {transaction.description}
                              </Text>
                            ) : null}
                            <Text style={styles.historyLabel}>
                              {isGave ? "You gave" : "You received"}
                            </Text>
                            <Text style={styles.historyDate}>
                              {new Date(transaction.date).toLocaleDateString()}
                            </Text>
                          </View>
                          <View style={styles.settledBadge}>
                            <Ionicons
                              name="checkmark"
                              size={12}
                              color={Colors.success}
                            />
                            <Text style={styles.settledBadgeText}>Settled</Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  }
                )
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeHistoryBtn}
              onPress={() => {
                setShowHistoryModal(false);
                setSelectedFromHistory([]);
              }}
            >
              <Text style={styles.closeHistoryBtnText}>Close</Text>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      {/* Add Transaction Modal (for contacts and friends) */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowAddModal(false)}
          >
            <Animated.View
              entering={FadeInDown}
              style={styles.modalContent}
              onStartShouldSetResponder={() => true}
            >
              <Text style={styles.modalTitle}>
                {personData?.type === "friend" ? "Record Payment" : "Add Entry"}
              </Text>

              {/* Type Toggle */}
              <View style={styles.toggleRow}>
                <TouchableOpacity
                  style={[
                    styles.toggleBtn,
                    transactionType === "gave" && styles.toggleBtnActiveGreen,
                  ]}
                  onPress={() => setTransactionType("gave")}
                >
                  <Ionicons
                    name="arrow-up"
                    size={18}
                    color={transactionType === "gave" ? "#FFF" : Colors.income}
                  />
                  <Text
                    style={[
                      styles.toggleText,
                      transactionType === "gave" && styles.toggleTextActive,
                    ]}
                  >
                    I Gave
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.toggleBtn,
                    transactionType === "received" && styles.toggleBtnActive,
                  ]}
                  onPress={() => setTransactionType("received")}
                >
                  <Ionicons
                    name="arrow-down"
                    size={18}
                    color={
                      transactionType === "received" ? "#FFF" : Colors.expense
                    }
                  />
                  <Text
                    style={[
                      styles.toggleText,
                      transactionType === "received" && styles.toggleTextActive,
                    ]}
                  >
                    I Received
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Amount */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Amount</Text>
                <View style={styles.amountInputRow}>
                  <Text style={styles.currencyPrefix}>{symbol}</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    placeholderTextColor={Colors.text.muted}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    autoFocus
                  />
                </View>
              </View>

              {/* Description */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Description *</Text>
                <TextInput
                  style={styles.descriptionInput}
                  placeholder="What's this for?"
                  placeholderTextColor={Colors.text.muted}
                  value={description}
                  onChangeText={setDescription}
                />
              </View>

              {/* Note */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Note (optional)</Text>
                <TextInput
                  style={styles.descriptionInput}
                  placeholder="Any additional notes..."
                  placeholderTextColor={Colors.text.muted}
                  value={note}
                  onChangeText={setNote}
                />
              </View>

              {/* Submit */}
              <GradientButton
                title={loading ? "Adding..." : "Add Entry"}
                size="lg"
                onPress={handleAddTransaction}
                disabled={loading || !amount || !description.trim()}
              />
            </Animated.View>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* Transaction Detail Popup Modal */}
      <Modal visible={showDetailModal} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowDetailModal(false)}
          >
          <TouchableOpacity activeOpacity={1} style={styles.detailModalContent}>
            {selectedTransaction && (
              <>
                {/* Header */}
                <View style={styles.detailModalHeader}>
                  <Text style={styles.detailModalTitle}>Transaction Details</Text>
                  <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                    <Ionicons name="close" size={24} color={Colors.text.primary} />
                  </TouchableOpacity>
                </View>

                {/* Details */}
                <View style={styles.detailRow}>
                  <Ionicons name="document-text-outline" size={20} color={Colors.text.muted} />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Description</Text>
                    <Text style={styles.detailValue}>
                      {'description' in selectedTransaction 
                        ? selectedTransaction.description || 'No description'
                        : (selectedTransaction as SharedTransaction).title}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailRow}>
                  <Ionicons name="cash-outline" size={20} color={Colors.text.muted} />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Amount</Text>
                    <Text style={[styles.detailValue, { color: 
                      ('type' in selectedTransaction && selectedTransaction.type === 'gave') || 
                      ('participantAmount' in selectedTransaction && (selectedTransaction as SharedTransaction).participantAmount > 0)
                        ? Colors.income : Colors.expense 
                    }]}>
                      {symbol}{'amount' in selectedTransaction 
                        ? (selectedTransaction.amount || 0).toFixed(2)
                        : Math.abs((selectedTransaction as SharedTransaction).participantAmount).toFixed(2)}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailRow}>
                  <Ionicons name="calendar-outline" size={20} color={Colors.text.muted} />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Date & Time</Text>
                    <Text style={styles.detailValue}>
                      {new Date('date' in selectedTransaction 
                        ? selectedTransaction.date 
                        : (selectedTransaction as SharedTransaction).createdAt
                      ).toLocaleString('en-US', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailRow}>
                  <Ionicons 
                    name={
                      ('type' in selectedTransaction && selectedTransaction.type === 'gave') ||
                      ('participantAmount' in selectedTransaction && (selectedTransaction as SharedTransaction).participantAmount > 0)
                        ? "arrow-up-circle" : "arrow-down-circle"
                    } 
                    size={20} 
                    color={Colors.text.muted} 
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Type</Text>
                    <Text style={styles.detailValue}>
                      {'type' in selectedTransaction 
                        ? (selectedTransaction.type === 'gave' ? 'You Gave' : 'You Received')
                        : ((selectedTransaction as SharedTransaction).participantAmount > 0 ? 'They Owe You' : 'You Owe Them')}
                    </Text>
                  </View>
                </View>

                {'note' in selectedTransaction && selectedTransaction.note && (
                  <View style={styles.detailRow}>
                    <Ionicons name="create-outline" size={20} color={Colors.text.muted} />
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.detailLabel}>Note</Text>
                      <Text style={styles.detailValue}>{selectedTransaction.note}</Text>
                    </View>
                  </View>
                )}

                {/* Edit Button - only for contacts */}
                {personData?.type === "contact" && (
                  <GradientButton
                    title="Edit Transaction"
                    size="md"
                    onPress={openEditModal}
                    style={{ marginTop: Spacing.lg }}
                  />
                )}
              </>
            )}
          </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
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
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.md,
  },
  emptyText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
  },
  profileCard: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    padding: Spacing.xl,
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  profileTop: {
    position: "relative",
    marginBottom: Spacing.md,
  },
  profileBadge: {
    position: "absolute",
    bottom: 0,
    right: -4,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.full,
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.surface.container,
  },
  badgeText: {
    fontSize: 14,
  },
  profileName: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  contactInfo: {
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  infoText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  balanceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.full,
    marginTop: Spacing.sm,
  },
  balanceSettled: {
    backgroundColor: Colors.success + "20",
  },
  balanceOwe: {
    backgroundColor: Colors.expense + "20",
  },
  balanceOwed: {
    backgroundColor: Colors.income + "20",
  },
  balanceText: {
    ...Typography.labelLarge,
    fontWeight: "600",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.xl,
    marginBottom: Spacing.xl,
  },
  actionBtn: {
    alignItems: "center",
    gap: Spacing.xs,
  },
  actionIcon: {
    width: 52,
    height: 52,
    borderRadius: Shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  historySection: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    padding: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  sectionTitleLarge: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  historyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.full,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  historyBtnText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  historyBadge: {
    backgroundColor: Colors.primary.main,
    borderRadius: Shape.full,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  historyBadgeText: {
    ...Typography.labelSmall,
    color: "#FFF",
    fontSize: 10,
    fontWeight: "600",
  },
  markSettledBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.success + "20",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.lg,
  },
  markSettledText: {
    ...Typography.labelSmall,
    color: Colors.success,
    fontWeight: "600",
  },
  deleteSelectedBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.expense + "20",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.lg,
  },
  deleteSelectedText: {
    ...Typography.labelSmall,
    color: Colors.expense,
    fontWeight: "600",
  },
  selectionActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sectionHint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  cancelSelectionBtn: {
    width: 32,
    height: 32,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: Shape.full,
    borderWidth: 2,
    borderColor: Colors.outline,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  checkboxSelected: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  transactionCard: {
    marginBottom: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  transactionCardSelected: {
    borderWidth: 1,
    borderColor: Colors.primary.main,
    backgroundColor: Colors.primary.main + "10",
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  typeIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  transactionContent: {
    flex: 1,
  },
  transactionTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
    marginBottom: 2,
  },
  transactionMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  transactionDate: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    fontWeight: "500",
  },
  metaDot: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  transactionAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
  deleteTransactionBtn: {
    padding: Spacing.xs,
    marginLeft: Spacing.sm,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    gap: Spacing.md,
  },
  addFirstBtn: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primary.main,
    borderRadius: Shape.full,
  },
  addFirstBtnText: {
    ...Typography.labelMedium,
    color: "#FFF",
  },
  historyItemSelected: {
    backgroundColor: Colors.primary.main + "15",
    borderWidth: 1,
    borderColor: Colors.primary.main + "40",
  },
  historyModalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: "80%",
  },
  historyModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  historyModalScroll: {
    marginBottom: Spacing.lg,
  },
  restoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.lg,
    borderWidth: 1,
    borderColor: Colors.primary.main,
  },
  restoreBtnText: {
    ...Typography.labelSmall,
    color: Colors.primary.main,
    fontWeight: "600",
  },
  settledBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    backgroundColor: Colors.success + "20",
    borderRadius: Shape.full,
  },
  settledBadgeText: {
    ...Typography.labelSmall,
    color: Colors.success,
    fontSize: 10,
  },
  closeHistoryBtn: {
    backgroundColor: Colors.surface.containerHigh,
    paddingVertical: Spacing.md,
    borderRadius: Shape.lg,
    alignItems: "center",
  },
  closeHistoryBtnText: {
    ...Typography.labelMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  emptyHistory: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyHistoryText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
  },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    gap: Spacing.md,
  },
  historyLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
  },
  historyIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  historyTextContainer: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  historyTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  historyLabel: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    marginTop: 2,
  },
  historyNote: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    fontStyle: "italic",
    marginTop: 2,
  },
  historyDate: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 4,
  },
  historyAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
    minWidth: 80,
    textAlign: "right",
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
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  toggleRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.containerHigh,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  toggleBtnActive: {
    backgroundColor: Colors.expense,
    borderColor: Colors.expense,
  },
  toggleBtnActiveGreen: {
    backgroundColor: Colors.income,
    borderColor: Colors.income,
  },
  toggleText: {
    ...Typography.labelMedium,
    color: Colors.text.primary,
  },
  toggleTextActive: {
    color: "#FFF",
  },
  inputGroup: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  amountInputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  currencyPrefix: {
    ...Typography.titleLarge,
    color: Colors.text.muted,
  },
  amountInput: {
    flex: 1,
    ...Typography.titleLarge,
    color: Colors.text.primary,
    paddingVertical: Spacing.md,
  },
  descriptionInput: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Shape.sm,
  },
  statusBadgeText: {
    ...Typography.labelSmall,
    fontWeight: "600",
  },
  pendingNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.outline,
  },
  pendingNoticeText: {
    ...Typography.labelSmall,
    color: Colors.warning,
    fontStyle: "italic",
  },
  // Transaction Detail Modal Styles
  detailModalContent: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    padding: Spacing.lg,
    width: "90%",
    maxWidth: 400,
  },
  detailModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  detailModalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline + "40",
  },
  detailTextContainer: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: Spacing.xs,
  },
  detailValue: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
});
