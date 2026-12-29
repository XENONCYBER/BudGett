import { useColors } from "@/components/ui/BudgettTheme";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { Categories, chartCategoryColor, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useSettingsStore } from "@/store/settings-store";
import { useState } from "react";
import { Text } from "react-native";

export default function ManageDefaultsScreen() {
  const styles = useSettingsPageStyles();
  const colors = useColors();
  const wallets = useAccountStore(state => state.accounts).filter(item => item.type !== "broker");
  const { currency, defaultAccountId, setDefaultAccountId, defaultCategoryId, setDefaultCategoryId } = useSettingsStore();
  const custom = useCategoryStore(state => state.customCategories);
  const [showCategories, setShowCategories] = useState(false);
  const options = [...Object.entries(Categories).map(([id, item]) => ({ id, title: item.label, icon: item.ionIcon, color: undefined })),
    ...custom.map(item => ({ id: item.id, title: item.name, icon: item.icon, color: item.color }))];
  const selected = options.find(item => item.id === defaultCategoryId);
  const defaultWallet = wallets.find(item => item.id === defaultAccountId) ??
    wallets.find(item => item.isDefault) ?? wallets[0];

  return <SettingsPage title="Transaction defaults" subtitle="Start new transactions with these selections.">
    <WalletPicker label="Default account" wallets={wallets} currency={currency}
      value={defaultWallet?.id ?? ""} onChange={setDefaultAccountId} />
    {!wallets.length && <Text style={styles.detail}>Add a spending account to choose a default.</Text>}
    <FinanceRow title="Default category" detail={selected?.title ?? Categories.other.label}
      icon="tag-outline" onPress={() => setShowCategories(true)} />
    <OptionSheet visible={showCategories} title="Default category" onClose={() => setShowCategories(false)}>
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
