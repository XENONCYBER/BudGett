import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { budgettBackendEnabled } from "@/config/backend";
import { db } from "@/config/firebase";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useFriendsStore } from "@/store/friends-store";
import { parseMoneyInput, remainingSplitAmount } from "@/store/ledger-math";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore, type Settlement } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { router, useLocalSearchParams } from "expo-router";
import { collection, doc } from "firebase/firestore";
import { useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";

export default function RecordSettlementScreen() {
  const styles = useSettingsPageStyles();
  const { friendId, requestId } = useLocalSearchParams<{ friendId?: string; requestId?: string }>();
  const uid = useAuthStore(state => state.user?.uid);
  const name = useUserStore(state => state.profile?.displayName) ?? "You";
  const friends = useFriendsStore(state => state.friends);
  const accounts = useAccountStore(state => state.accounts);
  const request = useTransactionStore(state => state.settlements.find(item => item.id === requestId));
  const snapshot = useTransactionStore(state => state.settlementSnapshot);
  const fallback = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const [friend, setFriend] = useState(friendId === "new" ? undefined : friendId);
  const [walletId, setWallet] = useState<string>();
  const [amount, setAmount] = useState<string>();
  const [note, setNote] = useState("");
  const [people, setPeople] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reviewEntry, setReviewEntry] = useState<Omit<Settlement, "id">>();
  const [saved, setSaved] = useState<Omit<Settlement, "id">>();
  const pending = useRef(false);
  const operation = useRef<{ signature: string; id: string }>(undefined);
  const current = friends.find(item => item.uid === friend);
  const code = walletCurrency(request, fallback);
  const eligible = accounts.filter(wallet => walletCurrency(wallet, fallback) === code);
  const wallet = walletId ? eligible.find(item => item.id === walletId)
    : eligible.find(item => item.id === defaultAccountId) ?? eligible.find(item => item.isDefault) ?? eligible[0];
  const balance = Math.round((current?.balance ?? 0) * 100) / 100;
  const theyOwe = balance > 0;
  const owes = balance < 0;
  const maximum = Math.min(Math.abs(balance), request?.amount ?? Number.POSITIVE_INFINITY);
  const shownAmount = amount ?? (owes || theyOwe ? String(Math.max(0, Math.round(maximum * 100) / 100)) : "");
  const fmt = (value: number) => `${formatMoney(value, code)} ${code}`;
  const requestUnavailable = requestId && (!request || request.status !== "requested" || request.payerId !== uid || request.receiverId !== friend);
  const requestRequiresService = !!request?.ledgerManaged && !budgettBackendEnabled;
  const cannotRespond = !!requestUnavailable || requestRequiresService;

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
      setSaved(entry);
      setReviewEntry(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this settlement.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  })();

  const review = () => {
    if (!current || !uid || cannotRespond || (!owes && !theyOwe)) return;
    const paid = parseMoneyInput(shownAmount);
    if (paid === undefined || paid <= 0 || Math.round(paid * 100) > Math.round(maximum * 100)) {
      setError(`Choose an amount from 0.01 up to ${fmt(maximum)}.`);
      return;
    }
    if (owes && !wallet) { setError(`Choose an account in ${code}.`); return; }

    Keyboard.dismiss();
    setError("");
    setReviewEntry({
      payerId: theyOwe ? current.uid : uid, payerName: theyOwe ? current.displayName : name,
      receiverId: theyOwe ? uid : current.uid, receiverName: theyOwe ? name : current.displayName,
      amount: paid, currency: code, status: theyOwe ? "requested" : "pending", timestamp: new Date(),
      ...(theyOwe ? {} : { accountId: wallet?.id, requestId, note: note.trim() || undefined }),
    });
  };

  if (saved) {
    const requested = saved.status === "requested";
    return <SettingsPage docked title={requested ? "Request sent" : "Payment recorded"} backFallback="/settle">
      <View style={styles.card}>
        <Text style={styles.label}>{formatMoney(saved.amount, saved.currency ?? fallback)} {saved.currency ?? fallback}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.detail}>{requested
          ? `Waiting for ${saved.payerName} to respond.`
          : `Waiting for ${saved.receiverName} to confirm receipt.`}</Text>
      </View>
      <GradientButton title="View settlements" onPress={() => router.replace("/settle")} />
      <GradientButton title="Done" variant="secondary" onPress={() => router.canGoBack() ? router.back() : router.replace("/settle")} />
    </SettingsPage>;
  }

  return <SettingsPage docked title={theyOwe ? "Request settlement" : owes ? "Record payment" : "Settle up"} backFallback="/settle">
    <FinanceRow title={current?.displayName ?? "Choose a friend"} icon="account-outline" onPress={requestId ? undefined : () => setPeople(true)}
      disabled={saving} />
    {requestUnavailable && <Text style={styles.error}>{snapshot?.complete ? "This payment request is no longer available." : "Checking the payment request…"}</Text>}
    {requestRequiresService && <Text style={styles.error}>Open this request in a build with the settlement service enabled.</Text>}
    {current && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.label}>{theyOwe ? `${current.displayName} owes you` :
        owes ? `You owe ${current.displayName}` : "Settled up"}</Text>
      {balance !== 0 && <Text style={styles.label}>{fmt(Math.abs(balance))}</Text>}
      {request && <Text style={styles.detail}>{fmt(request.amount)} remaining on the request</Text>}
      {theyOwe && <Text style={styles.detail}>This sends a request. Record a payment once money has changed hands.</Text>}
      {owes && <Text style={styles.detail}>Record a payment you already made outside Budgett. The recipient can confirm receipt.</Text>}
    </View>}
    {owes && !cannotRespond && <>
      <AccountDropdown label="Paid from" value={wallet?.id ?? ""} wallets={eligible} currency={code} disabled={saving} onChange={setWallet} />
    </>}
    {(owes || theyOwe) && !cannotRespond && <Input label={`${theyOwe ? "Amount requested" : "Amount paid"} (${code})`}
      value={shownAmount} onChangeText={setAmount} editable={!saving} keyboardType="decimal-pad" />}
    {owes && !cannotRespond && <>
      <Input label="Note (optional)" value={note} onChangeText={setNote} editable={!saving} maxLength={500} />
    </>}
    {error && !reviewEntry ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    {(owes || theyOwe) && <GradientButton title={theyOwe ? "Review settlement request" : "Review payment"}
      loading={saving} disabled={cannotRespond} onPress={review} />}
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
    <OptionSheet visible={!!reviewEntry} title={reviewEntry?.status === "requested" ? "Review request" : "Review payment"}
      onClose={() => { if (!pending.current) { setReviewEntry(undefined); setError(""); } }}>
      {reviewEntry && <View style={styles.card}>
        <Text style={styles.label}>{fmt(reviewEntry.amount)}</Text>
        <Text style={styles.detail}>Payer · {reviewEntry.payerId === uid ? "You" : reviewEntry.payerName}</Text>
        <Text style={styles.detail}>Recipient · {reviewEntry.receiverId === uid ? "You" : reviewEntry.receiverName}</Text>
        {reviewEntry.status === "requested" ? <Text style={styles.detail}>Pending request. Wallet balances stay as recorded.</Text> : <>
          <Text style={styles.detail}>Paid from · {accounts.find(account => account.id === reviewEntry.accountId)?.name ?? "Account unavailable"}</Text>
          <Text style={styles.detail}>Left to settle · {fmt(Math.max(0, remainingSplitAmount(Math.abs(balance), [reviewEntry.amount])))}</Text>
          {request && <Text style={styles.detail}>Left on this request · {fmt(Math.max(0, remainingSplitAmount(request.amount, [reviewEntry.amount])))}</Text>}
          <Text style={styles.detail}>Confirm the money has already changed hands. Receipt will be pending.</Text>
        </>}
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        <GradientButton title={reviewEntry.status === "requested" ? "Send request" : "Record payment"}
          onPress={() => save(reviewEntry)} loading={saving} disabled={saving || cannotRespond} />
      </View>}
    </OptionSheet>
  </SettingsPage>;
}
