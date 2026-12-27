import { Card } from "@/components/ui/GlassCard";
import {
  Colors,
  Group,
  Shape,
  Spacing,
  Typography,
  groupPositionFor,
  groupedCorners,
} from "@/constants/theme";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CategoryIconName,
  useCategoryStore,
} from "@/store/category-store";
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

export default function CustomCategoriesScreen() {
  const insets = useSafeAreaInsets();
  const { customCategories, deleteCategory } =
    useCategoryStore();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);

  const handleDeleteCategory = (id: string, name: string) => {
    Alert.alert("Delete Category", `Delete "${name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteCategory(id),
      },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile")}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Categories</Text>
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Add category"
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
        {customCategories.length === 0 ? (
          <Card variant="filled" style={styles.emptyCard}>
            <MaterialCommunityIcons name="grid" size={48} color={Colors.text.muted} />
            <Text style={styles.emptyText}>No custom categories</Text>
            <Text style={styles.emptySubtext}>
              Create categories to organize your expenses
            </Text>
            <TouchableOpacity
              style={styles.createBtn}
              onPress={() => setShowAddModal(true)}
            >
              <Text style={styles.createBtnText}>Create Category</Text>
            </TouchableOpacity>
          </Card>
        ) : (
          <View style={styles.categoryGroup}>
            {customCategories.map((cat, index) => (
              <View key={cat.id}
              >
                <View
                  style={[
                    styles.categoryCard,
                    groupedCorners(
                      groupPositionFor(index, customCategories.length)
                    ),
                  ]}
                >
                  <View
                    style={[styles.categoryIcon, { backgroundColor: cat.color }]}
                  >
                    <MaterialCommunityIcons
                      name={cat.icon as any}
                      size={24}
                      color={Colors.surface.background}
                    />
                  </View>
                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryName}>{cat.name}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setEditingCategory(cat.id)}
                    style={styles.editBtn}
                  >
                    <MaterialCommunityIcons
                      name="pencil-outline"
                      size={18}
                      color={Colors.secondary.onContainer}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDeleteCategory(cat.id, cat.name)}
                    style={styles.deleteBtn}
                  >
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={18}
                      color={Colors.expense}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add/Edit Modal */}
      <CategoryModal
        visible={showAddModal || editingCategory !== null}
        onClose={() => {
          setShowAddModal(false);
          setEditingCategory(null);
        }}
        categoryId={editingCategory}
      />
    </View>
  );
}

function CategoryModal({
  visible,
  onClose,
  categoryId,
}: {
  visible: boolean;
  onClose: () => void;
  categoryId: string | null;
}) {
  const { addCategory, updateCategory, getCategoryById } = useCategoryStore();
  const existing = categoryId ? getCategoryById(categoryId) : null;

  const [name, setName] = useState(existing?.name || "");
  const [icon, setIcon] = useState<CategoryIconName>(existing?.icon || "grid");
  const [color, setColor] = useState(existing?.color || CATEGORY_COLORS[0]);

  React.useEffect(() => {
    if (visible && existing) {
      setName(existing.name);
      setIcon(existing.icon);
      setColor(existing.color);
    } else if (visible && !categoryId) {
      setName("");
      setIcon("grid");
      setColor(CATEGORY_COLORS[0]);
    }
  }, [visible, existing, categoryId]);

  const handleSave = () => {
    if (!name.trim()) {
      Alert.alert("Error", "Please enter a category name");
      return;
    }

    if (categoryId) {
      updateCategory(categoryId, { name: name.trim(), icon, color });
    } else {
      addCategory({ name: name.trim(), icon, color });
    }

    onClose();
  };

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
                {categoryId ? "Edit Category" : "New Category"}
              </Text>
              <TouchableOpacity onPress={onClose} style={modalStyles.closeBtn}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={modalStyles.content}
              showsVerticalScrollIndicator={false}
            >
              {/* Live preview — icon + name in the chosen color */}
              <View style={modalStyles.preview}>
                <View
                  style={[modalStyles.previewIcon, { backgroundColor: color }]}
                >
                  <MaterialCommunityIcons
                    name={icon as any}
                    size={28}
                    color={Colors.surface.background}
                  />
                </View>
                <Text style={modalStyles.previewName} numberOfLines={1}>
                  {name.trim() || "Category name"}
                </Text>
              </View>

              {/* Name Input */}
              <Text style={modalStyles.label}>Name</Text>
              <View style={modalStyles.inputRow}>
                <MaterialCommunityIcons
                  name="tag-outline"
                  size={20}
                  color={Colors.text.secondary}
                />
                <TextInput
                  style={modalStyles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Category name"
                  placeholderTextColor={Colors.text.muted}
                  autoFocus
                />
              </View>

              {/* Color Picker */}
              <Text style={modalStyles.label}>Color</Text>
              <View style={modalStyles.colorGrid}>
                {CATEGORY_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      modalStyles.colorItem,
                      { backgroundColor: c },
                      color === c && modalStyles.colorItemSelected,
                    ]}
                    onPress={() => setColor(c)}
                  >
                    {color === c && (
                      <MaterialCommunityIcons
                        name="check"
                        size={20}
                        color={Colors.surface.background}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {/* Icon Picker */}
              <Text style={modalStyles.label}>Icon</Text>
              <View style={modalStyles.iconGrid}>
                {CATEGORY_ICONS.slice(0, 60).map((iconName) => (
                  <TouchableOpacity
                    key={iconName}
                    style={[
                      modalStyles.iconItem,
                      icon === iconName && { backgroundColor: color },
                    ]}
                    onPress={() => setIcon(iconName)}
                  >
                    <MaterialCommunityIcons
                      name={iconName as any}
                      size={20}
                      color={
                        icon === iconName
                          ? Colors.surface.background
                          : Colors.text.secondary
                      }
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {/* Save Button */}
            <TouchableOpacity
              style={[modalStyles.saveBtn, !name.trim() && { opacity: 0.38 }]}
              disabled={!name.trim()}
              onPress={handleSave}
            >
              <MaterialCommunityIcons
                name="check"
                size={20}
                color={Colors.primary.onMain}
              />
              <Text style={modalStyles.saveBtnText}>
                {categoryId ? "Update" : "Create"} Category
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
  categoryGroup: {
    gap: Group.gap,
  },
  categoryCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  categoryName: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  // Solid tonal action chips (M3E — no bare glyph buttons)
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    backgroundColor: Colors.secondary.container,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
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
  // Live preview block
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
  },
  previewIcon: {
    width: 56,
    height: 56,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  previewName: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
    flex: 1,
  },
  label: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    marginTop: Spacing.lg,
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
  colorGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  colorItem: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  // Selected color morphs to a circle (M3E shape-shift selection)
  colorItemSelected: {
    borderRadius: Shape.full,
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  iconItem: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface.container,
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
