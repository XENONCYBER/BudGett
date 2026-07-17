import { CategoryIcon } from "@/components/ui/CategoryIcon";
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
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useSettingsStore } from "@/store/settings-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ManageDefaultsScreen() {
  const insets = useSafeAreaInsets();
  const { accounts } = useAccountStore();
  const {
    defaultAccountId,
    setDefaultAccountId,
    defaultCategoryId,
    setDefaultCategoryId,
  } = useSettingsStore();

  const categoryKeys = Object.keys(Categories) as CategoryKey[];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Manage Defaults</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Default Account — M3E connected group */}
        <Animated.View entering={FadeInDown.delay(100).springify()}>
          <Text style={styles.sectionTitle}>Default Payment Account</Text>
          <View style={styles.group}>
            {accounts.map((account, i) => {
              const isSelected = defaultAccountId === account.id;
              return (
                <TouchableOpacity
                  key={account.id}
                  style={[
                    styles.item,
                    groupedCorners(groupPositionFor(i, accounts.length)),
                    isSelected && styles.itemSelected,
                  ]}
                  onPress={() => setDefaultAccountId(account.id)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[styles.iconBox, { backgroundColor: account.color }]}
                  >
                    <MaterialCommunityIcons
                      name={getValidAccountIcon(account.icon) as any}
                      size={22}
                      color={Colors.surface.background}
                    />
                  </View>
                  <Text
                    style={[
                      styles.itemText,
                      isSelected && styles.itemTextSelected,
                    ]}
                  >
                    {account.name}
                  </Text>
                  {isSelected && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={24}
                      color={Colors.secondary.onContainer}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>

        {/* Default Category — M3E connected group */}
        <Animated.View entering={FadeInDown.delay(200).springify()}>
          <Text style={styles.sectionTitle}>Default Category</Text>
          <View style={styles.group}>
            {categoryKeys.map((key, i) => {
              const category = Categories[key];
              const isSelected = defaultCategoryId === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.item,
                    groupedCorners(groupPositionFor(i, categoryKeys.length)),
                    isSelected && styles.itemSelected,
                  ]}
                  onPress={() => setDefaultCategoryId(key)}
                  activeOpacity={0.7}
                >
                  <CategoryIcon
                    name={category.ionIcon}
                    color={category.color}
                    size={22}
                    contained
                    containerSize={44}
                  />
                  <Text
                    style={[
                      styles.itemText,
                      isSelected && styles.itemTextSelected,
                    ]}
                  >
                    {category.label}
                  </Text>
                  {isSelected && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={24}
                      color={Colors.secondary.onContainer}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>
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
  content: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  // M3E connected list group
  group: {
    gap: Group.gap,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  itemSelected: {
    backgroundColor: Colors.secondary.container,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    flex: 1,
    fontWeight: "500",
  },
  itemTextSelected: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
});
