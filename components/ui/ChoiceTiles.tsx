import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { ConnectedGrid } from "@/components/ui/ConnectedGrid";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { CURRENCIES, type CurrencyCode } from "@/store/currency";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

export function ChoiceTiles<T extends string>({ items, value, onChange, columns }: {
  items: readonly { value: T; label: string; detail?: string; art?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  columns?: number;
}) {
  const colors = useColors();
  const styles = useStyles();
  return <ConnectedGrid items={items} columns={columns} renderTile={(item, corners) => {
    const selected = item.value === value;
    const ink = selected ? colors.primary.onContainer : colors.text.primary;
    return <Pressable key={item.value} accessibilityRole="button" accessibilityLabel={item.label}
      aria-selected={selected} onPress={() => onChange(item.value)}
      style={({ pressed }) => [styles.tile, corners, selected && styles.selected, pressed && styles.pressed]}>
      {item.art}
      <Text style={[styles.label, { color: ink }]}>{item.label}</Text>
      {!!item.detail && <Text style={[styles.detail, { color: selected ? ink : colors.text.secondary }]}>{item.detail}</Text>}
      {selected && <MaterialCommunityIcons name="check-circle" color={ink} size={16} style={styles.check} />}
    </Pressable>;
  }} />;
}

export function CurrencyChoices({ value, options = Object.keys(CURRENCIES) as CurrencyCode[], onChange }: {
  value: CurrencyCode; options?: readonly CurrencyCode[]; onChange: (value: CurrencyCode) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return <ChoiceTiles columns={2} value={value} onChange={onChange}
    items={options.map(code => ({
      value: code,
      label: code,
      detail: CURRENCIES[code].name,
      art: <Text style={[styles.symbol, { color: code === value ? colors.primary.onContainer : colors.primary.main }]}>
        {CURRENCIES[code].symbol}
      </Text>,
    }))} />;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  tile: { flex: 1, minWidth: 0, minHeight: 76, padding: Spacing.md, paddingBottom: Spacing.md,
    alignItems: "center", justifyContent: "center", gap: Spacing.xs,
    backgroundColor: colors.surface.containerHigh, borderRadius: Shape.xs, overflow: "hidden" },
  selected: { backgroundColor: colors.primary.container },
  pressed: { opacity: 0.72 },
  label: { ...Typography.labelLarge, fontWeight: "700", textAlign: "center" },
  detail: { ...Typography.bodySmall, textAlign: "center" },
  symbol: Typography.headlineMedium,
  check: { position: "absolute", top: Spacing.xs, right: Spacing.xs },
}));
