import { FinanceRow } from "@/components/ui/FinanceRow";
import { getValidAccountIcon, type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

const accountTypes: Record<Account["type"], string> = {
  cash: "Cash",
  bank: "Bank account",
  upi: "UPI wallet",
  credit: "Credit card",
  broker: "Broker account",
  custom: "Wallet",
};

export function WalletCard({ account, currency, onPress, selected, disabled, showPurpose = true }: {
  account: Account;
  currency: CurrencyCode;
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
  showPurpose?: boolean;
}) {
  const code = walletCurrency(account, currency);
  const detail = [accountTypes[account.type] ?? "Wallet", showPurpose && account.purpose?.trim(), code, account.isDefault && "Default"]
    .filter(Boolean).join(" · ");

  return <FinanceRow title={account.name} detail={detail}
    value={formatMoney(account.balance, code)}
    icon={getValidAccountIcon(account.icon) as keyof typeof MaterialCommunityIcons.glyphMap}
    onPress={onPress} selected={selected} disabled={disabled} />;
}
