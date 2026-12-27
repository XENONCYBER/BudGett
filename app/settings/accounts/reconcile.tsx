import { GradientButton } from "@/components/ui/Button";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import type { DateOrder } from "@/store/backup-format";
import { formatMoney, walletCurrency } from "@/store/currency";
import { pickFinanceFile } from "@/store/finance-files";
import { confirmStatementMatch, previewStatement, undoStatementMatch } from "@/store/reconciliation";
import { formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { ledgerCandidates, parseStatement, type StatementLine } from "@/store/statement-format";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

export default function ReconcileScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    const { wallet } = useLocalSearchParams<{ wallet?: string }>();
    return <SettingsPage title="Reconcile a statement">{uid && <ReconcileTools key={uid} uid={uid} initialWallet={wallet} />}</SettingsPage>;
}

function ReconcileTools({ uid, initialWallet }: { uid: string; initialWallet?: string }) {
    const accounts = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [walletId, setWalletId] = useState(initialWallet ?? "");
    const [order, setOrder] = useState<DateOrder>("DMY");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [showMatched, setShowMatched] = useState(false);
    const [showLedger, setShowLedger] = useState(false);
    const [visible, setVisible] = useState(15);
    const [activeRow, setActiveRow] = useState("");
    const [file, setFile] = useState<StatementLine[]>();
    const [review, setReview] = useState<Awaited<ReturnType<typeof previewStatement>>>();
    const running = useRef(false);
    const wallet = accounts.find(item => item.id === walletId);
    const currency = walletCurrency(wallet, fallback);
    const reset = () => { setReview(undefined); setFile(undefined); setActiveRow(""); setVisible(15); };

    const run = async (work: () => Promise<void>) => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError("");
        try { await work(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Could not review this statement."); }
        finally { running.current = false; setBusy(false); }
    };

    const chooseFile = () => void run(async () => {
        if (!wallet) throw new Error("Choose a wallet.");
        const raw = await pickFinanceFile();
        if (raw === null) return;
        const statement = parseStatement(raw, order, currency);
        const result = await previewStatement(uid, wallet.id, currency, statement);
        setFile(statement);
        setReview(result);
        setVisible(15);
        setActiveRow("");
    });

    const shown = (file ?? []).filter(row => showMatched || !review?.byStatement.has(row.key));
    const confirmed = (file ?? []).filter(row => review?.byStatement.has(row.key)).length;
    const unmatchedLedger = review?.ledger.filter(row => !review.byLedger.has(row.key)) ?? [];

    return <>
        <View style={styles.card}>
            <Text style={styles.detail}>Compare a bank CSV with recorded activity in one account. Budgett suggests entries with the same signed amount within three days. Confirming or undoing a match keeps the balance as recorded.</Text>
            <WalletPicker label="Statement wallet" wallets={accounts} value={walletId} currency={fallback} disabled={busy}
                onChange={id => { setWalletId(id); reset(); }} />
            <Text style={styles.detail}>For dates written as 12/5/2026, select the order your bank uses.</Text>
            <View style={styles.row}>{(["DMY", "MDY"] as const).map(value =>
                <GradientButton key={value} title={value === "DMY" ? "Day / Month / Year" : "Month / Day / Year"} size="sm"
                    variant={order === value ? "primary" : "secondary"} accessibilityState={{ selected: order === value }} disabled={busy} onPress={() => { setOrder(value); reset(); }} />,
            )}</View>
            <GradientButton title="Preview statement CSV" onPress={chooseFile} loading={busy && !file} disabled={!wallet || busy} />
            <Text style={styles.detail}>Required columns are Date and Description, plus a signed Amount or separate Debit and Credit columns. For card activity, purchases are negative and payments are positive.</Text>
        </View>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {review && file && <>
            <Text accessibilityRole="header" style={styles.label}>{confirmed} matched · {file.length - confirmed} statement rows to review</Text>
            <View style={styles.row}>
                <GradientButton title={showMatched ? "Hide matched" : "Show matched"} size="sm" variant="secondary"
                    onPress={() => { setShowMatched(!showMatched); setVisible(15); }} />
                <GradientButton title="Refresh activity" size="sm" variant="secondary" disabled={busy}
                    onPress={() => void run(async () => setReview(await previewStatement(uid, walletId, currency, file)))} />
                <GradientButton title={showLedger ? "Hide unmatched ledger" : `Unmatched ledger (${unmatchedLedger.length})`}
                    size="sm" variant="secondary" onPress={() => setShowLedger(!showLedger)} />
            </View>
            {showLedger && <View style={styles.card}>
                {unmatchedLedger.length === 0 && <Text style={styles.detail}>All loaded ledger entries have a match.</Text>}
                {unmatchedLedger.slice(0, visible).map(item => <Text key={item.key} style={styles.detail}>
                    {item.day} · {item.label} · {formatMoney(item.amount, currency)}
                </Text>)}
            </View>}
            {shown.slice(0, visible).map(row => {
                const match = review.byStatement.get(row.key);
                const candidates = match ? [] : ledgerCandidates(row, unmatchedLedger);
                return <View key={row.key} style={styles.card}>
                    <Text style={styles.label}>{row.description}</Text>
                    <Text style={styles.detail}>{formatDay(row.day)} · {formatMoney(row.amount, currency)} {currency}</Text>
                    {match ? <>
                        <Text style={styles.detail}>Reconciled</Text>
                        <GradientButton title="Undo match" variant="secondary" size="sm" disabled={busy} onPress={() => void run(async () => {
                            await undoStatementMatch(uid, match);
                            setReview(await previewStatement(uid, walletId, currency, file));
                        })} />
                    </> : candidates.length === 0 ? <Text style={styles.detail}>No matching entry found within three days.</Text>
                    : <GradientButton title={activeRow === row.key ? "Hide possible matches" : `Review ${candidates.length} possible match${candidates.length === 1 ? "" : "es"}`}
                        size="sm" variant="secondary" onPress={() => setActiveRow(activeRow === row.key ? "" : row.key)} />}
                    {activeRow === row.key && candidates.map(candidate => <View key={candidate.key} style={styles.row}>
                        <Text style={[styles.detail, { flex: 1 }]}>{formatDay(candidate.day)} · {candidate.label} · {formatMoney(candidate.amount, currency)}</Text>
                        <GradientButton title="Match" size="sm" disabled={busy} onPress={() => void run(async () => {
                            const result = await confirmStatementMatch(uid, walletId, currency, row, candidate);
                            setReview(current => current ? {
                                ...current,
                                byStatement: new Map(current.byStatement).set(row.key, result),
                                byLedger: new Map(current.byLedger).set(candidate.key, result),
                            } : current);
                            setActiveRow("");
                        })} />
                    </View>)}
                </View>;
            })}
            {(shown.length > visible || (showLedger && unmatchedLedger.length > visible)) &&
                <GradientButton title="Show more" size="sm" variant="secondary" onPress={() => setVisible(visible + 15)} />}
        </>}
    </>;
}
