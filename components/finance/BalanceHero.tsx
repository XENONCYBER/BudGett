import { useColors, createThemedStyles } from "@/components/ui/BudgettTheme";
import { Shape, Spacing, Typography } from "@/constants/theme";
import type { CurrencyCode } from "@/store/currency";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

type BalanceLine = { code: CurrencyCode; amount: string; detail?: string };

export function BalanceHero({ title, balances, status, action, children, wallet = false }: {
    title: string;
    balances: readonly BalanceLine[];
    status?: string;
    action?: ReactNode;
    children?: ReactNode;
    wallet?: boolean;
}) {
    const colors = useColors();
    const styles = useStyles();
    const foreground = wallet ? colors.hero.text : colors.text.primary;
    const supporting = wallet ? colors.hero.text : colors.text.secondary;
    return <View style={[styles.hero, wallet && styles.wallet]}>
        {wallet && <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.art}>
            <View style={[styles.layer, styles.backLayer]} />
            <View style={[styles.layer, styles.frontLayer]} />
        </View>}
        <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.label, { color: foreground }]}>{title}</Text>
            {action}
        </View>
        {balances.map((line, index) => <View key={line.code} style={styles.balanceGroup}>
            <View style={styles.balanceLine}>
                <Text style={[index ? styles.secondaryAmount : styles.amount, { color: foreground }]}>{line.amount}</Text>
                <Text style={[styles.code, { color: supporting }]}>{line.code}</Text>
            </View>
            {!!line.detail && <Text style={[styles.status, { color: supporting }]}>{line.detail}</Text>}
        </View>)}
        {!!status && <Text accessibilityLiveRegion="polite" style={[styles.status, { color: supporting }]}>{status}</Text>}
        {children}
    </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
    hero: { backgroundColor: colors.surface.containerHigh, borderRadius: Shape.xxl, gap: Spacing.sm, padding: 20 },
    wallet: { backgroundColor: colors.hero.background, overflow: "hidden", minHeight: 160 },
    header: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm },
    label: { ...Typography.titleMedium, flexShrink: 1 },
    balanceGroup: { gap: 2 },
    balanceLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: Spacing.sm },
    amount: { ...Typography.financialTotal, letterSpacing: -1, flexShrink: 1 },
    secondaryAmount: { ...Typography.headlineMedium, fontVariant: ["tabular-nums"], flexShrink: 1 },
    code: Typography.labelLarge,
    status: Typography.bodyMedium,
    art: { position: "absolute", right: -27, bottom: -42, width: 136, height: 112, opacity: 0.09 },
    layer: { position: "absolute", width: 114, height: 70, borderRadius: Shape.md, borderWidth: 2, borderColor: colors.hero.text },
    backLayer: { right: 12, top: 0, transform: [{ rotate: "-23deg" }] },
    frontLayer: { right: 0, top: 16, transform: [{ rotate: "-12deg" }], backgroundColor: colors.hero.background },
}));
