import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function OptionSheet({ visible, title, children, onClose }: {
  visible: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  if (!visible) return null;

  return <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(Spacing.lg, bottom) }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
            <MaterialCommunityIcons name="close" size={22} color={Colors.text.primary} />
          </Pressable>
        </View>
        <ScrollView style={styles.options} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#000A" },
  sheet: { maxHeight: "85%", borderTopLeftRadius: Shape.xl, borderTopRightRadius: Shape.xl,
    backgroundColor: Colors.surface.container, paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  title: { ...Typography.headlineMedium, flex: 1, color: Colors.text.primary },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  options: { flexGrow: 0 },
});
