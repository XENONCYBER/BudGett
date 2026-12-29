import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { groupPositionFor, groupedCornersH, Group, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

export type Segment<T extends string> = {
  value: T;
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  tones?: { background: string; ink: string };
};

export function ConnectedSegments<T extends string>({ items, value, onChange, fill, disabled }: {
  items: readonly Segment<T>[]; value: T; onChange: (value: T) => void; fill?: boolean; disabled?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return <View accessibilityRole="tablist" style={styles.group}>
    {items.map((item, index) => {
      const active = item.value === value;
      const ink = active ? item.tones?.ink ?? colors.primary.onMain : colors.text.secondary;
      return <Pressable key={item.value} accessibilityRole="tab" accessibilityLabel={item.label} aria-selected={active} accessibilityState={{ disabled }}
        disabled={disabled} onPress={() => onChange(item.value)}
        style={({ pressed }) => [styles.segment, fill && styles.fill,
          groupedCornersH(groupPositionFor(index, items.length), Shape.full, Shape.xs),
          active && { backgroundColor: item.tones?.background ?? colors.primary.main }, pressed && styles.pressed]}>
        <View style={styles.content}>
          {item.icon && <MaterialCommunityIcons name={item.icon} size={18} color={ink} />}
          <Text style={[styles.label, { color: ink }, active && styles.active]}>{item.label}</Text>
        </View>
      </Pressable>;
    })}
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  group: { flexDirection: "row", gap: Group.gap, alignItems: "stretch" },
  segment: { minHeight: 48, justifyContent: "center", alignItems: "center",
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, backgroundColor: colors.surface.containerHigh, overflow: "hidden" },
  fill: { flex: 1, minWidth: 0, paddingHorizontal: Spacing.xs },
  content: { maxWidth: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: Spacing.xs },
  label: { ...Typography.labelLarge, textAlign: "center", flexShrink: 1 },
  active: { fontWeight: "700" },
  pressed: { opacity: 0.77 },
}));
