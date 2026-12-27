import { CardStatements } from "@/components/finance/CardStatements";
import { LinkedMethods } from "@/components/finance/LinkedMethods";
import { Portfolio } from "@/components/finance/Portfolio";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { Colors, Typography } from "@/constants/theme";
import { useAccountStore, type Account } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { remainingStatement, useFinanceRecords, type CardStatement, type PaymentMethod } from "@/store/finance-accounts";
import { investmentValueMinor } from "@/store/investment-math";
import type { InvestmentPosition } from "@/store/investments";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

const panels = { overview: "Overview", cards: "Credit cards", methods: "Payment methods", portfolio: "Investments" } as const;
type Panel = keyof typeof panels;

export default function AccountsOverviewScreen() {
    const params = useLocalSearchParams<{ panel?: Panel; wallet?: string }>();
    const uid = useAuthStore(state => state.user?.uid);
    const accounts = useAccountStore(state => state.accounts);
    const snapshot = useAccountStore(state => state.accountSnapshot);
    const currency = useSettingsStore(state => state.currency);
    const requested = params.panel && Object.hasOwn(panels, params.panel) ? params.panel : "overview";
    const [panel, setPanel] = useState<Panel>(requested);
    useEffect(() => setPanel(requested), [requested]);

    const holdings = useFinanceRecords<InvestmentPosition>(panel === "overview" || panel === "portfolio" ? uid : undefined, "investmentPositions");
    const statements = useFinanceRecords<CardStatement>(panel === "overview" || panel === "cards" ? uid : undefined, "cardStatements");
    const methods = useFinanceRecords<PaymentMethod>(panel === "methods" ? uid : undefined, "paymentMethods");

    return <SettingsPage title={panel === "overview" ? "Balances and net worth" : panels[panel]}>
        <View style={styles.row}>
            {(Object.keys(panels) as Panel[]).map(key => <GradientButton key={key} size="sm" title={panels[key]}
                variant={key === panel ? "primary" : "secondary"} accessibilityState={{ selected: key === panel }}
                onPress={() => setPanel(key)} />)}
        </View>
        {panel === "overview" && uid && <Overview accounts={accounts} currency={currency}
            loading={!snapshot || snapshot.uid !== uid || (snapshot.fromCache && !accounts.length) || !holdings}
            partial={!!snapshot?.fromCache || !!holdings?.error}
            holdings={holdings?.error ? undefined : holdings?.items}
            statements={statements?.error ? undefined : statements?.items} statementsError={!!statements?.error}
            onCards={() => setPanel("cards")} />}
        {panel === "cards" && uid && <>
            {statements?.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{statements.error}</Text>}
            <CardStatements key={uid + (params.wallet ?? "")} uid={uid} accounts={accounts}
                statements={statements?.error ? undefined : statements?.items} currency={currency} initialWallet={params.wallet} />
        </>}
        {panel === "methods" && uid && <>
            {methods?.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{methods.error}</Text>}
            <LinkedMethods key={uid + (params.wallet ?? "")} uid={uid} wallets={accounts}
                methods={methods?.error ? undefined : methods?.items} currency={currency} initialWallet={params.wallet} />
        </>}
        {panel === "portfolio" && uid && <>
            {holdings?.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{holdings.error}</Text>}
            <Portfolio key={uid} uid={uid} accounts={accounts} positions={holdings?.error ? undefined : holdings?.items} fallback={currency} />
        </>}
    </SettingsPage>;
}

function Overview({ accounts, currency, loading, partial, holdings, statements, statementsError, onCards }: {
    accounts: Account[];
    currency: CurrencyCode;
    loading: boolean;
    partial: boolean;
    holdings?: InvestmentPosition[];
    statements?: CardStatement[];
    statementsError: boolean;
    onCards: () => void;
}) {
    const totals = new Map<CurrencyCode, { cash: number; debt: number; cardCredit: number; holdings: number; broker: number; net: number }>();
    const get = (code: CurrencyCode) => {
        const total = totals.get(code) ?? { cash: 0, debt: 0, cardCredit: 0, holdings: 0, broker: 0, net: 0 };
        totals.set(code, total);
        return total;
    };
    for (const item of accounts) {
        const total = get(walletCurrency(item, currency));
        if (item.type === "credit") {
            total.debt += Math.max(0, -item.balance);
            total.cardCredit += Math.max(0, item.balance);
        } else if (item.type === "broker") total.broker += item.balance;
        else total.cash += item.balance;
        total.net += item.balance;
    }
    for (const item of holdings ?? []) {
        const value = investmentValueMinor(item.units, item.price) / 100;
        const total = get(item.currency);
        total.holdings += value;
        total.net += value;
    }
    const due = statements?.filter(item => remainingStatement(item) > 0).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    const today = dayKey(new Date());

    return <>
        <Text style={styles.detail}>Estimated net worth uses recorded balances and your latest entered prices. Each currency has its own total.</Text>
        {loading ? <Text style={styles.detail}>Waiting to sync account and holding balances…</Text> :
            partial ? <Text style={styles.detail}>Some balances may be cached or incomplete.</Text> :
            !totals.size ? <Text style={styles.detail}>Add an account to see its balance here.</Text> : null}
        {[...totals].map(([code, row]) => (
            <View key={code} style={styles.card}>
                <Text accessibilityRole="header" style={styles.label}>Estimated net worth · {code}</Text>
                <Text style={[Typography.financialTotal, { color: Colors.text.primary }]}>
                    {loading || !holdings ? "—" : formatMoney(row.net, code)}
                </Text>
                <Text style={styles.detail}>Cash in wallets · {formatMoney(row.cash, code)}</Text>
                <Text style={styles.detail}>Credit card debt · {formatMoney(row.debt, code)}</Text>
                {row.cardCredit > 0 && <Text style={styles.detail}>Card credit · {formatMoney(row.cardCredit, code)}</Text>}
                <Text style={styles.detail}>Broker cash · {formatMoney(row.broker, code)}</Text>
                <Text style={styles.detail}>Holdings · {holdings ? formatMoney(row.holdings, code) : "—"}</Text>
            </View>
        ))}
        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Card payments due</Text>
            <Text style={styles.detail}>Amounts due are part of the card debt above.</Text>
            {statementsError ? <Text style={styles.error}>Could not load statements.</Text> : !due ? (
                <Text style={styles.detail}>Loading statements…</Text>
            ) : due.length === 0 ? <Text style={styles.detail}>No unpaid statements recorded.</Text> :
                due.slice(0, 4).map(item => <FinanceRow key={item.id}
                    title={accounts.find(card => card.id === item.walletId)?.name ?? "Credit card"}
                    detail={`${item.dueOn < today ? "Overdue" : "Due"} · ${formatDay(item.dueOn)}`}
                    value={`${formatMoney(remainingStatement(item), item.currency)} ${item.currency}`}
                    icon="credit-card-clock-outline"
                    onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "cards", wallet: item.walletId } })} />)}
            <GradientButton title="View card statements" variant="secondary" onPress={onCards} />
        </View>
    </>;
}
