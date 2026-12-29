import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { createBackup, importCsv, parseBackup, previewCsv, previewRestore, restoreBackup } from "@/store/backup";
import { parseBudgettCsv, type DateOrder } from "@/store/backup-format";
import { pickFinanceFile } from "@/store/finance-files";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Platform, Text, View } from "react-native";

async function saveFile(content: string, filename: string) {
    if (Platform.OS === "web") {
        const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
        const download = document.createElement("a");
        download.href = url;
        download.download = filename;
        download.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
    }
    const [{ File, Paths }, Sharing] = await Promise.all([import("expo-file-system"), import("expo-sharing")]);
    if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is unavailable on this device.");
    const file = new File(Paths.cache, filename);
    file.create();
    try {
        file.write(content);
        await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Save Budgett backup" });
    } catch (error) {
        if (file.exists) file.delete();
        throw error;
    }
}

export default function BackupScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    return <SettingsPage title="Backup and data">{uid && <BackupTools key={uid} uid={uid} />}</SettingsPage>;
}

function BackupTools({ uid }: { uid: string }) {
    const styles = useSettingsPageStyles();
    const wallets = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [walletId, setWalletId] = useState("");
    const [order, setOrder] = useState<DateOrder>("MDY");
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState<string>();
    const [restore, setRestore] = useState<{ file: ReturnType<typeof parseBackup>; preview: Awaited<ReturnType<typeof previewRestore>> }>();
    const [csv, setCsv] = useState<Awaited<ReturnType<typeof previewCsv>> & { settlements: number; walletId: string }>();
    const eligible = wallets.filter(item => item.type !== "broker");
    const wallet = eligible.find(item => item.id === walletId);
    const currency = walletCurrency(wallet, fallback);
    const format = (amount: number) => formatMoney(amount, currency);
    const doWork = async (work: () => Promise<void>) => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError(undefined);
        setMessage("");
        try { await work(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Could not finish. Try again to check what remains."); }
        finally { pending.current = false; setBusy(false); }
    };

    return <>
        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Activity and statements</Text>
            <FinanceRow title="Export Activity CSV" detail="Download the visible month or matching history from Activity."
                icon="file-delimited-outline" disabled={busy} onPress={() => router.push("/(tabs)/activity")} />
            <FinanceRow title="Reconcile a bank statement" detail="Match a statement with entries already in an account."
                icon="file-check-outline" disabled={busy} onPress={() => router.push("/settings/accounts/reconcile")} />
        </View>
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.label}>Personal JSON backup</Text>
            <Text style={styles.detail}>Save wallets, personal transactions, cards, investments, and planning settings. Shared splits and settlements are outside this backup. Store the file somewhere private.</Text>
            <GradientButton title="Export personal JSON backup" disabled={busy} onPress={() => void doWork(async () => {
                const file = await createBackup(uid);
                const filename = `budgett-backup-${file.savedAt.replace(/[.:]/g, "-")}.json`;
                await saveFile(JSON.stringify(file), filename);
                setMessage("Backup file prepared. Check the destination you chose to verify that it saved.");
            })} />
        </View>
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.label}>Restore a personal backup</Text>
            <Text style={styles.detail}>Choose a Budgett JSON backup from this sign-in account. Preview which records can be filled in before restoring.</Text>
            <GradientButton title="Choose JSON and preview" variant="secondary" disabled={busy} onPress={() => void doWork(async () => {
                setRestore(undefined);
                const raw = await pickFinanceFile();
                if (raw === null) return;
                const file = parseBackup(raw, uid);
                setRestore({ file, preview: await previewRestore(uid, file) });
            })} />
            {restore && <>
                <Text accessibilityLiveRegion="polite" style={styles.label}>{restore.preview.additions} to add · {restore.preview.duplicates} already present</Text>
                <Text style={styles.detail}>
                    {restore.preview.records.accounts.length} wallets · {restore.preview.records.transactions.length} transactions · {restore.preview.records.walletTransfers.length} transfers · {restore.preview.categories.length} categories · {restore.preview.records.recurrences.length + restore.preview.records.categoryBudgets.length} planning entries
                </Text>
                <Text style={styles.detail}>
                    {restore.preview.records.cardStatements.length} card statements · {restore.preview.records.investmentPositions.length} holdings · {restore.preview.records.investmentEvents.length} trades or dividends
                </Text>
                <Text style={styles.detail}>
                    {restore.preview.records.paymentMethods.length + restore.preview.records.paymentTags.length} payment methods or labels · {restore.preview.records.statementMatches.length} statement links
                </Text>
                <Text style={styles.detail}>{restore.preview.unavailable} unavailable or incompatible · {restore.preview.outsideScope} outside personal backup scope</Text>
                <Text style={styles.detail}>Existing wallet balances stay as recorded. Recovered wallets use their saved balances.</Text>
                <GradientButton title="Cancel restore preview" variant="secondary" disabled={busy} onPress={() => setRestore(undefined)} />
                <GradientButton title="Restore missing records" disabled={busy || !restore.preview.additions} onPress={() => Alert.alert(
                    "Restore these records?", "Only missing personal records will be added. Recovered wallets start at the balances saved in this file.",
                    [{ text: "Cancel" }, { text: "Restore", onPress: () => void doWork(async () => {
                        setRestore(undefined);
                        const restored = await restoreBackup(uid, restore.file);
                        setMessage(`Restore complete. ${restored} records added.`);
                    }) }],
                )} />
            </>}
        </View>
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.label}>Import transactions from CSV</Text>
            <Text style={styles.detail}>Import adds income and expenses to one account and updates its balance. Choose a CSV with Date, Title, Category, Type, and Amount columns.</Text>
            <AccountDropdown label="Import into" value={walletId} wallets={eligible} currency={fallback} disabled={busy}
                onChange={id => { setWalletId(id); setCsv(undefined); }} />
            <Text style={styles.detail}>For dates such as 12/5/2026, choose the order used in the file.</Text>
            <View style={styles.row}>
                {(["MDY", "DMY"] as const).map(item => <GradientButton key={item} size="sm" title={item === "MDY" ? "Month / Day / Year" : "Day / Month / Year"}
                    variant={order === item ? "primary" : "secondary"} accessibilityState={{ selected: order === item }} disabled={busy}
                    onPress={() => { setOrder(item); setCsv(undefined); }} />)}
            </View>
            <GradientButton title="Choose CSV and preview" disabled={busy || !wallet} onPress={() => void doWork(async () => {
                setCsv(undefined);
                if (!wallet) return;
                const raw = await pickFinanceFile();
                if (raw === null) return;
                const parsed = parseBudgettCsv(raw, order);
                setCsv({ ...await previewCsv(uid, wallet.id, parsed.entries), settlements: parsed.skippedSettlements, walletId: wallet.id });
            })} />
            {csv && wallet && csv.walletId === wallet.id && csv.currency === currency && <>
                <Text accessibilityLiveRegion="polite" style={styles.label}>{csv.newEntries.length} new · {csv.duplicates} duplicates · {csv.settlements} settlements skipped</Text>
                {csv.newEntries.slice(0, 5).map((item, index) => <Text style={styles.detail} key={index}>{item.day} · {item.title} · {format(item.amount)}</Text>)}
                {csv.newEntries.length > 5 && <Text style={styles.detail}>Showing the first five new entries.</Text>}
                <Text style={styles.detail}>Destination · {wallet.name} · {csv.currency}</Text>
                <Text style={styles.detail}>Balance change · {format(csv.newEntries.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100)} {csv.currency}</Text>
                <GradientButton title="Import new transactions" disabled={busy || !csv.newEntries.length} onPress={() => Alert.alert(
                    "Import these transactions?", `Add the new entries to ${wallet.name} in ${csv.currency} and update its balance?`,
                    [{ text: "Cancel" }, { text: "Import", onPress: () => void doWork(async () => {
                        setCsv(undefined);
                        const total = await importCsv(uid, wallet.id, csv.newEntries, csv.currency);
                        setMessage(`Import complete. ${total} transactions added to ${wallet.name}.`);
                    }) }],
                )} />
            </>}
        </View>
        {!!message && <Text accessibilityLiveRegion="polite" style={styles.detail}>{message}</Text>}
        {busy && <Text accessibilityLiveRegion="polite" style={styles.detail}>Working…</Text>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </>;
}
