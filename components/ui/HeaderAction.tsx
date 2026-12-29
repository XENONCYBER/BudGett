import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Shape } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet } from "react-native";

export function HeaderAction({ label, icon, onPress, disabled, filled = false }: {
  label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; onPress: () => void; disabled?: boolean; filled?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, filled && styles.filled, (pressed || disabled) && styles.pressed]}>
    <MaterialCommunityIcons name={icon} size={22} color={filled ? colors.primary.onMain : colors.primary.onContainer} />
  </Pressable>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: Shape.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary.container },
  filled: { backgroundColor: colors.primary.main, borderRadius: Shape.full },
  pressed: { opacity: 0.7 },
}));
