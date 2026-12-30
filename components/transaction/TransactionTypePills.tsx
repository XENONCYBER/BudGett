import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { expressiveColor, Group, groupedCornersH, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

type TransactionType = "expense" | "income";

export function TransactionTypePills({ value, onChange, disabled, attachedBelow }: {
  value: TransactionType; onChange: (value: TransactionType) => void; disabled?: boolean; attachedBelow?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return <View accessibilityRole="tablist" style={styles.group}>
    {(["expense", "income"] as const).map(type => {
      const expense = type === "expense";
      const selected = value === type;
      const tint = expressiveColor(colors, expense ? "red" : "green");
      const corners = attachedBelow ? (expense ? styles.topLeft : styles.topRight)
        : groupedCornersH(expense ? "first" : "last", Shape.xxl);
      const label = expense ? "Expense" : "Income";
      return <Pressable key={type} accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected}
        disabled={disabled} onPress={() => onChange(type)}
        style={({ pressed }) => [styles.pill, corners, (selected || pressed) && { backgroundColor: tint.background }]}>
        <MaterialCommunityIcons name={expense ? "arrow-top-right" : "arrow-bottom-left"} size={19} color={tint.ink} />
        <Text style={[styles.label, selected && { color: tint.ink, fontWeight: "700" }]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  group: { flexDirection: "row", gap: Group.gap },
  pill: { flex: 1, minHeight: 52, padding: Spacing.sm, borderRadius: Shape.xs,
    backgroundColor: colors.surface.containerHighest, flexDirection: "row", flexWrap: "wrap", alignContent: "center",
    alignItems: "center", justifyContent: "center", overflow: "hidden", gap: Spacing.xs },
  topLeft: { borderTopLeftRadius: Shape.xxl },
  topRight: { borderTopRightRadius: Shape.xxl },
  label: { ...Typography.labelLarge, color: colors.text.secondary, flexShrink: 1, textAlign: "center" },
}));
