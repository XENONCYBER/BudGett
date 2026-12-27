import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

type FinanceRowProps = {
  title: string;
  detail?: string;
  value?: string;
  valueColor?: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor?: string;
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
};

export function FinanceRow({
  title, detail, value, valueColor = Colors.text.primary, icon,
  iconColor = Colors.primary.main, onPress, selected, disabled,
}: FinanceRowProps) {
  const content = (
    <>
      <View style={styles.icon} importantForAccessibility="no">
        <MaterialCommunityIcons name={icon} size={20} color={iconColor} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        {value ? <Text style={[styles.value, { color: valueColor }]}>{value}</Text> : null}
      </View>
      {onPress && <MaterialCommunityIcons
        name={selected ? "check" : "chevron-right"}
        color={selected ? Colors.primary.main : Colors.text.muted}
        size={20}
        importantForAccessibility="no"
      />}
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row", alignItems: "center", minHeight: 48, gap: Spacing.md,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.outline,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  icon: { backgroundColor: Colors.surface.containerHigh, borderRadius: Shape.xs, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { ...Typography.titleMedium, color: Colors.text.primary },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  value: Typography.financialValue,
  pressed: { backgroundColor: Colors.surface.containerHigh },
  selected: { borderBottomColor: Colors.primary.main },
});
