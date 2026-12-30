import { Button, GradientButton } from "@/components/ui/Button";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { type Account } from "@/store/account-store";
import type { CurrencyCode } from "@/store/currency";
import { archivePaymentMethod, canLinkMethod, savePaymentMethod, type PaymentMethod } from "@/store/finance-accounts";
import { useState, type ReactNode } from "react";
import { Alert, Text, View } from "react-native";
import { useFinanceAction } from "./useFinanceAction";

export function LinkedMethods({ uid, wallets, methods, currency, initialWallet, renderPage }: {
    uid: string; wallets: Account[]; methods?: PaymentMethod[]; currency: CurrencyCode; initialWallet?: string;
    renderPage: (content: ReactNode, headerAction: ReactNode) => ReactNode;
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

    const close = () => { if (!busy) setForm(false); };
    return renderPage(<>
        {!eligible.length ? <FinanceRow title="A funding wallet is needed" detail="Add a bank or UPI wallet to link a payment method."
            icon="wallet-outline" tone="blue" groupPosition="single" /> :
            methods && !activeMethods.length && <FinanceRow title="No linked methods yet" detail="Link UPI or a debit card to its funding wallet."
                icon="contactless-payment" tone="blue" groupPosition="single" />}
        <OptionSheet visible={form} tonal title={editing ? "Edit payment method" : "Link payment method"} onClose={close}
            footer={<View style={styles.row}>
                <Button title="Cancel" size="sm" variant="tonal" disabled={busy} onPress={close} />
                <Button title={editing ? "Save changes" : "Link method"} size="sm" style={{ flexGrow: 1 }}
                    loading={busy} disabled={!name.trim() || !walletId} onPress={() => void run(async () => {
                        await savePaymentMethod(uid, { label: name, kind: type, walletId, lastFour }, editing);
                        setForm(false);
                    })} />
            </View>}>
            <ConnectedSegments items={[{ value: "upi", label: "UPI", icon: "qrcode-scan" },
                { value: "debit", label: "Debit card", icon: "credit-card-outline" }]}
                value={type} disabled={busy || !!editing} fill onChange={kind => {
                    setType(kind);
                    if (kind === "upi") setLastFour("");
                }} />
            <AccountDropdown label="Funding account" value={walletId} wallets={eligible} currency={currency}
                disabled={busy || !!editing} onChange={setWalletId} />
            <Input label="Nickname" placeholder="e.g. Daily UPI" maxLength={50} value={name} editable={!busy} onChangeText={setName} />
            {type === "debit" && <Input label="Last four digits (optional)" maxLength={4} value={lastFour}
                keyboardType="number-pad" editable={!busy} onChangeText={setLastFour} />}
            {error && form && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </OptionSheet>
        {error && !form && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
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
    </>, <HeaderAction label="Link" accessibilityLabel="Link a payment method" icon="plus" filled
        disabled={!eligible.length || busy} onPress={() => open()} />);
}
