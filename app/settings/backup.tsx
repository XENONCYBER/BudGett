import { GradientButton } from "@/components/ui/Button";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { createBackup, importCsv, parseBackup, previewCsv, previewRestore, restoreBackup } from "@/store/backup";
import { parseBudgettCsv, type DateOrder } from "@/store/backup-format";
import { pickFinanceFile } from "@/store/finance-files";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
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
    file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Save Budgett backup" });
}

export default function BackupScreen() {
    const uid = useAuthStore(state => state.user?.uid);
    return <SettingsPage title="Backup and data">{uid && <BackupTools key={uid} uid={uid} />}</SettingsPage>;
}

function BackupTools({ uid }: { uid: string }) {
    const wallets = useAccountStore(state => state.accounts);
    const fallback = useSettingsStore(state => state.currency);
    const [walletId, setWalletId] = useState("");
    const [order, setOrder] = useState<DateOrder>("MDY");
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState<string>();
    const [restore, setRestore] = useState<{ file: ReturnType<typeof parseBackup>; preview: Awaited<ReturnType<typeof previewRestore>> }>();
    const [csv, setCsv] = useState<Awaited<ReturnType<typeof previewCsv>> & { settlements: number; walletId: string; currency: string }>();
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
        <View style={styles.card}>
            <Text style={styles.label}>Personal backup</Text>
            <Text style={styles.detail}>Save wallets, owned transactions, cards, investments, and planning settings as a JSON file. Keep the file private.</Text>
            <GradientButton title="Export personal JSON backup" disabled={busy} onPress={() => void doWork(async () => {
                const file = await createBackup(uid);
                const filename = `budgett-backup-${file.savedAt.slice(0, 10)}.json`;
                await saveFile(JSON.stringify(file), filename);
                setMessage(`${filename} prepared. Check the location you chose to make sure it was saved.`);
            })} />
            <GradientButton title="Preview backup restore" variant="secondary" disabled={busy} onPress={() => void doWork(async () => {
                setRestore(undefined);
                const raw = await pickFinanceFile();
                if (raw === null) return;
                const file = parseBackup(raw, uid);
                setRestore({ file, preview: await previewRestore(uid, file) });
            })} />
            {restore && <>
                <Text style={styles.detail}>
                    {restore.preview.records.accounts.length} wallets · {restore.preview.records.transactions.length} transactions · {restore.preview.records.walletTransfers.length} transfers · {restore.preview.categories.length} categories · {restore.preview.records.recurrences.length + restore.preview.records.categoryBudgets.length} planning entries
                </Text>
                <Text style={styles.detail}>
                    {restore.preview.records.cardStatements.length} card statements · {restore.preview.records.investmentPositions.length} holdings · {restore.preview.records.investmentEvents.length} trades or dividends
                </Text>
                {restore.preview.missingWallet > 0 && <Text style={styles.detail}>{restore.preview.missingWallet} entries will be skipped because their wallet is unavailable or uses a different currency.</Text>}
                <Text style={styles.detail}>Restore fills missing personal records for the account that created the backup. Existing wallet balances stay as recorded. Recovered wallets use their saved balances. Shared splits and settlements are outside the restore.</Text>
                <GradientButton title="Cancel restore preview" variant="secondary" disabled={busy} onPress={() => setRestore(undefined)} />
                <GradientButton title="Restore missing records" disabled={busy} onPress={() => Alert.alert(
                    "Restore these records?", "Existing records take priority. Restored history in existing wallets does not change their balances.",
                    [{ text: "Cancel" }, { text: "Restore", onPress: () => void doWork(async () => {
                        const restored = await restoreBackup(uid, restore.file);
                        setRestore(undefined);
                        Alert.alert("Restore complete", `${restored} records restored.`);
                    }) }],
                )} />
            </>}
        </View>
        <View style={styles.card}>
            <Text style={styles.label}>Import transactions from CSV</Text>
            <Text style={styles.detail}>This creates new transactions and changes the selected account balance. To match a bank statement with existing entries, use Reconcile a statement in Accounts.</Text>
            <WalletPicker label="Import into" value={walletId} wallets={eligible} currency={fallback} disabled={busy}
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
                setCsv({ ...await previewCsv(uid, wallet.id, parsed.entries), settlements: parsed.skippedSettlements, walletId: wallet.id, currency });
            })} />
            {csv && wallet && csv.walletId === wallet.id && csv.currency === currency && <>
                <Text style={styles.label}>{csv.newEntries.length} new · {csv.duplicates} duplicates · {csv.settlements} settlements skipped</Text>
                {csv.newEntries.slice(0, 5).map((item, index) => <Text style={styles.detail} key={index}>{item.day} · {item.title} · {format(item.amount)}</Text>)}
                <Text style={styles.detail}>Balance change · {wallet.name} · {format(csv.newEntries.reduce((sum, item) => sum + item.amount, 0))} {currency}</Text>
                <GradientButton title="Import new transactions" disabled={busy || !csv.newEntries.length} onPress={() => Alert.alert(
                    "Import these transactions?", `New entries will change the balance in ${wallet.name}.`,
                    [{ text: "Cancel" }, { text: "Import", onPress: () => void doWork(async () => {
                        const total = await importCsv(uid, wallet.id, csv.newEntries);
                        setCsv(undefined);
                        Alert.alert("Import complete", `${total} transactions imported.`);
                    }) }],
                )} />
            </>}
        </View>
        {message && <Text accessibilityLiveRegion="polite" style={styles.detail}>{message}</Text>}
        {busy && <Text accessibilityLiveRegion="polite" style={styles.detail}>Working…</Text>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </>;
}
