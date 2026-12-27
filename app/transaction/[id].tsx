import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { db } from "@/config/firebase";
import { Categories, Colors, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { entryCurrency, formatMoney } from "@/store/currency";
import { financeCollection } from "@/store/finance-accounts";
import { useSettingsStore } from "@/store/settings-store";
import { mapTransaction, useTransactionStore, type Transaction } from "@/store/transaction-store";
import { router, useLocalSearchParams } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Pressable, Text, View } from "react-native";

export default function TransactionDetailScreen() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const uid = useAuthStore(state => state.user?.uid);
  const [result, setResult] = useState<{ uid: string; id: string; transaction?: Transaction; error?: boolean }>();
  const current = result?.uid === uid && result?.id === id ? result : undefined;

  useEffect(() => {
    if (!uid || !id) return;
    return onSnapshot(doc(db, "transactions", id), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.exists()) setResult({ uid, id, transaction: mapTransaction(snapshot) });
      else if (!snapshot.metadata.fromCache) setResult({ uid, id });
    }, () => setResult({ uid, id, error: true }));
  }, [uid, id]);

  if (current?.transaction && uid) return <TransactionDetail key={id}
    transaction={current.transaction} uid={uid} saved={saved === "expense" || saved === "income"} />;

  return <SettingsPage title="Transaction">
    {current ? (
      <Text accessibilityLiveRegion="polite" style={current.error ? styles.error : styles.detail}>
        {current.error ? "Could not open this transaction. Check your connection and access." : "This transaction is no longer available."}
      </Text>
    ) : <ActivityIndicator accessibilityLabel="Loading transaction" color={Colors.primary.main} />}
    <GradientButton title="View Activity" variant="secondary" onPress={() => router.navigate("/(tabs)/activity")} />
  </SettingsPage>;
}

function TransactionDetail({ transaction, uid, saved }: { transaction: Transaction; uid: string; saved: boolean }) {
  const { id, createdBy, participants } = transaction;
  const canEdit = createdBy === uid;
  const shared = !!participants?.length;
  const accounts = useAccountStore(state => state.accounts);
  const fallback = useSettingsStore(state => state.currency);
  const custom = useCategoryStore(state => state.customCategories);
  const walletMap = useMemo(() => new Map(accounts.map(item => [item.id, item])), [accounts]);
  const account = transaction.accountId ? walletMap.get(transaction.accountId) : undefined;
  const code = entryCurrency(transaction, walletMap, fallback);
  const expense = transaction.type === "expense" || transaction.amount < 0;
  const [tag, setTag] = useState<{ label: string; lastFour?: string; uid: string }>();
  const [editing, setEditing] = useState(false);
  const [showCategory, setShowCategory] = useState(false);
  const [description, setDescription] = useState(transaction.title);
  const [category, setCategory] = useState<string>(transaction.category);
  const [amount, setAmount] = useState(String(Math.abs(transaction.amount)));
  const [note, setNote] = useState(transaction.note || "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(saved ? expense ? "Expense saved" : "Income saved" : "");
  const [error, setError] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    if (!canEdit) return;
    return onSnapshot(doc(financeCollection(uid, "paymentTags"), id), snapshot => {
      const data = snapshot.data();
      setTag(data?.label ? { label: data.label, lastFour: data.lastFour, uid } : undefined);
    }, () => setTag(undefined));
  }, [canEdit, id, uid]);

  const active = editing ? category : transaction.category;
  const defaultCategory = Categories[active as CategoryKey];
  const categoryName = custom.find(item => item.id === active)?.name ?? defaultCategory?.label ?? "Other";
  const privateMethod = canEdit && tag?.uid === uid ? tag : undefined;
  const share = Math.max(0, Math.round(Math.abs(transaction.amount) * 100) -
    (participants ?? []).reduce((sum, person) => sum + Math.round(person.amount * 100), 0)) / 100;
  const signedAmount = `${expense ? "−" : "+"}${formatMoney(Math.abs(transaction.amount), code)}`;
  const date = new Date(transaction.date);

  const run = async (work: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save the change. Try again."); }
    finally { pending.current = false; setBusy(false); }
  };

  const startEdit = () => {
    setDescription(transaction.title);
    setAmount(String(Math.abs(transaction.amount)));
    setCategory(transaction.category);
    setNote(transaction.note || "");
    setFeedback("");
    setEditing(true);
  };

  const save = () => {
    if (!description.trim()) { setError("Enter a description."); return; }
    const value = Number(amount.trim().replace(",", "."));
    const changed = !shared && value !== Math.abs(transaction.amount);
    if (changed && (!/^\d*(?:[.,]\d{0,2})?$/.test(amount.trim()) || !Number.isFinite(value) || value <= 0)) {
      setError("Enter an amount greater than zero with up to two decimal places.");
      return;
    }
    const commit = () => void run(async () => {
      await useTransactionStore.getState().updateTransaction(id, {
        title: description.trim(), category: category as CategoryKey, note: note.trim(),
        ...(changed ? { amount: expense ? -value : value } : {}),
      });
      Keyboard.dismiss();
      setEditing(false);
      setFeedback("Changes saved");
    });
    if (changed) {
      Alert.alert("Change transaction amount?",
        `${account?.name || "The recorded account"} will reflect the change from ${formatMoney(Math.abs(transaction.amount), code)} to ${formatMoney(value, code)} ${code}.`,
        [{ text: "Cancel", style: "cancel" }, { text: "Save amount", onPress: commit }]);
    } else commit();
  };

  const remove = () => {
    const from = account?.name ? ` for ${account.name}` : "";
    const linked = shared ? " Linked shares will also be removed or the app will explain why the deletion is blocked." : "";
    Alert.alert("Delete transaction?",
      `Budgett will remove ${transaction.title} and reverse its recorded balance change of ${formatMoney(Math.abs(transaction.amount), code)} ${code}${from}.${linked}`,
      [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => void run(async () => {
        await useTransactionStore.getState().removeTransaction(id);
        if (router.canGoBack()) router.back();
        else router.replace("/(tabs)/activity");
      }) }]);
  };

  return <SettingsPage title={editing ? "Edit transaction" : "Transaction"}>
    {!!feedback && !editing && <Text accessibilityLiveRegion="polite" style={[styles.label, { color: Colors.success }]}>{feedback}</Text>}
    <View style={styles.card}>
      <Text style={styles.detail}>{shared ? "Shared expense" : expense ? "Expense" : "Income"} · {code}</Text>
      <Text style={[Typography.financialTotal, { color: expense ? Colors.expense : Colors.income }]}>{signedAmount}</Text>
      <Text accessibilityRole="header" style={styles.label}>{transaction.title}</Text>
    </View>
    <View>
      <FinanceRow title={expense ? "Paid from" : "Deposited into"} detail={
        [account?.name ?? (canEdit ? "Account unavailable" : "Shared transaction"),
          privateMethod ? `via ${privateMethod.label}${privateMethod.lastFour ? ` · •••• ${privateMethod.lastFour}` : ""}` : ""]
          .filter(Boolean).join(" · ")} icon="wallet-outline" />
      <FinanceRow title="Date" detail={date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        icon="calendar-outline" />
      {!editing && <FinanceRow title="Category" detail={categoryName} icon="tag-outline" />}
      {!editing && transaction.note ? <FinanceRow title="Note" detail={transaction.note} icon="note-text-outline" /> : null}
    </View>
    {shared && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Split details</Text>
      <Text style={styles.detail}>Paid by {canEdit ? "you" : transaction.createdByName || "the person who recorded it"}</Text>
      {canEdit && <Text style={styles.detail}>Your share · {formatMoney(share, code)} {code}</Text>}
      {participants?.map(person => <FinanceRow key={person.uid} title={person.displayName || "Participant"}
        detail={person.username ? `@${person.username}` : undefined}
        value={`${formatMoney(person.amount, code)} ${code}`} icon="account-outline" />)}
    </View>}
    {editing && <>
      <Input label="Description" value={description} onChangeText={setDescription} editable={!busy} />
      {shared ? <Text style={styles.detail}>The amount and account are fixed for this split. You can update its description, category, and note.</Text> :
        <Input label={`Amount (${code})`} value={amount} onChangeText={setAmount} editable={!busy} keyboardType="decimal-pad" />}
      <FinanceRow title="Category" detail={categoryName} icon="tag-outline" disabled={busy} onPress={() => setShowCategory(true)} />
      <Input label="Note (optional)" value={note} onChangeText={setNote} editable={!busy} multiline />
      <OptionSheet visible={showCategory} title="Choose category" onClose={() => setShowCategory(false)}>
        {[...Object.entries(Categories).map(([key, item]) => ({ key, label: item.label, icon: item.ionIcon, color: item.color })),
          ...custom.map(item => ({ key: item.id, label: item.name, icon: item.icon, color: item.color }))].map(item => (
          <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.key === category }}
            style={{ minHeight: 48, flexDirection: "row", gap: Spacing.md, alignItems: "center" }}
            onPress={() => { setCategory(item.key); setShowCategory(false); }}>
            <CategoryIcon name={item.icon} color={item.color} size={20} contained />
            <Text style={[styles.label, { flex: 1 }]}>{item.label}</Text>
            {category === item.key && <Text style={styles.detail}>Selected</Text>}
          </Pressable>
        ))}
      </OptionSheet>
    </>}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {canEdit && (editing ? <View style={styles.row}>
      <GradientButton title="Save changes" loading={busy} onPress={save} />
      <GradientButton title="Cancel edit" variant="secondary" disabled={busy} onPress={() => { setEditing(false); setError(""); }} />
    </View> : <View style={styles.row}>
      <GradientButton title="Edit transaction" variant="secondary" disabled={busy} onPress={startEdit} />
      <GradientButton title="Delete transaction" variant="error" disabled={busy} onPress={remove} />
    </View>)}
  </SettingsPage>;
}
