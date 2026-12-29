import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { Categories, chartCategoryColor, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useSettingsStore } from "@/store/settings-store";
import { useState } from "react";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { StyleSheet, Text, View } from "react-native";

export default function ManageDefaultsScreen() {
  const styles = useSettingsPageStyles();
  const colors = useColors();
  const design = useDefaultsStyles();
  const wallets = useAccountStore(state => state.accounts).filter(item => item.type !== "broker");
  const currency = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const defaultCategoryId = useSettingsStore(state => state.defaultCategoryId);
  const { setDefaultAccountId, setDefaultCategoryId } = useSettingsStore.getState();
  const custom = useCategoryStore(state => state.customCategories);
  const [showCategories, setShowCategories] = useState(false);
  const options = [...Object.entries(Categories).map(([id, item]) => ({ id, title: item.label, icon: item.ionIcon, color: undefined })),
    ...custom.map(item => ({ id: item.id, title: item.name, icon: item.icon, color: item.color }))];
  const selected = options.find(item => item.id === defaultCategoryId);
  const defaultWallet = wallets.find(item => item.id === defaultAccountId) ??
    wallets.find(item => item.isDefault) ?? wallets[0];

  return <SettingsPage title="Defaults">
    <View style={design.hero}>
      <View style={design.icon}>
        <MaterialCommunityIcons name="tune-variant" size={26} color={colors.primary.onMain} />
      </View>
      <Text style={design.headline}>Account and category</Text>
      <Text style={design.description}>Preselect the account and category you use most. You can change either when adding a transaction.</Text>
    </View>
    <AccountDropdown label="Default account" wallets={wallets} currency={currency}
      value={defaultWallet?.id ?? ""} onChange={setDefaultAccountId} disabled={!wallets.length} />
    {!wallets.length && <Text style={styles.detail}>Add a spending account to choose a default.</Text>}
    <FinanceRow title="Default category" detail={selected?.title ?? Categories.other.label}
      icon={(selected?.icon ?? Categories.other.ionIcon) as keyof typeof MaterialCommunityIcons.glyphMap}
      iconColor={chartCategoryColor(colors, selected?.id ?? "other", selected?.color)}
      onPress={() => setShowCategories(true)} />
    <OptionSheet visible={showCategories} animateDismissal title="Default category" onClose={() => setShowCategories(false)}>
      <ChoiceTiles value={selected?.id ?? "other"} onChange={id => {
        setDefaultCategoryId(id as CategoryKey);
        setShowCategories(false);
      }} items={options.map(item => ({
        value: item.id, label: item.title,
        art: <CategoryIcon name={item.icon} color={chartCategoryColor(colors, item.id, item.color)} size={20} contained />,
      }))} />
    </OptionSheet>
  </SettingsPage>;
}

const useDefaultsStyles = createThemedStyles(colors => StyleSheet.create({
  hero: { padding: Spacing.xl, gap: Spacing.sm, borderRadius: Shape.xxl, backgroundColor: colors.primary.container },
  icon: { width: 48, height: 48, borderRadius: Shape.md, backgroundColor: colors.primary.main,
    alignItems: "center", justifyContent: "center" },
  headline: { ...Typography.headlineMedium, color: colors.primary.onContainer },
  description: { ...Typography.bodyMedium, color: colors.primary.onContainer },
}));
