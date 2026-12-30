import { GradientButton } from "@/components/ui/Button";
import { cardBalanceLabel, statementStatus } from "@/components/finance/AccountStrip";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { WalletArtwork } from "@/components/ui/WalletCard";
import { expressiveColor, Group, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Input } from "@/components/ui/Input";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { remainingStatement, removeCardStatement, saveCardStatement, type CardStatement } from "@/store/finance-accounts";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { parseMoneyInput } from "@/store/ledger-math";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

export function CardStatements({ uid, accounts, statements, currency, initialWallet, initialStatement, cached }: {
    uid: string; accounts: Account[]; statements?: CardStatement[]; currency: CurrencyCode; initialWallet?: string; initialStatement?: string;
    cached?: boolean;
}) {
    const styles = useSettingsPageStyles();
    const design = useCardStyles();
    const colors = useColors();
    const cards = accounts.filter(account => account.type === "credit")
        .sort((a, b) => Number(b.id === initialWallet) - Number(a.id === initialWallet));
    const [form, setForm] = useState(false);
    const [editing, setEditing] = useState<CardStatement>();
    const [walletId, setWalletId] = useState(initialWallet ?? "");
    const [startsOn, setStartsOn] = useState("");
    const [closeDate, setCloseDate] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [amount, setAmount] = useState("");
    const [minimum, setMinimum] = useState("");
    const { run, error, busy } = useFinanceAction();
    const today = dayKey(new Date());
    const wallet = cards.find(account => account.id === walletId);
    const code = walletCurrency(wallet, currency);

    function openForm(statement?: CardStatement, cardId?: string) {
        const selected = statement?.walletId ?? cardId ?? cards[0]?.id ?? "";
        const prior = statements?.filter(item => item.walletId === selected && item.closedOn < today)
            .sort((a, b) => b.closedOn.localeCompare(a.closedOn))[0];
        const nextStart = prior ? dateForDay(prior.closedOn) : undefined;
        if (nextStart) nextStart.setDate(nextStart.getDate() + 1);
        setEditing(statement);
        setWalletId(selected);
        setStartsOn(statement ? statement.opensOn ?? "" : nextStart ? dayKey(nextStart) : "");
        setCloseDate(statement?.closedOn ?? today);
        setDueDate(statement?.dueOn ?? "");
        setAmount(statement ? String(statement.amount) : "");
        setMinimum(statement?.minimum ? String(statement.minimum) : "");
        setForm(true);
    }

    return <>
        {!cards.length && <FinanceRow title="No credit cards yet" detail="Use Add card to track statements and repayments."
            icon="credit-card-outline" tone="blue" groupPosition="single" />}
        <OptionSheet visible={form} tonal title={editing ? "Edit statement" : "Add statement"} onClose={() => { if (!busy) setForm(false); }}>
            <AccountDropdown label="Credit card" value={walletId} wallets={cards} currency={currency}
                disabled={busy || !!editing} onChange={id => { setWalletId(id); setStartsOn(""); }} />
            <View style={design.formGroup}>
                <Text style={styles.label}>Billing dates</Text>
                <Input label="Billing period start (optional, YYYY-MM-DD)" value={startsOn} onChangeText={setStartsOn} editable={!busy} maxLength={10} />
                <Input label="Statement closing date (YYYY-MM-DD)" value={closeDate} onChangeText={setCloseDate} editable={!editing && !busy} maxLength={10} />
                <Input label="Payment due date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} editable={!busy} maxLength={10} />
            </View>
            <View style={design.formGroup}>
                <Text style={styles.label}>Amounts · {code}</Text>
                <Input label={`Statement balance (${code})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" editable={!busy} />
                <Input label={`Minimum due, if listed (${code})`} value={minimum} onChangeText={setMinimum} keyboardType="decimal-pad" editable={!busy} />
            </View>
            <View style={styles.row}>
                <GradientButton title="Cancel" variant="secondary" size="sm" disabled={busy} onPress={() => setForm(false)} />
                <GradientButton title="Save statement" size="sm" loading={busy} disabled={!wallet || !amount.trim() || !dueDate}
                    onPress={() => void run(async () => {
                        const total = parseMoneyInput(amount);
                        const minimumDue = minimum.trim() ? parseMoneyInput(minimum) : 0;
                        if (!total || minimumDue === undefined) throw new Error("Enter a positive statement balance and a valid minimum due.");
                        await saveCardStatement(uid, { walletId, opensOn: startsOn, closedOn: closeDate, dueOn: dueDate,
                            amount: total, minimum: minimumDue }, editing);
                        setForm(false);
                    })} />
            </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </OptionSheet>
        {error && !form && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {cards.map(card => {
            const unit = walletCurrency(card, currency);
            const outstanding = Math.max(0, -card.balance);
            const cardStatements = statements?.filter(item => item.walletId === card.id).sort((a, b) =>
                Number(b.id === initialStatement) - Number(a.id === initialStatement) || b.closedOn.localeCompare(a.closedOn));
            return <View key={card.id} style={styles.section}>
                <View style={design.cardGroup}>
                  <View style={[design.hero, groupedCorners("first", Shape.xxl)]}>
                    <WalletArtwork tint={colors.primary.onContainer} variant="credit" />
                    <MaterialCommunityIcons name="credit-card-outline" size={28} color={colors.primary.onContainer} />
                    <Text accessibilityRole="header" style={design.cardName}>{card.name}</Text>
                    <Text style={design.cardAmount}>{formatMoney(Math.abs(card.balance), unit)}</Text>
                    <Text style={design.cardDetail}>{cardBalanceLabel(card.balance)} · {unit}</Text>
                    {!!card.creditLimit && <Text style={design.cardDetail}>
                      {Math.round(outstanding / card.creditLimit * 100)}% used · {formatMoney(card.creditLimit, unit)} limit
                    </Text>}
                  </View>
                  <View style={[design.actions, groupedCorners("last", Shape.xxl)]}>
                    <GradientButton title="Add statement" size="sm" variant="secondary" disabled={busy} onPress={() => openForm(undefined, card.id)} />
                    <GradientButton title="Record repayment" size="sm" disabled={busy} onPress={() => router.push({
                        pathname: "/settings/accounts/transfers", params: { to: card.id },
                    })} />
                  </View>
                </View>
                {!!cardStatements?.length && <Text accessibilityRole="header" style={styles.label}>Statements</Text>}
                {cardStatements?.map(statement => {
                    const due = remainingStatement(statement);
                    const fmt = (value: number) => formatMoney(value, statement.currency);
                    const tone = expressiveColor(colors, !due ? "green" : statement.dueOn < today ? "red" : "yellow");
                    return <View key={statement.id} style={design.statement}>
                        <View style={[design.due, { backgroundColor: tone.background }]}>
                            <MaterialCommunityIcons name={due ? "calendar-clock-outline" : "check-circle-outline"} color={tone.ink} size={23} />
                            <View style={design.dueInfo}>
                                <Text style={[Typography.labelLarge, { color: tone.ink }]}>{due > 0 ? statementStatus(statement, today) : "Paid in full"}</Text>
                                <Text style={[Typography.headlineMedium, { color: tone.ink }]}>{fmt(due)} remaining</Text>
                            </View>
                        </View>
                        <FinanceRow title={`Closed ${formatDay(statement.closedOn)}`} icon="receipt-text-outline"
                            detail={`${fmt(statement.amount)} billed · ${fmt((statement.paidMinor || 0) / 100)} applied`} />
                        {!!statement.opensOn && <Text style={styles.detail}>Billing period {formatDay(statement.opensOn)} – {formatDay(statement.closedOn)}</Text>}
                        {!!statement.minimum && due > 0 && <Text style={styles.detail}>Minimum still due {fmt(Math.max(0, statement.minimum - statement.paidMinor / 100))}</Text>}
                        <View style={styles.row}>
                            {due > 0 && <GradientButton title="Record new payment" size="sm" disabled={busy} onPress={() => router.push({
                                pathname: "/settings/accounts/transfers", params: { to: card.id, statement: statement.id },
                            })} />}
                            {due > 0 && <GradientButton title="Apply existing payment" size="sm" variant="secondary" disabled={busy}
                                onPress={() => router.push({ pathname: "/settings/accounts/transfers",
                                    params: { to: card.id, statement: statement.id, mode: "allocate" } })} />}
                            <GradientButton title="Edit" size="sm" variant="secondary" disabled={busy} onPress={() => openForm(statement)} />
                            {!statement.paidMinor && <GradientButton title="Remove" size="sm" variant="secondary" disabled={busy}
                                onPress={() => Alert.alert("Remove this statement?", "Card transactions and balances will stay in your history.",
                                    [{ text: "Cancel" }, { text: "Remove", style: "destructive", onPress: () => void run(() => removeCardStatement(uid, statement.id)) }])} />}
                        </View>
                    </View>;
                })}
                {cached && <Text style={styles.detail}>Checking for updated statements…</Text>}
                {!statements && <Text style={styles.detail}>Statements unavailable or still loading.</Text>}
                {statements && !cached && !cardStatements?.length && <Text style={styles.detail}>No statements recorded for this card.</Text>}
            </View>;
        })}
    </>;
}

const useCardStyles = createThemedStyles(colors => StyleSheet.create({
    formGroup: { borderRadius: Shape.xl, backgroundColor: colors.surface.container, padding: Spacing.md, gap: Spacing.sm },
    cardGroup: { gap: Group.gap },
    hero: { backgroundColor: colors.primary.container, padding: Spacing.lg, gap: Spacing.xs, overflow: "hidden" },
    cardName: { ...Typography.titleMedium, color: colors.primary.onContainer },
    cardAmount: { ...Typography.financialTotal, color: colors.primary.onContainer },
    cardDetail: { ...Typography.labelMedium, color: colors.primary.onContainer },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, backgroundColor: colors.surface.container, padding: Spacing.md },
    statement: { backgroundColor: colors.surface.container, padding: Spacing.md, borderRadius: Shape.xxl, gap: Spacing.sm },
    due: { padding: Spacing.md, borderRadius: Shape.lg, flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
    dueInfo: { flex: 1, minWidth: 0 },
}));
