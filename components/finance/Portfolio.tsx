import { Button, GradientButton } from "@/components/ui/Button";
import { BalanceHero } from "@/components/finance/BalanceHero";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { Input } from "@/components/ui/Input";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import type { Account } from "@/store/account-store";
import { readCsv } from "@/store/backup-format";
import { formatCurrencyTotals, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { pickFinanceFile } from "@/store/finance-files";
import { useFinanceRecords } from "@/store/finance-accounts";
import { basisForSale, investmentUnits, investmentValueMinor, unitScale } from "@/store/investment-math";
import { parseMoneyInput, requireMoney } from "@/store/ledger-math";
import {
    addOpeningPosition, bookInvestmentEvent, netInvestmentFunding, newInvestmentEventId,
    positionKey, updateInvestmentPrice, type InvestmentEvent, type InvestmentPosition,
} from "@/store/investments";
import type { Transfer } from "@/store/wallet-transfers";
import { formatDay } from "@/store/planner-dates";
import { router } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

type Opening = Parameters<typeof addOpeningPosition>[1];
type InvestmentForm = "opening" | "price" | "buy" | "sell" | "dividend";

function decimal(value: string) {
    const text = value.trim();
    return /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

export function Portfolio({ uid, accounts, positions, fallback, initialWallet, cached, renderPage }: {
    uid: string; accounts: Account[]; positions?: InvestmentPosition[]; fallback: CurrencyCode; initialWallet?: string; cached?: boolean;
    renderPage: (content: ReactNode, headerAction: ReactNode) => ReactNode;
}) {
    const styles = useSettingsPageStyles();
    const brokers = accounts.filter(account => account.type === "broker")
        .sort((a, b) => Number(b.id === initialWallet) - Number(a.id === initialWallet));
    const transfers = useFinanceRecords<Transfer>(uid, "walletTransfers");
    const events = useFinanceRecords<InvestmentEvent>(uid, "investmentEvents", 25);
    const [form, setForm] = useState<InvestmentForm | "actions">();
    const [brokerId, setBrokerId] = useState("");
    const [target, setTarget] = useState<InvestmentPosition>();
    const [symbol, setSymbol] = useState("");
    const [name, setName] = useState("");
    const [quantity, setQuantity] = useState("");
    const [amount, setAmount] = useState("");
    const [price, setPrice] = useState("");
    const [cashWallet, setCashWallet] = useState("");
    const [filePreview, setFilePreview] = useState<Opening[]>();
    const [showImportPreview, setShowImportPreview] = useState(false);
    const [status, setStatus] = useState("");
    const operation = useRef<{ signature: string; id: string } | undefined>(undefined);
    const { run, busy, error } = useFinanceAction();
    const code = target?.currency ?? walletCurrency(brokers.find(broker => broker.id === brokerId), fallback);
    const funding = useMemo(() => netInvestmentFunding(transfers?.items ?? [], new Set(
        accounts.filter(account => account.type === "broker").map(account => account.id),
    )), [accounts, transfers]);
    const totals = new Map<CurrencyCode, { value: number; unrealized: number; realized: number; dividends: number; partial: boolean }>();
    const valuations = new Map<string, number>();
    for (const holding of positions ?? []) {
        const total = totals.get(holding.currency) ?? { value: 0, unrealized: 0, realized: 0, dividends: 0, partial: false };
        try {
            const market = investmentValueMinor(holding.units, holding.price) / 100;
            valuations.set(holding.id, market);
            total.value += market;
            total.unrealized += market - (holding.basisMinor ?? 0) / 100;
        } catch {
            total.partial = true;
        }
        total.realized += (holding.realizedMinor ?? 0) / 100;
        total.dividends += (holding.dividendsMinor ?? 0) / 100;
        totals.set(holding.currency, total);
    }

    const show = (kind: InvestmentForm, holding?: InvestmentPosition) => {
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
        setShowImportPreview(false);
    };

    const closeForm = () => {
        if (busy) return;
        setForm(undefined);
        setFilePreview(undefined);
    };
    const parsedAmount = parseMoneyInput(amount);
    const parsedQuantity = decimal(quantity);
    const parsedPrice = decimal(price);
    const save = () => void run(async () => {
        if (form === "opening") {
            if (parsedAmount === undefined) throw new Error("Enter the opening cost basis.");
            await addOpeningPosition(uid, { brokerId, symbol, name, quantity: parsedQuantity, cost: parsedAmount, price: parsedPrice });
            setStatus("Opening holding recorded.");
        } else if (form === "price" && target) {
            await updateInvestmentPrice(uid, target.id, parsedPrice, target);
            setStatus("Manual price updated. The holding value has been recalculated.");
        } else if (target && (form === "buy" || form === "sell" || form === "dividend")) {
            if (!parsedAmount) throw new Error("Enter a positive amount.");
            const input = {
                positionId: target.id, kind: form, amount: parsedAmount, quantity: form === "dividend" ? 0 : parsedQuantity,
                ...(form === "dividend" ? { walletId: cashWallet } : {}),
            };
            const signature = JSON.stringify(input);
            if (operation.current?.signature !== signature) operation.current = { signature, id: newInvestmentEventId(uid) };
            await bookInvestmentEvent(uid, operation.current.id, input, target);
            operation.current = undefined;
            setStatus("Investment activity recorded.");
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
        setShowImportPreview(false);
    });

    const targetBroker = brokers.find(broker => broker.id === target?.brokerId);
    const dividendWallet = accounts.find(wallet => wallet.id === cashWallet);
    const review = () => {
        const money = (value: number) => formatMoney(value, code) + " " + code;
        let message: string;
        try {
            if (form === "opening") {
                if (parsedAmount === undefined || !brokerId) throw new Error("Choose a broker and enter the cost basis.");
                const units = parsedQuantity === 0 && parsedAmount === 0 ? 0 : investmentUnits(parsedQuantity);
                message = symbol.trim().toUpperCase() + " · " + parsedQuantity + " units · " + money(parsedAmount) +
                    " cost basis. Estimated value " + money(investmentValueMinor(units, parsedPrice) / 100) + ".";
            } else if (form === "price" && target) {
                const estimate = investmentValueMinor(target.units, parsedPrice) / 100;
                const previous = valuations.get(target.id);
                message = target.symbol + " · " + parsedPrice + " " + code + " per unit. " + (previous === undefined
                    ? "Estimated holdings value · " + money(estimate)
                    : "Estimated holdings value changes from " + money(previous) + " to " + money(estimate)) + ".";
            } else if (target && parsedAmount && form === "dividend") {
                if (!dividendWallet) throw new Error("Choose the account that received the dividend.");
                message = "Credit " + money(parsedAmount) + " to " + dividendWallet.name + " for " + target.symbol + ".";
            } else if (target && parsedAmount && (form === "buy" || form === "sell")) {
                const units = investmentUnits(parsedQuantity);
                const gain = form === "sell" ? parsedAmount - basisForSale(target.units, target.basisMinor, units) / 100 : undefined;
                message = (form === "buy" ? "Debit " : "Credit ") + money(parsedAmount) +
                    (form === "buy" ? " from " : " to ") + (targetBroker?.name ?? "broker cash") +
                    ". " + (form === "buy" ? "Add " : "Remove ") + parsedQuantity + " units of " + target.symbol +
                    (gain === undefined ? "." : ". Realized gain or loss · " + money(gain) + ".");
            } else return;
        } catch (failure) {
            void run(async () => { throw failure; });
            return;
        }
        Alert.alert(form === "price" ? "Update manual price?" : form === "opening" ? "Record opening holding?" : "Record this investment activity?",
            message, [{ text: "Back", style: "cancel" }, { text: "Confirm", onPress: save }]);
    };

    return renderPage(<>
        {!!status && <Text accessibilityLiveRegion="polite" style={styles.label}>{status}</Text>}
        {!brokers.length && <FinanceRow title="Set up an investment account" detail="Use Add to create an account before recording holdings."
            icon="chart-line" tone="violet" groupPosition="single" />}
        {brokers.length > 0 && <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.label}>Broker cash</Text>
            {brokers.map(broker => <FinanceRow key={broker.id} title={broker.name} icon="bank-outline"
                value={formatMoney(broker.balance, walletCurrency(broker, fallback)) + " " + walletCurrency(broker, fallback)}
                onPress={() => router.push({ pathname: "/settings/accounts/[id]", params: { id: broker.id } })} />)}
            {transfers?.error ? <Text style={styles.error}>{transfers.error}</Text> :
                <Text style={styles.detail}>Net transfers in {transfers && (!transfers.fromCache || funding.size) ? formatCurrencyTotals(funding, fallback) : "—"}</Text>}
        </View>}
        {totals.size > 0 && <View style={styles.card}>
            <BalanceHero title="Estimated holdings" balances={[...totals].map(([code, row]) => ({ code, amount: formatMoney(row.value, code) }))}
                status={cached || [...totals.values()].some(row => row.partial)
                    ? "Available valuations from recorded manual prices." : "Based on recorded manual prices."} />
            {[...totals].map(([unit, item]) => <View key={unit} style={{ gap: 4 }}>
                <Text style={styles.label}>{unit}</Text>
                <Text style={styles.detail}>{formatMoney(item.unrealized, unit)} unrealized · {formatMoney(item.realized, unit)} realized · {formatMoney(item.dividends, unit)} dividends</Text>
            </View>)}
        </View>}
        <OptionSheet visible={!!form} tonal title={form === "actions" ? "Add to investments" : form === "opening" ? "Add a holding" : (form === "price" ? "Update price" :
            form === "buy" ? "Record purchase" : form === "sell" ? "Record sale" : "Record dividend") + (target ? " · " + target.symbol : "")}
            onClose={closeForm} footer={form && form !== "actions" ? <View style={styles.row}>
                <Button title="Cancel" size="sm" variant="tonal" disabled={busy} onPress={closeForm} />
                <Button title="Review" size="sm" style={{ flexGrow: 1 }} loading={busy}
                    disabled={(form === "price" && !price) ||
                        (form === "opening" && (!symbol.trim() || !name.trim() || !quantity || !amount || !price)) ||
                        ((form === "buy" || form === "sell") && (!parsedAmount || !(parsedQuantity > 0))) ||
                        (form === "dividend" && (!parsedAmount || !cashWallet))}
                    onPress={review} />
            </View> : undefined}>
            {form === "actions" ? <>
                <FinanceRow title="Add investment account" detail="Track cash in a broker account" icon="bank-plus" tone="blue"
                    groupPosition="first" onPress={() => {
                        closeForm();
                        router.push({ pathname: "/settings/accounts/[id]", params: { id: "new", kind: "broker" } });
                    }} />
                <FinanceRow title="Add a holding" detail={brokers.length ? "Record an investment you already own" : "Add an investment account first"}
                    icon="chart-line" tone="violet" groupPosition="middle" disabled={!brokers.length}
                    onPress={() => show("opening")} />
                <FinanceRow title="Schedule SIP deduction" detail="Set up a recurring entry in Planner" icon="calendar-sync-outline"
                    tone="green" groupPosition="last" onPress={() => {
                        closeForm();
                        router.push({ pathname: "/settings/planner", params: { entry: "sip" } });
                    }} />
            </> : !!form && <View style={styles.section}>
                {form === "opening" && <>
                    <AccountDropdown label="Investment account" value={brokerId} wallets={brokers} currency={fallback} disabled={busy}
                        onChange={id => { setBrokerId(id); setFilePreview(undefined); }} />
                    <Text style={styles.detail}>Opening holdings represent investments you already own. Use zero quantity and cost to set up a new symbol before your first purchase.</Text>
                    <Input label="Symbol" placeholder="e.g. VOO" value={symbol} onChangeText={setSymbol} autoCapitalize="characters" maxLength={24} editable={!busy} />
                    <Input label="Investment name" value={name} onChangeText={setName} maxLength={70} editable={!busy} />
                </>}
                {(form === "opening" || form === "buy" || form === "sell") && <Input label="Quantity" value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" editable={!busy} />}
                {form !== "price" && <Input label={`${form === "opening" ? "Total cost basis" : form === "buy" ? "Total paid including fees" : form === "sell" ? "Net sale proceeds" : "Dividend received"} (${code})`}
                    value={amount} onChangeText={setAmount} keyboardType="decimal-pad" editable={!busy} />}
                {(form === "opening" || form === "price") && <Input label={`Price per unit (${code})`}
                    value={price} onChangeText={setPrice} keyboardType="decimal-pad" editable={!busy} />}
                {form === "dividend" && <AccountDropdown label="Deposit into" value={cashWallet}
                    wallets={accounts.filter(account => account.type !== "credit" && walletCurrency(account, fallback) === code)}
                    currency={fallback} disabled={busy} onChange={setCashWallet} />}
                {form === "opening" && <>
                    <GradientButton title="Preview holdings CSV" size="sm" variant="secondary" disabled={busy || !brokerId} onPress={chooseFile} />
                    {filePreview && <>
                        <Text accessibilityRole="header" style={styles.label}>{filePreview.length} holdings ready to import · {code}</Text>
                        {filePreview.slice(0, showImportPreview ? filePreview.length : 5).map(item => <Text key={item.symbol} style={styles.detail}>
                            {item.symbol} · {item.quantity} units · {formatMoney(item.cost, code)} cost basis
                        </Text>)}
                        {filePreview.length > 5 && <GradientButton title={showImportPreview ? "Show fewer rows" : "Show all rows"}
                            size="sm" variant="secondary" onPress={() => setShowImportPreview(previous => !previous)} />}
                        <GradientButton title="Import opening holdings" disabled={busy || !filePreview.length} size="sm" onPress={() => void run(async () => {
                            let completed = 0;
                            try {
                                for (const item of filePreview) {
                                    await addOpeningPosition(uid, item);
                                    completed += 1;
                                }
                            } catch (failure) {
                                setFilePreview(filePreview.slice(completed));
                                if (completed) setStatus(completed + " opening holdings imported. Review the remaining rows.");
                                throw failure;
                            }
                            setFilePreview(undefined);
                            setForm(undefined);
                            setStatus("Opening holdings imported.");
                        })} />
                    </>}
                </>}
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            </View>}
        </OptionSheet>
        {error && !form && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!positions && <Text style={styles.detail}>Waiting to sync holdings…</Text>}
        {positions?.length === 0 && brokers.length > 0 && <Text style={styles.detail}>{cached ? "Checking for holdings…" : "No holdings recorded yet."}</Text>}
        {positions?.slice().sort((a, b) => Number(b.brokerId === initialWallet) - Number(a.brokerId === initialWallet)).map(holding => {
            const value = valuations.get(holding.id);
            const fmt = (amount: number) => formatMoney(amount, holding.currency);
            return <View style={styles.card} key={holding.id}>
                <Text style={styles.label}>{holding.symbol} · {holding.name}</Text>
                <Text style={styles.detail}>{brokers.find(account => account.id === holding.brokerId)?.name ?? "Investment account"} · {holding.units / unitScale} units</Text>
                <Text style={styles.label}>{value === undefined ? "Valuation unavailable" : fmt(value) + " " + holding.currency + " estimated value"}</Text>
                {Number.isFinite(holding.basisMinor) && <Text style={styles.detail}>{fmt(holding.basisMinor / 100)} cost basis</Text>}
                <Text style={styles.detail}>{typeof holding.price === "number" ? holding.price.toLocaleString(undefined, { maximumFractionDigits: 6 }) : "—"} {holding.currency} per unit · price entered {formatDay(holding.pricedAt?.slice(0, 10) || "") || "date unavailable"}</Text>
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
    </>, <HeaderAction label="Add" accessibilityLabel="Add to investments" icon="plus" filled
        disabled={busy} onPress={() => setForm("actions")} />);
}
