import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { expressiveColor, groupedCorners, Shape, Spacing, Typography, type ExpressiveTone, type GroupPosition } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

type FinanceRowProps = {
  title: string;
  detail?: string;
  value?: string;
  valueColor?: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor?: string;
  tone?: ExpressiveTone;
  groupPosition?: GroupPosition;
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function FinanceRow({
  title, detail, value, valueColor: suppliedValueColor, icon,
  iconColor: suppliedIconColor, tone, groupPosition, onPress, selected, disabled, style,
}: FinanceRowProps) {
  const Colors = useColors();
  const valueColor = suppliedValueColor ?? Colors.text.primary;
  const accent = expressiveColor(Colors, tone ?? iconTone(icon));
  const iconColor = suppliedIconColor ?? accent.ink;
  const styles = useStyles();
  const group = groupPosition ? [styles.group, groupedCorners(groupPosition)] : undefined;
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: accent.background }]} importantForAccessibility="no">
        <MaterialCommunityIcons name={icon} size={20} color={iconColor} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, selected && { color: Colors.primary.onContainer }]}>{title}</Text>
        {detail ? <Text style={[styles.detail, selected && { color: Colors.primary.onContainer }]}>{detail}</Text> : null}
        {value ? <Text style={[styles.value, { color: valueColor }]}>{value}</Text> : null}
      </View>
      {onPress && <MaterialCommunityIcons
        name={selected ? "check" : "chevron-right"}
        color={selected ? Colors.primary.onContainer : Colors.text.muted}
        size={20}
        importantForAccessibility="no"
      />}
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, detail, value].filter(Boolean).join(", ")}
      aria-selected={selected} accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, group, style, selected && styles.selected, pressed && styles.pressed,
        disabled && styles.disabled]}
    >
      {content}
    </Pressable>
  ) : <View style={[styles.row, group, style]}>{content}</View>;
}

function iconTone(icon: FinanceRowProps["icon"]): ExpressiveTone {
  if (/trash|delete|credit-card|arrow-top-right/.test(icon)) return "red";
  if (/calendar|lightning|bell|clock|star/.test(icon)) return "yellow";
  if (/account-|chart|shape|tag|cog|tune/.test(icon)) return "violet";
  if (/swap|transfer|bank|file|receipt|inbox/.test(icon)) return "blue";
  return "green";
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  row: {
    flexDirection: "row", alignItems: "center", minHeight: 48, gap: Spacing.md,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.md,
    borderRadius: Shape.lg, backgroundColor: Colors.surface.containerHigh, overflow: "hidden",
  },
  group: { backgroundColor: Colors.surface.container },
  body: { flex: 1, minWidth: 0, gap: 2 },
  icon: { backgroundColor: Colors.surface.containerHigh, borderRadius: Shape.xs, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { ...Typography.titleMedium, color: Colors.text.primary },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  value: Typography.financialValue,
  pressed: { opacity: 0.72 },
  selected: { backgroundColor: Colors.primary.container },
  disabled: { opacity: 0.55 },
}));
