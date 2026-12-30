import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { CardStatements } from "@/components/finance/CardStatements";
import { LinkedMethods } from "@/components/finance/LinkedMethods";
import { Portfolio } from "@/components/finance/Portfolio";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { expressiveColor, Group, groupedCornersH, Shape, Spacing, Typography, type ExpressiveTone } from "@/constants/theme";
import { estimatedNetWorth, summarizeBalances, unpaidStatements } from "@/store/account-overview";
import { useAccountStore, type Account } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { remainingStatement, useFinanceRecords, type CardStatement, type PaymentMethod } from "@/store/finance-accounts";
import type { InvestmentPosition } from "@/store/investments";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

const panels = { overview: "Overview", cards: "Credit cards", methods: "Payment methods", portfolio: "Investments" } as const;
type Panel = keyof typeof panels;
const panelTabs = [
    { value: "overview", label: "Overview" },
    { value: "cards", label: "Cards" },
    { value: "methods", label: "Methods" },
    { value: "portfolio", label: "Invest" },
] as const;

export default function AccountsOverviewScreen() {
    const styles = useSettingsPageStyles();
    const params = useLocalSearchParams<{ panel?: Panel; wallet?: string; statement?: string }>();
    const uid = useAuthStore(state => state.user?.uid);
    const accounts = useAccountStore(state => state.accounts);
    const snapshot = useAccountStore(state => state.accountSnapshot);
    const currency = useSettingsStore(state => state.currency);
    const panel = params.panel && Object.hasOwn(panels, params.panel) ? params.panel : "overview";
    const setPanel = (next: Panel) => router.setParams({ panel: next });

    const holdings = useFinanceRecords<InvestmentPosition>(panel === "overview" || panel === "portfolio" ? uid : undefined, "investmentPositions");
    const statements = useFinanceRecords<CardStatement>(panel === "overview" || panel === "cards" ? uid : undefined, "cardStatements");
    const methods = useFinanceRecords<PaymentMethod>(panel === "methods" ? uid : undefined, "paymentMethods");

    const renderPage = (content?: ReactNode, headerAction?: ReactNode, error?: string) => <SettingsPage
        title={panel === "overview" ? "Net worth" : panels[panel]} backFallback="/(tabs)/accounts" headerAction={headerAction} wrapTitle={!!headerAction}>
        <ConnectedSegments items={panelTabs} value={panel} onChange={setPanel} fill />
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {content}
    </SettingsPage>;

    if (!uid) return renderPage();
    const availableAccounts = snapshot?.uid === uid ? accounts : [];
    switch (panel) {
    case "cards":
        return renderPage(<CardStatements key={uid + (params.wallet ?? "")} uid={uid} accounts={availableAccounts}
            statements={statements?.error ? undefined : statements?.items} currency={currency} initialWallet={params.wallet}
            initialStatement={params.statement} cached={statements?.fromCache} />,
        <HeaderAction label="Add card" accessibilityLabel="Add credit card" icon="plus" filled onPress={() => router.push({
            pathname: "/settings/accounts/[id]", params: { id: "new", kind: "credit" },
        })} />, statements?.error);
    case "methods":
        return <LinkedMethods key={uid + (params.wallet ?? "")} uid={uid} wallets={availableAccounts}
            methods={methods?.error ? undefined : methods?.items} currency={currency} initialWallet={params.wallet}
            renderPage={(content, action) => renderPage(content, action, methods?.error)} />;
    case "portfolio":
        return <Portfolio key={uid} uid={uid} accounts={availableAccounts} positions={holdings?.error ? undefined : holdings?.items}
            fallback={currency} initialWallet={params.wallet} cached={holdings?.fromCache}
            renderPage={(content, action) => renderPage(content, action, holdings?.error)} />;
    default:
        return renderPage(<Overview accounts={availableAccounts} currency={currency}
            loading={!snapshot || snapshot.uid !== uid || (snapshot.fromCache && !accounts.length) || !holdings}
            partial={!!snapshot?.fromCache || !!holdings?.fromCache || !!holdings?.error}
            holdings={holdings?.error ? undefined : holdings?.items}
            statements={statements?.error ? undefined : statements?.items}
            statementsComplete={!!statements && !statements.fromCache && !statements.error} statementsError={!!statements?.error}
            onCards={() => setPanel("cards")} />);
    }
}

function Overview({ accounts, currency, loading, partial, holdings, statements, statementsComplete, statementsError, onCards }: {
    accounts: Account[];
    currency: CurrencyCode;
    loading: boolean;
    partial: boolean;
    holdings?: InvestmentPosition[];
    statements?: CardStatement[];
    statementsComplete: boolean;
    statementsError: boolean;
    onCards: () => void;
}) {
    const colors = useColors();
    const styles = useSettingsPageStyles();
    const design = useWorthStyles();
    const accent = { background: colors.primary.container, ink: colors.primary.onContainer };
    const totals = summarizeBalances(accounts, holdings ?? [], currency);
    const due = unpaidStatements(statements ?? []);
    const today = dayKey(new Date());

    return <>
        <Text style={styles.detail}>Estimated net worth uses recorded balances and your latest entered prices. Each currency has its own total.</Text>
        {loading ? <Text style={styles.detail}>Waiting to sync account and holding balances…</Text> :
            partial || [...totals.values()].some(row => row.incomplete) ? <Text style={styles.detail}>Some balances may be cached or incomplete.</Text> :
            !totals.size ? <Text style={styles.detail}>Add an account to see its balance here.</Text> : null}
        {[...totals].map(([code, row]) => (
            <View key={code} style={design.group}>
                <View style={[design.hero, { backgroundColor: accent.background }]}>
                    <View style={design.heroHead}>
                        <MaterialCommunityIcons name="chart-donut" size={26} color={accent.ink} />
                        <Text accessibilityRole="header" style={[design.heroTitle, { color: accent.ink }]}>Estimated net worth</Text>
                        <Text style={[design.code, { color: accent.ink }]}>{code}</Text>
                    </View>
                    <Text style={[Typography.financialTotal, { color: accent.ink }]}>
                        {loading || !holdings ? "—" : formatMoney(estimatedNetWorth(row), code)}
                    </Text>
                </View>
                <View style={design.tiles}>
                    <WorthMetric label="Cash in wallets" value={formatMoney(row.cash, code)} tone="green" icon="wallet-outline" />
                    <WorthMetric label="Credit card debt" value={formatMoney(row.debt, code)} tone="red" icon="credit-card-outline" right />
                </View>
                <View style={design.tiles}>
                    <WorthMetric label="Broker cash" value={formatMoney(row.broker, code)} tone="blue" icon="cash-multiple" />
                    <WorthMetric label="Holdings" value={holdings ? formatMoney(row.holdings, code) : "—"} tone="yellow" icon="chart-line" right />
                </View>
                {row.cardCredit > 0 && <FinanceRow title="Card credit" value={formatMoney(row.cardCredit, code)} icon="credit-card-check-outline" />}
            </View>
        ))}
        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Card payments due</Text>
            <Text style={styles.detail}>Amounts due are part of the card debt above.</Text>
            {statementsError ? <Text style={styles.error}>Could not load statements.</Text> : !statementsComplete && !due.length ? (
                <Text style={styles.detail}>Loading statements…</Text>
            ) : due.length === 0 ? <Text style={styles.detail}>No unpaid statements recorded.</Text> :
                due.slice(0, 4).map(item => <FinanceRow key={item.id}
                    title={accounts.find(card => card.id === item.walletId)?.name ?? "Credit card"}
                    detail={`${item.dueOn < today ? "Overdue" : "Due"} · ${formatDay(item.dueOn)}`}
                    value={`${formatMoney(remainingStatement(item), item.currency)} ${item.currency}`}
                    icon="credit-card-clock-outline"
                    onPress={() => router.push({ pathname: "/settings/accounts/overview",
                        params: { panel: "cards", wallet: item.walletId, statement: item.id } })} />)}
            <GradientButton title="View card statements" variant="secondary" onPress={onCards} />
        </View>
    </>;
}


function WorthMetric({ label, value, icon, tone, right }: {
    label: string; value: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; tone: ExpressiveTone; right?: boolean;
}) {
    const colors = useColors();
    const design = useWorthStyles();
    const tint = expressiveColor(colors, tone);
    return <View style={[design.metric, groupedCornersH(right ? "last" : "first", Shape.xl), { backgroundColor: tint.background }]}>
        <MaterialCommunityIcons name={icon} size={21} color={tint.ink} />
        <Text style={[Typography.labelLarge, { color: tint.ink }]}>{label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[Typography.amountMedium, { color: tint.ink }]}>{value}</Text>
    </View>;
}

const useWorthStyles = createThemedStyles(colors => StyleSheet.create({
    group: { gap: Group.gap },
    hero: { padding: Spacing.lg, borderRadius: Shape.xxl, gap: Spacing.md },
    heroHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm },
    heroTitle: { ...Typography.titleMedium, flex: 1 },
    code: { ...Typography.labelLarge, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md,
        borderRadius: Shape.full, overflow: "hidden", backgroundColor: colors.surface.container },
    tiles: { flexDirection: "row", gap: Group.gap },
    metric: { flex: 1, minWidth: 0, padding: Spacing.md, gap: Spacing.xs },
}));
