import { cardBalanceLabel, holdingsNote, MethodStrip, statementNote } from "@/components/finance/AccountStrip";
import { BalanceHero } from "@/components/finance/BalanceHero";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { useColors } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { Input } from "@/components/ui/Input";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { ACCOUNT_ICONS, ACCOUNT_ICON_CHOICES, getValidAccountIcon, useAccountStore, type Account } from "@/store/account-store";
import { accountTypeLabels, unpaidStatements } from "@/store/account-overview";
import { useAuthStore } from "@/store/auth-store";
import { CURRENCIES, formatMoney, isCurrency, walletCurrency, type CurrencyCode } from "@/store/currency";
import { canLinkMethod, useFinanceRecords, type CardStatement, type PaymentMethod } from "@/store/finance-accounts";
import type { InvestmentPosition } from "@/store/investments";
import { dayKey } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Text, View } from "react-native";

const types = Object.entries(accountTypeLabels) as [Account["type"], string][];

const colors = [
    ["Lavender", "#D0BCFF"], ["Green", "#A6D48E"], ["Blue", "#A9C7FF"],
    ["Peach", "#FFB68F"], ["Pink", "#F5B7CE"], ["Sky", "#8FCDE6"],
] as const;


function closeAccount() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/accounts");
}

export default function AccountScreen() {
    const Colors = useColors();
    const styles = useSettingsPageStyles();
    const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
    const account = useAccountStore(state => state.accounts.find(item => item.id === id));
    const snapshot = useAccountStore(state => state.accountSnapshot);
    const uid = useAuthStore(state => state.user?.uid);
    if (id === "new") {
        return <AccountForm key="new" kind={types.find(([type]) => type === kind)?.[0]} />;
    }
    if (uid && snapshot?.uid === uid && account) return <AccountDetail key={account.id} account={account} uid={uid} />;

    return <SettingsPage title="Account" backFallback="/(tabs)/accounts" browseAdd>
        {!snapshot ? <ActivityIndicator accessibilityLabel="Loading account" color={Colors.primary.main} /> :
            <Text style={styles.detail}>{snapshot.fromCache
                ? "Could not confirm this account. Check your connection and try again."
                : "This account is no longer available."}</Text>}
        <GradientButton title="View accounts" variant="secondary" onPress={() => router.replace("/(tabs)/accounts")} />
    </SettingsPage>;
}

function AccountDetail({ account, uid }: { account: Account; uid: string }) {
    const colors = useColors();
    const styles = useSettingsPageStyles();
    const focused = useIsFocused();
    const fallback = useSettingsStore(state => state.currency);
    const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
    const count = useAccountStore(state => state.accounts.length);
    const [editing, setEditing] = useState(false);
    const { run, busy, error } = useFinanceAction();
    const credit = account.type === "credit";
    const broker = account.type === "broker";
    const linkable = canLinkMethod(account);
    const code = walletCurrency(account, fallback);
    const isDefault = defaultAccountId ? defaultAccountId === account.id : account.isDefault;
    const owner = focused && !editing ? uid : undefined;
    const methods = useFinanceRecords<PaymentMethod>(linkable ? owner : undefined, "paymentMethods");
    const statements = useFinanceRecords<CardStatement>(credit ? owner : undefined, "cardStatements");
    const holdings = useFinanceRecords<InvestmentPosition>(broker ? owner : undefined, "investmentPositions");
    const linked = methods?.items.filter(item => item.walletId === account.id && !item.archived) ?? [];
    const due = unpaidStatements(statements?.items.filter(item => item.walletId === account.id) ?? [])[0];
    const valuations = holdingsNote(holdings?.items.filter(item => item.brokerId === account.id) ?? [], code);

    const remove = () => {
        if (useAccountStore.getState().accounts.length <= 1) return;
        Alert.alert("Remove account?",
            `${account.name} will be deleted. Only an account with zero balance and no linked financial records or history can be removed.`,
            [{ text: "Cancel", style: "cancel" }, {
                text: "Remove", style: "destructive", onPress: () => void run(async () => {
                    await useAccountStore.getState().deleteAccount(account.id);
                    closeAccount();
                }),
            }]);
    };
    const openMethods = () => router.push({ pathname: "/settings/accounts/overview", params: { panel: "methods", wallet: account.id } });
    const openStatements = () => router.push({ pathname: "/settings/accounts/overview", params: {
        panel: "cards", wallet: account.id, ...(due && { statement: due.id }),
    } });
    const closeEditor = useCallback(() => setEditing(false), []);
    useFocusEffect(useCallback(() => {
        if (!busy) return;
        const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
        return () => subscription.remove();
    }, [busy]));
    if (editing) return <AccountForm account={account} onDone={closeEditor} />;

    return <SettingsPage title={account.name} subtitle={[accountTypeLabels[account.type], account.purpose?.trim()].filter(Boolean).join(" · ")}
        backFallback="/(tabs)/accounts" onBack={busy ? () => {} : undefined} browseAdd={!busy}>
        <BalanceHero title={credit ? cardBalanceLabel(account.balance) : broker ? "Broker cash" : "Recorded balance"}
            balances={[{ code, amount: Number.isFinite(account.balance)
                ? formatMoney(credit ? Math.abs(account.balance) : account.balance, code) : "—" }]}
            status={broker ? valuations ?? (holdings?.error ? "Holdings unavailable."
                : holdings && !holdings.fromCache ? "No holdings recorded." : "Checking holdings…") : undefined}>
            {isDefault && !broker && <Text style={styles.detail}>Default for new transactions</Text>}
            {credit && !!account.creditLimit && <Text style={styles.detail}>Credit limit · {formatMoney(account.creditLimit, code)} {code}</Text>}
        </BalanceHero>

        {credit && <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.label}>Next statement</Text>
            <Text style={styles.detail}>{due ? statementNote(due, dayKey(new Date())) : statements?.error ? "Statements unavailable."
                : statements && !statements.fromCache ? "No unpaid statement." : "Checking statements…"}</Text>
            {due && statements?.fromCache && <Text style={styles.detail}>Showing saved statement data.</Text>}
            <GradientButton title="Card statements" size="sm" variant="secondary" disabled={busy} onPress={openStatements} />
        </View>}

        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Account actions</Text>
            {broker ? <FinanceRow title="Open investments" icon="chart-line" disabled={busy}
                onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "portfolio", wallet: account.id } })} />
                : <FinanceRow title="View transactions" icon="format-list-bulleted" disabled={busy}
                    onPress={() => router.push({ pathname: "/(tabs)/activity", params: { account: account.id } })} />}
            {!credit && !broker && <FinanceRow title="Record from this account" icon="plus" disabled={busy}
                onPress={() => router.push({ pathname: "/transaction/create", params: { account: account.id } })} />}
            <FinanceRow title={credit ? "Record card repayment" : broker ? "Record broker funding" : "Record transfer"}
                icon="swap-horizontal" disabled={busy} onPress={() => router.push({
                    pathname: "/settings/accounts/transfers", params: credit || broker ? { to: account.id } : { from: account.id },
                })} />
            {!broker && <FinanceRow title="Reconcile a statement" icon="playlist-check" disabled={busy}
                onPress={() => router.push({ pathname: "/settings/accounts/reconcile", params: { wallet: account.id } })} />}
        </View>

        {linkable && <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Linked payment methods</Text>
            {linked.map(method => <MethodStrip key={method.id} method={method} walletName={account.name} onPress={openMethods} />)}
            {!linked.length && <Text style={styles.detail}>{methods?.error ? "Linked methods unavailable." : methods && !methods.fromCache
                ? "No debit or UPI methods linked yet." : "Checking linked payment methods…"}</Text>}
            <FinanceRow title="Manage linked methods" icon="contactless-payment" disabled={busy} onPress={openMethods} />
        </View>}

        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.label}>Manage account</Text>
            <FinanceRow title="Edit account" icon="pencil-outline" disabled={busy} onPress={() => setEditing(true)} />
            {!broker && !isDefault && <FinanceRow title="Use for new transactions" icon="star-outline" disabled={busy}
                onPress={() => useSettingsStore.getState().setDefaultAccountId(account.id)} />}
            {count > 1 && <FinanceRow title="Remove account" icon="trash-can-outline" iconColor={colors.error}
                disabled={busy} onPress={remove} />}
        </View>
        {busy && <Text accessibilityLiveRegion="polite" style={styles.detail}>Removing account…</Text>}
        {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </SettingsPage>;
}

function AccountForm({ account, kind, onDone }: { account?: Account; kind?: Account["type"]; onDone?: () => void }) {
    const Colors = useColors();
    const styles = useSettingsPageStyles();
    const fallback = useSettingsStore(state => state.currency);
    const [name, setName] = useState(account?.name ?? "");
    const [purpose, setPurpose] = useState(account?.purpose ?? "");
    const [type, setType] = useState(account?.type ?? kind ?? "bank");
    const [iconChoice, setIcon] = useState(account ? getValidAccountIcon(account.icon) : undefined);
    const [showIcons, setShowIcons] = useState(false);
    const icon = (iconChoice ?? ACCOUNT_ICONS[type]) as keyof typeof MaterialCommunityIcons.glyphMap;
    const [currency, setCurrency] = useState<CurrencyCode>(account?.currency ?? fallback);
    const [originalBalance] = useState(account?.balance);
    const [balance, setBalance] = useState(String((originalBalance ?? 0) * (type === "credit" ? -1 : 1)));
    const [limit, setLimit] = useState(account?.creditLimit?.toString() ?? "");
    const [color, setColor] = useState(account?.color ?? Colors.primary.main);
    const [showColors, setShowColors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [issue, setIssue] = useState<string>();
    const pending = useRef(false);
    const finish = onDone ?? closeAccount;
    const goBack = useCallback(() => { if (!pending.current) finish(); }, [finish]);
    useFocusEffect(useCallback(() => {
        const subscription = BackHandler.addEventListener("hardwareBackPress", () => { goBack(); return true; });
        return () => subscription.remove();
    }, [goBack]));

    const run = async (work: () => Promise<unknown>, close = false) => {
        if (pending.current) return;
        pending.current = true;
        setSaving(true);
        setIssue(undefined);
        try {
            await work();
            if (close) finish();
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
            icon,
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

    return <SettingsPage title={account ? "Edit account" : "Add account"} subtitle={account?.name}
        backFallback="/(tabs)/accounts" onBack={goBack}>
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
        {type === "credit" && <Text style={styles.detail}>Enter a negative amount if the card has a credit balance.</Text>}
        {type === "credit" && <Input label={`Credit limit (${currency})`} value={limit} onChangeText={setLimit}
            editable={!saving} keyboardType="decimal-pad" placeholder="0.00" />}
        <FinanceRow title="Account icon" detail={ACCOUNT_ICON_CHOICES.find(([, value]) => value === icon)?.[0] ?? "Current icon"}
            icon={icon} disabled={saving} onPress={() => setShowIcons(true)} />
        <OptionSheet visible={showIcons} title="Choose account icon" onClose={() => setShowIcons(false)}>
            {ACCOUNT_ICON_CHOICES.map(([label, value]) => <FinanceRow key={value} title={label} icon={value}
                selected={value === icon} onPress={() => { setIcon(value); setShowIcons(false); }} />)}
            <FinanceRow title="Use default for account type" icon={ACCOUNT_ICONS[type] as keyof typeof MaterialCommunityIcons.glyphMap}
                onPress={() => { setIcon(undefined); setShowIcons(false); }} />
        </OptionSheet>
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
        <GradientButton title="Cancel" variant="secondary" disabled={saving} onPress={goBack} />
    </SettingsPage>;
}
