import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { remainingStatement, useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import type { StatementMatch } from "@/store/reconciliation";
import { dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { assignPaymentToStatement, newTransferId, postTransfer, reverseTransfer, subscribeTransfers, type Transfer } from "@/store/wallet-transfers";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";

export default function TransfersScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    const { from, to, statement } = useLocalSearchParams<{ from?: string; to?: string; statement?: string }>();
    return <SettingsPage title="Wallet transfers">{uid && <TransferTools key={uid} uid={uid} initialSource={from} initialDestination={to} initialStatement={statement} />}</SettingsPage>;
}

function TransferTools({ uid, initialSource, initialDestination, initialStatement }: {
    uid: string; initialSource?: string; initialDestination?: string; initialStatement?: string;
}) {
    const wallets = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [sourceId, setSourceId] = useState(initialSource ?? "");
    const [destinationId, setDestinationId] = useState(initialDestination ?? "");
    const [allocating, setAllocating] = useState<string>();
    const [statementId, setStatementId] = useState(initialStatement);
    const statements = useFinanceRecords<CardStatement>(uid, "cardStatements");
    const reconciled = useFinanceRecords<StatementMatch & { id: string }>(uid, "statementMatches");
    const matchedIds = new Set(reconciled?.items.filter(item => item.id.startsWith("l_")).map(item => item.id));
    const [sent, setSent] = useState("");
    const [received, setReceived] = useState("");
    const [note, setNote] = useState("");
    const [error, setError] = useState("");
    const [history, setHistory] = useState<Transfer[]>();
    const [historyError, setHistoryError] = useState(false);
    const [busy, setBusy] = useState(false);
    const working = useRef(false);
    const operation = useRef<{ id: string; signature: string } | undefined>(undefined);
    const source = wallets.find(account => account.id === sourceId);
    const destination = wallets.find(account => account.id === destinationId);
    const sourceCurrency = walletCurrency(source, fallback);
    const destinationCurrency = walletCurrency(destination, fallback);
    const crossCurrency = sourceCurrency !== destinationCurrency;
    const prefilled = useRef(false);
    useEffect(() => {
        if (!initialStatement || !source || prefilled.current) return;
        const statement = statements?.items.find(item => item.id === initialStatement && item.walletId === destinationId);
        if (!statement) return;
        prefilled.current = true;
        const due = remainingStatement(statement);
        if (!due) return;
        if (crossCurrency) setReceived(String(due));
        else setSent(String(due));
    }, [initialStatement, source, statements, destinationId, crossCurrency]);

    useEffect(() => subscribeTransfers(uid, rows => { setHistory(rows); setHistoryError(false); }, () => setHistoryError(true)), [uid]);

    const perform = async (work: () => Promise<void>) => {
        if (working.current) return;
        working.current = true;
        setBusy(true);
        setError("");
        try { await work(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save the transfer."); }
        finally { working.current = false; setBusy(false); }
    };

    const save = () => void perform(async () => {
        if (!source || !destination) throw new Error("Choose two wallets.");
        if (statementId && !statements?.items.some(item => item.id === statementId && item.walletId === destinationId)) {
            throw new Error("Choose an available statement or record a general card payment.");
        }
        const input = {
            sourceId, destinationId, sourceCurrency, destinationCurrency,
            sent: Number(sent), received: Number(crossCurrency ? received : sent), note: note.trim(), statementId,
        };
        const signature = JSON.stringify(input);
        if (operation.current?.signature !== signature) operation.current = { signature, id: newTransferId(uid) };
        await postTransfer(uid, operation.current.id, input);
        operation.current = undefined;
        setSent("");
        setReceived("");
        setNote("");
        Alert.alert("Transfer recorded", "Both wallet balances have been updated.");
    });

    const review = () => {
        if (!source || !destination) return;
        const sentAmount = Number(sent);
        const receivedAmount = Number(crossCurrency ? received : sent);
        if (!Number.isFinite(sentAmount) || !Number.isFinite(receivedAmount) || sentAmount <= 0 || receivedAmount <= 0) {
            setError("Enter the amounts sent and received.");
            return;
        }
        Alert.alert(destination.type === "credit" ? "Record card payment?" : "Record transfer?",
            `From ${source.name} · ${formatMoney(sentAmount, sourceCurrency)} ${sourceCurrency}\nTo ${destination.name} · ${formatMoney(receivedAmount, destinationCurrency)} ${destinationCurrency}\n${formatDay(dayKey(new Date()))}`,
            [{ text: "Cancel", style: "cancel" }, { text: "Record", onPress: save }]);
    };

    return <>
        <Text style={styles.detail}>Record money you moved between your own wallets. Transfers stay outside income and spending totals.</Text>
        <View style={styles.card}>
            <WalletPicker label="From" wallets={wallets.filter(item => item.type !== "credit")} value={sourceId} currency={fallback}
                exclude={destinationId} disabled={busy} onChange={id => {
                    const next = wallets.find(item => item.id === id);
                    if (source && walletCurrency(next, fallback) !== sourceCurrency) { setSent(""); setReceived(""); }
                    setSourceId(id);
                }} />
            <WalletPicker label="To" wallets={wallets} value={destinationId} currency={fallback}
                exclude={sourceId} disabled={busy} onChange={id => {
                    if (id !== destinationId) { setReceived(""); setStatementId(undefined); }
                    setDestinationId(id);
                }} />
            {destination?.type === "credit" && <>
                <Text style={styles.label}>Apply to a statement</Text>
                {!statements ? <Text style={styles.detail}>Loading statements…</Text> : null}
                <View style={styles.row}>
                    <GradientButton title="General payment" size="sm" disabled={busy} onPress={() => setStatementId(undefined)}
                        variant={!statementId ? "primary" : "secondary"} />
                    {statements?.items.filter(item => item.walletId === destinationId && (remainingStatement(item) > 0 || item.id === statementId))
                        .sort((a, b) => a.dueOn.localeCompare(b.dueOn)).map(item => (
                            <GradientButton key={item.id} title={`${item.closedOn} · ${formatMoney(remainingStatement(item), item.currency)} due`}
                                size="sm" disabled={busy} variant={statementId === item.id ? "primary" : "secondary"}
                                onPress={() => {
                                    setStatementId(item.id);
                                    if (remainingStatement(item) > 0) {
                                        if (crossCurrency) setReceived(String(remainingStatement(item)));
                                        else setSent(String(remainingStatement(item)));
                                    }
                                }} />
                        ))}
                </View>
            </>}
            <Input label={source ? `Amount sent (${sourceCurrency})` : "Amount sent"}
                keyboardType="decimal-pad" value={sent} onChangeText={setSent} editable={!busy} />
            {crossCurrency && source && destination && <>
                <Input label={`Amount received (${destinationCurrency})`} keyboardType="decimal-pad"
                    value={received} onChangeText={setReceived} editable={!busy} />
                <Text style={styles.detail}>Use the amounts your bank actually debited and credited.</Text>
            </>}
            <Input label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} editable={!busy} />
            <GradientButton title={destination?.type === "credit" ? "Review card payment" : "Review transfer"} loading={busy} disabled={!source || !destination || !sent.trim() || (crossCurrency && !received.trim())}
                onPress={review} />
        </View>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Text accessibilityRole="header" style={styles.label}>Recent transfers</Text>
        {historyError ? <Text style={styles.error}>Could not load transfers.</Text>
            : !history ? <Text style={styles.detail}>Loading transfers…</Text>
            : !history.length ? <Text style={styles.detail}>No transfers yet.</Text> : null}
        {history?.map(item => (
            <View key={item.id} style={styles.card}>
                <Text style={styles.label}>{item.sourceName} → {item.destinationName}</Text>
                <Text style={styles.detail}>{formatMoney(item.sent, item.sourceCurrency)} {item.sourceCurrency} sent · {formatMoney(item.received, item.destinationCurrency)} {item.destinationCurrency} received</Text>
                <Text style={styles.detail}>{new Date(item.postedAt).toLocaleDateString()}{item.reversedAt ? " · Reversed" : ""}</Text>
                {item.statementId && <Text style={styles.detail}>Credit card statement payment</Text>}
                {(matchedIds.has(`l_${item.sourceId}_transfer_${item.id}`) || matchedIds.has(`l_${item.destinationId}_transfer_${item.id}`)) &&
                    <Text style={styles.detail}>Reconciled · {[
                        matchedIds.has(`l_${item.sourceId}_transfer_${item.id}`) ? item.sourceName : "",
                        matchedIds.has(`l_${item.destinationId}_transfer_${item.id}`) ? item.destinationName : "",
                    ].filter(Boolean).join(" and ")}</Text>}
                {item.note.length > 0 && <Text style={styles.detail}>{item.note}</Text>}
                {!item.statementId && !item.reversedAt && statements?.items.some(statement => statement.walletId === item.destinationId) && <>
                    <GradientButton title={allocating === item.id ? "Close statement picker" : "Apply to a statement"} size="sm"
                        variant="secondary" disabled={busy} onPress={() => setAllocating(allocating === item.id ? undefined : item.id)} />
                    {allocating === item.id && <>
                        <Text style={styles.detail}>Choose the statement to mark with this payment. Account balances stay as recorded.</Text>
                        <View style={styles.row}>
                        {statements.items.filter(statement => statement.walletId === item.destinationId).sort((a, b) => b.closedOn.localeCompare(a.closedOn))
                            .map(statement => <GradientButton key={statement.id} size="sm" disabled={busy}
                                title={statement.closedOn + " statement"} onPress={() => void perform(async () => {
                                    await assignPaymentToStatement(uid, item.id, statement.id);
                                    setAllocating(undefined);
                                })} />)}
                        </View>
                    </>}
                </>}
                {!item.reversedAt && <GradientButton title="Reverse transfer" size="sm" variant="secondary" disabled={busy} onPress={() => Alert.alert(
                    "Reverse this transfer?", "The original amounts will be returned to their respective wallets.",
                    [{ text: "Cancel" }, { text: "Reverse", onPress: () => void perform(() => reverseTransfer(uid, item.id)) }],
                )} />}
            </View>
        ))}
    </>;
}
