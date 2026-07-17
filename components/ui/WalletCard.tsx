import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { getValidAccountIcon } from "@/store/account-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface WalletCardProps {
  account: {
    id: string;
    name: string;
    icon: string;
    color: string;
    balance: number;
  };
  onPress?: () => void;
  onLongPress?: () => void;
  formatCurrency: (n: number) => string;
  /** Card width — defaults to 300 */
  width?: number;
  /** Card height — defaults to 180 */
  height?: number;
  /** Optional footer hint text */
  hint?: string;
}

/**
 * M3E wallet card with rotated title.
 *
 * Layout:
 *  ┌──────────────────┬──────┐
 *  │  [icon]          │      │
 *  │                  │  C   │  ← rotated 90° clockwise
 *  │                  │  A   │
 *  │  ₹12,345.00      │  S   │
 *  │                  │  H   │
 *  └──────────────────┴──────┘
 */
export function WalletCard({
  account,
  onPress,
  onLongPress,
  formatCurrency,
  width = 300,
  height = 180,
  hint,
}: WalletCardProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.card, { width, height }]}
    >
      {/* Left column: icon + balance */}
      <View style={styles.left}>
        <View
          style={[styles.icon, { backgroundColor: account.color }]}
        >
          <MaterialCommunityIcons
            name={getValidAccountIcon(account.icon) as any}
            size={30}
            color={Colors.surface.background}
          />
        </View>

        <Text
          style={styles.balance}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatCurrency(account.balance)}
        </Text>
      </View>

      {/* Right column: rotated name */}
      <View style={styles.nameContainer}>
        <Text
          style={[styles.name, { color: account.color }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {account.name.toUpperCase()}
        </Text>
      </View>

      {/* Optional footer hint */}
      {hint && (
        <View style={styles.hintContainer}>
          <Text style={styles.hint}>{hint}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Shape.xl,
    padding: Spacing.xl,
    flexDirection: "row",
    overflow: "hidden",
    backgroundColor: Colors.surface.container,
  },
  left: {
    flex: 1,
    justifyContent: "space-between",
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: Shape.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  balance: {
    ...Typography.amountLarge,
    color: Colors.text.primary,
  },
  nameContainer: {
    width: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  name: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: 6,
    transform: [{ rotate: "90deg" }],
    textAlign: "center",
  },
  hintContainer: {
    position: "absolute",
    bottom: Spacing.sm,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  hint: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
});
