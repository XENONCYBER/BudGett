import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { expressiveColor, Group, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { remainingStatement, useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import { parseMoneyInput } from "@/store/ledger-math";
import type { StatementMatch } from "@/store/reconciliation";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import {
    assignPaymentToStatement, newTransferId, postTransfer, reverseTransfer, subscribeTransfers, type NewTransfer, type Transfer,
} from "@/store/wallet-transfers";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

type TransferReview = { input: NewTransfer; from: string; to: string; statement?: CardStatement };

export default function TransfersScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    const { from, to, statement, mode } = useLocalSearchParams<{ from?: string; to?: string; statement?: string; mode?: string }>();
    const allocate = mode === "allocate" && !!to && !!statement;
    return <SettingsPage title={allocate ? "Apply payment" : "Wallet transfers"} backFallback="/(tabs)/accounts">
        {uid && <TransferTools key={uid + (allocate ? statement : "")} uid={uid}
            initialSource={from} initialDestination={to} initialStatement={statement} allocationOnly={allocate} />}
    </SettingsPage>;
}

function TransferTools({ uid, initialSource, initialDestination, initialStatement, allocationOnly }: {
    uid: string; initialSource?: string; initialDestination?: string; initialStatement?: string; allocationOnly: boolean;
}) {
    const styles = useSettingsPageStyles();
    const design = useTransferStyles();
    const colors = useColors();
    const sentTone = expressiveColor(colors, "blue");
    const receivedTone = expressiveColor(colors, "green");
    const wallets = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [sourceId, setSourceId] = useState(initialSource ?? "");
    const [destinationId, setDestinationId] = useState(initialDestination ?? "");
    const [statementId, setStatementId] = useState(initialStatement);
    const [sent, setSent] = useState("");
    const [received, setReceived] = useState("");
    const [day, setDay] = useState(() => dayKey(new Date()));
    const [note, setNote] = useState("");
    const [history, setHistory] = useState<{ items: Transfer[]; cached: boolean }>();
    const [historyError, setHistoryError] = useState(false);
    const [review, setReview] = useState<TransferReview>();
    const [allocating, setAllocating] = useState<Transfer>();
    const [applied, setApplied] = useState<string>();
    const [status, setStatus] = useState("");
    const { run, busy, error } = useFinanceAction();
    const operation = useRef<{ id: string; signature: string } | undefined>(undefined);
    const [prefilled, setPrefilled] = useState(false);
    const statements = useFinanceRecords<CardStatement>(uid, "cardStatements");
    const reconciled = useFinanceRecords<StatementMatch & { id: string }>(allocationOnly ? undefined : uid, "statementMatches");
    const source = wallets.find(account => account.id === sourceId && account.type !== "credit");
    const destination = wallets.find(account => account.id === destinationId);
    const sourceCurrency = walletCurrency(source, fallback);
    const destinationCurrency = walletCurrency(destination, fallback);
    const crossCurrency = sourceCurrency !== destinationCurrency;
    const destinationStatements = statements?.items.filter(item => item.walletId === destinationId)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn)) ?? [];
    const selectedStatement = destinationStatements.find(item => item.id === statementId);
    const matchedIds = new Set(reconciled?.items.filter(item => item.id.startsWith("l_")).map(item => item.id));

    if (!allocationOnly && initialStatement && source && !prefilled && statementId === initialStatement && selectedStatement) {
        setPrefilled(true);
        const due = remainingStatement(selectedStatement);
        if (due > 0 && crossCurrency && !received) setReceived(String(due));
        if (due > 0 && !crossCurrency && !sent) setSent(String(due));
    }

    useEffect(() => subscribeTransfers(uid, (items, cached) => {
        setHistory({ items, cached });
        setHistoryError(false);
    }, () => setHistoryError(true), allocationOnly ? initialDestination : undefined), [uid, allocationOnly, initialDestination]);

    function preview() {
        void run(async () => {
            if (!source || !destination || source.id === destination.id) throw new Error("Choose two different accounts.");
            const fromAmount = parseMoneyInput(sent);
            const toAmount = crossCurrency ? parseMoneyInput(received) : fromAmount;
            if (!fromAmount || !toAmount) throw new Error("Enter positive amounts with up to two decimal places.");
            const transferDay = dayKey(dateForDay(day.trim()));
            if (transferDay > dayKey(new Date())) throw new Error("Choose the date the transfer took place.");
            if (statementId && !selectedStatement) throw new Error("Choose an available statement or select General payment.");
            setStatus("");
            setReview({ from: source.name, to: destination.name, statement: selectedStatement, input: {
                sourceId, destinationId, sourceCurrency, destinationCurrency, sent: fromAmount, received: toAmount,
                note: note.trim(), day: transferDay, statementId,
            } });
        });
    }

    function record() {
        if (!review) return;
        void run(async () => {
            const { input } = review;
            const signature = JSON.stringify(input);
            if (operation.current?.signature !== signature) operation.current = { id: newTransferId(uid), signature };
            await postTransfer(uid, operation.current.id, input);
            operation.current = undefined;
            setReview(undefined);
            setSent("");
            setReceived("");
            setNote("");
            setStatus("Transfer recorded. Both account balances are updated.");
        });
    }

    function apply(payment: Transfer, statement: CardStatement) {
        const excess = payment.received - remainingStatement(statement);
        Alert.alert("Apply this existing payment?",
            formatMoney(payment.received, payment.destinationCurrency) + " " + payment.destinationCurrency +
            " will be applied to the statement closed " + formatDay(statement.closedOn) + "." +
            (excess > 0 ? " The payment exceeds the remaining statement amount by " + formatMoney(excess, statement.currency) + "." : ""),
            [{ text: "Back", style: "cancel" }, { text: "Apply payment", onPress: () => void run(async () => {
                await assignPaymentToStatement(uid, payment.id, statement.id);
                setAllocating(undefined);
                setApplied(payment.id);
                setStatus("Existing payment applied to the statement.");
            }) }]);
    }

    const available = history?.items.filter(item => !item.reversedAt && !item.statementId && item.id !== applied &&
        item.destinationId === initialDestination && item.destinationCurrency === selectedStatement?.currency) ?? [];
    const displayItems = allocationOnly ? available : history?.items ?? [];

    return <>
        <View style={design.hero}>
            <View style={design.heroIcon}><MaterialCommunityIcons name={allocationOnly ? "credit-card-check-outline" : "swap-horizontal"}
                size={30} color={colors.primary.onMain} /></View>
            <Text style={design.heroTitle}>{allocationOnly ? "Match a payment" : "Move between wallets"}</Text>
            <Text style={design.heroDetail}>{allocationOnly ? "Choose a transfer to apply to this card statement." : "Record a transfer or repay a credit card."}</Text>
        </View>
        {allocationOnly ? <View style={design.panel}>
            <Text accessibilityRole="header" style={styles.label}>{destination?.name ?? "Credit card"}</Text>
            {selectedStatement ? <Text style={styles.detail}>Statement closed {formatDay(selectedStatement.closedOn)} · {
                formatMoney(remainingStatement(selectedStatement), selectedStatement.currency)
            } {selectedStatement.currency} remaining</Text> :
              <Text style={styles.detail}>{statements?.error ? "Could not load the statement." :
                !statements || statements.fromCache ? "Checking statement…" : "Statement unavailable."}</Text>}
        </View> : <View style={design.form}>
          <View style={[design.panel, groupedCorners("first", Shape.xxl)]}>
            <Text accessibilityRole="header" style={styles.label}>Transfer route</Text>
            <AccountDropdown label="From" wallets={wallets.filter(item => item.type !== "credit")} value={sourceId} currency={fallback}
                exclude={destinationId} disabled={busy} onChange={id => {
                    const next = wallets.find(item => item.id === id);
                    if (source && walletCurrency(next, fallback) !== sourceCurrency) { setSent(""); setReceived(""); }
                    setSourceId(id);
                }} />
            <MaterialCommunityIcons name="arrow-down" size={19} color={colors.primary.main} style={design.direction} />
            <AccountDropdown label="To" wallets={wallets} value={destinationId} currency={fallback}
                exclude={sourceId} disabled={busy} onChange={id => {
                    if (id !== destinationId) { setReceived(""); setStatementId(undefined); }
                    setDestinationId(id);
                }} />
          </View>
          <View style={[design.panel, groupedCorners("last", Shape.xxl)]}>
            <Text accessibilityRole="header" style={styles.label}>Amount and date</Text>
            {destination?.type === "credit" && <>
                <Text style={styles.label}>Statement allocation</Text>
                {statements?.error && <Text style={styles.error}>Could not load statements.</Text>}
                {!statements && <Text style={styles.detail}>Loading statements…</Text>}
                <View style={styles.row}>
                    <GradientButton title="General payment" size="sm" disabled={busy}
                        accessibilityState={{ selected: !statementId }} onPress={() => setStatementId(undefined)}
                        variant={!statementId ? "primary" : "secondary"} />
                    {destinationStatements.filter(item => remainingStatement(item) > 0 || item.id === statementId).map(item => (
                        <GradientButton key={item.id} title={formatDay(item.closedOn) + " · " + formatMoney(remainingStatement(item), item.currency)}
                            size="sm" disabled={busy} variant={statementId === item.id ? "primary" : "secondary"}
                            accessibilityState={{ selected: item.id === statementId }} onPress={() => {
                                setPrefilled(true);
                                setStatementId(item.id);
                                const due = remainingStatement(item);
                                if (due > 0) {
                                    if (crossCurrency) setReceived(String(due));
                                    else setSent(String(due));
                                }
                            }} />
                    ))}
                </View>
            </>}
            <Input label={source ? "Amount sent (" + sourceCurrency + ")" : "Amount sent"}
                keyboardType="decimal-pad" value={sent} onChangeText={setSent} editable={!busy} />
            {crossCurrency && source && destination && <Input label={"Amount received (" + destinationCurrency + ")"}
                keyboardType="decimal-pad" value={received} onChangeText={setReceived} editable={!busy} />}
            <Input label="Transfer date (YYYY-MM-DD)" value={day} onChangeText={setDay} maxLength={10} editable={!busy} />
            <Input label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} editable={!busy} />
            <GradientButton title={destination?.type === "credit" ? "Review card payment" : "Review transfer"}
                loading={busy && !review} disabled={!source || !destination} onPress={preview} />
          </View>
        </View>}

        {!!status && <Text accessibilityLiveRegion="polite" style={styles.label}>{status}</Text>}
        {error && !review && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Text accessibilityRole="header" style={styles.label}>{allocationOnly ? "Eligible recorded payments" : "Recent transfers"}</Text>
        {historyError ? <Text style={styles.error}>Could not load all transfers.</Text>
            : !history || history.cached && !displayItems.length ? <Text style={styles.detail}>Checking transfers…</Text>
            : !displayItems.length ? <Text style={styles.detail}>{allocationOnly ? "No unallocated payments for this statement." : "No transfers recorded."}</Text> : null}
        {displayItems.map(item => {
            const matches = [
                matchedIds.has("l_" + item.sourceId + "_transfer_" + item.id) ? item.sourceName : "",
                matchedIds.has("l_" + item.destinationId + "_transfer_" + item.id) ? item.destinationName : "",
            ].filter(Boolean);
            return <View key={item.id} style={design.panel}>
                <Text accessibilityRole="header" style={styles.label}>{item.sourceName} → {item.destinationName}</Text>
                <View style={design.amounts}>
                    {[{ label: "Sent", amount: item.sent, unit: item.sourceCurrency, tone: sentTone },
                      { label: "Received", amount: item.received, unit: item.destinationCurrency, tone: receivedTone }].map(entry =>
                        <View key={entry.label} style={[design.amountTile, { backgroundColor: entry.tone.background }]}>
                            <Text style={[Typography.labelMedium, { color: entry.tone.ink }]}>{entry.label} · {entry.unit}</Text>
                            <Text style={[Typography.headlineSmall, { color: entry.tone.ink }]}>{formatMoney(entry.amount, entry.unit)}</Text>
                        </View>)}
                </View>
                <Text style={styles.detail}>{new Date(item.postedAt).toLocaleDateString()}{item.reversedAt ? " · Reversed" : ""}</Text>
                {!!item.statementId && <Text style={styles.detail}>Applied to a card statement</Text>}
                {matches.length > 0 && <Text style={styles.detail}>Reconciled · {matches.join(" and ")}</Text>}
                {!!item.note && <Text style={styles.detail}>{item.note}</Text>}
                {allocationOnly && selectedStatement ? <GradientButton title="Review existing payment" size="sm"
                    variant="secondary" disabled={busy} onPress={() => apply(item, selectedStatement)} /> : <>
                    {!item.statementId && !item.reversedAt && statements?.items.some(statement => statement.walletId === item.destinationId) &&
                        <GradientButton title="Apply to a statement" size="sm" variant="secondary" disabled={busy}
                            onPress={() => setAllocating(item)} />}
                    {!item.reversedAt && <GradientButton title="Reverse transfer" size="sm" variant="secondary" disabled={busy} onPress={() => Alert.alert(
                        "Reverse this transfer?",
                        item.sourceName + " receives " + formatMoney(item.sent, item.sourceCurrency) + " " + item.sourceCurrency +
                        ". " + item.destinationName + " decreases by " + formatMoney(item.received, item.destinationCurrency) + " " + item.destinationCurrency +
                        (item.statementId ? ". The statement allocation is reversed as well." : "."),
                        [{ text: "Back", style: "cancel" }, { text: "Reverse", onPress: () => void run(async () => {
                            await reverseTransfer(uid, item.id);
                            setStatus("Transfer reversed.");
                        }) }],
                    )} />}
                </>}
            </View>;
        })}

        <OptionSheet visible={!!review} title={review?.statement ? "Review statement payment" : "Review transfer"}
            onClose={() => { if (!busy) setReview(undefined); }}>
            {review && <View style={styles.section}>
                <FinanceRow title={review.from} detail="Debited" icon="arrow-up-right"
                    value={formatMoney(review.input.sent, review.input.sourceCurrency) + " " + review.input.sourceCurrency} />
                <FinanceRow title={review.to} detail="Credited" icon="arrow-down-left"
                    value={formatMoney(review.input.received, review.input.destinationCurrency) + " " + review.input.destinationCurrency} />
                <Text style={styles.detail}>{formatDay(review.input.day ?? "")}</Text>
                {review.statement && <Text style={styles.detail}>
                    Apply to statement closed {formatDay(review.statement.closedOn)}. Remaining before this payment · {
                        formatMoney(remainingStatement(review.statement), review.statement.currency)} {review.statement.currency}
                </Text>}
                {!!review.input.note && <Text style={styles.detail}>{review.input.note}</Text>}
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <GradientButton title={destination?.type === "credit" ? "Record card payment" : "Record transfer"} loading={busy} onPress={record} />
                <GradientButton title="Edit details" variant="secondary" disabled={busy} onPress={() => setReview(undefined)} />
            </View>}
        </OptionSheet>
        <OptionSheet visible={!!allocating} title="Select a statement" onClose={() => { if (!busy) setAllocating(undefined); }}>
            {allocating && statements?.items.filter(statement => statement.walletId === allocating.destinationId &&
                statement.currency === allocating.destinationCurrency).sort((a, b) => b.closedOn.localeCompare(a.closedOn)).map(statement =>
                <FinanceRow key={statement.id} title={"Statement closed " + formatDay(statement.closedOn)}
                    detail={formatMoney(remainingStatement(statement), statement.currency) + " " + statement.currency + " due"} icon="credit-card-clock-outline"
                    disabled={busy} onPress={() => apply(allocating, statement)} />)}
            {allocating && error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </OptionSheet>
    </>;
}

const useTransferStyles = createThemedStyles(colors => StyleSheet.create({
    hero: { backgroundColor: colors.primary.container, borderRadius: Shape.xxl, padding: Spacing.lg, gap: Spacing.sm },
    heroIcon: { width: 52, height: 52, borderRadius: Shape.lg, backgroundColor: colors.primary.main,
        alignItems: "center", justifyContent: "center" },
    heroTitle: { ...Typography.headlineLarge, color: colors.primary.onContainer },
    heroDetail: { ...Typography.bodyMedium, color: colors.primary.onContainer },
    form: { gap: Group.gap },
    panel: { backgroundColor: colors.surface.container, borderRadius: Shape.xxl, padding: Spacing.lg, gap: Spacing.sm },
    direction: { alignSelf: "center" },
    amounts: { flexDirection: "row", flexWrap: "wrap", gap: Group.gap },
    amountTile: { flexGrow: 1, flexBasis: 112, padding: Spacing.sm, borderRadius: Shape.md, gap: 2 },
}));
