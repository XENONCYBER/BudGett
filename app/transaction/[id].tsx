import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import {
    Categories,
    CategoryKey,
    Colors,
    Shape,
    Spacing,
    Typography,
} from "@/constants/theme";
import { ACCOUNT_ICONS, useAccountStore } from "@/store/account-store";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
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
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TransactionDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { transactions, updateTransaction, removeTransaction } =
    useTransactionStore();
  const { getCurrencySymbol, formatCurrency } = useSettingsStore();
  const { accounts } = useAccountStore();

  const transaction = transactions.find((t) => t.id === id);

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
          <Ionicons
            name="receipt-outline"
            size={64}
            color={Colors.text.muted}
          />
        </View>
        <Text style={styles.notFoundTitle}>Transaction Not Found</Text>
        <Text style={styles.notFoundSubtitle}>
          This transaction may have been deleted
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

  const handleSave = async () => {
    if (!editTitle.trim() || !editAmount) return;

    await updateTransaction(transaction.id, {
      title: editTitle.trim(),
      amount: isExpense
        ? -Math.abs(parseFloat(editAmount))
        : Math.abs(parseFloat(editAmount)),
      category: editCategory,
      note: editNote.trim(),
    });
    setIsEditing(false);
  };

  const handleDelete = async () => {
    setShowDeleteDialog(false);
    await removeTransaction(transaction.id);
    router.back();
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
                <Ionicons name="close" size={24} color={Colors.text.primary} />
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
                    <View
                      style={[
                        styles.categoryIconBox,
                        { backgroundColor: cat.color + "20" },
                      ]}
                    >
                      <Ionicons
                        name={cat.ionIcon as any}
                        size={22}
                        color={cat.color}
                      />
                    </View>
                    <Text style={styles.categoryOptionLabel}>{cat.label}</Text>
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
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
      <Animated.View entering={FadeInDown.delay(100)} style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBtn}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Transaction</Text>
        <TouchableOpacity
          onPress={() => (isEditing ? handleSave() : setIsEditing(true))}
          style={styles.headerBtn}
        >
          <Ionicons
            name={isEditing ? "checkmark" : "create-outline"}
            size={24}
            color={isEditing ? Colors.income : Colors.text.primary}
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
          {/* Amount Hero Section */}
          <Animated.View entering={FadeInDown.delay(150)}>
            <LinearGradient
              colors={[
                isExpense
                  ? "rgba(255, 0, 84, 0.15)"
                  : "rgba(74, 222, 128, 0.15)",
                isExpense
                  ? "rgba(255, 0, 84, 0.05)"
                  : "rgba(74, 222, 128, 0.05)",
              ]}
              style={styles.amountCard}
            >
              {/* Category Icon */}
              <TouchableOpacity
                disabled={!isEditing}
                onPress={() => setShowCategoryPicker(true)}
                style={[
                  styles.categoryBadge,
                  {
                    backgroundColor:
                      (isEditing ? selectedCategory : category).color + "20",
                  },
                ]}
              >
                <Ionicons
                  name={
                    (isEditing
                      ? selectedCategory.ionIcon
                      : category.ionIcon) as any
                  }
                  size={32}
                  color={(isEditing ? selectedCategory : category).color}
                />
                {isEditing && (
                  <View style={styles.editBadge}>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={Colors.text.primary}
                    />
                  </View>
                )}
              </TouchableOpacity>

              <Text style={styles.categoryLabel}>
                {isEditing ? selectedCategory.label : category.label}
              </Text>

              {/* Amount */}
              {isEditing ? (
                <View style={styles.amountInputContainer}>
                  <Text
                    style={[
                      styles.currencySymbol,
                      { color: isExpense ? Colors.expense : Colors.income },
                    ]}
                  >
                    {isExpense ? "-" : "+"}
                    {getCurrencySymbol()}
                  </Text>
                  <TextInput
                    style={[
                      styles.amountInput,
                      { color: isExpense ? Colors.expense : Colors.income },
                    ]}
                    value={editAmount}
                    onChangeText={setEditAmount}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={Colors.text.muted}
                  />
                </View>
              ) : (
                <Text
                  style={[
                    styles.amount,
                    { color: isExpense ? Colors.expense : Colors.income },
                  ]}
                >
                  {isExpense ? "-" : "+"}
                  {formatCurrency(Math.abs(transaction.amount))}
                </Text>
              )}

              {/* Title */}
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
            </LinearGradient>
          </Animated.View>

          {/* Details Card */}
          <Animated.View
            entering={FadeInDown.delay(200)}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>Details</Text>
            <Card variant="filled" style={styles.detailsCard}>
              {/* Date */}
              <View style={styles.detailRow}>
                <View style={styles.detailIcon}>
                  <Ionicons
                    name="calendar-outline"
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

              <View style={styles.detailDivider} />

              {/* Time */}
              <View style={styles.detailRow}>
                <View style={styles.detailIcon}>
                  <Ionicons
                    name="time-outline"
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

              <View style={styles.detailDivider} />

              {/* Account */}
              <View style={styles.detailRow}>
                <View style={styles.detailIcon}>
                  <Ionicons
                    name="wallet-outline"
                    size={20}
                    color={Colors.text.secondary}
                  />
                </View>
                <View style={styles.detailContent}>
                  <Text style={styles.detailLabel}>Account</Text>
                  <View style={styles.accountDisplay}>
                    <Ionicons
                      name={(account?.icon || ACCOUNT_ICONS[account?.type || 'custom'] || "card") as any}
                      size={16}
                      color={account?.color || Colors.text.secondary}
                    />
                    <Text style={styles.detailValue}>
                      {account?.name || "Unknown"}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.detailDivider} />

              {/* Type */}
              <View style={styles.detailRow}>
                <View style={styles.detailIcon}>
                  <Ionicons
                    name={
                      isExpense
                        ? "arrow-up-circle-outline"
                        : "arrow-down-circle-outline"
                    }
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
            </Card>
          </Animated.View>

          {/* Note Section */}
          <Animated.View
            entering={FadeInDown.delay(300)}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>Note</Text>
            <Card variant="filled" style={styles.noteCard}>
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
                <Text style={styles.noteText}>
                  {transaction.note || "No note added"}
                </Text>
              )}
            </Card>
          </Animated.View>

          {/* Participants - if split */}
          {transaction.participants && transaction.participants.length > 0 && (
            <Animated.View
              entering={FadeInDown.delay(350)}
              style={styles.section}
            >
              <Text style={styles.sectionTitle}>Split With</Text>
              <Card variant="filled" style={styles.participantsCard}>
                {transaction.participants.map((p, index) => (
                  <View key={p.uid || index} style={styles.participantRow}>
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
              </Card>
            </Animated.View>
          )}

          {/* Delete Button */}
          <Animated.View
            entering={FadeInUp.delay(400)}
            style={styles.deleteSection}
          >
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => setShowDeleteDialog(true)}
            >
              <Ionicons name="trash-outline" size={20} color={Colors.expense} />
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
    borderRadius: 60,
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
    borderRadius: 22,
    backgroundColor: Colors.surface.container,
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
    paddingBottom: 100,
  },
  amountCard: {
    marginHorizontal: Spacing.lg,
    padding: Spacing.xl,
    borderRadius: Shape.xl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  categoryBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  categoryIcon: {
    fontSize: 36,
  },
  editBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.surface.background,
  },
  categoryLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  amountInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  currencySymbol: {
    ...Typography.displaySmall,
    fontWeight: "700",
  },
  amountInput: {
    ...Typography.displaySmall,
    fontWeight: "700",
    minWidth: 100,
    textAlign: "center",
  },
  amount: {
    ...Typography.displayMedium,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  titleInput: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    textAlign: "center",
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
    paddingVertical: Spacing.sm,
    minWidth: 200,
  },
  title: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  section: {
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  detailsCard: {
    padding: 0,
    overflow: "hidden",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
  },
  detailIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  accountDisplay: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  detailDivider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.lg,
  },
  noteCard: {
    padding: Spacing.lg,
  },
  noteInput: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    minHeight: 80,
    textAlignVertical: "top",
  },
  noteText: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    fontStyle: "italic",
  },
  participantsCard: {
    padding: Spacing.md,
  },
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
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
    color: Colors.expense,
    fontWeight: "600",
  },
  participantShare: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  participantStatus: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.full,
  },
  participantStatusText: {
    ...Typography.labelSmall,
    fontWeight: "600",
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
    borderRadius: Shape.md,
    borderWidth: 1,
    borderColor: Colors.expense + "40",
    backgroundColor: Colors.expense + "10",
  },
  deleteText: {
    ...Typography.labelLarge,
    color: Colors.expense,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  categoryPickerContainer: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xl,
    borderTopRightRadius: Shape.xl,
    maxHeight: "70%",
  },
  categoryPickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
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
    padding: Spacing.md,
    borderRadius: Shape.md,
    marginBottom: Spacing.xs,
  },
  categoryOptionSelected: {
    backgroundColor: Colors.primary.container + "30",
  },
  categoryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  categoryEmoji: {
    fontSize: 22,
  },
  categoryOptionLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    flex: 1,
  },
});
