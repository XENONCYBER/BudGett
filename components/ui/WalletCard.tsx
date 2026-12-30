import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { foregroundOnTint, mixColors, Shape, Spacing, Typography } from "@/constants/theme";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { getValidAccountIcon, type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import MaterialCommunityIcons from "@/components/ui/MaterialCommunityIcons";

import { useId } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, LinearGradient, Path, Stop } from "react-native-svg";

const accountTypes: Record<Account["type"], string> = {
  cash: "Cash",
  bank: "Bank account",
  upi: "UPI wallet",
  credit: "Credit card",
  broker: "Broker account",
  custom: "Wallet",
};

const walletSurfaces: Record<Account["type"], string> = {
  bank: "#FFDA6C", upi: "#087555", cash: "#FFB88C", credit: "#CDBBF5", broker: "#BBD0FC", custom: "#B7DFCC",
};

const walletShape = "M0 46Q0 13 33 13C112 13 168 22 220 11C261 3 280 -4 298 6Q315 14 315 39V145Q315 177 282 177H34Q0 177 0 145Z";
const claspShape = "M320 69L277 70C247 70 246 115 277 115H315Q320 115 320 110Z";

function WalletFace({ fill, ink, tint }: { fill: string; ink: string; tint: string }) {
  const id = "wallet" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const clip = id + "clip";
  return <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 320 180" preserveAspectRatio="none">
      <Defs>
        <ClipPath id={clip}><Path d={walletShape} /></ClipPath>
        <LinearGradient id={id} x1="0%" x2="100%" y1="0%" y2="85%">
          <Stop offset="0" stopColor={mixColors(fill, "#FFFFFF", 0.23)} />
          <Stop offset="1" stopColor={mixColors(fill, ink, 0.06)} />
        </LinearGradient>
      </Defs>
      <Path d={walletShape} fill={fill} />
      <Path clipPath={`url(#${clip})`} d="M-5 135C73 30 144 164 244 -6M146 4C228 69 266 80 311 -12M166 194C246 126 259 103 327 190M224 190Q260 107 325 79"
        stroke={ink} strokeOpacity={0.15} strokeWidth={1} fill="none" />
      <Path d="M312 70L320 69Q320 64 315 63Z" fill={ink} opacity={0.32} />
      <Path d={claspShape} transform="translate(-3 6)" fill="#000000" opacity={0.08} />
      <Path d={claspShape} transform="translate(-1 3)" fill="#000000" opacity={0.08} />
      <Path d={claspShape} fill={`url(#${id})`} stroke="#FFFFFF" strokeOpacity={0.45} />
      <Circle cx={277} cy={92} r={7} fill={mixColors(ink, tint, 0.27)} />
    </Svg>
  </View>;
}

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
  const balance = Math.abs(account.balance) < 0.005 ? 0 : account.balance;
  const amount = Number.isFinite(balance) ? formatMoney(balance, walletCurrency(account, currency)) : "—";
  const base = walletSurfaces[account.type] ?? walletSurfaces.custom;
  const accent = account.type === "credit" ? colors.primary.main : colors.secondary.main;
  const fill = mixColors(base, accent, account.type === "credit" ? 0.55 : 0.16);
  const ink = foregroundOnTint(fill, colors.text.primary);
  return <Pressable accessibilityRole="button" accessibilityLabel={account.name + ", " + amount} onPress={onPress}
    style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}>
    <WalletFace fill={fill} ink={ink} tint={tint} />
    <View style={styles.top}>
      <MaterialCommunityIcons name={getValidAccountIcon(account.icon) as keyof typeof MaterialCommunityIcons.glyphMap}
        size={25} color={ink} />
      <Text numberOfLines={2} style={[styles.name, { color: ink }]}>{account.name}</Text>
    </View>
    <View>
      {account.purpose?.trim() ? <Text numberOfLines={1} style={[styles.purpose, { color: ink }]}>{account.purpose}</Text> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, { color: ink }]}>{amount}</Text>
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

const usePreviewStyles = createThemedStyles(() => StyleSheet.create({
  card: { minHeight: 180, paddingTop: 34, paddingBottom: 22, paddingHorizontal: 20, gap: Spacing.lg, justifyContent: "space-between" },
  top: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingEnd: 38 },
  amount: { ...Typography.amountLarge, fontSize: 38, lineHeight: 46, fontVariant: ["tabular-nums"] },
  purpose: { ...Typography.labelSmall, marginEnd: 44 },
  name: { ...Typography.titleLarge, flexShrink: 1, fontWeight: "700" },
  pressed: { opacity: 0.76 },
}));
