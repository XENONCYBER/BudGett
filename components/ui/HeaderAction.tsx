import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text } from "react-native";

export function HeaderAction({ label, accessibilityLabel = label, icon, onPress, disabled, filled = false }: {
  label: string; accessibilityLabel?: string; icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void; disabled?: boolean; filled?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const ink = filled ? colors.primary.onMain : colors.primary.onContainer;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, filled && styles.filled, icon === "plus" && styles.labeled, (pressed || disabled) && styles.pressed]}>
    <MaterialCommunityIcons name={icon} size={icon === "plus" ? 24 : 22} color={ink} />
    {icon === "plus" && <Text style={[styles.label, { color: ink }]}>{label}</Text>}
  </Pressable>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: Shape.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary.container },
  filled: { backgroundColor: colors.primary.main, borderRadius: Shape.full },
  labeled: { width: "auto", height: undefined, minHeight: 48, maxWidth: 148, paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs, flexDirection: "row", gap: Spacing.xs },
  label: { ...Typography.labelLarge, flexShrink: 1 },
  pressed: { opacity: 0.7 },
}));
