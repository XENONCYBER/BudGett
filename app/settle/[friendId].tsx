import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { WalletPicker } from "@/components/ui/WalletPicker";
import { db } from "@/config/firebase";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore, type Settlement } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { router, useLocalSearchParams } from "expo-router";
import { collection, doc } from "firebase/firestore";
import { useRef, useState } from "react";
import { Alert, Text, View } from "react-native";

export default function RecordSettlementScreen() {
  const { friendId, requestId } = useLocalSearchParams<{ friendId?: string; requestId?: string }>();
  const uid = useAuthStore(state => state.user?.uid);
  const name = useUserStore(state => state.profile?.displayName) ?? "You";
  const friends = useFriendsStore(state => state.friends);
  const accounts = useAccountStore(state => state.accounts);
  const request = useTransactionStore(state => state.settlements.find(item => item.id === requestId));
  const snapshot = useTransactionStore(state => state.settlementSnapshot);
  const { currency: fallback, defaultAccountId } = useSettingsStore();
  const [friend, setFriend] = useState(friendId === "new" ? undefined : friendId);
  const [walletId, setWallet] = useState<string>();
  const [amount, setAmount] = useState<string>();
  const [note, setNote] = useState("");
  const [people, setPeople] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const operation = useRef<{ signature: string; id: string }>(undefined);
  const current = friends.find(item => item.uid === friend);
  const code = walletCurrency(request, fallback);
  const eligible = accounts.filter(wallet => walletCurrency(wallet, fallback) === code);
  const wallet = walletId ? eligible.find(item => item.id === walletId)
    : eligible.find(item => item.id === defaultAccountId) ?? eligible.find(item => item.isDefault) ?? eligible[0];
  const balance = current?.balance ?? 0;
  const theyOwe = balance > 0;
  const owes = balance < 0;
  const maximum = Math.min(Math.abs(balance), request?.amount ?? Number.POSITIVE_INFINITY);
  const shownAmount = amount ?? (owes ? String(maximum) : "");
  const fmt = (value: number) => `${formatMoney(value, code)} ${code}`;
  const requestUnavailable = requestId && (!request || request.status !== "requested" || request.payerId !== uid || request.receiverId !== friend);

  const save = (entry: Omit<Settlement, "id">) => void (async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      const signature = JSON.stringify([entry.payerId, entry.receiverId, entry.amount, entry.currency, entry.status,
        entry.accountId, entry.requestId, entry.note]);
      if (operation.current?.signature !== signature) {
        operation.current = { signature, id: doc(collection(db, "settlements")).id };
      }
      await useTransactionStore.getState().addSettlement(entry, operation.current.id);
      Alert.alert(theyOwe ? "Request sent" : "Payment recorded",
        theyOwe ? "The request is pending. Wallet balances stay as recorded." : "Budgett is waiting for the recipient to confirm receipt.",
        [{ text: "Done", onPress: () => router.canGoBack() ? router.back() : router.replace("/settle") }]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this settlement.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  })();

  const review = () => {
    if (!current || !uid || requestUnavailable || (!owes && !theyOwe)) return;
    const paid = theyOwe ? balance : Number(shownAmount.trim().replace(",", "."));
    if (!Number.isFinite(paid) || paid <= 0 || Math.round(paid * 100) > Math.round(maximum * 100) ||
        (!theyOwe && !/^\d*(?:[.,]\d{0,2})?$/.test(shownAmount.trim()))) {
      setError(`Choose an amount from 0.01 up to ${fmt(maximum)}.`);
      return;
    }
    if (owes && !wallet) { setError(`Choose an account in ${code}.`); return; }

    const title = theyOwe ? "Send settlement request" : "Record payment";
    const message = theyOwe ? `Ask ${current.displayName} for ${fmt(paid)}. The request leaves your balances as recorded.`
      : `Record ${fmt(paid)} paid to ${current.displayName} from ${wallet?.name}. ${fmt(Math.max(0, maximum - paid))} will remain ${request ? "on this request" : "owed"}.`;
    Alert.alert(title + "?", message, [{ text: "Cancel", style: "cancel" }, { text: title, onPress: () => save({
      payerId: theyOwe ? current.uid : uid, payerName: theyOwe ? current.displayName : name,
      receiverId: theyOwe ? uid : current.uid, receiverName: theyOwe ? name : current.displayName,
      amount: paid, currency: code, status: theyOwe ? "requested" : "pending", timestamp: new Date(),
      ...(theyOwe ? {} : { accountId: wallet?.id, requestId, note: note.trim() || undefined }),
    }) }]);
  };

  return <SettingsPage title={theyOwe ? "Request settlement" : owes ? "Record payment" : "Settle up"}>
    <FinanceRow title={current?.displayName ?? "Choose a friend"} icon="account-outline" onPress={requestId ? undefined : () => setPeople(true)}
      disabled={saving} />
    {requestUnavailable && <Text style={styles.error}>{snapshot?.complete ? "This payment request is no longer available." : "Checking the payment request…"}</Text>}
    {current && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.label}>{theyOwe ? `${current.displayName} owes you` :
        owes ? `You owe ${current.displayName}` : "Settled up"}</Text>
      {balance !== 0 && <Text style={styles.label}>{fmt(Math.abs(balance))}</Text>}
      {request && <Text style={styles.detail}>{fmt(request.amount)} remaining on the request</Text>}
      {theyOwe && <Text style={styles.detail}>This sends a request. Record a payment once money has changed hands.</Text>}
      {owes && <Text style={styles.detail}>Record a payment you already made outside Budgett. The recipient can confirm receipt.</Text>}
    </View>}
    {owes && !requestUnavailable && <>
      <WalletPicker label="Paid from" value={wallet?.id ?? ""} wallets={eligible} currency={code} disabled={saving} onChange={setWallet} />
      <Input label={`Amount paid (${code})`} value={shownAmount} onChangeText={setAmount} editable={!saving} keyboardType="decimal-pad" />
      <Input label="Note (optional)" value={note} onChangeText={setNote} editable={!saving} maxLength={500} />
    </>}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    {(owes || theyOwe) && <GradientButton title={theyOwe ? "Review settlement request" : "Review payment"}
      loading={saving} disabled={!!requestUnavailable} onPress={review} />}
    <OptionSheet visible={people} title="Choose a friend" onClose={() => setPeople(false)}>
      {friends.map(item => <FinanceRow key={item.uid} title={item.displayName}
        detail={item.balance > 0 ? `Owes you · ${fmt(item.balance)}` : item.balance < 0 ? `You owe · ${fmt(-item.balance)}` : "Settled up"}
        icon="account-outline" selected={item.uid === friend} onPress={() => {
          setFriend(item.uid);
          setAmount(undefined);
          setError("");
          setPeople(false);
        }} />)}
      {!friends.length && <Text style={styles.detail}>Choose a friend from People once you have a connection.</Text>}
    </OptionSheet>
  </SettingsPage>;
}
