import { GradientButton } from "@/components/ui/Button";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import type { DateOrder } from "@/store/backup-format";
import { formatMoney, walletCurrency } from "@/store/currency";
import { pickFinanceFile } from "@/store/finance-files";
import { confirmStatementMatch, previewStatement, undoStatementMatch } from "@/store/reconciliation";
import { formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { ledgerCandidates, parseStatement, statementDayDistance, type StatementLine } from "@/store/statement-format";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

export default function ReconcileScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    const { wallet } = useLocalSearchParams<{ wallet?: string }>();
    return <SettingsPage title="Reconcile a statement" backFallback="/(tabs)/accounts">{uid && <ReconcileTools key={uid} uid={uid} initialWallet={wallet} />}</SettingsPage>;
}

function ReconcileTools({ uid, initialWallet }: { uid: string; initialWallet?: string }) {
    const styles = useSettingsPageStyles();
    const accounts = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [walletId, setWalletId] = useState(initialWallet ?? "");
    const [order, setOrder] = useState<DateOrder>("DMY");
    const { busy, error, run } = useFinanceAction();
    const [status, setStatus] = useState("");
    const [showFormat, setShowFormat] = useState(false);
    const [showMatched, setShowMatched] = useState(false);
    const [showLedger, setShowLedger] = useState(false);
    const [visible, setVisible] = useState(15);
    const [activeRow, setActiveRow] = useState("");
    const [file, setFile] = useState<StatementLine[]>();
    const [review, setReview] = useState<Awaited<ReturnType<typeof previewStatement>>>();
    const wallet = accounts.find(item => item.id === walletId);
    const currency = walletCurrency(wallet, fallback);
    const reset = () => { setReview(undefined); setFile(undefined); setActiveRow(""); setVisible(15); setStatus(""); };

    const chooseFile = () => void run(async () => {
        if (!wallet) throw new Error("Choose a wallet.");
        const raw = await pickFinanceFile();
        if (raw === null) return;
        const statement = parseStatement(raw, order, currency);
        const result = await previewStatement(uid, wallet.id, currency, statement);
        setStatus("");
        setFile(statement);
        setReview(result);
        setVisible(15);
        setActiveRow("");
    });

    const shown = (file ?? []).filter(row => showMatched || !review?.byStatement.has(row.key));
    const confirmed = (file ?? []).filter(row => review?.byStatement.has(row.key)).length;
    const unmatchedLedger = review?.matchesAvailable ? review.ledger.filter(row => !review.byLedger.has(row.key)) : [];
    const label = (value: number) => formatMoney(value, currency) + " " + currency;

    return <>
        <View style={styles.card}>
            <Text style={styles.detail}>Match statement rows to activity already recorded in this account. Suggestions use the same signed amount within three days.</Text>
            <WalletPicker label="Statement account" wallets={accounts} value={walletId} currency={fallback} disabled={busy}
                onChange={id => { setWalletId(id); reset(); }} />
            <Text style={styles.detail}>For dates written as 12/5/2026, select the order your bank uses.</Text>
            <View style={styles.row}>{(["DMY", "MDY"] as const).map(value =>
                <GradientButton key={value} title={value === "DMY" ? "Day / Month / Year" : "Month / Day / Year"} size="sm"
                    variant={order === value ? "primary" : "secondary"} accessibilityState={{ selected: order === value }} disabled={busy} onPress={() => { setOrder(value); reset(); }} />,
            )}</View>
            <GradientButton title="Preview statement CSV" onPress={chooseFile} loading={busy && !file} disabled={!wallet || busy} />
            <GradientButton title="CSV format" size="sm" variant="secondary" onPress={() => setShowFormat(true)} />
        </View>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!!status && <Text accessibilityLiveRegion="polite" style={styles.label}>{status}</Text>}
        {review && file && <>
            <Text accessibilityRole="header" style={styles.label}>{review.matchesAvailable
                ? confirmed + " matched · " + (file.length - confirmed) + " to review"
                : file.length + " statement rows · Match status unavailable"}</Text>
            {review.unavailable.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.error}>
                Could not load {review.unavailable.join(", ")}. Refresh activity to complete the preview.
            </Text>}
            <View style={styles.row}>
                <GradientButton title={showMatched ? "Hide matched" : "Show matched"} size="sm" variant="secondary"
                    disabled={!review.matchesAvailable} onPress={() => { setShowMatched(!showMatched); setVisible(15); }} />
                <GradientButton title="Refresh activity" size="sm" variant="secondary" disabled={busy}
                    onPress={() => void run(async () => setReview(await previewStatement(uid, walletId, currency, file)))} />
                <GradientButton title={showLedger ? "Hide unmatched ledger" : `Unmatched ledger (${unmatchedLedger.length})`}
                    size="sm" variant="secondary" disabled={!review.matchesAvailable} onPress={() => setShowLedger(!showLedger)} />
            </View>
            {showLedger && review.matchesAvailable && <View style={styles.card}>
                {unmatchedLedger.length === 0 && <Text style={styles.detail}>All loaded ledger entries have a match.</Text>}
                {unmatchedLedger.slice(0, visible).map(item => <Text key={item.key} style={styles.detail}>
                    {item.day} · {item.label} · {formatMoney(item.amount, currency)}
                </Text>)}
            </View>}
            {shown.slice(0, visible).map(row => {
                const match = review.byStatement.get(row.key);
                const matchedEntry = match ? review.ledger.find(entry => entry.key === match.ledgerKey) : undefined;
                const candidates = match ? [] : ledgerCandidates(row, unmatchedLedger);
                return <View key={row.key} style={styles.card}>
                    <Text style={styles.label}>{row.description}</Text>
                    <Text style={styles.detail}>{formatDay(row.day)} · {formatMoney(row.amount, currency)} {currency}</Text>
                    {!review.matchesAvailable ? <Text style={styles.detail}>Refresh to check the match status.</Text> : match ? <>
                        <Text style={styles.detail}>Matched{matchedEntry ? " · " + matchedEntry.label : ""}</Text>
                        <GradientButton title="Undo match" variant="secondary" size="sm" disabled={busy} onPress={() =>
                            Alert.alert("Undo this match?", "Return this statement row and recorded entry to review.",
                                [{ text: "Back", style: "cancel" }, { text: "Undo match", onPress: () => void run(async () => {
                                    await undoStatementMatch(uid, match);
                                    setReview(current => {
                                        if (!current) return current;
                                        const byStatement = new Map(current.byStatement);
                                        const byLedger = new Map(current.byLedger);
                                        byStatement.delete(match.statementKey);
                                        byLedger.delete(match.ledgerKey);
                                        return { ...current, byStatement, byLedger };
                                    });
                                    setStatus("Match removed.");
                                }) }])} />
                    </> : candidates.length === 0 ? <Text style={styles.detail}>{review.unavailable.length
                        ? "No match in the activity loaded so far." : "No matching entry found within three days."}</Text>
                    : <GradientButton title={activeRow === row.key ? "Hide possible matches" : `Review ${candidates.length} possible match${candidates.length === 1 ? "" : "es"}`}
                        size="sm" variant="secondary" onPress={() => setActiveRow(activeRow === row.key ? "" : row.key)} />}
                    {activeRow === row.key && candidates.map(candidate => <FinanceRow key={candidate.key}
                        title={candidate.label} icon="link-variant"
                        detail={formatDay(candidate.day) + " · " + statementDayDistance(row.day, candidate.day) + " day(s) apart"}
                        value={label(candidate.amount)} disabled={busy} onPress={() => Alert.alert("Confirm match?",
                            row.description + " · " + formatDay(row.day) + " · " + label(row.amount) + "\n" +
                            candidate.label + " · " + formatDay(candidate.day) + " · " + label(candidate.amount),
                            [{ text: "Back", style: "cancel" }, { text: "Confirm match", onPress: () => void run(async () => {
                                const result = await confirmStatementMatch(uid, walletId, currency, row, candidate);
                                setReview(current => current ? { ...current,
                                    byStatement: new Map(current.byStatement).set(row.key, result),
                                    byLedger: new Map(current.byLedger).set(candidate.key, result),
                                } : current);
                                setActiveRow("");
                                setStatus("Statement row matched.");
                            }) }])} />)}
                </View>;
            })}
            {(shown.length > visible || (showLedger && unmatchedLedger.length > visible)) &&
                <GradientButton title="Show more" size="sm" variant="secondary" onPress={() => setVisible(visible + 15)} />}
        </>}
        <OptionSheet visible={showFormat} title="Statement CSV format" onClose={() => setShowFormat(false)}>
            <FinanceRow title="Date and Description" icon="calendar-outline"
                detail="Use YYYY-MM-DD or select the date order used in the file." />
            <FinanceRow title="Amount, or Debit and Credit" icon="bank-transfer"
                detail="In Amount, use negatives for withdrawals or card purchases and positives for deposits or card payments." />
            <FinanceRow title="Currency (optional)" icon="currency-usd"
                detail="The currency must match the account. Up to 2,000 rows per file." />
        </OptionSheet>
    </>;
}
