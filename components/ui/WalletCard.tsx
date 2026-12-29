import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { chartCategoryColor, foregroundOnTint, Shape, Spacing, Typography } from "@/constants/theme";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { getValidAccountIcon, type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

import { Pressable, StyleSheet, Text, View } from "react-native";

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

export function WalletPreview({ account, currency, width, onPress }: {
  account: Account; currency: CurrencyCode; width: number; onPress: () => void;
}) {
  const colors = useColors();
  const styles = usePreviewStyles();
  const tint = /^#[\da-f]{6}$/i.test(account.color) ? account.color : colors.primary.main;
  const amount = Number.isFinite(account.balance) ? formatMoney(account.balance, walletCurrency(account, currency)) : "—";
  const nameSize = Math.min(31, Math.max(13, Math.floor(144 / (0.7 * Array.from(account.name).length))));
  return <Pressable accessibilityRole="button" accessibilityLabel={account.name + ", " + amount} onPress={onPress}
    style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}>
    <WalletArtwork tint={tint} variant={account.type} />
    <View style={styles.body}>
      <View style={[styles.icon, { backgroundColor: tint }]}>
        <MaterialCommunityIcons name={getValidAccountIcon(account.icon) as keyof typeof MaterialCommunityIcons.glyphMap}
          size={29} color={foregroundOnTint(tint, colors.text.primary)} />
      </View>
      <View>
        {account.purpose?.trim() ? <Text numberOfLines={1} style={styles.purpose}>{account.purpose}</Text> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>{amount}</Text>
      </View>
    </View>
    <View style={styles.edge} importantForAccessibility="no" accessibilityElementsHidden>
      <View style={styles.rotatedName}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.45}
          style={[styles.name, { fontSize: nameSize, color: chartCategoryColor(colors, "wallet_" + account.id, tint) }]}>
          {account.name.toUpperCase()}
        </Text>
      </View>
    </View>
  </Pressable>;
}

export function WalletArtwork({ tint, variant }: { tint: string; variant: Account["type"] }) {
  const angle = { bank: "-24deg", cash: "28deg", upi: "52deg", credit: "-38deg", broker: "14deg", custom: "-12deg" }[variant];
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[artStyles.art, { transform: [{ rotate: angle }] }]}>
    {[0, 1, 2, 3].map(index => <View key={index} style={[artStyles.arc, {
      borderColor: tint, width: 150 + index * 30, height: 68 + index * 24, top: -index * 12, left: -index * 15,
    }]} />)}
  </View>;
}

const artStyles = StyleSheet.create({
  art: { position: "absolute", top: 28, right: -22, width: 150, height: 88, opacity: 0.15 },
  arc: { position: "absolute", borderWidth: 1.5, borderRadius: Shape.full },
});

const usePreviewStyles = createThemedStyles(colors => StyleSheet.create({
  card: { height: 180, backgroundColor: colors.surface.container, borderRadius: Shape.xl, padding: Spacing.xl,
    flexDirection: "row", overflow: "hidden", gap: Spacing.sm },
  body: { flex: 1, minWidth: 0, justifyContent: "space-between" },
  icon: { width: 56, height: 56, borderRadius: Shape.lg, alignItems: "center", justifyContent: "center" },
  amount: { ...Typography.amountLarge, color: colors.text.primary, fontVariant: ["tabular-nums"] },
  purpose: { ...Typography.labelSmall, color: colors.text.secondary },
  edge: { width: 44 },
  rotatedName: { position: "absolute", width: 156, height: 44, left: -56, top: "50%", marginTop: -22,
    justifyContent: "center", transform: [{ rotate: "90deg" }] },
  name: { width: "100%", fontWeight: "900", letterSpacing: 0.6, textAlign: "center" },
  pressed: { opacity: 0.76 },
}));
