import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { Categories, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useCategoryStore } from "@/store/category-store";
import { useSettingsStore } from "@/store/settings-store";
import { useState } from "react";
import { Text } from "react-native";

export default function ManageDefaultsScreen() {
  const wallets = useAccountStore(state => state.accounts).filter(item => item.type !== "broker");
  const { currency, defaultAccountId, setDefaultAccountId, defaultCategoryId, setDefaultCategoryId } = useSettingsStore();
  const custom = useCategoryStore(state => state.customCategories);
  const [showCategories, setShowCategories] = useState(false);
  const options = [...Object.entries(Categories).map(([id, item]) => ({ id, title: item.label })),
    ...custom.map(item => ({ id: item.id, title: item.name }))];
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
      {options.map(item => <FinanceRow key={item.id} title={item.title} icon="tag-outline"
        selected={(selected?.id ?? "other") === item.id} onPress={() => {
          setDefaultCategoryId(item.id as CategoryKey);
          setShowCategories(false);
        }} />)}
    </OptionSheet>
  </SettingsPage>;
}
