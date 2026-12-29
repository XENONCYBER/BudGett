import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { type Account } from "@/store/account-store";
import type { CurrencyCode } from "@/store/currency";
import { archivePaymentMethod, canLinkMethod, savePaymentMethod, type PaymentMethod } from "@/store/finance-accounts";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

export function LinkedMethods({ uid, wallets, methods, currency, initialWallet }: {
    uid: string; wallets: Account[]; methods?: PaymentMethod[]; currency: CurrencyCode; initialWallet?: string;
}) {
    const styles = useSettingsPageStyles();
    const eligible = wallets.filter(canLinkMethod);
    const [form, setForm] = useState(false);
    const [editing, setEditing] = useState<PaymentMethod>();
    const [type, setType] = useState<PaymentMethod["kind"]>("upi");
    const [name, setName] = useState("");
    const [lastFour, setLastFour] = useState("");
    const [walletId, setWalletId] = useState("");
    const { run, busy, error } = useFinanceAction();

    const open = (existing?: PaymentMethod) => {
        setEditing(existing);
        setWalletId(existing?.walletId ?? eligible.find(wallet => wallet.id === initialWallet)?.id ?? eligible[0]?.id ?? "");
        setType(existing?.kind ?? "upi");
        setName(existing?.label ?? "");
        setLastFour(existing?.lastFour ?? "");
        setForm(true);
    };

    const activeMethods = (methods ?? []).filter(item => !item.archived).sort((a, b) =>
        Number(b.walletId === initialWallet) - Number(a.walletId === initialWallet));

    return <>
        <Text style={styles.detail}>Link UPI or a debit card to its funding account. Select the method when recording a purchase. The purchase updates the account once, and the payment label stays private.</Text>
        <GradientButton title="Link a payment method" disabled={!eligible.length} onPress={() => open()} />
        {!eligible.length && <Text style={styles.detail}>Add a bank account first.</Text>}
        {form && <View style={styles.card}>
            <View style={styles.row}>
                <GradientButton title="UPI" size="sm" accessibilityState={{ selected: type === "upi" }} disabled={busy || !!editing} variant={type === "upi" ? "primary" : "secondary"} onPress={() => { setType("upi"); setLastFour(""); }} />
                <GradientButton title="Debit card" size="sm" accessibilityState={{ selected: type === "debit" }} disabled={busy || !!editing} variant={type === "debit" ? "primary" : "secondary"} onPress={() => setType("debit")} />
            </View>
            <AccountDropdown label="Funding account" value={walletId} wallets={eligible} currency={currency}
                disabled={busy || !!editing} onChange={setWalletId} />
            <Input label="Nickname" placeholder="e.g. Daily UPI" maxLength={50} value={name} onChangeText={setName} />
            {type === "debit" && <Input label="Last four digits (optional)" maxLength={4} value={lastFour} keyboardType="number-pad" onChangeText={setLastFour} />}
            <View style={styles.row}>
                <GradientButton title="Cancel" size="sm" variant="secondary" disabled={busy} onPress={() => setForm(false)} />
                <GradientButton title="Save method" size="sm" loading={busy} disabled={!name.trim() || !walletId}
                    onPress={() => void run(async () => {
                        await savePaymentMethod(uid, { label: name, kind: type, walletId, lastFour }, editing);
                        setForm(false);
                    })} />
            </View>
        </View>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {methods?.length === 0 && <Text style={styles.detail}>No linked payment methods yet.</Text>}
        {activeMethods.map(item => <View style={styles.card} key={item.id}>
            <Text style={styles.label}>{item.label}{item.lastFour ? ` · •••• ${item.lastFour}` : ""}</Text>
            <Text style={styles.detail}>{item.kind === "upi" ? "UPI" : "Debit card"} · {wallets.find(wallet => wallet.id === item.walletId)?.name ?? "Wallet unavailable"}</Text>
            <View style={styles.row}>
                <GradientButton title="Edit nickname" size="sm" variant="secondary" disabled={busy} onPress={() => open(item)} />
                <GradientButton title="Archive" size="sm" variant="secondary" disabled={busy} onPress={() => Alert.alert(
                    "Archive this method?", "Its label stays on existing transactions.",
                    [{ text: "Cancel" }, { text: "Archive", onPress: () => void run(() => archivePaymentMethod(uid, item.id)) }],
                )} />
            </View>
        </View>)}
    </>;
}
