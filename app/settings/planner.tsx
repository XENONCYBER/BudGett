import { GradientButton } from "@/components/ui/Button";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { CURRENCIES, entryCurrency, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { Input } from "@/components/ui/Input";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { Categories, Colors } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { formatDay, dayKey, type Frequency } from "@/store/planner-dates";
import { advanceRecurrence, changeRecurrenceWallet, removePlannerEntry, saveBudget, saveRecurrence, usePlanner, type CategoryBudget, type Recurrence } from "@/store/planner";
import { useSettingsStore } from "@/store/settings-store";
import { useMonthTransactions } from "@/store/use-month-transactions";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Text, View } from "react-native";

function CategoryChoices({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
    const custom = useCategoryStore(state => state.customCategories);
    const items = [...Object.entries(Categories).map(([id, x]) => ({ id, name: x.label })), ...custom];
    return (
        <View style={styles.row}>
            {items.map(item => <GradientButton key={item.id} size="sm" variant={selected === item.id ? "primary" : "secondary"}
                accessibilityState={{ selected: selected === item.id }} title={item.name} onPress={() => onSelect(item.id)} />)}
        </View>
    );
}

export default function PlannerScreen() {
    const { tab } = useLocalSearchParams<{ tab?: string }>();
    const [section, setSection] = useState(tab === "budgets" ? "budgets" : "recurring");
    const uid = useAuthStore(state => state.user?.uid);
    return (
        <SettingsPage title="Planning">
            <View style={styles.row}>
                <GradientButton title="Recurring" size="sm" accessibilityState={{ selected: section === "recurring" }} variant={section === "recurring" ? "primary" : "secondary"} onPress={() => setSection("recurring")} />
                <GradientButton title="Budgets" size="sm" accessibilityState={{ selected: section === "budgets" }} variant={section === "budgets" ? "primary" : "secondary"} onPress={() => setSection("budgets")} />
            </View>
            {uid && (section === "recurring" ? <RecurringSection key={uid} uid={uid} /> : <BudgetSection key={uid} uid={uid} />)}
        </SettingsPage>
    );
}

function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const running = useRef(false);
    const action = async (work: () => Promise<void>) => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError(undefined);
        try { await work(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Please try again."); }
        finally { running.current = false; setBusy(false); }
    };
    return { busy, error, action };
}

function RecurringSection({ uid }: { uid: string }) {
    const saved = usePlanner<Recurrence>(uid, "recurrences");
    const accounts = useAccountStore(state => state.accounts);
    const currency = useSettingsStore(state => state.currency);
    const [walletAction, setWalletAction] = useState<string>();
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Recurrence>();
    const [title, setTitle] = useState("");
    const [amount, setAmount] = useState("");
    const [type, setType] = useState<Recurrence["type"]>("expense");
    const [walletId, setWallet] = useState("");
    const [category, setCategory] = useState("other");
    const [frequency, setFrequency] = useState<Frequency>("monthly");
    const today = dayKey(new Date());
    const [nextDue, setNextDue] = useState(today);
    const { busy, error, action } = useAction();
    const openForm = (entry?: Recurrence) => {
        setEditing(entry);
        setTitle(entry?.title ?? "");
        setAmount(entry ? String(entry.amount) : "");
        setType(entry?.type ?? "expense");
        setWallet(entry?.walletId ?? accounts[0]?.id ?? "");
        setCategory(entry?.category ?? "other");
        setFrequency(entry?.frequency ?? "monthly");
        setNextDue(entry?.nextDue ?? today);
        setShowForm(true);
    };

    return <>
        <Text style={styles.detail}>Track bills and income. Confirm each due entry before it changes a wallet balance.</Text>
        <GradientButton title="Add recurring entry" disabled={busy} onPress={() => openForm()} />
        {showForm && <View style={styles.card}>
            <Input label="Name" value={title} onChangeText={setTitle} maxLength={100} />
            <WalletPicker label={type === "income" ? "Deposit into wallet" : "Pay from wallet"} value={walletId}
                wallets={accounts} currency={currency} disabled={busy} onChange={id => {
                    const before = walletCurrency(accounts.find(wallet => wallet.id === walletId), currency);
                    const after = walletCurrency(accounts.find(wallet => wallet.id === id), currency);
                    if (before !== after) setAmount("");
                    setWallet(id);
                }} />
            <Input label={`Amount (${walletCurrency(accounts.find(wallet => wallet.id === walletId), currency)})`}
                value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            <View style={styles.row}>
                {(["expense", "income"] as const).map(value => <GradientButton key={value} size="sm" title={value === "expense" ? "Expense" : "Income"}
                    variant={type === value ? "primary" : "secondary"} onPress={() => setType(value)} />)}
            </View>
            <Input label="Next due date (YYYY-MM-DD)" value={nextDue} onChangeText={setNextDue} maxLength={10} />
            <View style={styles.row}>
                {(["weekly", "monthly", "yearly"] as const).map(value => <GradientButton key={value} size="sm" title={value}
                    variant={frequency === value ? "primary" : "secondary"} onPress={() => setFrequency(value)} />)}
            </View>
            <Text style={styles.label}>Category</Text>
            <CategoryChoices selected={category} onSelect={setCategory} />
            <View style={styles.row}>
                <GradientButton title="Cancel" variant="secondary" disabled={busy} onPress={() => setShowForm(false)} />
                <GradientButton title="Save" loading={busy} disabled={!walletId} onPress={() => void action(async () => {
                    await saveRecurrence(uid, { title, amount: Number(amount), type, walletId, category, frequency, nextDue,
                        currency: walletCurrency(accounts.find(wallet => wallet.id === walletId), currency) }, editing);
                    setShowForm(false);
                })} />
            </View>
        </View>}
        {(error || saved?.error) && <Text accessibilityRole="alert" style={styles.error}>{error || saved?.error}</Text>}
        {!saved ? <Text style={styles.detail}>Loading recurring entries…</Text> : !saved.entries.length && !saved.error && <Text style={styles.detail}>No recurring entries yet.</Text>}
        {saved?.entries.slice().sort((a, b) => a.nextDue.localeCompare(b.nextDue)).map(item => {
            const wallet = accounts.find(account => account.id === item.walletId);
            const code = walletCurrency(item, walletCurrency(wallet, currency));
            return (
            <View key={item.id} style={styles.card}>
                <Text style={styles.label}>{item.title}</Text>
                <Text style={styles.detail}>{formatMoney(item.amount, code)} · {item.type} · {item.frequency}</Text>
                <Text style={styles.detail}>{item.type === "income" ? "Deposits into" : "Paid from"} {wallet?.name ?? "an unavailable wallet"}</Text>
                {walletAction === item.id && <WalletPicker label="Change wallet" value={item.walletId} wallets={accounts} initiallyOpen
                    currency={currency} disabled={busy} onChange={id => void action(async () => {
                        await changeRecurrenceWallet(uid, item.id, id);
                        setWalletAction(undefined);
                    })} />}
                <Text style={styles.detail}>{item.nextDue < today ? "Overdue · " : item.nextDue === today ? "Due today · " : "Next · "}{formatDay(item.nextDue)}</Text>
                <View style={styles.row}>
                    {item.nextDue <= today && <>
                        <GradientButton title="Record entry" size="sm" disabled={busy || !wallet} onPress={() => Alert.alert("Record scheduled entry?",
                            `${formatMoney(item.amount, code)} ${code} ${item.type === "income" ? "into" : "from"} ${wallet?.name ?? "the account"}`,
                            [{ text: "Cancel", style: "cancel" }, { text: "Record", onPress: () => void action(async () => {
                                await advanceRecurrence(uid, item.id, item.nextDue, true);
                                Alert.alert("Entry recorded", "The wallet balance and schedule are updated.");
                            }) }])} />
                        <GradientButton title="Skip this occurrence" variant="secondary" size="sm" disabled={busy} onPress={() => void action(() => advanceRecurrence(uid, item.id, item.nextDue, false))} />
                    </>}
                    <GradientButton title={walletAction === item.id ? "Close wallet picker" : "Change wallet"} variant="secondary"
                        size="sm" disabled={busy} onPress={() => setWalletAction(walletAction === item.id ? undefined : item.id)} />
                    <GradientButton title="Edit" variant="secondary" size="sm" disabled={busy} onPress={() => openForm(item)} />
                    <GradientButton title="Remove" variant="secondary" size="sm" disabled={busy} onPress={() => Alert.alert(
                        "Remove recurring entry?", "Entries already recorded stay in your history.",
                        [{ text: "Cancel" }, { text: "Remove", style: "destructive", onPress: () => void action(() => removePlannerEntry(uid, "recurrences", item.id)) }],
                    )} />
                </View>
            </View>
        ); })}
    </>;
}

function BudgetSection({ uid }: { uid: string }) {
    const saved = usePlanner<CategoryBudget>(uid, "categoryBudgets");
    const custom = useCategoryStore(state => state.customCategories);
    const fallback = useSettingsStore(state => state.currency);
    const [chosenCurrency, setChosenCurrency] = useState<CurrencyCode>();
    const currency = chosenCurrency ?? fallback;
    const wallets = useAccountStore(state => state.accounts);
    const walletMap = new Map(wallets.map(wallet => [wallet.id, wallet]));
    const currentBudgets = saved?.entries.filter(item => walletCurrency(item, fallback) === currency);
    const format = (value: number) => formatMoney(value, currency);
    const [month, setMonth] = useState(() => new Date());
    const [category, setCategory] = useState("food");
    const [limit, setLimit] = useState("");
    const [showForm, setShowForm] = useState(false);
    const { transactions, complete, error: totalsError } = useMonthTransactions(month);
    const { action, busy, error } = useAction();
    const spending = new Map<string, number>();
    for (const entry of transactions ?? []) {
        if (entry.createdBy !== uid || entry.type !== "expense" || entryCurrency(entry, walletMap, fallback) !== currency) continue;
        spending.set(entry.category, (spending.get(entry.category) ?? 0) + Math.round(Math.abs(entry.amount) * 100));
    }
    const adjust = (offset: number) => setMonth(previous => new Date(previous.getFullYear(), previous.getMonth() + offset, 1));
    const label = (id: string) => custom.find(item => item.id === id)?.name || Categories[id as keyof typeof Categories]?.label || "Custom category";
    return <>
        <Text style={styles.detail}>Limits repeat each month. Choose the currency whose spending you want to track.</Text>
        <View style={styles.row}>
            {(Object.keys(CURRENCIES) as CurrencyCode[]).map(code => <GradientButton key={code} title={code} size="sm"
                variant={code === currency ? "primary" : "secondary"} disabled={busy}
                onPress={() => { setChosenCurrency(code); setShowForm(false); setLimit(""); }} />)}
        </View>
        <View style={styles.row}>
            <GradientButton title="Previous" size="sm" variant="secondary" onPress={() => adjust(-1)} />
            <Text style={styles.label}>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Text>
            <GradientButton title="Next" size="sm" variant="secondary" onPress={() => adjust(1)} />
        </View>
        <GradientButton title={showForm ? "Close budget editor" : "Set category limit"} onPress={() => setShowForm(!showForm)} />
        {showForm && <View style={styles.card}>
            <CategoryChoices selected={category} onSelect={id => {
                setCategory(id);
                setLimit(String(currentBudgets?.find(item => item.category === id)?.amount ?? ""));
            }} />
            <Input label="Monthly limit" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" />
            <GradientButton title="Save limit" loading={busy} onPress={() => void action(async () => {
                await saveBudget(uid, { category, amount: Number(limit), currency }, currentBudgets?.find(item => item.category === category)?.id);
                setShowForm(false);
            })} />
        </View>}
        {(error || saved?.error || totalsError) && <Text accessibilityRole="alert" style={styles.error}>{error || saved?.error || "Could not load monthly totals."}</Text>}
        {!saved && <Text style={styles.detail}>Loading limits…</Text>}
        {currentBudgets?.map(item => {
            const spent = (spending.get(item.category) ?? 0) / 100;
            const remaining = Math.round((item.amount - spent) * 100) / 100;
            const percent = Math.min(100, Math.max(0, (spent / item.amount) * 100));
            return <View key={item.id} style={styles.card}>
                <Text accessibilityRole="header" style={styles.label}>{label(item.category)} · {currency}</Text>
                <Text style={styles.detail}>{complete && !totalsError ? `${format(spent)} spent of ${format(item.amount)}` : totalsError ? "Spending unavailable." : "Loading spending…"}</Text>
                {complete && !totalsError && <>
                    <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
                        style={{ height: 6, borderRadius: 3, backgroundColor: Colors.surface.containerHighest }}>
                        <View style={{ height: 6, width: `${percent}%`, borderRadius: 3, backgroundColor: remaining < 0 ? Colors.error : Colors.primary.main }} />
                    </View>
                    <Text style={remaining < 0 ? styles.error : styles.detail}>{remaining < 0 ? `${format(-remaining)} over limit` : `${format(remaining)} left`}</Text>
                </>}
                <View style={styles.row}>
                    <GradientButton title="View spending" variant="secondary" size="sm" onPress={() => router.push({
                        pathname: "/category/[key]", params: { key: item.category, flow: "outgoing", currency,
                            from: new Date(month.getFullYear(), month.getMonth(), 1).toISOString(),
                            to: new Date(month.getFullYear(), month.getMonth() + 1, 1, 0, 0, 0, -1).toISOString(), owned: "1" },
                    })} />
                    <GradientButton title="Edit limit" variant="secondary" size="sm" onPress={() => { setCategory(item.category); setLimit(String(item.amount)); setShowForm(true); }} />
                    <GradientButton title="Remove" variant="secondary" size="sm" disabled={busy} onPress={() => Alert.alert(
                        "Remove this budget?", "Your transactions stay in your history.",
                        [{ text: "Cancel" }, { text: "Remove", style: "destructive", onPress: () => void action(() => removePlannerEntry(uid, "categoryBudgets", item.id)) }],
                    )} />
                </View>
            </View>;
        })}
    </>;
}
