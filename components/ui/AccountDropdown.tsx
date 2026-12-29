import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { useDropdownHost } from "@/components/ui/DropdownLayer";
import { chartCategoryColor, Group, groupPositionFor, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import { getValidAccountIcon, type Account } from "@/store/account-store";
import { walletCurrency, type CurrencyCode } from "@/store/currency";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";

export function AccountDropdown({ label, value, wallets, currency, exclude, disabled, allOption, onChange }: {
  label: string; value: string; wallets: Account[]; currency: CurrencyCode; exclude?: string;
  disabled?: boolean; allOption?: string; onChange: (id: string) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const host = useDropdownHost();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const owner = useRef({});
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const identity = owner.current;
    return () => { host?.hide(identity); };
  }, [host]);
  useEffect(() => { if (disabled) host?.hide(owner.current); }, [disabled, host]);

  const options = wallets.filter(wallet => wallet.id !== exclude);
  const active = options.find(wallet => wallet.id === value);
  const choice = active?.name ?? (value ? "Account unavailable" : allOption ?? "Choose account");
  const entries = options.map(wallet => ({
    id: wallet.id, name: wallet.name, icon: getValidAccountIcon(wallet.icon),
    ink: chartCategoryColor(colors, wallet.id, wallet.color), code: walletCurrency(wallet, currency),
  }));
  const rows = allOption ? [{ id: "", name: allOption, icon: "wallet-outline", ink: colors.primary.main, code: undefined }, ...entries] : entries;
  const show = () => {
    if (!host || !anchor.current) return;
    Keyboard.dismiss();
    const menu = <View accessibilityRole="menu" style={styles.menu}>
      {rows.map((row, index) => {
        const selected = row.id === value;
        return <Pressable key={row.id} accessibilityRole="menuitem" accessibilityState={{ selected }}
          accessibilityLabel={[row.name, row.code].filter(Boolean).join(", ")}
          onPress={() => { host.hide(owner.current); onChange(row.id); }}
          style={({ pressed }) => [styles.option, groupedCorners(groupPositionFor(index, rows.length), Shape.lg),
            selected && styles.selected, pressed && styles.pressed]}>
          <MaterialCommunityIcons name={row.icon as keyof typeof MaterialCommunityIcons.glyphMap} size={20}
            color={selected ? colors.primary.onContainer : row.ink} />
          <Text style={[styles.optionText, selected && styles.selectedText]}>{row.name}</Text>
          {!!row.code && <Text style={[styles.label, selected && styles.selectedText]}>{row.code}</Text>}
          {selected && <MaterialCommunityIcons name="check" size={18} color={colors.primary.onContainer} />}
        </Pressable>;
      })}
      {!rows.length && <Text style={styles.empty}>No eligible accounts.</Text>}
    </View>;
    host.show(owner.current, anchor.current, menu, () => setOpen(false), () => setOpen(true));
  };

  return <View ref={anchor} collapsable={false}>
    <Pressable accessibilityRole="combobox" accessibilityState={{ expanded: open, disabled }}
      accessibilityLabel={[label, choice, active && walletCurrency(active, currency)].filter(Boolean).join(", ")}
      disabled={disabled} onPress={show}
      onKeyDown={event => {
        if (open && event.nativeEvent.key === "Escape") {
          event.preventDefault();
          host?.hide(owner.current);
        }
      }}
      style={({ pressed }) => [styles.field, open && styles.expanded, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={styles.body}>
        <Text style={[styles.label, open && styles.activeLabel]}>{label}</Text>
        <Text style={styles.value}>{choice}</Text>
      </View>
      {active && <Text style={styles.label}>{walletCurrency(active, currency)}</Text>}
      <MaterialCommunityIcons name={open ? "chevron-up" : "chevron-down"} size={22}
        color={open ? colors.primary.main : colors.text.secondary} />
    </Pressable>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: Spacing.md, minHeight: 60,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Shape.md,
    backgroundColor: colors.surface.containerHigh, borderWidth: 2, borderColor: "transparent" },
  expanded: { borderColor: colors.primary.main },
  body: { flex: 1, minWidth: 0, gap: 2 },
  label: { ...Typography.labelMedium, color: colors.text.secondary },
  activeLabel: { color: colors.primary.main },
  value: { ...Typography.bodyLarge, color: colors.text.primary },
  menu: { borderRadius: Shape.lg, backgroundColor: colors.surface.containerHighest, padding: Spacing.xs, gap: Group.gap },
  option: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 48, paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm, backgroundColor: colors.surface.containerHigh },
  optionText: { ...Typography.bodyLarge, color: colors.text.primary, flex: 1, minWidth: 0 },
  selected: { backgroundColor: colors.primary.container },
  selectedText: { color: colors.primary.onContainer },
  empty: { ...Typography.bodyMedium, color: colors.text.secondary, padding: Spacing.md },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.55 },
}));
