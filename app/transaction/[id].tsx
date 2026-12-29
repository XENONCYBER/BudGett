import { Avatar } from "@/components/ui/Avatar";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { db } from "@/config/firebase";
import { Categories, chartCategoryColor, Group, groupPositionFor, groupedCorners, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { CURRENCIES, entryCurrency, formatMoney, walletCurrency } from "@/store/currency";
import { financeCollection, paymentMethodLabel } from "@/store/finance-accounts";
import { parseMoneyInput, remainingSplitAmount } from "@/store/ledger-math";
import { dayKey } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { mapTransaction, useTransactionStore, type Transaction } from "@/store/transaction-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";

export default function TransactionDetailScreen() {
  const Colors = useColors();
  const styles = useSettingsPageStyles();
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const uid = useAuthStore(state => state.user?.uid);
  const [result, setResult] = useState<{ uid: string; id: string; transaction?: Transaction; error?: boolean; confirmed?: boolean }>();
  const current = result?.uid === uid && result?.id === id ? result : undefined;

  useEffect(() => {
    if (!uid || !id) return;
    return onSnapshot(doc(db, "transactions", id), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.exists()) setResult({ uid, id, transaction: mapTransaction(snapshot), confirmed: !snapshot.metadata.hasPendingWrites });
      else if (!snapshot.metadata.fromCache) setResult({ uid, id });
    }, () => setResult({ uid, id, error: true }));
  }, [uid, id]);

  if (current?.transaction && uid) return <TransactionDetail key={id}
    transaction={current.transaction} uid={uid} saved={!!current.confirmed && current.transaction.createdBy === uid &&
      (saved === "expense" || saved === "income")} />;

  return <SettingsPage title="Transaction" backFallback="/(tabs)/activity">
    {current ? (
      <Text accessibilityLiveRegion="polite" style={current.error ? styles.error : styles.detail}>
        {current.error ? "Could not open this transaction. Check your connection and access." : "This transaction is no longer available."}
      </Text>
    ) : <ActivityIndicator accessibilityLabel="Loading transaction" color={Colors.primary.main} />}
    <GradientButton title="View Activity" variant="secondary" onPress={() => router.navigate("/(tabs)/activity")} />
  </SettingsPage>;
}

function TransactionDetail({ transaction, uid, saved }: { transaction: Transaction; uid: string; saved: boolean }) {
  const Colors = useColors();
  const styles = useSettingsPageStyles();
  const receiptStyles = useReceiptStyles();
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
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; commit: () => void }>();
  const [description, setDescription] = useState(transaction.title);
  const [category, setCategory] = useState<string>(transaction.category);
  const [amount, setAmount] = useState(String(Math.abs(transaction.amount)));
  const [accountId, setAccountId] = useState(transaction.accountId ?? "");
  const eligibleAccounts = accounts.filter(wallet => wallet.id === transaction.accountId ||
    (wallet.type !== "broker" && walletCurrency(wallet, fallback) === code));
  const [note, setNote] = useState(transaction.note || "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(saved ? expense ? "Expense saved" : "Income saved" : "");
  const [error, setError] = useState("");
  const pending = useRef(false);
  const initial = useRef(transaction);
  const dismissEditor = useCallback(() => {
    if (pending.current) return true;
    if (!editing) return false;
    Keyboard.dismiss();
    setEditing(false);
    setError("");
    return true;
  }, [editing]);
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", dismissEditor);
    return () => subscription.remove();
  }, [dismissEditor]));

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
  const customCategory = custom.find(item => item.id === active);
  const categoryIcon = customCategory?.icon ?? defaultCategory?.ionIcon ?? Categories.other.ionIcon;
  const accent = chartCategoryColor(Colors, active, customCategory?.color);
  const privateMethod = canEdit && tag?.uid === uid ? tag : undefined;
  const share = Math.max(0, remainingSplitAmount(Math.abs(transaction.amount), (participants ?? []).map(person => person.amount)));
  const yourShare = canEdit ? share : participants?.find(person => person.uid === uid)?.amount;
  const signedAmount = `${expense ? "−" : "+"}${formatMoney(Math.abs(transaction.amount), code)}`;
  const date = new Date(transaction.date);
  const validDate = Number.isFinite(date.getTime());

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
    initial.current = transaction;
    setDescription(transaction.title);
    setAmount(String(Math.abs(transaction.amount)));
    setAccountId(transaction.accountId ?? "");
    setCategory(transaction.category);
    setNote(transaction.note || "");
    setFeedback("");
    setEditing(true);
  };

  const save = () => {
    if (!description.trim()) { setError("Enter a description."); return; }
    const before = initial.current;
    const value = amount === String(Math.abs(before.amount)) ? Math.abs(before.amount) : parseMoneyInput(amount);
    if (!value) {
      setError("Enter an amount greater than zero with up to two decimal places.");
      return;
    }
    const changed = value !== Math.abs(before.amount);
    const moved = !!accountId && accountId !== before.accountId;
    if (changed && shared && remainingSplitAmount(value, (before.participants ?? []).map(person => person.amount)) < 0) {
      setError("The total must cover everyone’s existing shares.");
      return;
    }
    const nextAmount = expense ? -value : value;
    const delta = nextAmount - before.amount;
    const commit = () => void run(async () => {
      await useTransactionStore.getState().updateTransaction(id, {
        title: description.trim(), category: category as CategoryKey, note: note.trim(),
        ...(changed ? { amount: nextAmount } : {}),
        ...(moved ? { accountId } : {}),
      }, { amount: before.amount, version: before.version });
      Keyboard.dismiss();
      setEditing(false);
      setFeedback("Changes saved");
    });
    if (changed || moved) {
      const nextWallet = walletMap.get(accountId)?.name ?? "the selected account";
      const message = moved
        ? `The previous amount will be reversed on ${account?.name ?? "the original account"} and ${formatMoney(value, code)} will be recorded on ${nextWallet}. Any payment method tag will be cleared.`
        : `${account?.name ?? "The recorded account"} will ${delta < 0 ? "decrease" : "increase"} by ${formatMoney(Math.abs(delta), code)}.`;
      setConfirmation({ title: moved ? "Move transaction?" : "Change transaction amount?",
        message: message + (shared ? " Everyone else’s share stays the same." : ""), commit });
    } else if (shared) {
      setConfirmation({ title: "Update shared expense?", message: "The changes also apply to the linked split entries.", commit });
    } else commit();
  };

  const remove = () => {
    const walletName = account?.name ?? "The recorded account";
    const linked = shared ? " Linked shares will also be removed. Settled shares must be restored first." : "";
    Alert.alert("Delete transaction?",
      `${walletName} will ${transaction.amount < 0 ? "increase" : "decrease"} by ${formatMoney(Math.abs(transaction.amount), code)} ${code}.${linked}`,
      [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => void run(async () => {
        await useTransactionStore.getState().removeTransaction(id, { amount: transaction.amount, version: transaction.version });
        if (router.canGoBack()) router.back();
        else router.replace("/(tabs)/activity");
      }) }]);
  };

  const kind = shared ? "Shared expense" : expense ? "Expense" : "Income";
  const detailRows = [
    { title: "Date", detail: validDate ? date.toLocaleDateString(undefined, { dateStyle: "long" }) : "Date unavailable", icon: "calendar-outline" },
    ...(validDate ? [{ title: "Time", detail: date.toLocaleTimeString(undefined, { timeStyle: "short" }), icon: "clock-outline" }] : []),
    { title: "Account", detail: [account?.name ?? (canEdit ? "Account unavailable" : "Shared transaction"), account?.purpose, code]
      .filter(Boolean).join(" · "), icon: "wallet-outline" },
    ...(privateMethod ? [{ title: "Payment method", detail: paymentMethodLabel(privateMethod), icon: "contactless-payment" }] : []),
    { title: "Type", detail: kind, icon: expense ? "arrow-top-right" : "arrow-bottom-left" },
  ] as { title: string; detail: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[];
  return <SettingsPage title={editing ? "Edit transaction" : "Transaction"}
    backFallback="/(tabs)/activity"
    headerAction={canEdit && <HeaderAction label={editing ? "Save changes" : "Edit transaction"}
      icon={editing ? "check" : "pencil-outline"} filled={editing} disabled={busy} onPress={editing ? save : startEdit} />}
    onBack={editing || busy ? dismissEditor : undefined}>
    <Stack.Screen options={{ gestureEnabled: !editing && !busy }} />
    {!!feedback && !editing && <Animated.View entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)} style={receiptStyles.confirmation}>
      <MaterialCommunityIcons name="check-circle-outline" color={Colors.success} size={19} />
      <Text accessibilityLiveRegion="polite" style={receiptStyles.confirmedText}>{feedback}</Text>
    </Animated.View>}
    <View style={receiptStyles.group}>
      <PressableCategoryReceipt editing={editing} busy={busy} icon={categoryIcon} name={categoryName} tint={accent}
        onPress={() => setShowCategory(true)} />
      <View style={[receiptStyles.amountBlock, groupedCorners("last", Shape.xxl), expense ? receiptStyles.expenseHero : receiptStyles.incomeHero]}>
        {editing ? <View style={receiptStyles.amountEdit}>
          <Text style={[receiptStyles.amount, { color: expense ? Colors.expense : Colors.income }]}>
            {expense ? "−" : "+"}{CURRENCIES[code].symbol}
          </Text>
          <TextInput accessibilityLabel={`Amount (${code})`} value={amount} onChangeText={setAmount} editable={!busy}
            keyboardType="decimal-pad" placeholder="0" placeholderTextColor={Colors.text.muted} selectionColor={Colors.primary.main}
            style={[receiptStyles.amount, receiptStyles.amountInput, { color: expense ? Colors.expense : Colors.income,
              width: Math.min(235, Math.max(34, (amount.length || 1) * 26)) }]} />
          <MaterialCommunityIcons name="pencil-outline" size={18} color={Colors.text.secondary} />
        </View> : <Text style={[receiptStyles.amount, { color: expense ? Colors.expense : Colors.income }]}>{signedAmount}</Text>}
        {!editing ? <Text accessibilityRole="header" style={receiptStyles.title}>{transaction.title}</Text> :
          <View style={receiptStyles.editFields}>
            <Input label="Description" value={description} onChangeText={setDescription} editable={!busy} />
            {shared && <Text style={styles.detail}>Changing the total adjusts your share. Everyone else’s share stays the same.</Text>}
          </View>}
      </View>
    </View>
    <Text accessibilityRole="header" style={receiptStyles.sectionTitle}>Details</Text>
    <View style={receiptStyles.group}>
      {detailRows.map((row, index) => editing && row.title === "Account"
        ? <AccountDropdown key={row.title} label="Account" value={accountId} wallets={eligibleAccounts}
          currency={fallback} disabled={busy} onChange={setAccountId} />
        : <FinanceRow key={row.title} {...row} groupPosition={groupPositionFor(index, detailRows.length)} />)}
    </View>
    <Text accessibilityRole="header" style={receiptStyles.sectionTitle}>Note</Text>
    {editing ? <Input label="Note (optional)" value={note} onChangeText={setNote} editable={!busy} multiline />
      : <FinanceRow title={transaction.note || "No note added"} icon="note-text-outline" />}
    {shared && <View style={styles.section}>
      <Text accessibilityRole="header" style={receiptStyles.sectionTitle}>Split details</Text>
      <Text style={styles.detail}>Paid by {canEdit ? "you" : transaction.createdByName || "the person who recorded it"}</Text>
      {yourShare !== undefined && <FinanceRow title="Your share" value={formatMoney(yourShare, code)} icon="account-outline" />}
      <View style={receiptStyles.group}>
        {participants?.map((person, index) => <View key={person.uid}
          style={[receiptStyles.participant, groupedCorners(groupPositionFor(index, participants.length))]}>
          <Avatar name={person.displayName || "Participant"} size="sm" />
          <View style={receiptStyles.participantName}>
            <Text style={receiptStyles.title}>{person.displayName || "Participant"}</Text>
            {!!person.username && <Text style={styles.detail}>@{person.username}</Text>}
          </View>
          <Text style={receiptStyles.shareAmount}>{formatMoney(person.amount, code)}</Text>
        </View>)}
      </View>
    </View>}
    {editing && <>
      <OptionSheet visible={showCategory} title="Choose category" onClose={() => setShowCategory(false)}>
        <ChoiceTiles value={category} onChange={key => { setCategory(key); setShowCategory(false); }}
          items={[...Object.entries(Categories).map(([value, item]) => ({ value, label: item.label, icon: item.ionIcon })),
            ...custom.map(item => ({ value: item.id, label: item.name, icon: item.icon, color: item.color }))].map(item => ({
            ...item, art: <CategoryIcon name={item.icon} color={chartCategoryColor(Colors, item.value, "color" in item ? item.color : undefined)} size={20} contained />,
          }))} />
      </OptionSheet>
    </>}
    {confirmation && <ConfirmDialog visible title={confirmation.title} message={confirmation.message}
      confirmText="Save changes" onClose={() => setConfirmation(undefined)} onConfirm={() => {
        setConfirmation(undefined);
        confirmation.commit();
      }} />}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {canEdit && (editing ? <View style={styles.row}>
      <GradientButton title="Cancel edit" variant="secondary" disabled={busy} onPress={dismissEditor} />
    </View> : <View style={styles.row}>
      {saved && validDate && <GradientButton title="View in Activity" disabled={busy} onPress={() =>
        router.dismissTo({ pathname: "/(tabs)/activity", params: { month: dayKey(date) } })} />}
      <GradientButton title="Delete transaction" variant="errorTonal" disabled={busy} onPress={remove}
        icon={<MaterialCommunityIcons name="trash-can-outline" size={20} color={Colors.error} />} />
    </View>)}
  </SettingsPage>;
}

function PressableCategoryReceipt({ editing, busy, name, icon, tint, onPress }: {
  editing: boolean; busy: boolean; name: string; icon: string; tint: string; onPress: () => void;
}) {
  const colors = useColors();
  const styles = useReceiptStyles();
  const row = <>
    <CategoryIcon name={icon} size={22} color={tint} contained containerSize={42} />
    <Text style={styles.categoryName}>{name}</Text>
    {editing && <MaterialCommunityIcons name="chevron-down" size={20} color={colors.text.primary} />}
  </>;
  const shape = [styles.category, groupedCorners("first", Shape.xxl)];
  return editing
    ? <Pressable accessibilityRole="button" accessibilityLabel={"Change category, " + name}
        style={({ pressed }) => [...shape, pressed && styles.pressed]} disabled={busy} onPress={onPress}>{row}</Pressable>
    : <View style={shape}>{row}</View>;
}

const useReceiptStyles = createThemedStyles(colors => StyleSheet.create({
  group: { gap: Group.gap },
  category: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface.containerHigh,
    gap: Spacing.md, padding: Spacing.md, overflow: "hidden" },
  categoryName: { ...Typography.titleMedium, color: colors.text.primary, flex: 1, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  amountBlock: { alignItems: "center", paddingHorizontal: Spacing.xl, paddingVertical: Spacing.xxl, gap: Spacing.xs },
  editFields: { alignSelf: "stretch", marginTop: Spacing.md },
  expenseHero: { backgroundColor: colors.errorContainer },
  incomeHero: { backgroundColor: colors.successContainer },
  confirmation: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.xs,
    backgroundColor: colors.surface.container, borderRadius: Shape.full, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  confirmedText: { ...Typography.labelLarge, color: colors.success, flexShrink: 1 },
  title: { ...Typography.titleMedium, color: colors.text.primary },
  sectionTitle: { ...Typography.titleLarge, color: colors.text.primary },
  amount: { ...Typography.financialTotal, textAlign: "center", letterSpacing: -1 },
  amountEdit: { flexDirection: "row", alignItems: "center", justifyContent: "center", maxWidth: "100%", gap: 3 },
  amountInput: { flexShrink: 1, maxWidth: "70%", textAlign: "left", padding: 0, outlineWidth: 0 },
  participant: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.md, backgroundColor: colors.surface.container },
  participantName: { flex: 1, minWidth: 0 },
  shareAmount: { ...Typography.financialValue, color: colors.text.primary, maxWidth: "42%", textAlign: "right" },
}));
