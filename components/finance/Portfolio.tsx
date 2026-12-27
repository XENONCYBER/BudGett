import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import type { Account } from "@/store/account-store";
import { readCsv } from "@/store/backup-format";
import { formatCurrencyTotals, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { pickFinanceFile } from "@/store/finance-files";
import { useFinanceRecords } from "@/store/finance-accounts";
import { investmentUnits, investmentValueMinor, unitScale } from "@/store/investment-math";
import { requireMoney } from "@/store/ledger-math";
import {
    addOpeningPosition, bookInvestmentEvent, netInvestmentFunding, newInvestmentEventId,
    positionKey, updateInvestmentPrice, type InvestmentEvent, type InvestmentPosition,
} from "@/store/investments";
import type { Transfer } from "@/store/wallet-transfers";
import { formatDay } from "@/store/planner-dates";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

type Opening = Parameters<typeof addOpeningPosition>[1];

export function Portfolio({ uid, accounts, positions, fallback }: {
    uid: string; accounts: Account[]; positions?: InvestmentPosition[]; fallback: CurrencyCode;
}) {
    const brokers = accounts.filter(account => account.type === "broker");
    const transfers = useFinanceRecords<Transfer>(uid, "walletTransfers");
    const events = useFinanceRecords<InvestmentEvent>(uid, "investmentEvents", 25);
    const [form, setForm] = useState<"opening" | "price" | "buy" | "sell" | "dividend">();
    const [brokerId, setBrokerId] = useState("");
    const [target, setTarget] = useState<InvestmentPosition>();
    const [symbol, setSymbol] = useState("");
    const [name, setName] = useState("");
    const [quantity, setQuantity] = useState("");
    const [amount, setAmount] = useState("");
    const [price, setPrice] = useState("");
    const [cashWallet, setCashWallet] = useState("");
    const [filePreview, setFilePreview] = useState<Opening[]>();
    const operation = useRef<{ signature: string; id: string } | undefined>(undefined);
    const { run, busy, error } = useFinanceAction();
    const code = target?.currency ?? walletCurrency(brokers.find(broker => broker.id === brokerId), fallback);
    const funding = useMemo(() => netInvestmentFunding(transfers?.items ?? [], new Set(
        accounts.filter(account => account.type === "broker").map(account => account.id),
    )), [accounts, transfers]);
    const totals = new Map<CurrencyCode, { value: number; unrealized: number; realized: number; dividends: number }>();
    for (const holding of positions ?? []) {
        const total = totals.get(holding.currency) ?? { value: 0, unrealized: 0, realized: 0, dividends: 0 };
        const market = investmentValueMinor(holding.units, holding.price) / 100;
        total.value += market;
        total.unrealized += market - holding.basisMinor / 100;
        total.realized += holding.realizedMinor / 100;
        total.dividends += holding.dividendsMinor / 100;
        totals.set(holding.currency, total);
    }

    const show = (kind: NonNullable<typeof form>, holding?: InvestmentPosition) => {
        setForm(kind);
        setTarget(holding);
        setBrokerId(holding?.brokerId ?? brokers[0]?.id ?? "");
        setCashWallet(holding?.brokerId ?? "");
        setName("");
        setSymbol("");
        setQuantity("");
        setPrice(kind === "price" && holding ? String(holding.price) : "");
        setAmount("");
        setFilePreview(undefined);
    };

    const save = () => void run(async () => {
        if (form === "opening") {
            await addOpeningPosition(uid, { brokerId, symbol, name, quantity: Number(quantity), cost: Number(amount), price: Number(price) });
        } else if (form === "price" && target) {
            await updateInvestmentPrice(uid, target.id, Number(price));
        } else if (target && (form === "buy" || form === "sell" || form === "dividend")) {
            const input = {
                positionId: target.id, kind: form, amount: Number(amount), quantity: Number(quantity),
                ...(form === "dividend" ? { walletId: cashWallet } : {}),
            };
            const signature = JSON.stringify(input);
            if (operation.current?.signature !== signature) operation.current = { signature, id: newInvestmentEventId(uid) };
            await bookInvestmentEvent(uid, operation.current.id, input);
            operation.current = undefined;
        }
        setForm(undefined);
    });

    const chooseFile = () => void run(async () => {
        const raw = await pickFinanceFile();
        if (raw === null) return;
        const [header, ...rows] = readCsv(raw);
        const columns = header?.map(item => item.trim().toLowerCase()) ?? [];
        const fields = ["symbol", "name", "quantity", "cost basis", "current price"].map(field => columns.indexOf(field));
        if (fields.some(index => index < 0) || !rows.length) throw new Error("Use a CSV with Symbol, Name, Quantity, Cost Basis, and Current Price.");
        if (rows.length > 300) throw new Error("Import up to 300 holdings at a time.");
        const seen = new Set((positions ?? []).map(item => item.id));
        const parsed = rows.flatMap((row): Opening[] => {
            const [ticker, label, units, cost, quote] = fields.map(index => row[index]?.trim() ?? "");
            if (!ticker || !label || ![units, cost, quote].every(value => /^\d+(?:\.\d+)?$/.test(value))) {
                throw new Error("A CSV row is missing a name, symbol, or valid numeric value.");
            }
            const key = positionKey(brokerId, ticker);
            if (seen.has(key)) return [];
            if (!/^[A-Z0-9 ._&-]{1,24}$/.test(ticker.toUpperCase()) || label.length > 70) throw new Error("A CSV name or symbol is too long or invalid.");
            const quantity = Number(units);
            const costBasis = requireMoney(Number(cost));
            const marketPrice = Number(quote);
            investmentValueMinor(quantity === 0 && costBasis === 0 ? 0 : investmentUnits(quantity), marketPrice);
            seen.add(key);
            return [{ brokerId, symbol: ticker, name: label, quantity, cost: costBasis, price: marketPrice }];
        });
        setFilePreview(parsed);
    });

    const targetBroker = brokers.find(broker => broker.id === target?.brokerId);
    const dividendWallet = accounts.find(wallet => wallet.id === cashWallet);
    const review = () => {
        if (!target || !["buy", "sell", "dividend"].includes(form ?? "")) {
            save();
            return;
        }
        const money = formatMoney(Number(amount), code);
        const text = form === "dividend"
            ? `Credit ${money} ${code} to ${dividendWallet?.name ?? "the selected account"}.`
            : `${form === "buy" ? "Debit" : "Credit"} ${money} ${code} ${form === "buy" ? "from" : "to"} ${targetBroker?.name ?? "broker cash"}. ${form === "buy" ? "Add" : "Remove"} ${quantity} units of ${target.symbol}.`;
        Alert.alert("Record this investment activity?", text, [{ text: "Cancel", style: "cancel" }, { text: "Record", onPress: save }]);
    };

    return <>
        <Text style={styles.detail}>Broker cash and holdings have separate balances. Enter prices to update the estimated value of holdings. Trade gains use average cost.</Text>
        <View style={styles.row}>
            <GradientButton title="Add investment account" size="sm" onPress={() => router.push({
                pathname: "/settings/accounts/[id]", params: { id: "new", kind: "broker" },
            })} />
            <GradientButton title="Add a holding" size="sm" variant="secondary" disabled={!brokers.length || busy} onPress={() => show("opening")} />
        </View>
        {brokers.length > 0 && <View style={styles.card}>
            <Text style={styles.label}>Portfolio summary</Text>
            {brokers.map(broker => <Text key={broker.id} style={styles.detail}>
                {broker.name} · {formatMoney(broker.balance, walletCurrency(broker, fallback))} in cash
            </Text>)}
            {transfers?.error ? <Text style={styles.error}>{transfers.error}</Text> :
                <Text style={styles.detail}>Net transfers in {transfers ? formatCurrencyTotals(funding, fallback) : "—"}</Text>}
            {[...totals].map(([unit, item]) => <View key={unit} style={{ gap: 4 }}>
                <Text style={styles.label}>{unit} · {formatMoney(item.value, unit)} holdings value</Text>
                <Text style={styles.detail}>{formatMoney(item.unrealized, unit)} unrealized · {formatMoney(item.realized, unit)} realized · {formatMoney(item.dividends, unit)} dividends</Text>
            </View>)}
        </View>}
        {form && <View style={styles.card}>
            <Text style={styles.label}>{form === "opening" ? "Add a holding" : `${form === "price" ? "Update price" : form === "dividend" ? "Record dividend" : form === "buy" ? "Record purchase" : "Record sale"} · ${target?.symbol}`}</Text>
            {form === "opening" && <>
                <WalletPicker label="Investment account" value={brokerId} wallets={brokers} currency={fallback} disabled={busy}
                    onChange={id => { setBrokerId(id); setFilePreview(undefined); }} />
                <Text style={styles.detail}>Opening holdings represent investments you already own. Use zero quantity and cost to set up a new symbol before your first purchase.</Text>
                <Input label="Symbol" placeholder="e.g. VOO" value={symbol} onChangeText={setSymbol} autoCapitalize="characters" maxLength={24} />
                <Input label="Investment name" value={name} onChangeText={setName} maxLength={70} />
            </>}
            {(form === "opening" || form === "buy" || form === "sell") && <Input label="Quantity" value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" />}
            {form !== "price" && <Input label={`${form === "opening" ? "Total cost basis" : form === "buy" ? "Total paid including fees" : form === "sell" ? "Net sale proceeds" : "Dividend received"} (${code})`}
                value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />}
            {(form === "opening" || form === "price") && <Input label={`Price per unit (${code})`}
                value={price} onChangeText={setPrice} keyboardType="decimal-pad" />}
            {form === "dividend" && <WalletPicker label="Deposit into" value={cashWallet}
                wallets={accounts.filter(account => account.type !== "credit" && walletCurrency(account, fallback) === code)}
                currency={fallback} disabled={busy} onChange={setCashWallet} />}
            <View style={styles.row}>
                <GradientButton title="Cancel" size="sm" variant="secondary" disabled={busy} onPress={() => { setForm(undefined); setFilePreview(undefined); }} />
                <GradientButton title="Save" size="sm" loading={busy}
                    disabled={(form === "price" && !price) ||
                        (form === "opening" && (!symbol.trim() || !name.trim() || !quantity || !amount || !price)) ||
                        ((form === "buy" || form === "sell") && (!(Number(amount) > 0) || !(Number(quantity) > 0))) ||
                        (form === "dividend" && (!(Number(amount) > 0) || !cashWallet))}
                    onPress={review} />
            </View>
            {form === "opening" && <>
                <GradientButton title="Preview holdings CSV" size="sm" variant="secondary" disabled={busy || !brokerId} onPress={chooseFile} />
                {filePreview && <>
                    <Text style={styles.detail}>{filePreview.length} new holdings. Existing symbols and balances stay as recorded.</Text>
                    {filePreview.slice(0, 3).map(item => <Text key={item.symbol} style={styles.detail}>{item.symbol} · {item.quantity} units</Text>)}
                    <GradientButton title="Import opening holdings" disabled={busy || !filePreview.length} size="sm" onPress={() => void run(async () => {
                        for (const item of filePreview) await addOpeningPosition(uid, item);
                        setFilePreview(undefined);
                        setForm(undefined);
                        Alert.alert("Holdings imported");
                    })} />
                </>}
            </>}
        </View>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!positions && <Text style={styles.detail}>Waiting to sync holdings…</Text>}
        {positions?.length === 0 && brokers.length > 0 && <Text style={styles.detail}>No holdings recorded yet.</Text>}
        {positions?.map(holding => {
            const value = investmentValueMinor(holding.units, holding.price) / 100;
            const fmt = (amount: number) => formatMoney(amount, holding.currency);
            return <View style={styles.card} key={holding.id}>
                <Text style={styles.label}>{holding.symbol} · {holding.name}</Text>
                <Text style={styles.detail}>{brokers.find(account => account.id === holding.brokerId)?.name ?? "Investment account"} · {holding.units / unitScale} units</Text>
                <Text style={styles.detail}>{fmt(value)} {holding.currency} estimated value · {fmt(holding.basisMinor / 100)} cost basis</Text>
                <Text style={styles.detail}>{holding.price.toLocaleString(undefined, { maximumFractionDigits: 6 })} {holding.currency} per unit · price entered {formatDay(holding.pricedAt?.slice(0, 10) || "") || "date unavailable"}</Text>
                <View style={styles.row}>
                    <GradientButton title="Update price" size="sm" variant="secondary" disabled={busy} onPress={() => show("price", holding)} />
                    <GradientButton title="Buy" size="sm" variant="secondary" disabled={busy} onPress={() => show("buy", holding)} />
                    <GradientButton title="Sell" size="sm" variant="secondary" disabled={busy || holding.units === 0} onPress={() => show("sell", holding)} />
                    <GradientButton title="Dividend" size="sm" variant="secondary" disabled={busy} onPress={() => show("dividend", holding)} />
                </View>
            </View>;
        })}
        {!!events?.items.length && <View style={styles.card}>
            <Text style={styles.label}>Recent investment activity</Text>
            {events.items.map(event => <Text key={event.id} style={styles.detail}>{event.postedAt.slice(0, 10)} · {event.symbol} · {event.kind} · {formatMoney(event.amountMinor / 100, event.currency)}</Text>)}
        </View>}
    </>;
}
