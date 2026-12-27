import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Toast } from "@/components/ui/Toast";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { ContactTransaction, useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { formatMoney } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import {
    SharedTransaction,
    useSharedTransactionStore,
} from "@/store/shared-transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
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

// Unified view-model so contacts and friends render and behave identically
interface EntryVM {
  id: string;
  title: string;
  date: Date;
  amount: number; // absolute
  positive: boolean; // true = they owe you (green)
  pending: boolean;
  note?: string;
  canDelete: boolean;
  canEdit: boolean;
  /** false when the other party created this shared entry */
  mine: boolean;
  raw: ContactTransaction | SharedTransaction;
}

export default function PersonDetailScreen() {
  const insets = useSafeAreaInsets();
  const currencyCode = useSettingsStore(state => state.currency);
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();

  const { friends } = useFriendsStore();
  const {
    contacts,
    addTransaction,
    updateTransaction: updateContactTransaction,
    markMultipleSettled: markContactSettled,
    deleteMultipleTransactions: deleteContactTransactions,
    transactions: contactTransactions,
  } = useContactsStore();
  const { getCurrencySymbol, formatCurrency } = useSettingsStore();
  const { user } = useAuthStore();
  const { profile } = useUserStore();
  const {
    sharedTransactions,
    createSharedTransaction,
    updateTransaction: updateSharedTransaction,
    markMultipleSettled: markSharedSettled,
    deleteMultipleTransactions: deleteSharedTransactions,
  } = useSharedTransactionStore();

  const symbol = getCurrencySymbol();

  // State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<EntryVM | null>(null);
  const [showHistoryPage, setShowHistoryPage] = useState(false);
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedFromHistory, setSelectedFromHistory] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(30);
  const [historyVisibleCount, setHistoryVisibleCount] = useState(30);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
  }>({ visible: false, message: "", type: "info" });
  const [selectedEntry, setSelectedEntry] = useState<EntryVM | null>(null);
  const [showDetailSheet, setShowDetailSheet] = useState(false);

  const showToast = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info"
  ) => {
    setToast({ visible: true, message, type });
  };

  // Resolve person (friend or local contact)
  const personData = useMemo<PersonData | null>(() => {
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

  const personType = personData?.type;
  const uid = user?.uid;
  useFocusEffect(useCallback(() => {
    if (!uid || !id) return;
    if (personType === "contact") return useContactsStore.getState().subscribeToTransactions(uid, id);
    if (personType === "friend") return useSharedTransactionStore.getState().subscribeToSharedTransactions(uid, id);
  }, [uid, id, personType]));

  // Normalize both transaction types into the shared view-model
  const { activeEntries, settledEntries } = useMemo(() => {
    if (personData?.type === "contact") {
      const txs = contactTransactions
        .filter((t) => t.contactId === id)
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );

      const toVM = (t: ContactTransaction): EntryVM => ({
        id: t.id,
        title:
          t.description || (t.type === "gave" ? "You gave" : "You received"),
        date: new Date(t.date),
        amount: t.amount,
        positive: t.type === "gave",
        pending: false,
        note: t.note,
        canDelete: true,
        canEdit: true,
        mine: true,
        raw: t,
      });

      return {
        activeEntries: txs.filter((t) => !t.settled).map(toVM),
        settledEntries: txs.filter((t) => t.settled).map(toVM),
      };
    }

    // Friend (shared transactions)
    const txs = sharedTransactions
      .filter((t) => t.creatorUid === id || t.participantUid === id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    const toVM = (t: SharedTransaction): EntryVM => {
      const isCreator = t.creatorUid === user?.uid;
      return {
        id: t.id,
        title: t.title,
        date: new Date(t.createdAt),
        amount: Math.abs(t.participantAmount),
        positive: isCreator ? t.participantAmount > 0 : t.participantAmount < 0,
        pending: t.status === "pending",
        note: t.note,
        canDelete: isCreator,
        canEdit: isCreator,
        mine: isCreator,
        raw: t,
      };
    };

    return {
      activeEntries: txs.filter((t) => !t.settled).map(toVM),
      settledEntries: txs.filter((t) => t.settled).map(toVM),
    };
  }, [personData, id, contactTransactions, sharedTransactions, user?.uid]);

  if (!personData) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button" accessibilityLabel="Back"
            onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/friends")}
            style={styles.backBtn}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Person Not Found</Text>
          <View style={{ width: 44 }} />
        </View>
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconHolder}>
            <MaterialCommunityIcons
              name="account-question-outline"
              size={56}
              color={Colors.text.muted}
            />
          </View>
          <Text style={styles.emptyText}>This person could not be found.</Text>
        </View>
      </View>
    );
  }

  const balance = personData.balance;
  const youOwe = balance < 0;
  const isSettled = balance === 0;
  const isFriend = personData.type === "friend";

  // Evaluate arithmetic expression in amount
  const evaluateAmount = (expr: string): number | null => {
    try {
      const sanitized = expr.replace(/[^0-9+\-*/.()\s]/g, "");
      if (!sanitized) return null;
      const result = new Function(`return ${sanitized}`)();
      if (typeof result === "number" && !isNaN(result) && result > 0) {
        return result;
      }
      return null;
    } catch {
      return null;
    }
  };

  const openEditModal = (entry: EntryVM) => {
    setEditingEntry(entry);
    setTransactionType(entry.positive ? "gave" : "received");
    setAmount(String(entry.amount));
    setDescription(entry.title);
    setNote(entry.note || "");
    setShowDetailSheet(false);
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setEditingEntry(null);
    setAmount("");
    setDescription("");
    setNote("");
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
      if (editingEntry) {
        // ——— Edit existing entry ———
        if (personData.type === "contact") {
          await updateContactTransaction(editingEntry.id, {
            type: transactionType,
            amount: parsedAmount,
            description: description.trim(),
            note: note.trim() || undefined,
          });
        } else {
          if (!user) {
            showToast("User not authenticated", "error");
            setLoading(false);
            return;
          }
          // Signed participantAmount follows the same convention as create
          const isGave = transactionType === "gave";
          await updateSharedTransaction(editingEntry.id, user.uid, {
            title: description.trim(),
            note: note.trim() || undefined,
            participantAmount: isGave ? parsedAmount : -parsedAmount,
          });
        }
        closeAddModal();
        showToast("Entry updated", "success");
      } else if (personData.type === "contact") {
        await addTransaction(id, {
          type: transactionType,
          amount: parsedAmount,
          description: description.trim(),
          note: note.trim() || undefined,
        });
      } else {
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
        const isGave = transactionType === "gave";
        await createSharedTransaction({
          title: description.trim(),
          amount: parsedAmount,
          category: "general",
          note: note.trim() || undefined,
          creatorUid: user.uid,
          creatorName: profile.displayName,
          creatorAmount: 0,
          participantUid: friend.uid,
          participantName: friend.displayName,
          participantAmount: isGave ? parsedAmount : -parsedAmount,
        });

      }

      if (!editingEntry) {
        closeAddModal();
        showToast("Entry added", "success");
      }
    } catch (error) {
      console.error(error);
      showToast(
        editingEntry ? "Failed to update entry" : "Failed to add entry",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  // Settle everything — same behavior for contacts and friends:
  // all active entries move to history and the balance clears
  const confirmSettleUp = async () => {
    setLoading(true);
    try {
      const activeIds = activeEntries.map((e) => e.id);
      if (activeIds.length > 0) {
        if (isFriend) {
          await markSharedSettled(activeIds, true);
        } else {
          await markContactSettled(activeIds, true);
        }
      }
      setShowSettleConfirm(false);
      showToast("All settled up!", "success");
    } catch (error) {
      console.error(error);
      showToast("Failed to settle", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleMarkSelectedAsSettled = async () => {
    if (selectedIds.length === 0) return;
    setLoading(true);
    try {
      if (isFriend) {
        await markSharedSettled(selectedIds, true);
      } else {
        await markContactSettled(selectedIds, true);
      }
      showToast(`${selectedIds.length} moved to history`, "success");
      setSelectedIds([]);
      setSelectionMode(false);
    } catch (error) {
      console.error(error);
      showToast("Failed to settle entries", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreFromHistory = async () => {
    if (selectedFromHistory.length === 0) return;
    setLoading(true);
    try {
      if (isFriend) {
        await markSharedSettled(selectedFromHistory, false);
      } else {
        await markContactSettled(selectedFromHistory, false);
      }
      showToast("Restored to active", "success");
      setSelectedFromHistory([]);
    } catch (error) {
      console.error(error);
      showToast("Failed to restore", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    setLoading(true);
    try {
      if (isFriend) {
        const deletable = activeEntries
          .filter((e) => selectedIds.includes(e.id) && e.canDelete)
          .map((e) => e.id);
        const skipped = selectedIds.length - deletable.length;
        if (deletable.length > 0) {
          await deleteSharedTransactions(deletable, user?.uid || "");
        }
        if (skipped > 0) {
          showToast(
            `Deleted ${deletable.length} — ${skipped} skipped (only the creator can delete an entry)`,
            "warning"
          );
        } else {
          showToast("Entries deleted", "success");
        }
      } else {
        await deleteContactTransactions(selectedIds);
        showToast("Entries deleted", "success");
      }
      setSelectedIds([]);
      setSelectionMode(false);
      setShowDeleteConfirm(false);
    } catch (error) {
      console.error(error);
      showToast("Failed to delete entries", "error");
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (txId: string) => {
    setSelectedIds((prev) =>
      prev.includes(txId) ? prev.filter((x) => x !== txId) : [...prev, txId]
    );
  };

  const handleLongPress = (txId: string) => {
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedIds([txId]);
    }
  };

  const cancelSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const handleEntryPress = (entry: EntryVM) => {
    if (selectionMode) {
      toggleSelect(entry.id);
    } else {
      setSelectedEntry(entry);
      setShowDetailSheet(true);
    }
  };

  const toggleSelectFromHistory = (txId: string) => {
    setSelectedFromHistory((prev) =>
      prev.includes(txId) ? prev.filter((x) => x !== txId) : [...prev, txId]
    );
  };

  // Selected entries that the current user is allowed to delete
  const deletableSelectedCount = isFriend
    ? activeEntries.filter((e) => selectedIds.includes(e.id) && e.canDelete)
        .length
    : selectedIds.length;

  // ——— Row renderer (shared by contacts and friends) ———
  const renderEntryRow = (entry: EntryVM, index: number) => {
    const isSelected = selectedIds.includes(entry.id);
    return (
      <Animated.View
        key={entry.id}
        entering={
          index < 12 ? FadeInDown.delay(index * 40).springify() : undefined
        }
      >
        <TouchableOpacity
          onPress={() => handleEntryPress(entry)}
          onLongPress={() => handleLongPress(entry.id)}
          delayLongPress={300}
          activeOpacity={0.7}
          style={[styles.entryRow, isSelected && styles.entryRowSelected]}
        >
          {/* Ownership strip — theirs get a muted strip + lock, yours stay clean */}
          {isFriend && !entry.mine && <View style={styles.theirStrip} />}

          {/* Leading icon — morphs into a check when selected (M3 pattern) */}
          <View
            style={[
              styles.entryIcon,
              {
                backgroundColor: isSelected
                  ? Colors.primary.main
                  : entry.positive
                  ? Colors.successContainer
                  : Colors.errorContainer,
              },
            ]}
          >
            {isSelected ? (
              <MaterialCommunityIcons
                name="check"
                size={20}
                color={Colors.primary.onMain}
              />
            ) : (
              <MaterialCommunityIcons
                name={entry.positive ? "arrow-bottom-left" : "arrow-top-right"}
                size={20}
                color={entry.positive ? Colors.income : Colors.expense}
              />
            )}
          </View>

          {/* Content */}
          <View style={styles.entryContent}>
            <Text
              style={[
                styles.entryTitle,
                isSelected && { color: Colors.primary.onContainer },
              ]}
              numberOfLines={1}
            >
              {entry.title}
            </Text>
            <View style={styles.entryMeta}>
              <Text style={styles.entryDate}>
                {entry.date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </Text>
              {entry.pending && (
                <View style={styles.pendingChip}>
                  <Text style={styles.pendingChipText}>Pending</Text>
                </View>
              )}
              {/* Deletability hint — entries added by the other party */}
              {isFriend && !entry.mine && (
                <View style={styles.theirChip}>
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={10}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.theirChipText}>
                    Added by {personData.name.split(" ")[0]}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Right: [note icon] | amount */}
          <View style={styles.entryRight}>
            {entry.note ? (
              <>
                <View style={styles.noteBadge}>
                  <MaterialCommunityIcons
                    name="note-text"
                    size={14}
                    color={Colors.tertiary.onContainer}
                  />
                </View>
                <View style={styles.noteDivider} />
              </>
            ) : null}
            <Text
              style={[
                styles.entryAmount,
                { color: entry.positive ? Colors.income : Colors.expense },
              ]}
            >
              {entry.positive ? "+" : "−"}
              {formatCurrency(entry.amount)}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Settle-all confirm */}
      <ConfirmDialog
        visible={showSettleConfirm}
        title="Mark entries as settled"
        message={`Mark all ${activeEntries.length} active entr${
          activeEntries.length === 1 ? "y" : "ies"
        } with ${personData.name} as settled? Budgett will move the entries to history. Any actual payment happens separately.`}
        icon="checkmark-done"
        iconColor={Colors.success}
        confirmText="Mark as settled"
        confirmColor={Colors.success}
        onConfirm={confirmSettleUp}
        onCancel={() => setShowSettleConfirm(false)}
        loading={loading}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete Entries"
        message={
          isFriend && deletableSelectedCount < selectedIds.length
            ? `${deletableSelectedCount} of ${selectedIds.length} selected entr${
                selectedIds.length === 1 ? "y" : "ies"
              } can be deleted (only the creator can delete an entry). Continue?`
            : `Delete ${selectedIds.length} entr${
                selectedIds.length === 1 ? "y" : "ies"
              }? This cannot be undone.`
        }
        icon="trash-outline"
        iconColor={Colors.expense}
        confirmText="Delete"
        confirmColor={Colors.expense}
        onConfirm={handleDeleteSelected}
        onCancel={() => setShowDeleteConfirm(false)}
        loading={loading}
      />

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast({ ...toast, visible: false })}
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/friends")}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          {personData.name}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Contextual selection bar — M3E contextual top bar */}
      {selectionMode && (
        <Animated.View entering={FadeIn.duration(150)} style={styles.selectionBar}>
          <TouchableOpacity
            onPress={cancelSelectionMode}
            style={styles.selectionCloseBtn}
          >
            <MaterialCommunityIcons name="close" size={20} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.selectionCount}>
            {selectedIds.length} selected
          </Text>
          <View style={styles.selectionActions}>
            {/* Edit — enabled only when exactly 1 editable entry is selected */}
            <TouchableOpacity
              style={[
                styles.selectionActionBtn,
                styles.selectionActionEdit,
                (selectedIds.length !== 1 ||
                  !activeEntries.find(
                    (e) => e.id === selectedIds[0] && e.canEdit
                  )) &&
                  styles.actionDisabled,
              ]}
              disabled={
                selectedIds.length !== 1 ||
                !activeEntries.find(
                  (e) => e.id === selectedIds[0] && e.canEdit
                )
              }
              onPress={() => {
                const entry = activeEntries.find(
                  (e) => e.id === selectedIds[0]
                );
                if (entry) {
                  cancelSelectionMode();
                  openEditModal(entry);
                }
              }}
            >
              <MaterialCommunityIcons
                name="pencil-outline"
                size={18}
                color={Colors.primary.onContainer}
              />
              <Text
                style={[
                  styles.selectionActionText,
                  { color: Colors.primary.onContainer },
                ]}
              >
                Edit
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.selectionActionBtn,
                styles.selectionActionSettle,
                selectedIds.length === 0 && styles.actionDisabled,
              ]}
              disabled={selectedIds.length === 0}
              onPress={handleMarkSelectedAsSettled}
            >
              <MaterialCommunityIcons
                name="swap-horizontal"
                size={18}
                color={Colors.income}
              />
              <Text style={[styles.selectionActionText, { color: Colors.income }]}>
                Settle
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.selectionActionBtn,
                styles.selectionActionDelete,
                deletableSelectedCount === 0 && styles.actionDisabled,
              ]}
              disabled={deletableSelectedCount === 0}
              onPress={() => setShowDeleteConfirm(true)}
            >
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={18}
                color={Colors.expense}
              />
              <Text
                style={[styles.selectionActionText, { color: Colors.expense }]}
              >
                Delete
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Hero — M3E connected group: identity block + balance block.
            Constant subtle surfaces; only the balance text carries state color */}
        <Animated.View
          entering={FadeInDown.delay(50).springify()}
          style={styles.heroGroup}
        >
          <View style={styles.heroIdentity}>
            <Avatar
              name={personData.name}
              imageUrl={personData.photoURL}
              size="lg"
            />
            <View style={styles.heroIdentityText}>
              <Text style={styles.heroName} numberOfLines={1}>
                {personData.name}
              </Text>
              <View style={styles.heroMetaRow}>
                <View style={styles.typeChip}>
                  <MaterialCommunityIcons
                    name={isFriend ? "account-check" : "notebook-outline"}
                    size={12}
                    color={Colors.text.secondary}
                  />
                  <Text style={styles.typeChipText}>
                    {isFriend ? "Friend" : "Local contact"}
                  </Text>
                </View>
              </View>
              {personData.type === "contact" &&
                (personData.phone || personData.email) && (
                  <Text style={styles.heroContactInfo} numberOfLines={1}>
                    {[personData.phone, personData.email]
                      .filter(Boolean)
                      .join("  •  ")}
                  </Text>
                )}
            </View>
          </View>

          <View style={styles.heroBalanceBlock}>
            <Text style={styles.heroBalanceLabel}>
              {isSettled ? "Settled up" : youOwe ? `You owe ${personData.name}` : `${personData.name} owes you`}
            </Text>
            {isSettled ? (
              <MaterialCommunityIcons
                name="check-decagram"
                size={36}
                color={Colors.secondary.main}
                style={{ marginTop: Spacing.xs }}
              />
            ) : (
              <Text
                style={[
                  styles.heroBalance,
                  { color: youOwe ? Colors.tertiary.main : Colors.income },
                ]}
              >
                {formatMoney(Math.abs(balance), currencyCode)} {currencyCode}
              </Text>
            )}
          </View>
        </Animated.View>

        {/* Actions — connected button group */}
        <Animated.View
          entering={FadeInDown.delay(150).springify()}
          style={styles.actionGroup}
        >
          <TouchableOpacity
            style={[styles.segment, styles.segmentLeft]}
            activeOpacity={0.7}
            onPress={() => setShowAddModal(true)}
          >
            <MaterialCommunityIcons
              name="plus"
              size={22}
              color={Colors.primary.onContainer}
            />
            <Text
              style={[styles.segmentLabel, { color: Colors.primary.onContainer }]}
            >
              Add
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segment,
              styles.segmentMiddle,
              isSettled && styles.actionDisabled,
            ]}
            activeOpacity={0.7}
            disabled={isSettled}
            onPress={() => setShowSettleConfirm(true)}
          >
            <MaterialCommunityIcons
              name="cash-check"
              size={22}
              color={Colors.secondary.onContainer}
            />
            <Text
              style={[
                styles.segmentLabel,
                { color: Colors.secondary.onContainer },
              ]}
            >
              Mark settled
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segment, styles.segmentRight]}
            activeOpacity={0.7}
            onPress={() => {
              setSelectedFromHistory([]);
              setShowHistoryPage(true);
            }}
          >
            <MaterialCommunityIcons
              name="history"
              size={22}
              color={Colors.tertiary.onContainer}
            />
            <Text
              style={[styles.segmentLabel, { color: Colors.tertiary.onContainer }]}
            >
              History
              {settledEntries.length > 0 ? ` (${settledEntries.length})` : ""}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Active entries */}
        <Animated.View entering={FadeInDown.delay(250).springify()}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Open entries</Text>
            {activeEntries.length > 0 && !selectionMode && (
              <Text style={styles.sectionHint}>Long-press to select</Text>
            )}
          </View>

          {activeEntries.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconHolder}>
                <MaterialCommunityIcons
                  name="receipt-text-outline"
                  size={44}
                  color={Colors.text.muted}
                />
              </View>
              <Text style={styles.emptyText}>No active entries</Text>
              <TouchableOpacity
                style={styles.emptyCta}
                onPress={() => setShowAddModal(true)}
              >
                <Text style={styles.emptyCtaText}>Add your first entry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            activeEntries.slice(0, visibleCount).map(renderEntryRow)
          )}

          {activeEntries.length > visibleCount && (
            <TouchableOpacity
              style={styles.showMoreBtn}
              onPress={() => setVisibleCount((prev) => prev + 30)}
            >
              <Text style={styles.showMoreText}>
                Show more ({activeEntries.length - visibleCount} remaining)
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </ScrollView>

      {/* ——— History (full-screen page) ——— */}
      <Modal
        visible={showHistoryPage}
        animationType="slide"
        onRequestClose={() => setShowHistoryPage(false)}
      >
        <View style={[styles.container, { paddingTop: insets.top }]}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                setShowHistoryPage(false);
                setSelectedFromHistory([]);
              }}
              style={styles.backBtn}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={Colors.text.primary}
              />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>History</Text>
            <View style={{ width: 44 }} />
          </View>

          {/* Restore bar appears with selection */}
          {selectedFromHistory.length > 0 && (
            <Animated.View
              entering={FadeIn.duration(150)}
              style={styles.selectionBar}
            >
              <TouchableOpacity
                onPress={() => setSelectedFromHistory([])}
                style={styles.selectionCloseBtn}
              >
                <MaterialCommunityIcons name="close" size={20} color={Colors.text.primary} />
              </TouchableOpacity>
              <Text style={styles.selectionCount}>
                {selectedFromHistory.length} selected
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectionActionBtn,
                  { backgroundColor: Colors.primary.container },
                ]}
                onPress={handleRestoreFromHistory}
              >
                <MaterialCommunityIcons
                  name="restore"
                  size={18}
                  color={Colors.primary.onContainer}
                />
                <Text
                  style={[
                    styles.selectionActionText,
                    { color: Colors.primary.onContainer },
                  ]}
                >
                  Restore
                </Text>
              </TouchableOpacity>
            </Animated.View>
          )}

          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.historySubtitle}>
              Settled entries with {personData.name}. Tap to select, then
              restore to move them back to active.
            </Text>

            {settledEntries.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconHolder}>
                  <MaterialCommunityIcons
                    name="archive-outline"
                    size={44}
                    color={Colors.text.muted}
                  />
                </View>
                <Text style={styles.emptyText}>Nothing here yet</Text>
                <Text style={styles.emptySubtext}>
                  Settled entries will show up here
                </Text>
              </View>
            ) : (
              settledEntries
                .slice(0, historyVisibleCount)
                .map((entry, index) => {
                  const isSelected = selectedFromHistory.includes(entry.id);
                  return (
                    <Animated.View
                      key={entry.id}
                      entering={
                        index < 12
                          ? FadeInDown.delay(index * 40).springify()
                          : undefined
                      }
                    >
                      <TouchableOpacity
                        onPress={() => toggleSelectFromHistory(entry.id)}
                        activeOpacity={0.7}
                        style={[
                          styles.entryRow,
                          isSelected && styles.entryRowSelected,
                        ]}
                      >
                        <View
                          style={[
                            styles.entryIcon,
                            {
                              backgroundColor: isSelected
                                ? Colors.primary.main
                                : Colors.surface.containerHighest,
                            },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={isSelected ? "check" : "check-circle-outline"}
                            size={20}
                            color={
                              isSelected
                                ? Colors.primary.onMain
                                : Colors.text.muted
                            }
                          />
                        </View>
                        <View style={styles.entryContent}>
                          <Text style={styles.entryTitle} numberOfLines={1}>
                            {entry.title}
                          </Text>
                          <View style={styles.entryMeta}>
                            <Text style={styles.entryDate}>
                              {entry.date.toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </Text>
                            <View style={styles.settledChip}>
                              <Text style={styles.settledChipText}>Settled</Text>
                            </View>
                          </View>
                        </View>
                        <Text style={[styles.entryAmount, styles.entryAmountMuted]}>
                          {entry.positive ? "+" : "−"}
                          {formatCurrency(entry.amount)}
                        </Text>
                      </TouchableOpacity>
                    </Animated.View>
                  );
                })
            )}

            {settledEntries.length > historyVisibleCount && (
              <TouchableOpacity
                style={styles.showMoreBtn}
                onPress={() => setHistoryVisibleCount((prev) => prev + 30)}
              >
                <Text style={styles.showMoreText}>
                  Show more ({settledEntries.length - historyVisibleCount}{" "}
                  remaining)
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ——— Add Entry (bottom sheet) ——— */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={styles.sheetOverlay}
            activeOpacity={1}
            onPress={closeAddModal}
          >
            <TouchableOpacity
              activeOpacity={1}
              style={styles.sheet}
              onPress={() => {}}
            >
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>
                {editingEntry ? "Edit Entry" : "Add Entry"}
              </Text>

              {/* Gave / Received — M3 segmented */}
              <View style={styles.segmentedTrack}>
                <TouchableOpacity
                  style={[
                    styles.segmentedBtn,
                    transactionType === "gave" && {
                      backgroundColor: Colors.successContainer,
                    },
                  ]}
                  onPress={() => setTransactionType("gave")}
                >
                  {transactionType === "gave" && (
                    <MaterialCommunityIcons
                      name="check"
                      size={16}
                      color={Colors.income}
                    />
                  )}
                  <Text
                    style={[
                      styles.segmentedText,
                      transactionType === "gave" && {
                        color: Colors.income,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    I gave
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentedBtn,
                    transactionType === "received" && {
                      backgroundColor: Colors.errorContainer,
                    },
                  ]}
                  onPress={() => setTransactionType("received")}
                >
                  {transactionType === "received" && (
                    <MaterialCommunityIcons
                      name="check"
                      size={16}
                      color={Colors.expense}
                    />
                  )}
                  <Text
                    style={[
                      styles.segmentedText,
                      transactionType === "received" && {
                        color: Colors.expense,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    I received
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Amount */}
              <View style={styles.amountBlock}>
                <Text style={styles.amountPrefix}>{symbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  placeholder="0"
                  placeholderTextColor={Colors.primary.onContainer + "66"}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  autoFocus
                />
              </View>

              <TextInput
                style={styles.sheetInput}
                placeholder="What's this for? *"
                placeholderTextColor={Colors.text.muted}
                value={description}
                onChangeText={setDescription}
              />
              <TextInput
                style={styles.sheetInput}
                placeholder="Note (optional)"
                placeholderTextColor={Colors.text.muted}
                value={note}
                onChangeText={setNote}
              />

              <TouchableOpacity
                style={[
                  styles.sheetSubmit,
                  (loading || !amount || !description.trim()) &&
                    styles.actionDisabled,
                ]}
                disabled={loading || !amount || !description.trim()}
                onPress={handleAddTransaction}
              >
                <Text style={styles.sheetSubmitText}>
                  {loading
                    ? editingEntry
                      ? "Saving…"
                      : "Adding…"
                    : editingEntry
                    ? "Save Changes"
                    : "Add Entry"}
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* ——— Entry detail (bottom sheet) ——— */}
      <Modal visible={showDetailSheet} transparent animationType="slide">
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setShowDetailSheet(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.sheet}
            onPress={() => {}}
          >
            <View style={styles.sheetHandle} />
            {selectedEntry && (
              <>
                {/* Amount hero — constant subtle surface, colored text only */}
                <View style={styles.detailHero}>
                  <MaterialCommunityIcons
                    name={
                      selectedEntry.positive
                        ? "arrow-bottom-left"
                        : "arrow-top-right"
                    }
                    size={22}
                    color={
                      selectedEntry.positive
                        ? Colors.income
                        : Colors.tertiary.main
                    }
                  />
                  <Text
                    style={[
                      styles.detailHeroAmount,
                      {
                        color: selectedEntry.positive
                          ? Colors.income
                          : Colors.tertiary.main,
                      },
                    ]}
                  >
                    {selectedEntry.positive ? "+" : "−"}
                    {formatCurrency(selectedEntry.amount)}
                  </Text>
                  <Text style={styles.detailHeroType}>
                    {selectedEntry.positive
                      ? `${personData.name} owes you`
                      : `You owe ${personData.name}`}
                  </Text>
                </View>

                <View style={styles.detailList}>
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons
                      name="text-short"
                      size={20}
                      color={Colors.text.muted}
                    />
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.detailLabel}>Description</Text>
                      <Text style={styles.detailValue}>
                        {selectedEntry.title}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons
                      name="calendar-month"
                      size={20}
                      color={Colors.text.muted}
                    />
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.detailLabel}>Date & Time</Text>
                      <Text style={styles.detailValue}>
                        {selectedEntry.date.toLocaleString("en-US", {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Text>
                    </View>
                  </View>

                  {selectedEntry.note && (
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons
                        name="note-text-outline"
                        size={20}
                        color={Colors.text.muted}
                      />
                      <View style={styles.detailTextContainer}>
                        <Text style={styles.detailLabel}>Note</Text>
                        <Text style={styles.detailValue}>
                          {selectedEntry.note}
                        </Text>
                      </View>
                    </View>
                  )}

                  {selectedEntry.pending && (
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons
                        name="clock-outline"
                        size={20}
                        color={Colors.warning}
                      />
                      <View style={styles.detailTextContainer}>
                        <Text style={styles.detailLabel}>Status</Text>
                        <Text style={[styles.detailValue, { color: Colors.warning }]}>
                          Waiting for approval
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Sheet actions — M3E connected group: Edit | Settle | Delete */}
                <View style={styles.detailActions}>
                  <TouchableOpacity
                    style={[
                      styles.detailActionBtn,
                      styles.detailActionFirst,
                      !selectedEntry.canEdit && styles.actionDisabled,
                    ]}
                    disabled={!selectedEntry.canEdit}
                    onPress={() => openEditModal(selectedEntry)}
                  >
                    <MaterialCommunityIcons
                      name="pencil-outline"
                      size={20}
                      color={Colors.primary.onContainer}
                    />
                    <Text
                      style={[
                        styles.detailActionText,
                        { color: Colors.primary.onContainer },
                      ]}
                    >
                      Edit
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.detailActionBtn, styles.detailActionMiddle]}
                    onPress={async () => {
                      setShowDetailSheet(false);
                      if (isFriend) {
                        await markSharedSettled([selectedEntry.id], true);
                      } else {
                        await markContactSettled([selectedEntry.id], true);
                      }
                      showToast("Moved to history", "success");
                    }}
                  >
                    <MaterialCommunityIcons
                      name="check"
                      size={20}
                      color={Colors.secondary.onContainer}
                    />
                    <Text
                      style={[
                        styles.detailActionText,
                        { color: Colors.secondary.onContainer },
                      ]}
                    >
                      Settle
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.detailActionBtn,
                      styles.detailActionLast,
                      !selectedEntry.canDelete && styles.actionDisabled,
                    ]}
                    disabled={!selectedEntry.canDelete}
                    onPress={async () => {
                      setShowDetailSheet(false);
                      try {
                        if (isFriend) {
                          await deleteSharedTransactions(
                            [selectedEntry.id],
                            user?.uid || ""
                          );
                        } else {
                          await deleteContactTransactions([selectedEntry.id]);
                        }
                        showToast("Entry deleted", "success");
                      } catch {
                        showToast("Failed to delete", "error");
                      }
                    }}
                  >
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={20}
                      color={Colors.tertiary.onContainer}
                    />
                    <Text
                      style={[
                        styles.detailActionText,
                        { color: Colors.tertiary.onContainer },
                      ]}
                    >
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
                {(!selectedEntry.canDelete || !selectedEntry.canEdit) && (
                  <Text style={styles.detailHint}>
                    Added by {personData.name} — only they can edit or delete it
                  </Text>
                )}
              </>
            )}
          </TouchableOpacity>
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
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    flex: 1,
    textAlign: "center",
    marginHorizontal: Spacing.md,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 60,
  },

  // Selection contextual bar — M3E contextual top bar
  selectionBar: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.xl,
    backgroundColor: Colors.surface.containerHigh,
    gap: Spacing.sm,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  selectionCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  selectionCount: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: '700',
    flex: 1,
  },
  selectionActions: {
    flexDirection: "row",
    gap: 6,
  },
  selectionActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    height: 38,
    borderRadius: Shape.full,
  },
  selectionActionEdit: {
    backgroundColor: Colors.primary.container,
  },
  selectionActionSettle: {
    backgroundColor: Colors.successContainer,
  },
  selectionActionDelete: {
    backgroundColor: Colors.errorContainer,
  },
  selectionActionText: {
    ...Typography.labelMedium,
    fontWeight: "700",
  },
  actionDisabled: {
    opacity: 0.38,
  },

  // Hero — M3E connected group, constant subtle surfaces
  heroGroup: {
    gap: 3,
    marginBottom: Spacing.md,
  },
  heroIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    borderBottomLeftRadius: Shape.xs,
    borderBottomRightRadius: Shape.xs,
  },
  heroIdentityText: {
    flex: 1,
    gap: Spacing.xs,
  },
  heroName: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  typeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.surface.containerHighest,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Shape.full,
    alignSelf: "flex-start",
  },
  typeChipText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  heroContactInfo: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  heroBalanceBlock: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xs,
    borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xxl,
    borderBottomRightRadius: Shape.xxl,
  },
  heroBalanceLabel: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
  },
  heroBalance: {
    ...Typography.amountLarge,
    marginTop: 2,
  },

  // Action group (connected segments)
  actionGroup: {
    flexDirection: "row",
    gap: 3,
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
    backgroundColor: Colors.primary.container,
    borderTopLeftRadius: Shape.lg,
    borderBottomLeftRadius: Shape.lg,
  },
  segmentMiddle: {
    backgroundColor: Colors.secondary.container,
  },
  segmentRight: {
    backgroundColor: Colors.tertiary.container,
    borderTopRightRadius: Shape.lg,
    borderBottomRightRadius: Shape.lg,
  },
  segmentLabel: {
    ...Typography.labelMedium,
    fontWeight: "600",
  },

  // Section
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
  },
  sectionHint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },

  // Entry rows
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.md,
    marginBottom: 3,
    overflow: "hidden",
  },
  entryRowSelected: {
    backgroundColor: Colors.primary.container,
  },
  // Left edge strip marking entries added by the other party
  theirStrip: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: Colors.outline,
  },
  entryIcon: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  entryContent: {
    flex: 1,
  },
  entryTitle: {
    ...Typography.titleSmall,
    fontWeight: "600",
    color: Colors.text.primary,
  },
  entryMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: 2,
  },
  entryDate: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  entryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  noteBadge: {
    width: 24,
    height: 24,
    borderRadius: Shape.xs,
    backgroundColor: Colors.tertiary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  noteDivider: {
    width: 1,
    height: 18,
    backgroundColor: Colors.outline,
  },
  entryAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
  entryAmountMuted: {
    color: Colors.text.muted,
  },
  theirChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: Colors.surface.containerHighest,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    borderRadius: Shape.full,
  },
  theirChipText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    fontSize: 10,
  },
  pendingChip: {
    backgroundColor: Colors.warningContainer,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    borderRadius: Shape.full,
  },
  pendingChipText: {
    ...Typography.labelSmall,
    color: Colors.warning,
    fontSize: 10,
  },
  settledChip: {
    backgroundColor: Colors.surface.containerHighest,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    borderRadius: Shape.full,
  },
  settledChipText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    fontSize: 10,
  },

  // History page
  historySubtitle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginBottom: Spacing.lg,
  },

  // Empty states
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  emptyCard: {
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    padding: Spacing.xxl,
  },
  emptyIconHolder: {
    width: 88,
    height: 88,
    borderRadius: Shape.xl,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  emptyText: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  emptyCta: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.primary.main,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
  },
  emptyCtaText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
  },

  showMoreBtn: {
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  showMoreText: {
    ...Typography.labelLarge,
    color: Colors.primary.main,
  },

  // Bottom sheets
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  sheetHandle: {
    width: 32,
    height: 4,
    borderRadius: Shape.full,
    backgroundColor: Colors.outlineVariant,
    alignSelf: "center",
    marginBottom: Spacing.lg,
  },
  sheetTitle: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  segmentedTrack: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  segmentedBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
  },
  segmentedText: {
    ...Typography.labelLarge,
    color: Colors.text.muted,
  },
  amountBlock: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.xl,
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  amountPrefix: {
    ...Typography.headlineMedium,
    color: Colors.primary.onContainer,
  },
  amountInput: {
    ...Typography.amountMedium,
    color: Colors.primary.onContainer,
    minWidth: 80,
    textAlign: "center",
    padding: 0,
  },
  sheetInput: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },
  sheetSubmit: {
    backgroundColor: Colors.primary.main,
    borderRadius: Shape.full,
    paddingVertical: Spacing.lg,
    alignItems: "center",
    marginTop: Spacing.sm,
  },
  sheetSubmitText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontSize: 16,
  },

  // Detail sheet
  detailHero: {
    alignItems: "center",
    borderRadius: Shape.xl,
    padding: Spacing.xl,
    marginBottom: Spacing.lg,
    backgroundColor: Colors.surface.container,
  },
  detailHeroAmount: {
    ...Typography.amountMedium,
    marginTop: Spacing.xs,
  },
  detailHeroType: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
    marginTop: 2,
  },
  detailList: {
    gap: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  detailTextContainer: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  detailValue: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    marginTop: 1,
  },
  // Actions — M3E connected button group (Edit | Settle | Delete)
  detailActions: {
    flexDirection: "row",
    gap: 3,
  },
  detailActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
    borderRadius: Shape.xs,
  },
  detailActionFirst: {
    backgroundColor: Colors.primary.container,
    borderTopLeftRadius: Shape.lg,
    borderBottomLeftRadius: Shape.lg,
  },
  detailActionMiddle: {
    backgroundColor: Colors.secondary.container,
  },
  detailActionLast: {
    backgroundColor: Colors.tertiary.container,
    borderTopRightRadius: Shape.lg,
    borderBottomRightRadius: Shape.lg,
  },
  detailActionText: {
    ...Typography.labelLarge,
    fontWeight: "700",
  },
  detailHint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
});
