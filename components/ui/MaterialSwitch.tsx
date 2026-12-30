import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { GroupPosition, Shape, Spacing, Typography, groupedCorners } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export function MaterialSwitch({ label, value, onValueChange, disabled = false, groupPosition }: {
  label: string; value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean; groupPosition?: GroupPosition;
}) {
  const colors = useColors();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={value} aria-disabled={disabled}
    disabled={disabled} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onPress={() => onValueChange(!value)} style={({ pressed }) => [styles.row,
      groupPosition && groupedCorners(groupPosition), focused && styles.focused,
      pressed && styles.pressed, disabled && styles.disabled]}>
    <Text style={styles.label}>{label}</Text>
    <View pointerEvents="none" style={[styles.track, value && styles.trackOn]}>
      <View style={[styles.thumb, value && styles.thumbOn]}>
        {value && <MaterialCommunityIcons name="check" size={16} color={colors.primary.main} />}
      </View>
    </View>
  </Pressable>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  row: { minHeight: 56, borderRadius: Shape.lg, backgroundColor: colors.surface.containerHigh,
    flexDirection: "row", gap: Spacing.md, alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    borderWidth: 2, borderColor: "transparent" },
  focused: { borderColor: colors.primary.main },
  label: { ...Typography.titleSmall, color: colors.text.primary, flex: 1 },
  track: { width: 52, height: 32, borderRadius: Shape.full, borderWidth: 2,
    borderColor: colors.outlineInteractive, backgroundColor: colors.surface.containerHighest, paddingHorizontal: 6, justifyContent: "center" },
  trackOn: { backgroundColor: colors.primary.main, borderColor: colors.primary.main, alignItems: "flex-end", paddingHorizontal: 2 },
  thumb: { width: 16, height: 16, borderRadius: Shape.full, backgroundColor: colors.text.secondary, alignItems: "center", justifyContent: "center" },
  thumbOn: { width: 24, height: 24, backgroundColor: colors.primary.onMain },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.48 },
}));
