import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { remainingStatement, removeCardStatement, saveCardStatement, type CardStatement } from "@/store/finance-accounts";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

export function CardStatements({ uid, accounts, statements, currency, initialWallet }: {
    uid: string; accounts: Account[]; statements?: CardStatement[]; currency: CurrencyCode; initialWallet?: string;
}) {
    const cards = accounts.filter(account => account.type === "credit");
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
        <Text style={styles.detail}>Purchases record spending and increase card debt. Repayments record a transfer from your chosen account. Apply an existing transfer to a statement without moving balances again.</Text>
        <GradientButton title="Add credit card" variant={cards.length ? "secondary" : "primary"} onPress={() => router.push({
            pathname: "/settings/accounts/[id]", params: { id: "new", kind: "credit" },
        })} />
        {form && <View style={styles.card}>
            <WalletPicker label="Credit card" value={walletId} wallets={cards} currency={currency}
                disabled={busy || !!editing} onChange={id => { setWalletId(id); setStartsOn(""); }} />
            <Input label="Billing period start (optional, YYYY-MM-DD)" value={startsOn} onChangeText={setStartsOn} editable={!busy} maxLength={10} />
            <Input label="Statement closing date (YYYY-MM-DD)" value={closeDate} onChangeText={setCloseDate} editable={!editing && !busy} maxLength={10} />
            <Input label="Payment due date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} editable={!busy} maxLength={10} />
            <Input label={`Statement balance (${code})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" editable={!busy} />
            <Input label={`Minimum due, if listed (${code})`} value={minimum} onChangeText={setMinimum} keyboardType="decimal-pad" editable={!busy} />
            <View style={styles.row}>
                <GradientButton title="Cancel" variant="secondary" size="sm" disabled={busy} onPress={() => setForm(false)} />
                <GradientButton title="Save statement" size="sm" loading={busy} disabled={!wallet || !amount.trim() || !dueDate}
                    onPress={() => void run(async () => {
                        await saveCardStatement(uid, { walletId, opensOn: startsOn, closedOn: closeDate, dueOn: dueDate,
                            amount: Number(amount), ...(minimum.trim() ? { minimum: Number(minimum) } : {}) }, editing);
                        setForm(false);
                    })} />
            </View>
        </View>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {cards.map(card => {
            const unit = walletCurrency(card, currency);
            const outstanding = Math.max(0, -card.balance);
            const cardStatements = statements?.filter(item => item.walletId === card.id).sort((a, b) => b.closedOn.localeCompare(a.closedOn));
            return <View key={card.id} style={styles.card}>
                <Text style={styles.label}>{card.name}</Text>
                <Text style={styles.detail}>{card.balance > 0
                    ? `${formatMoney(card.balance, unit)} credit` : `${formatMoney(outstanding, unit)} currently owed`}</Text>
                {!!card.creditLimit && <Text style={styles.detail}>{formatMoney(card.creditLimit, unit)} limit · {Math.round(outstanding / card.creditLimit * 100)}% used</Text>}
                <View style={styles.row}>
                    <GradientButton title="Add statement" size="sm" variant="secondary" disabled={busy} onPress={() => openForm(undefined, card.id)} />
                    <GradientButton title="Record card payment" size="sm" onPress={() => router.push({
                        pathname: "/settings/accounts/transfers", params: { to: card.id },
                    })} />
                </View>
                {cardStatements?.map(statement => {
                    const due = remainingStatement(statement);
                    const fmt = (value: number) => formatMoney(value, statement.currency);
                    return <View key={statement.id} style={{ gap: 6, paddingTop: 10 }}>
                        <Text style={styles.label}>Statement closed {formatDay(statement.closedOn)}</Text>
                        {!!statement.opensOn && <Text style={styles.detail}>Billing period {statement.opensOn} through {statement.closedOn}</Text>}
                        <Text style={due && statement.dueOn < today ? styles.error : styles.detail}>
                            {due > 0 ? `${fmt(due)} ${statement.dueOn < today ? "overdue" : "due"} · ${formatDay(statement.dueOn)}${statement.paidMinor ? " · Partially paid" : ""}` : "Paid in full"}
                        </Text>
                        <Text style={styles.detail}>{fmt(statement.amount)} statement · {fmt(statement.paidMinor / 100)} applied</Text>
                        {!!statement.minimum && due > 0 && <Text style={styles.detail}>Minimum still due {fmt(Math.max(0, statement.minimum - statement.paidMinor / 100))}</Text>}
                        <View style={styles.row}>
                            {due > 0 && <GradientButton title="Record statement payment" size="sm" onPress={() => router.push({
                                pathname: "/settings/accounts/transfers", params: { to: card.id, statement: statement.id },
                            })} />}
                            <GradientButton title="Edit" size="sm" variant="secondary" disabled={busy} onPress={() => openForm(statement)} />
                            {!statement.paidMinor && <GradientButton title="Remove" size="sm" variant="secondary" disabled={busy}
                                onPress={() => Alert.alert("Remove this statement?", "Card transactions and balances will stay in your history.",
                                    [{ text: "Cancel" }, { text: "Remove", style: "destructive", onPress: () => void run(() => removeCardStatement(uid, statement.id)) }])} />}
                        </View>
                    </View>;
                })}
                {!statements && <Text style={styles.detail}>Loading statements…</Text>}
            </View>;
        })}
    </>;
}
