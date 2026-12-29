import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { BrowseAddFooter } from "@/components/navigation/AddTransactionButton";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export function BrowseBackButton({ fallback, onBack }: { fallback: Href; onBack?: () => void }) {
    const colors = useColors();
    const styles = useStyles();
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
        onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace(fallback))} style={styles.back}>
        <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text.primary} />
    </TouchableOpacity>;
}

export function SettingsPage({
    title, subtitle, children, headerAction, backFallback, onBack, tabScreen = false, docked = tabScreen, browseAdd = false, compactTitle = false,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    headerAction?: ReactNode;
    backFallback?: Href;
    onBack?: () => void;
    tabScreen?: boolean;
    docked?: boolean;
    browseAdd?: boolean;
    compactTitle?: boolean;
}) {
    const styles = useStyles();
    const contentStyles = useSettingsPageStyles();
    const chrome = useScrollChrome(docked);

    return (
        <View style={styles.page} aria-hidden={docked && !chrome.focused}>
            <ChromeContent chrome={chrome}>
              <ScrollView keyboardShouldPersistTaps="handled" onScroll={chrome.onScroll} scrollEventThrottle={32}
                  contentContainerStyle={[styles.content, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}>
                  {children}
              </ScrollView>
            </ChromeContent>
            <ScrollHeader chrome={chrome}>
                <View style={styles.header}>
                    {!tabScreen && <BrowseBackButton fallback={backFallback ?? "/(tabs)/profile"} onBack={onBack} />}
                    <View style={styles.headerText}>
                        <Text accessibilityRole="header" style={[styles.title, compactTitle && styles.compactTitle]}>{title}</Text>
                        {subtitle ? <Text style={contentStyles.detail}>{subtitle}</Text> : null}
                    </View>
                    {headerAction && <View style={styles.headerActions}>{headerAction}</View>}
                </View>
            </ScrollHeader>
            {!docked && browseAdd && <BrowseAddFooter />}
        </View>
    );
}

export const useSettingsPageStyles = createThemedStyles(Colors => StyleSheet.create({
    section: { gap: Spacing.sm, paddingTop: Spacing.sm },
    card: { padding: Spacing.lg, gap: Spacing.md, borderRadius: Shape.lg, backgroundColor: Colors.surface.container },
    row: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, alignItems: "center" },
    label: { ...Typography.titleMedium, color: Colors.text.primary },
    detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
    error: { ...Typography.bodyMedium, color: Colors.error },
}));

const useStyles = createThemedStyles(Colors => StyleSheet.create({
    page: { flex: 1, backgroundColor: Colors.surface.background },
    header: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg },
    back: { width: 48, height: 48, borderRadius: Shape.md, backgroundColor: Colors.surface.container, alignItems: "center", justifyContent: "center" },
    headerActions: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
    compactTitle: { ...Typography.titleLarge, textAlign: "center" },
    headerText: { flex: 1, gap: 2 },
    title: { ...Typography.pageTitle, color: Colors.text.primary },
    content: { paddingHorizontal: Spacing.lg, gap: Spacing.md },
}));
