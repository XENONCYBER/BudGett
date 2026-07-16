import { CategoryIcon } from "@/components/ui/CategoryIcon";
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
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useQuickTransactionStore } from "@/store/quick-transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import Ionicons from "@expo/vector-icons/Ionicons";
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
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function QuickTransactionsScreen() {
  const insets = useSafeAreaInsets();
  const { quickTransactions, deleteQuickTransaction } =
    useQuickTransactionStore();
  const { formatCurrency } = useSettingsStore();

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
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Quick Transactions</Text>
        <TouchableOpacity
          onPress={() => setShowAddModal(true)}
          style={styles.addBtn}
        >
          <Ionicons name="add" size={24} color={Colors.primary.main} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Info Card */}
        <View style={styles.infoCard}>
          <Ionicons name="flash" size={24} color={Colors.primary.onContainer} />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>One-tap expenses</Text>
            <Text style={styles.infoText}>
              Create templates for frequent expenses. Tap to add instantly.
            </Text>
          </View>
        </View>

        {quickTransactions.length === 0 ? (
          <Card variant="filled" style={styles.emptyCard}>
            <Ionicons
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
          quickTransactions.map((qt, index) => {
            const cat =
              Categories[qt.category as CategoryKey] || Categories.other;
            return (
              <Animated.View
                key={qt.id}
                entering={FadeInDown.delay(index * 50).springify()}
              >
                <Card variant="filled" style={styles.templateCard}>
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
                    {formatCurrency(qt.amount)}
                  </Text>
                  <View style={styles.templateActions}>
                    <TouchableOpacity
                      onPress={() => setEditingId(qt.id)}
                      style={styles.actionBtn}
                    >
                      <Ionicons
                        name="pencil"
                        size={16}
                        color={Colors.text.muted}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDelete(qt.id, qt.title)}
                      style={styles.actionBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={Colors.error}
                      />
                    </TouchableOpacity>
                  </View>
                </Card>
              </Animated.View>
            );
          })
        )}
      </ScrollView>

      {/* Add/Edit Modal */}
      <QuickTransactionModal
        visible={showAddModal || editingId !== null}
        onClose={() => {
          setShowAddModal(false);
          setEditingId(null);
        }}
        editId={editingId}
      />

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
  const { defaultAccountId } = useSettingsStore();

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

  React.useEffect(() => {
    if (visible && existing) {
      setTitle(existing.title);
      setAmount(existing.amount.toString());
      setCategory(existing.category);
      setAccountId(existing.accountId);
      setType(existing.type);
      setNote(existing.note || "");
    } else if (visible && !editId) {
      setTitle("");
      setAmount("");
      setCategory("food");
      setAccountId(defaultAccountId || accounts[0]?.id || null);
      setType("expense");
      setNote("");
    }
  }, [visible, existing, editId]);

  const handleSave = () => {
    if (!title.trim()) {
      Alert.alert("Error", "Please enter a title");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }

    const data = {
      title: title.trim(),
      amount: parseFloat(amount),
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
      ionIcon: c.icon, // Custom categories use Ionicons stored in icon field
      color: c.color,
      isCustom: true,
    })),
  ];
  const selectedCategory = allCategories.find((c) => c.id === category);

  return (
    <Modal visible={visible} animationType="slide" transparent>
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
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={modalStyles.content}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Type Toggle */}
              <View style={modalStyles.typeToggle}>
                <TouchableOpacity
                  style={[
                    modalStyles.typeBtn,
                    type === "expense" && modalStyles.typeBtnActiveExpense,
                  ]}
                  onPress={() => setType("expense")}
                >
                  <Text
                    style={[
                      modalStyles.typeBtnText,
                      type === "expense" && modalStyles.typeBtnTextActive,
                    ]}
                  >
                    Expense
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    modalStyles.typeBtn,
                    type === "income" && modalStyles.typeBtnActiveIncome,
                  ]}
                  onPress={() => setType("income")}
                >
                  <Text
                    style={[
                      modalStyles.typeBtnText,
                      type === "income" && modalStyles.typeBtnTextActive,
                    ]}
                  >
                    Income
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Title */}
              <Text style={modalStyles.label}>Title</Text>
              <TextInput
                style={modalStyles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g., Biryani"
                placeholderTextColor={Colors.text.muted}
              />

              {/* Amount */}
              <Text style={modalStyles.label}>Amount</Text>
              <TextInput
                style={modalStyles.input}
                value={amount}
                onChangeText={setAmount}
                placeholder="0"
                placeholderTextColor={Colors.text.muted}
                keyboardType="decimal-pad"
              />

              {/* Category */}
              <Text style={modalStyles.label}>Category</Text>
              <TouchableOpacity
                style={modalStyles.selector}
                onPress={() => setShowCategoryPicker(true)}
              >
                <CategoryIcon
                  name={selectedCategory?.ionIcon || "dots-hexagon"}
                  size={20}
                  color={selectedCategory?.color || Colors.text.muted}
                />
                <Text style={modalStyles.selectorText}>
                  {selectedCategory?.name || "Select category"}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={20}
                  color={Colors.text.muted}
                />
              </TouchableOpacity>

              {/* Category Picker Inline */}
              {showCategoryPicker && (
                <View style={modalStyles.categoryGrid}>
                  {allCategories.map((cat) => (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        modalStyles.categoryChip,
                        category === cat.id && {
                          backgroundColor: Colors.surface.containerHighest,
                          borderColor: cat.color,
                        },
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
                          category === cat.id
                            ? cat.color
                            : Colors.text.secondary
                        }
                      />
                      <Text
                        style={[
                          modalStyles.categoryChipText,
                          category === cat.id && { color: cat.color },
                        ]}
                      >
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Account */}
              <Text style={modalStyles.label}>Account</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={modalStyles.accountRow}>
                  {accounts.map((acc) => (
                    <TouchableOpacity
                      key={acc.id}
                      style={[
                        modalStyles.accountChip,
                        accountId === acc.id && modalStyles.accountChipActive,
                      ]}
                      onPress={() => setAccountId(acc.id)}
                    >
                      <Text style={modalStyles.accountName}>{acc.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Note */}
              <Text style={modalStyles.label}>Note (optional)</Text>
              <TextInput
                style={[modalStyles.input, { height: 60 }]}
                value={note}
                onChangeText={setNote}
                placeholder="Add a note..."
                placeholderTextColor={Colors.text.muted}
                multiline
              />
            </ScrollView>

            {/* Save Button */}
            <TouchableOpacity style={modalStyles.saveBtn} onPress={handleSave}>
              <Ionicons name="flash" size={20} color={Colors.primary.onMain} />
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
    width: 44,
    height: 44,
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
    width: 44,
    height: 44,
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
  templateCard: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Shape.xl,
  },
  templateIcon: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  templateEmoji: {
    fontSize: 22,
  },
  templateInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  templateTitle: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  templateMeta: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  templateAmount: {
    ...Typography.titleMedium,
    fontWeight: "700",
    marginRight: Spacing.sm,
  },
  templateActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  actionBtn: {
    padding: Spacing.sm,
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
  content: {
    paddingBottom: Spacing.lg,
  },
  typeToggle: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderRadius: Shape.full,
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
  typeBtnTextActive: {
    color: Colors.text.primary,
    fontWeight: "700",
  },
  label: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  input: {
    backgroundColor: Colors.surface.containerHighest,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
  },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  selectorIcon: {
    fontSize: 20,
  },
  selectorText: {
    flex: 1,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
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
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
    borderWidth: 1,
    borderColor: "transparent",
  },
  categoryChipIcon: {
    fontSize: 14,
  },
  categoryChipText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
  },
  accountRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  accountChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
  },
  accountChipActive: {
    backgroundColor: Colors.primary.main,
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
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    marginTop: Spacing.md,
  },
  saveBtnText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "700",
  },
});
