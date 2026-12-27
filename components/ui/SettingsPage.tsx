import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function SettingsPage({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return (
        <View style={[styles.page, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
                    onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile")} style={styles.back}>
                    <MaterialCommunityIcons name="arrow-left" size={23} color={Colors.text.primary} />
                </TouchableOpacity>
                <View style={styles.headerText}>
                    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
                    {subtitle ? <Text style={settingsPageStyles.detail}>{subtitle}</Text> : null}
                </View>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}>
                {children}
            </ScrollView>
        </View>
    );
}

export const settingsPageStyles = StyleSheet.create({
    section: { gap: Spacing.sm, paddingTop: Spacing.sm },
    card: { padding: Spacing.lg, gap: Spacing.md, borderRadius: Shape.lg, backgroundColor: Colors.surface.container },
    row: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, alignItems: "center" },
    label: { ...Typography.titleMedium, color: Colors.text.primary },
    detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
    error: { ...Typography.bodyMedium, color: Colors.error },
});

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: Colors.surface.background },
    header: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg },
    back: { width: 48, height: 48, borderRadius: Shape.md, backgroundColor: Colors.surface.container, alignItems: "center", justifyContent: "center" },
    headerText: { flex: 1, gap: 2 },
    title: { ...Typography.pageTitle, color: Colors.text.primary },
    content: { paddingHorizontal: Spacing.lg, gap: Spacing.md },
});
