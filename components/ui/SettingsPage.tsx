import { DropdownLayer } from "@/components/ui/DropdownLayer";
import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export function BrowseBackButton({ fallback, onBack }: { fallback: Href; onBack?: () => void }) {
    const colors = useColors();
    const styles = useStyles();
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
        onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace(fallback))} style={styles.back}>
        <MaterialCommunityIcons name="arrow-left" size={23} color={colors.text.primary} />
    </TouchableOpacity>;
}

export function SubpageHeader({ title, subtitle, leading, trailing, wrapTitle = false }: {
    title: string;
    subtitle?: string;
    leading: ReactNode;
    trailing?: ReactNode;
    wrapTitle?: boolean;
}) {
    const styles = useStyles();
    const [actionWidth, setActionWidth] = useState(0);
    const inset = Spacing.lg + Spacing.md + Math.max(48, trailing ? actionWidth : 0);
    return <View style={[styles.subpageBar, { paddingHorizontal: inset }]}>
        <View style={styles.leading}>{leading}</View>
        <View style={styles.centerTitle}>
            <Text accessibilityRole="header" accessibilityLabel={title} numberOfLines={wrapTitle ? 2 : 1}
                adjustsFontSizeToFit minimumFontScale={0.86} style={styles.subpageTitle}>{title}</Text>
            {!!subtitle && <Text numberOfLines={1} style={styles.subpageSubtitle}>{subtitle}</Text>}
        </View>
        {!!trailing && <View pointerEvents="box-none" style={styles.trailing}>
            <View style={styles.headerActions} onLayout={event => setActionWidth(event.nativeEvent.layout.width)}>{trailing}</View>
        </View>}
    </View>;
}

export function SettingsPage({
    title, subtitle, children, headerAction, backFallback, onBack, tabScreen = false, docked = tabScreen, wrapTitle,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    headerAction?: ReactNode;
    backFallback?: Href;
    onBack?: () => void;
    tabScreen?: boolean;
    docked?: boolean;
    wrapTitle?: boolean;
}) {
    const styles = useStyles();
    const contentStyles = useSettingsPageStyles();
    const chrome = useScrollChrome(docked);

    return (
        <View style={styles.page} aria-hidden={docked && !chrome.focused}>
          <DropdownLayer>
            <ChromeContent chrome={chrome}>
              <ScrollView keyboardShouldPersistTaps="handled" onScroll={chrome.onScroll} scrollEventThrottle={32}
                  contentContainerStyle={[styles.content, { paddingTop: chrome.topPadding, paddingBottom: chrome.bottomPadding }]}>
                  {children}
              </ScrollView>
            </ChromeContent>
            <ScrollHeader chrome={chrome}>
                {tabScreen ? <View style={styles.header}>
                    <View style={styles.headerText}>
                        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
                        {subtitle ? <Text style={contentStyles.detail}>{subtitle}</Text> : null}
                    </View>
                    {headerAction && <View style={styles.headerActions}>{headerAction}</View>}
                </View> : <SubpageHeader title={title} subtitle={subtitle} wrapTitle={wrapTitle}
                    leading={<BrowseBackButton fallback={backFallback ?? "/(tabs)/profile"} onBack={onBack} />}
                    trailing={headerAction} />}
            </ScrollHeader>
          </DropdownLayer>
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
    subpageBar: { minHeight: 72, paddingVertical: Spacing.sm, justifyContent: "center" },
    centerTitle: { alignItems: "stretch", justifyContent: "center", gap: 2 },
    subpageTitle: { ...Typography.titleLarge, fontWeight: "700", textAlign: "center", color: Colors.text.primary },
    subpageSubtitle: { ...Typography.bodySmall, textAlign: "center", color: Colors.text.secondary },
    leading: { position: "absolute", left: Spacing.lg, top: 0, bottom: 0, justifyContent: "center" },
    trailing: { position: "absolute", right: Spacing.lg, top: 0, bottom: 0, justifyContent: "center" },
    headerText: { flex: 1, gap: 2 },
    title: { ...Typography.pageTitle, color: Colors.text.primary },
    content: { paddingHorizontal: Spacing.lg, gap: Spacing.md },
}));
