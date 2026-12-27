import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input } from "@/components/ui/Input";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { Colors } from "@/constants/theme";
import { ACCOUNT_ICONS, useAccountStore, type Account } from "@/store/account-store";
import { CURRENCIES, formatMoney, isCurrency, type CurrencyCode } from "@/store/currency";
import { canLinkMethod } from "@/store/finance-accounts";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";

const types: [Account["type"], string][] = [
    ["bank", "Bank account"], ["cash", "Cash"], ["upi", "UPI wallet"],
    ["credit", "Credit card"], ["broker", "Broker account"], ["custom", "Other wallet"],
];

const colors = [
    ["Lavender", Colors.primary.main], ["Green", Colors.income], ["Blue", Colors.categoryColors.travel],
    ["Peach", Colors.tertiary.main], ["Pink", Colors.categoryColors.shopping], ["Sky", Colors.categoryColors.transport],
] as const;

function closeAccount() {
    if (router.canGoBack()) router.back();
    else router.replace("/settings/accounts");
}

export default function AccountScreen() {
    const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
    const account = useAccountStore(state => state.accounts.find(item => item.id === id));
    const snapshot = useAccountStore(state => state.accountSnapshot);
    if (id === "new") {
        return <AccountForm key="new" kind={types.find(([type]) => type === kind)?.[0]} />;
    }
    if (account) return <AccountForm key={account.id} account={account} />;

    return <SettingsPage title="Account">
        {!snapshot ? <ActivityIndicator accessibilityLabel="Loading account" color={Colors.primary.main} /> :
            <Text style={styles.detail}>{snapshot.fromCache
                ? "Could not confirm this account. Check your connection and try again."
                : "This account is no longer available."}</Text>}
        <GradientButton title="View accounts" variant="secondary" onPress={() => router.replace("/settings/accounts")} />
    </SettingsPage>;
}

function AccountForm({ account, kind }: { account?: Account; kind?: Account["type"] }) {
    const fallback = useSettingsStore(state => state.currency);
    const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
    const count = useAccountStore(state => state.accounts.length);
    const [name, setName] = useState(account?.name ?? "");
    const [purpose, setPurpose] = useState(account?.purpose ?? "");
    const [type, setType] = useState(account?.type ?? kind ?? "bank");
    const [currency, setCurrency] = useState<CurrencyCode>(account?.currency ?? fallback);
    const [originalBalance] = useState(account?.balance);
    const [balance, setBalance] = useState(String((originalBalance ?? 0) * (type === "credit" ? -1 : 1)));
    const [limit, setLimit] = useState(account?.creditLimit?.toString() ?? "");
    const [color, setColor] = useState<string>(account?.color ?? Colors.primary.main);
    const [showColors, setShowColors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [issue, setIssue] = useState<string>();
    const pending = useRef(false);

    const run = async (work: () => Promise<unknown>, close = false) => {
        if (pending.current) return;
        pending.current = true;
        setSaving(true);
        setIssue(undefined);
        try {
            await work();
            if (close) closeAccount();
        } catch (error) {
            setIssue(error instanceof Error ? error.message : "Could not update the account. Try again.");
        } finally {
            pending.current = false;
            setSaving(false);
        }
    };

    const save = () => {
        if (!name.trim()) { setIssue("Enter an account name."); return; }
        const value = Number(balance.trim().replace(",", ".")) * (type === "credit" ? -1 : 1);
        if (!balance.trim() || !Number.isFinite(value)) { setIssue("Enter a valid balance."); return; }
        const parsedLimit = Number(limit.trim().replace(",", "."));
        if (type === "credit" && (!account || limit.trim()) && (!Number.isFinite(parsedLimit) || parsedLimit <= 0)) {
            setIssue("Enter a credit limit greater than zero.");
            return;
        }
        const patch = {
            name: name.trim(), purpose: purpose.trim(), currency, type, color,
            icon: account?.type === type ? account.icon : ACCOUNT_ICONS[type],
            ...(type === "credit" && limit.trim() ? { creditLimit: parsedLimit } : {}),
        };

        if (!account) {
            void run(() => useAccountStore.getState().addAccount({ ...patch, balance: value, isDefault: false }), true);
            return;
        }
        const changed = value !== originalBalance;
        const commit = () => void run(() => useAccountStore.getState().updateAccount(account.id,
            { ...patch, ...(changed ? { balance: value } : {}) }, originalBalance), true);
        if (changed) {
            const fmt = (amount: number) => formatMoney(type === "credit" ? -amount : amount, currency);
            Alert.alert("Change recorded balance?", `This changes the account from ${fmt(originalBalance ?? 0)} to ${fmt(value)} ${currency}. Existing transactions stay in your history.`,
                [{ text: "Cancel", style: "cancel" }, { text: "Change balance", onPress: commit }]);
        } else commit();
    };

    const remove = () => {
        if (!account) return;
        if (useAccountStore.getState().accounts.length <= 1) { setIssue("Keep at least one account in Budgett."); return; }
        Alert.alert("Remove account?", `${account.name} will be deleted. Only zero-balance accounts without linked history can be removed.`,
            [{ text: "Cancel", style: "cancel" }, {
                text: "Remove", style: "destructive",
                onPress: () => void run(() => useAccountStore.getState().deleteAccount(account.id), true),
            }]);
    };

    return <SettingsPage title={account ? account.name : "Add account"}>
        {account && <View>
            <FinanceRow title={type === "credit" ? "Record card repayment" : "Record transfer"} icon="swap-horizontal" disabled={saving}
                onPress={() => router.push({
                    pathname: "/settings/accounts/transfers",
                    params: type === "credit" ? { to: account.id } : { from: account.id },
                })} />
            {type === "credit" && <FinanceRow title="Card statements" icon="credit-card-outline" disabled={saving}
                onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "cards", wallet: account.id } })} />}
            {type === "broker" && <FinanceRow title="Investments" icon="chart-line" disabled={saving}
                onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "portfolio" } })} />}
            {!["credit", "broker"].includes(type) && <FinanceRow title="Record transaction" icon="plus" disabled={saving}
                onPress={() => router.push({ pathname: "/transaction/create", params: { account: account.id } })} />}
            {canLinkMethod(account) && <FinanceRow title="Linked payment methods" icon="contactless-payment" disabled={saving}
                onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "methods", wallet: account.id } })} />}
            <FinanceRow title="Reconcile a statement" icon="playlist-check" disabled={saving}
                onPress={() => router.push({ pathname: "/settings/accounts/reconcile", params: { wallet: account.id } })} />
        </View>}

        <Text accessibilityRole="header" style={styles.label}>Account details</Text>
        <Input label="Account name" placeholder="e.g. Salary account" value={name} onChangeText={setName} editable={!saving} />
        <Input label="Purpose (optional)" placeholder="e.g. Bills or savings" maxLength={40} value={purpose} onChangeText={setPurpose} editable={!saving} />
        <Text style={styles.label}>Account type</Text>
        <View style={styles.row}>
            {types.filter(([value]) => !account || (["credit", "broker"].includes(account.type)
                ? value === account.type : !["credit", "broker"].includes(value))).map(([value, label]) => (
                <GradientButton key={value} title={label} size="sm" variant={value === type ? "primary" : "secondary"}
                    accessibilityState={{ selected: type === value }} disabled={saving}
                    onPress={() => { if (value !== type && (value === "credit" || type === "credit")) setBalance("0"); setType(value); }} />
            ))}
        </View>
        {type === "upi" && <Text style={styles.detail}>Use a UPI wallet for its own balance. Link UPI funded by a bank account in Payment methods.</Text>}
        {type === "broker" && <Text style={styles.detail}>Enter uninvested broker cash here. Add holdings in Investments.</Text>}
        <Text style={styles.label}>Currency</Text>
        {isCurrency(account?.currency) ? <Text style={styles.detail}>{currency} · {CURRENCIES[currency].name} · Fixed</Text> : <>
            <View style={styles.row}>{(Object.keys(CURRENCIES) as CurrencyCode[]).map(code => (
                <GradientButton key={code} title={code} size="sm" variant={currency === code ? "primary" : "secondary"}
                    accessibilityState={{ selected: code === currency }} disabled={saving} onPress={() => setCurrency(code)} />
            ))}</View>
            <Text style={styles.detail}>{account
                ? "Choose the currency already used for this account and its history. It stays fixed once saved."
                : "The account keeps this currency once created."}</Text>
        </>}
        <Input label={`${type === "credit" ? "Current amount owed" : account ? "Recorded balance" : "Opening balance"} (${currency})`}
            value={balance} onChangeText={setBalance} editable={!saving} keyboardType="decimal-pad" />
        {type === "credit" && <Input label={`Credit limit (${currency})`} value={limit} onChangeText={setLimit}
            editable={!saving} keyboardType="decimal-pad" placeholder="0.00" />}
        <GradientButton title={showColors ? "Hide account colors" : "Account color"} size="sm" variant="secondary"
            accessibilityState={{ expanded: showColors }} disabled={saving} onPress={() => setShowColors(value => !value)} />
        {showColors && <View style={styles.row}>{colors.map(([label, value]) => (
            <GradientButton key={value} title={label} variant="secondary" size="sm" disabled={saving}
                accessibilityState={{ selected: color === value }}
                icon={<MaterialCommunityIcons name={color === value ? "check-circle" : "circle"} size={18} color={value} />}
                onPress={() => setColor(value)} />
        ))}</View>}
        {issue && <Text accessibilityLiveRegion="polite" style={styles.error}>{issue}</Text>}
        <GradientButton title={account ? "Save account" : "Create account"} loading={saving} onPress={save} />
        {account && <View style={styles.section}>
            {account.type !== "broker" && ((defaultAccountId ? defaultAccountId === account.id : account.isDefault) ?
                <Text style={styles.detail}>Default for new transactions</Text> :
                <GradientButton title="Use for new transactions" size="sm" variant="secondary" disabled={saving}
                    onPress={() => useSettingsStore.getState().setDefaultAccountId(account.id)} />)}
            {count > 1 && <GradientButton title="Remove account" size="sm" variant="error" disabled={saving} onPress={remove} />}
        </View>}
    </SettingsPage>;
}
