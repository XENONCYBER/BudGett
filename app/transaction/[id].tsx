import { db } from "@/config/firebase";
import { useAuthStore } from "@/store/auth-store";
import { doc, onSnapshot } from "firebase/firestore";
import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import {
    Categories,
    CategoryKey,
    Colors,
    Group,
    Shape,
    Spacing,
    Typography,
    groupedCorners,
} from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useSettingsStore } from "@/store/settings-store";
import { mapTransaction, useTransactionStore, type Transaction } from "@/store/transaction-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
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
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TransactionDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useAuthStore((s) => s.user?.uid);
  const updateTransaction = useTransactionStore((s) => s.updateTransaction);
  const removeTransaction = useTransactionStore((s) => s.removeTransaction);
  const { getCurrencySymbol, formatCurrency } = useSettingsStore();
  const accounts = useAccountStore((s) => s.accounts);
  const [result, setResult] = useState<{ uid: string; id: string; transaction?: Transaction; error?: boolean }>();
  const current = result?.uid === uid && result?.id === id ? result : undefined;
  const transaction = current?.transaction;

  useEffect(() => {
    if (!uid || !id) return;
    return onSnapshot(doc(db, "transactions", id), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.exists()) setResult({ uid, id, transaction: mapTransaction(snapshot) });
      else if (!snapshot.metadata.fromCache) setResult({ uid, id });
    }, () => setResult({ uid, id, error: true }));
  }, [uid, id]);

  // Edit states
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(transaction?.title || "");
  const [editAmount, setEditAmount] = useState(
    String(Math.abs(transaction?.amount || 0))
  );
  const [editCategory, setEditCategory] = useState<CategoryKey>(
    (transaction?.category as CategoryKey) || "other"
  );
  const [editNote, setEditNote] = useState(transaction?.note || "");
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  if (!transaction) {
    return (
      <View
        style={[styles.container, styles.center, { paddingTop: insets.top }]}
      >
        <View style={styles.emptyIconContainer}>
          <MaterialCommunityIcons
            name="receipt-text-outline"
            size={64}
            color={Colors.text.muted}
          />
        </View>
        <Text style={styles.notFoundTitle}>{current?.error ? "Unable to open transaction"
          : current ? "Transaction Not Found" : "Loading transaction…"}</Text>
        <Text style={styles.notFoundSubtitle}>
          {current?.error ? "Check your connection and access to this transaction."
            : current ? "This transaction may have been deleted." : ""}
        </Text>
        <GradientButton
          title="Go Back"
          variant="secondary"
          onPress={() => router.back()}
          style={{ marginTop: Spacing.xl }}
        />
      </View>
    );
  }

  const category =
    Categories[transaction.category as keyof typeof Categories] ||
    Categories.other;
  const selectedCategory = Categories[editCategory];
  const isExpense = transaction.type === "expense" || transaction.amount < 0;
  const account = accounts.find((a) => a.id === transaction.accountId);
  const heroCat = isEditing ? selectedCategory : category;

  const startEditing = () => {
    setEditTitle(transaction.title);
    setEditAmount(String(Math.abs(transaction.amount)));
    setEditCategory(transaction.category);
    setEditNote(transaction.note || "");
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!editTitle.trim() || !editAmount) return;
    try {
      await updateTransaction(transaction.id, {
        title: editTitle.trim(),
        amount: isExpense ? -Math.abs(parseFloat(editAmount)) : Math.abs(parseFloat(editAmount)),
        category: editCategory, note: editNote.trim(),
      });
      setIsEditing(false);
    } catch (error: any) {
      Alert.alert("Could not save", error.message || "Please try again");
    }
  };

  const handleDelete = async () => {
    setShowDeleteDialog(false);
    try {
      await removeTransaction(transaction.id);
      router.back();
    } catch (error: any) {
      Alert.alert("Could not delete", error.message || "Please try again");
    }
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatTime = (date: Date) => {
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  // On-colors for the hero tonal block
  const heroBg = isExpense ? Colors.errorContainer : Colors.successContainer;
  const heroOn = isExpense ? Colors.expense : Colors.income;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Delete Confirmation */}
      <ConfirmDialog
        visible={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleDelete}
        title="Delete Transaction"
        message="Are you sure you want to delete this transaction? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />

      {/* Category Picker Modal */}
      <Modal visible={showCategoryPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.categoryPickerContainer}>
            <View style={styles.categoryPickerHeader}>
              <Text style={styles.categoryPickerTitle}>Select Category</Text>
              <TouchableOpacity onPress={() => setShowCategoryPicker(false)}>
                <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.categoryList}>
              {(Object.keys(Categories) as CategoryKey[]).map((key) => {
                const cat = Categories[key];
                const isSelected = editCategory === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.categoryOption,
                      isSelected && styles.categoryOptionSelected,
                    ]}
                    onPress={() => {
                      setEditCategory(key);
                      setShowCategoryPicker(false);
                    }}
                  >
                    <CategoryIcon
                      name={cat.ionIcon}
                      color={cat.color}
                      size={22}
                      contained
                      containerSize={44}
                    />
                    <Text style={styles.categoryOptionLabel}>{cat.label}</Text>
                    {isSelected && (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={24}
                        color={Colors.primary.main}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Transaction</Text>
        <TouchableOpacity
          onPress={() => (isEditing ? handleSave() : startEditing())}
          style={[styles.headerBtn, isEditing && styles.headerBtnSave]}
        >
          <MaterialCommunityIcons
            name={isEditing ? "check" : "pencil-outline"}
            size={22}
            color={
              isEditing ? Colors.secondary.onContainer : Colors.text.primary
            }
          />
        </TouchableOpacity>
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero — connected group: category chip + amount block */}
          <Animated.View
            entering={FadeInDown.delay(150).springify()}
            style={styles.heroGroup}
          >
            {/* Category strip */}
            <TouchableOpacity
              disabled={!isEditing}
              onPress={() => setShowCategoryPicker(true)}
              style={[
                styles.heroCategoryStrip,
                groupedCorners("first", Shape.xxl),
                { backgroundColor: Colors.surface.containerHigh },
              ]}
            >
              <CategoryIcon
                name={heroCat.ionIcon}
                color={heroCat.color}
                size={22}
                contained
                containerSize={40}
              />
              <Text style={styles.heroCategoryLabel}>{heroCat.label}</Text>
              {isEditing && (
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={20}
                  color={Colors.text.secondary}
                />
              )}
            </TouchableOpacity>

            {/* Amount block */}
            <View
              style={[
                styles.heroAmountBlock,
                groupedCorners("last", Shape.xxl),
                { backgroundColor: heroBg },
              ]}
            >
              {isEditing ? (
                <View style={styles.amountInputContainer}>
                  <Text style={[styles.currencySymbol, { color: heroOn }]}>
                    {isExpense ? "−" : "+"}
                    {getCurrencySymbol()}
                  </Text>
                  <TextInput
                    style={[styles.amountInput, { color: heroOn }]}
                    value={editAmount}
                    onChangeText={setEditAmount}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={Colors.text.muted}
                  />
                </View>
              ) : (
                <Text style={[styles.amount, { color: heroOn }]}>
                  {isExpense ? "−" : "+"}
                  {formatCurrency(Math.abs(transaction.amount))}
                </Text>
              )}

              {isEditing ? (
                <TextInput
                  style={styles.titleInput}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="Transaction title"
                  placeholderTextColor={Colors.text.muted}
                />
              ) : (
                <Text style={styles.title}>{transaction.title}</Text>
              )}
            </View>
          </Animated.View>

          {/* Details — vertical connected group */}
          <Animated.View
            entering={FadeInDown.delay(200).springify()}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>Details</Text>
            <View style={styles.detailsGroup}>
              {/* Date */}
              <View style={[styles.detailRow, groupedCorners("first")]}>
                <View style={styles.detailIcon}>
                  <MaterialCommunityIcons
                    name="calendar-month"
                    size={20}
                    color={Colors.text.secondary}
                  />
                </View>
                <View style={styles.detailContent}>
                  <Text style={styles.detailLabel}>Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(transaction.date)}
                  </Text>
                </View>
              </View>

              {/* Time */}
              <View style={[styles.detailRow, groupedCorners("middle")]}>
                <View style={styles.detailIcon}>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={20}
                    color={Colors.text.secondary}
                  />
                </View>
                <View style={styles.detailContent}>
                  <Text style={styles.detailLabel}>Time</Text>
                  <Text style={styles.detailValue}>
                    {formatTime(transaction.date)}
                  </Text>
                </View>
              </View>

              {/* Account — icon resolved via glyph-safe CategoryIcon (never "?") */}
              <View style={[styles.detailRow, groupedCorners("middle")]}>
                <CategoryIcon
                  name={getValidAccountIcon(account?.icon)}
                  color={account?.color || Colors.text.secondary}
                  size={20}
                  contained
                  containerSize={40}
                  style={{ marginRight: Spacing.md }}
                />
                <View style={styles.detailContent}>
                  <Text style={styles.detailLabel}>Account</Text>
                  <Text style={styles.detailValue}>
                    {account?.name || "Unknown"}
                  </Text>
                </View>
              </View>

              {/* Type */}
              <View style={[styles.detailRow, groupedCorners("last")]}>
                <View
                  style={[
                    styles.detailIcon,
                    {
                      backgroundColor: isExpense
                        ? Colors.errorContainer
                        : Colors.successContainer,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={isExpense ? "arrow-top-right" : "arrow-bottom-left"}
                    size={20}
                    color={isExpense ? Colors.expense : Colors.income}
                  />
                </View>
                <View style={styles.detailContent}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <Text
                    style={[
                      styles.detailValue,
                      { color: isExpense ? Colors.expense : Colors.income },
                    ]}
                  >
                    {isExpense ? "Expense" : "Income"}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>

          {/* Note Section */}
          <Animated.View
            entering={FadeInDown.delay(300).springify()}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>Note</Text>
            <View style={styles.noteCard}>
              <MaterialCommunityIcons
                name="note-text"
                size={20}
                color={
                  transaction.note || isEditing
                    ? Colors.tertiary.main
                    : Colors.text.muted
                }
              />
              {isEditing ? (
                <TextInput
                  style={styles.noteInput}
                  value={editNote}
                  onChangeText={setEditNote}
                  placeholder="Add a note..."
                  placeholderTextColor={Colors.text.muted}
                  multiline
                  numberOfLines={3}
                />
              ) : (
                <Text
                  style={[
                    styles.noteText,
                    !transaction.note && { color: Colors.text.muted },
                  ]}
                >
                  {transaction.note || "No note added"}
                </Text>
              )}
            </View>
          </Animated.View>

          {/* Participants - if split */}
          {transaction.participants && transaction.participants.length > 0 && (
            <Animated.View
              entering={FadeInDown.delay(350).springify()}
              style={styles.section}
            >
              <Text style={styles.sectionTitle}>Split With</Text>
              <View style={styles.detailsGroup}>
                {transaction.participants.map((p, index) => (
                  <View
                    key={p.uid || index}
                    style={[
                      styles.participantRow,
                      groupedCorners(
                        transaction.participants!.length === 1
                          ? "single"
                          : index === 0
                          ? "first"
                          : index === transaction.participants!.length - 1
                          ? "last"
                          : "middle"
                      ),
                    ]}
                  >
                    <Avatar name={p.displayName || "User"} size="sm" />
                    <View style={styles.participantInfo}>
                      <Text style={styles.participantName}>
                        {p.displayName}
                      </Text>
                      {p.username && (
                        <Text style={styles.participantUsername}>
                          @{p.username}
                        </Text>
                      )}
                    </View>
                    <Text style={styles.participantAmount}>
                      {formatCurrency(p.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          )}

          {/* Delete Button */}
          <Animated.View
            entering={FadeInUp.delay(400).springify()}
            style={styles.deleteSection}
          >
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => setShowDeleteDialog(true)}
            >
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={20}
                color={Colors.expense}
              />
              <Text style={styles.deleteText}>Delete Transaction</Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: Shape.xl,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  notFoundTitle: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  notFoundSubtitle: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  headerBtnSave: {
    backgroundColor: Colors.secondary.container,
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  // Hero — connected group
  heroGroup: {
    marginHorizontal: Spacing.lg,
    gap: Group.gap,
  },
  heroCategoryStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  heroCategoryLabel: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
    flex: 1,
  },
  heroAmountBlock: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.xl,
  },
  amountInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  currencySymbol: {
    ...Typography.amountMedium,
  },
  amountInput: {
    ...Typography.amountMedium,
    minWidth: 100,
    textAlign: "center",
  },
  amount: {
    ...Typography.amountLarge,
    marginBottom: Spacing.sm,
  },
  titleInput: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    textAlign: "center",
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
    paddingVertical: Spacing.sm,
    minWidth: 200,
  },
  title: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  section: {
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  // Details — vertical connected group
  detailsGroup: {
    gap: Group.gap,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
  },
  detailIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginBottom: 2,
  },
  detailValue: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  noteCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
  },
  noteInput: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    flex: 1,
    minHeight: 80,
    textAlignVertical: "top",
  },
  noteText: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    flex: 1,
  },
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  participantInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  participantName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  participantUsername: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  participantAmount: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  deleteSection: {
    marginTop: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: Shape.full,
    backgroundColor: Colors.errorContainer,
  },
  deleteText: {
    ...Typography.labelLarge,
    color: Colors.expense,
    fontWeight: "700",
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  categoryPickerContainer: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    maxHeight: "70%",
  },
  categoryPickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outlineVariant,
  },
  categoryPickerTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  categoryList: {
    padding: Spacing.md,
  },
  categoryOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Shape.lg,
    marginBottom: Spacing.xs,
  },
  categoryOptionSelected: {
    backgroundColor: Colors.primary.container,
  },
  categoryOptionLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    flex: 1,
  },
});
