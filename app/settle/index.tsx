import { GradientButton } from "@/components/ui/Button";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { budgettBackendEnabled } from "@/config/backend";
import { Colors, Typography } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore, type Settlement } from "@/store/transaction-store";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Text, View } from "react-native";

export default function SettlementsScreen() {
  const uid = useAuthStore(state => state.user?.uid);
  const settlements = useTransactionStore(state => state.settlements);
  const snapshot = useTransactionStore(state => state.settlementSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const accounts = useAccountStore(state => state.accounts);
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(false);
  const open = (item: Settlement) => item.status === "pending" || item.status === "requested";
  const mine = settlements.filter(item => item.payerId === uid || item.receiverId === uid);
  const visible = mine.filter(item => history ? !open(item) : open(item));
  const complete = snapshot?.uid === uid && snapshot?.complete;

  const resolve = (item: Settlement, status: "completed" | "rejected") => {
    const request = item.status === "requested";
    const confirm = status === "completed";
    const title = confirm ? "Confirm receipt" : request ? "Dismiss request" : "Reject recorded payment";
    const code = walletCurrency(item, currency);
    const body = confirm ? `Confirm you received ${formatMoney(item.amount, code)} ${code} from ${item.payerName}.`
      : request ? "The request will close. Wallet balances stay as recorded."
      : "Budgett checks the original recording before restoring the payer's wallet balance. Older payments may need manual review.";

    Alert.alert(title + "?", body, [{ text: "Cancel", style: "cancel" }, {
      text: title, style: confirm ? "default" : "destructive", onPress: async () => {
        if (pending.current) return;
        pending.current = true;
        setBusy(item.id);
        setError("");
        setMessage("");
        try {
          await useTransactionStore.getState().updateSettlement(item.id, { status });
          setMessage(confirm ? "Receipt confirmed." : request ? "Request dismissed." : "Payment rejected.");
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : "The settlement could not be updated.");
        } finally {
          pending.current = false;
          setBusy(undefined);
        }
      },
    }]);
  };

  return <SettingsPage title="Settlements">
    <GradientButton title="New settlement" onPress={() => router.push({ pathname: "/settle/[friendId]", params: { friendId: "new" } })} />
    <View style={styles.row}>
      <GradientButton size="sm" title="Pending" variant={history ? "secondary" : "primary"}
        accessibilityState={{ selected: !history }} onPress={() => setHistory(false)} />
      <GradientButton size="sm" title="Recent history" variant={history ? "primary" : "secondary"}
        accessibilityState={{ selected: history }} onPress={() => setHistory(true)} />
    </View>
    {message ? <Text accessibilityLiveRegion="polite" style={styles.detail}>{message}</Text> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    {!complete && <Text style={styles.detail}>{snapshot?.failed ? "Some settlements could not be loaded." : "Waiting to sync settlements…"}</Text>}
    {complete && !visible.length && <Text style={styles.detail}>{history ? "No recent completed or rejected settlements." : "No pending requests or payments."}</Text>}
    {visible.map(item => {
      const payer = item.payerId === uid;
      const request = item.status === "requested";
      const other = payer ? item.receiverName : item.payerName;
      const code = walletCurrency(item, currency);
      const wallet = payer ? accounts.find(account => account.id === item.accountId) : undefined;
      const title = request ? payer ? `Request from ${other}` : `Request to ${other}`
        : item.status === "rejected" ? `Settlement with ${other}`
        : payer ? `Payment to ${other}` : `Payment from ${other}`;
      const status = request ? "Requested" : item.status === "pending" ? "Awaiting receipt"
        : item.status === "completed" ? "Completed" : "Rejected";
      return <View key={item.id} style={styles.card}>
        <Text accessibilityRole="header" style={styles.label}>{title}</Text>
        <Text style={[Typography.financialValue, { color: Colors.text.primary }]}>{formatMoney(item.amount, code)} {code}</Text>
        <Text style={styles.detail}>{status} · {new Date(item.timestamp).toLocaleDateString()}{wallet ? ` · From ${wallet.name}` : ""}</Text>
        {item.note ? <Text style={styles.detail}>{item.note}</Text> : null}
        {request && <View style={styles.row}>
          {payer && <GradientButton title="Record payment" size="sm" disabled={!!busy}
            onPress={() => router.push({ pathname: "/settle/[friendId]", params: { friendId: item.receiverId, requestId: item.id } })} />}
          <GradientButton title="Dismiss request" size="sm" variant="secondary" disabled={!!busy} onPress={() => resolve(item, "rejected")} />
        </View>}
        {item.status === "pending" && !payer && <>
          <View style={styles.row}>
            <GradientButton title="Confirm receipt" size="sm" disabled={!!busy} onPress={() => resolve(item, "completed")} />
            {budgettBackendEnabled && <GradientButton title="Review rejection" size="sm" variant="secondary"
              disabled={!!busy} onPress={() => resolve(item, "rejected")} />}
          </View>
          {!budgettBackendEnabled && <Text style={styles.detail}>Automatic reversal is unavailable in this build. Review a disputed payment with the sender.</Text>}
        </>}
        {busy === item.id && <Text accessibilityLiveRegion="polite" style={styles.detail}>Saving settlement…</Text>}
      </View>;
    })}
  </SettingsPage>;
}
