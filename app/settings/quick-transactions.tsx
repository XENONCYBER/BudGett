import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import {
  Categories,
  CategoryKey,
  Colors,
  Group,
  Shape,
  Spacing,
  Typography,
  groupPositionFor,
  groupedCorners,
} from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useQuickTransactionStore } from "@/store/quick-transaction-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function QuickTransactionsScreen() {
  const insets = useSafeAreaInsets();
  const { quickTransactions, deleteQuickTransaction } =
    useQuickTransactionStore();
  const accounts = useAccountStore(state => state.accounts);
  const currency = useSettingsStore(state => state.currency);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<{
    visible: boolean;
    id: string;
    title: string;
  }>({
    visible: false,
    id: "",
    title: "",
  });

  const handleDelete = (id: string, title: string) => {
    setDeleteDialog({ visible: true, id, title });
  };

  const confirmDelete = () => {
    deleteQuickTransaction(deleteDialog.id);
    setDeleteDialog({ visible: false, id: "", title: "" });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile")}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Quick transactions</Text>
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Add quick transaction"
          onPress={() => setShowAddModal(true)}
          style={styles.addBtn}
        >
          <MaterialCommunityIcons name="plus" size={24} color={Colors.primary.main} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Info Card */}
        <View style={styles.infoCard}>
          <MaterialCommunityIcons name="flash" size={24} color={Colors.primary.onContainer} />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>One-tap expenses</Text>
            <Text style={styles.infoText}>
              Create templates for frequent expenses. Tap to add instantly.
            </Text>
          </View>
        </View>

        {quickTransactions.length === 0 ? (
          <Card variant="filled" style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="flash-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>No quick transactions</Text>
            <Text style={styles.emptySubtext}>
              Create templates for expenses you make often
            </Text>
            <TouchableOpacity
              style={styles.createBtn}
              onPress={() => setShowAddModal(true)}
            >
              <Text style={styles.createBtnText}>Create Template</Text>
            </TouchableOpacity>
          </Card>
        ) : (
          <View style={styles.templateGroup}>
            {quickTransactions.map((qt, index) => {
              const cat =
                Categories[qt.category as CategoryKey] || Categories.other;
              return (
                <View key={qt.id}
                >
                  <View
                    style={[
                      styles.templateCard,
                      groupedCorners(
                        groupPositionFor(index, quickTransactions.length)
                      ),
                    ]}
                  >
                    <CategoryIcon
                      name={cat.ionIcon}
                      color={cat.color}
                      size={22}
                      contained
                      style={styles.templateIcon}
                    />
                    <View style={styles.templateInfo}>
                      <Text style={styles.templateTitle}>{qt.title}</Text>
                      <Text style={styles.templateMeta}>
                        {cat.label} • Used {qt.usageCount} times
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.templateAmount,
                        {
                          color:
                            qt.type === "expense"
                              ? Colors.expense
                              : Colors.income,
                        },
                      ]}
                    >
                      {formatMoney(qt.amount, walletCurrency(accounts.find(account => account.id === qt.accountId), currency))}
                    </Text>
                    <View style={styles.templateActions}>
                      <TouchableOpacity
                        onPress={() => setEditingId(qt.id)}
                        style={styles.editBtn}
                      >
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={16}
                          color={Colors.secondary.onContainer}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDelete(qt.id, qt.title)}
                        style={styles.deleteBtn}
                      >
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={16}
                          color={Colors.expense}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Add/Edit Modal */}
      {(showAddModal || editingId !== null) && <QuickTransactionModal key={editingId ?? "new"} visible
        onClose={() => {
          setShowAddModal(false);
          setEditingId(null);
        }}
        editId={editingId}
      />}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={deleteDialog.visible}
        title="Delete Template"
        message={`Are you sure you want to delete "${deleteDialog.title}"?`}
        confirmText="Delete"
        confirmColor={Colors.error}
        icon="trash-outline"
        iconColor={Colors.error}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteDialog({ visible: false, id: "", title: "" })}
      />
    </View>
  );
}

function QuickTransactionModal({
  visible,
  onClose,
  editId,
}: {
  visible: boolean;
  onClose: () => void;
  editId: string | null;
}) {
  const { addQuickTransaction, updateQuickTransaction, quickTransactions } =
    useQuickTransactionStore();
  const { accounts } = useAccountStore();
  const { customCategories } = useCategoryStore();
  const { defaultAccountId, currency } = useSettingsStore();

  const existing = editId
    ? quickTransactions.find((qt) => qt.id === editId)
    : null;

  const [title, setTitle] = useState(existing?.title || "");
  const [amount, setAmount] = useState(existing?.amount?.toString() || "");
  const [category, setCategory] = useState<CategoryKey | string>(
    existing?.category || "food"
  );
  const [accountId, setAccountId] = useState(
    existing?.accountId || defaultAccountId || accounts[0]?.id || null
  );
  const [type, setType] = useState<"expense" | "income">(
    existing?.type || "expense"
  );
  const [note, setNote] = useState(existing?.note || "");
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  const handleSave = () => {
    if (!title.trim()) {
      Alert.alert("Error", "Please enter a title");
      return;
    }
    const number = Number(amount.trim().replace(",", "."));
    if (!/^\d*(?:[.,]\d{0,2})?$/.test(amount.trim()) || !Number.isFinite(number) || number <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }

    const data = {
      title: title.trim(),
      amount: number,
      category,
      accountId,
      type,
      note: note.trim() || undefined,
    };

    if (editId) {
      updateQuickTransaction(editId, data);
    } else {
      addQuickTransaction(data);
    }

    onClose();
  };

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const allCategories = [
    ...Object.entries(Categories).map(([key, val]) => ({
      id: key,
      name: val.label,
      ionIcon: val.ionIcon,
      color: val.color,
      isCustom: false,
    })),
    ...customCategories.map((c) => ({
      id: c.id,
      name: c.name,
      ionIcon: c.icon,
      color: c.color,
      isCustom: true,
    })),
  ];
  const selectedCategory = allCategories.find((c) => c.id === category);

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={modalStyles.overlay}>
          <View style={modalStyles.container}>
            <View style={modalStyles.handle} />

            <View style={modalStyles.header}>
              <Text style={modalStyles.title}>
                {editId ? "Edit Template" : "New Template"}
              </Text>
              <TouchableOpacity onPress={onClose} style={modalStyles.closeBtn}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={modalStyles.content}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Type + Amount — M3E connected group */}
              <View style={modalStyles.heroGroup}>
                <View style={modalStyles.typeToggle}>
                  <TouchableOpacity
                    style={[
                      modalStyles.typeBtn,
                      modalStyles.typeBtnLeft,
                      type === "expense" && modalStyles.typeBtnActiveExpense,
                    ]}
                    onPress={() => setType("expense")}
                  >
                    {type === "expense" && (
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color={Colors.expense}
                      />
                    )}
                    <Text
                      style={[
                        modalStyles.typeBtnText,
                        type === "expense" && {
                          color: Colors.expense,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      Expense
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      modalStyles.typeBtn,
                      modalStyles.typeBtnRight,
                      type === "income" && modalStyles.typeBtnActiveIncome,
                    ]}
                    onPress={() => setType("income")}
                  >
                    {type === "income" && (
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color={Colors.income}
                      />
                    )}
                    <Text
                      style={[
                        modalStyles.typeBtnText,
                        type === "income" && {
                          color: Colors.income,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      Income
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Amount hero */}
                <View
                  style={[
                    modalStyles.amountHero,
                    {
                      backgroundColor:
                        type === "expense"
                          ? Colors.errorContainer
                          : Colors.successContainer,
                    },
                  ]}
                >
                  <TextInput
                    style={[
                      modalStyles.amountInput,
                      {
                        color:
                          type === "expense" ? Colors.expense : Colors.income,
                      },
                    ]}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0"
                    placeholderTextColor={
                      type === "expense"
                        ? Colors.expense + "66"
                        : Colors.income + "66"
                    }
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <Text style={modalStyles.label}>Amount in {walletCurrency(selectedAccount, currency)}</Text>

              {/* Title */}
              <Text style={modalStyles.label}>Title</Text>
              <View style={modalStyles.inputRow}>
                <MaterialCommunityIcons
                  name="lightning-bolt"
                  size={20}
                  color={Colors.text.secondary}
                />
                <TextInput
                  style={modalStyles.input}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g., Biryani"
                  placeholderTextColor={Colors.text.muted}
                />
              </View>

              {/* Category */}
              <Text style={modalStyles.label}>Category</Text>
              <TouchableOpacity
                style={modalStyles.selector}
                onPress={() => setShowCategoryPicker(!showCategoryPicker)}
              >
                <CategoryIcon
                  name={selectedCategory?.ionIcon || "dots-hexagon"}
                  size={18}
                  color={selectedCategory?.color || Colors.text.muted}
                  contained
                  containerSize={36}
                />
                <Text style={modalStyles.selectorText}>
                  {selectedCategory?.name || "Select category"}
                </Text>
                <MaterialCommunityIcons
                  name={showCategoryPicker ? "chevron-up" : "chevron-down"}
                  size={22}
                  color={Colors.text.muted}
                />
              </TouchableOpacity>

              {/* Category Picker Inline */}
              {showCategoryPicker && (
                <View style={modalStyles.categoryGrid}>
                  {allCategories.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          modalStyles.categoryChip,
                          active && { backgroundColor: cat.color },
                        ]}
                        onPress={() => {
                          setCategory(cat.id as CategoryKey);
                          setShowCategoryPicker(false);
                        }}
                      >
                        <CategoryIcon
                          name={cat.ionIcon}
                          size={14}
                          color={
                            active
                              ? Colors.surface.background
                              : Colors.text.secondary
                          }
                        />
                        <Text
                          style={[
                            modalStyles.categoryChipText,
                            active && {
                              color: Colors.surface.background,
                              fontWeight: "700",
                            },
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Account */}
              <Text style={modalStyles.label}>Account</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={modalStyles.accountRow}>
                  {accounts.map((acc, i) => (
                    <TouchableOpacity
                      key={acc.id}
                      style={[
                        modalStyles.accountChip,
                        accountId === acc.id && modalStyles.accountChipActive,
                      ]}
                      onPress={() => {
                        if (walletCurrency(selectedAccount, currency) !== walletCurrency(acc, currency)) setAmount("");
                        setAccountId(acc.id);
                      }}
                    >
                      {accountId === acc.id && (
                        <MaterialCommunityIcons
                          name="check"
                          size={14}
                          color={Colors.secondary.onContainer}
                        />
                      )}
                      <Text
                        style={[
                          modalStyles.accountName,
                          accountId === acc.id && {
                            color: Colors.secondary.onContainer,
                            fontWeight: "700",
                          },
                        ]}
                      >
                        {acc.name} · {walletCurrency(acc, currency)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Note */}
              <Text style={modalStyles.label}>Note (optional)</Text>
              <View style={modalStyles.inputRow}>
                <MaterialCommunityIcons
                  name="note-text-outline"
                  size={20}
                  color={Colors.text.secondary}
                />
                <TextInput
                  style={modalStyles.input}
                  value={note}
                  onChangeText={setNote}
                  placeholder="Add a note..."
                  placeholderTextColor={Colors.text.muted}
                  multiline
                />
              </View>
            </ScrollView>

            {/* Save Button */}
            <TouchableOpacity
              style={[
                modalStyles.saveBtn,
                (!title.trim() || !amount) && { opacity: 0.38 },
              ]}
              disabled={!title.trim() || !amount}
              onPress={handleSave}
            >
              <MaterialCommunityIcons
                name="lightning-bolt"
                size={20}
                color={Colors.primary.onMain}
              />
              <Text style={modalStyles.saveBtnText}>
                {editId ? "Update" : "Create"} Template
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.primary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.xl,
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    ...Typography.titleMedium,
    color: Colors.primary.onContainer,
    fontWeight: "600",
  },
  infoText: {
    ...Typography.bodySmall,
    color: Colors.primary.onContainer,
    opacity: 0.8,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: "center",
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
    textAlign: "center",
  },
  createBtn: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.primary.main,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
  },
  createBtnText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "600",
  },
  // M3E connected list group
  templateGroup: {
    gap: Group.gap,
  },
  templateCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  templateIcon: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  templateInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  templateTitle: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  templateMeta: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  templateAmount: {
    ...Typography.titleMedium,
    fontWeight: "800",
    marginRight: Spacing.sm,
  },
  templateActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  // Solid tonal action chips (M3E)
  editBtn: {
    width: 36,
    height: 36,
    borderRadius: Shape.sm,
    backgroundColor: Colors.secondary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: Shape.sm,
    backgroundColor: Colors.errorContainer,
    alignItems: "center",
    justifyContent: "center",
  },
});

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  container: {
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    maxHeight: "90%",
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  handle: {
    width: 32,
    height: 4,
    backgroundColor: Colors.outlineVariant,
    borderRadius: Shape.full,
    alignSelf: "center",
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  title: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingBottom: Spacing.lg,
  },
  // Hero — connected type toggle + amount block
  heroGroup: {
    gap: Group.gap,
    marginBottom: Spacing.md,
  },
  typeToggle: {
    flexDirection: "row",
    gap: Group.gap,
  },
  typeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: Shape.xs,
    backgroundColor: Colors.surface.container,
  },
  typeBtnLeft: {
    borderTopLeftRadius: Shape.xl,
  },
  typeBtnRight: {
    borderTopRightRadius: Shape.xl,
  },
  typeBtnActiveExpense: {
    backgroundColor: Colors.errorContainer,
  },
  typeBtnActiveIncome: {
    backgroundColor: Colors.successContainer,
  },
  typeBtnText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  amountHero: {
    alignItems: "center",
    paddingVertical: Spacing.lg,
    borderTopLeftRadius: Shape.xs,
    borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xl,
    borderBottomRightRadius: Shape.xl,
  },
  amountInput: {
    ...Typography.amountMedium,
    textAlign: "center",
    minWidth: 120,
    padding: 0,
  },
  label: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.lg,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
  },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  selectorText: {
    flex: 1,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.sm,
    backgroundColor: Colors.surface.containerHigh,
  },
  categoryChipText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  accountRow: {
    flexDirection: "row",
    gap: Group.gap,
  },
  accountChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    height: 40,
    borderRadius: Shape.sm,
    backgroundColor: Colors.surface.container,
  },
  accountChipActive: {
    backgroundColor: Colors.secondary.container,
    borderRadius: Shape.lg,
  },
  accountName: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.primary.main,
    paddingVertical: Spacing.lg,
    borderRadius: Shape.full,
    marginTop: Spacing.md,
  },
  saveBtnText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "700",
    fontSize: 16,
  },
});
