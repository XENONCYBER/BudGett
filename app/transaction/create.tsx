import { SplitOptionModal, type SplitMode } from "@/components/transaction/SplitOptionModal";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input, SearchInput } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { WalletCard } from "@/components/ui/WalletCard";
import { Categories, Colors, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { useContactsStore } from "@/store/contacts-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useFinanceRecords, type PaymentMethod } from "@/store/finance-accounts";
import { useFriendsStore } from "@/store/friends-store";
import { equalShares } from "@/store/ledger-math";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import { playTransactionFeedback } from "@/store/transaction-feedback";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type EntryType = "expense" | "income";
type Sheet = "account" | "category" | "people";

export default function CreateTransactionScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { account: initialAccount } = useLocalSearchParams<{ account?: string }>();
  const { currency: appCurrency, defaultAccountId, defaultCategoryId } = useSettingsStore();
  const accounts = useAccountStore(state => state.accounts);
  const uid = useAuthStore(state => state.user?.uid);
  const displayName = useUserStore(state => state.profile?.displayName);
  const customCategories = useCategoryStore(state => state.customCategories);
  const friends = useFriendsStore(state => state.friends);
  const contacts = useContactsStore(state => state.contacts);
  const methods = useFinanceRecords<PaymentMethod>(uid, "paymentMethods");

  const [type, setType] = useState<EntryType>("expense");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [accountChoice, setAccountChoice] = useState(initialAccount);
  const [category, setCategory] = useState(() => defaultCategoryId && (
    Object.hasOwn(Categories, defaultCategoryId) || customCategories.some(item => item.id === defaultCategoryId)
  ) ? defaultCategoryId : "other");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [today] = useState(() => dayKey(new Date()));
  const [date, setDate] = useState(today);
  const [methodId, setMethodId] = useState<string>();
  const [sheet, setSheet] = useState<Sheet>();
  const [peopleSearch, setPeopleSearch] = useState("");
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [contactIds, setContactIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>("exact");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number>>({});
  const [showSplitAmounts, setShowSplitAmounts] = useState(false);
  const [issue, setIssue] = useState<{ field?: "title" | "amount" | "date"; message: string }>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  const wallets = accounts.filter(account => account.type !== "broker");
  const wallet = accountChoice
    ? wallets.find(account => account.id === accountChoice)
    : wallets.find(account => account.id === defaultAccountId) ?? wallets.find(account => account.isDefault) ?? wallets[0];
  const code = walletCurrency(wallet, appCurrency);
  const availableMethods = methods?.items.filter(item => item.walletId === wallet?.id && !item.archived) ?? [];
  const selectedMethod = availableMethods.find(item => item.id === methodId);
  const number = /^\d*(?:[.,]\d{0,2})?$/.test(amount.trim()) ? Number(amount.trim().replace(",", ".")) : NaN;
  const total = Number.isFinite(number) && number > 0 ? number : 0;
  const isExpense = type === "expense";
  const people = isExpense ? [...friendIds, ...contactIds] : [];
  const equal = equalShares(total, people.length + 1);
  const shareFor = (id: string) => splitMode === "equal" ? equal[people.indexOf(id) + 1] ?? 0 : splitAmounts[id] ?? 0;
  const othersMinor = people.reduce((sum, id) => sum + Math.round(shareFor(id) * 100), 0);
  const ours = (Math.round(total * 100) - othersMinor) / 100;
  const builtIn = Categories[category as CategoryKey];
  const custom = customCategories.find(item => item.id === category);

  const open = (next: Sheet) => {
    Keyboard.dismiss();
    setSheet(next);
  };

  const back = () => {
    if (pending.current) return;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/activity");
  };

  const save = async () => {
    if (pending.current) return;
    if (!name.trim()) { setIssue({ field: "title", message: "Enter what this transaction was for." }); return; }
    if (!total || !Number.isSafeInteger(Math.round(total * 100))) {
      setIssue({ field: "amount", message: "Enter an amount greater than zero with up to two decimal places." });
      return;
    }
    if (!wallet || !uid) { setIssue({ message: "Choose an available account before saving." }); return; }
    if (methodId && !selectedMethod) { setIssue({ message: "Choose an available payment method or select None." }); return; }
    if (people.length && code !== appCurrency) {
      setIssue({ message: `Shared expenses use ${appCurrency}. Choose an account in that currency.` });
      return;
    }
    if (people.length && ours < 0) { setIssue({ message: "The selected shares exceed the total expense." }); return; }

    let entryDate: Date;
    try {
      const now = new Date();
      entryDate = date === dayKey(now) ? now : dateForDay(date);
    } catch {
      setShowDate(true);
      setIssue({ field: "date", message: "Enter a valid date in YYYY-MM-DD format." });
      return;
    }

    pending.current = true;
    setSaving(true);
    setIssue(undefined);
    try {
      const splitFriends = isExpense ? friendIds.map(id => {
        const friend = friends.find(item => item.uid === id);
        if (!friend) throw new Error("A selected friend is unavailable. Review the split and try again.");
        return { uid: id, name: friend.displayName, username: friend.username, amount: shareFor(id) };
      }) : [];
      const splitContacts = isExpense ? contactIds.map(id => {
        const contact = contacts.find(item => item.id === id);
        if (!contact) throw new Error("A selected contact is unavailable. Review the split and try again.");
        return { id, name: contact.name, amount: shareFor(id) };
      }) : [];
      const participants = [
        ...splitFriends.map(person => ({ uid: person.uid, displayName: person.name, username: person.username, amount: person.amount, status: "active" as const })),
        ...splitContacts.map(person => ({ uid: person.id, displayName: person.name, username: "", amount: person.amount, status: "active" as const })),
      ];
      const id = await useTransactionStore.getState().addTransaction({
        title: name.trim(), amount: isExpense ? -total : total, category: category as CategoryKey,
        date: entryDate, createdBy: uid, createdByName: displayName || "You", participants,
        accountId: wallet.id, type, note: note.trim() || null,
      }, { friends: splitFriends, contacts: splitContacts }, selectedMethod?.id);

      if (useAuthStore.getState().user?.uid === uid) {
        void playTransactionFeedback();
        Keyboard.dismiss();
        router.replace({ pathname: "/transaction/[id]", params: { id, saved: type } });
      }
    } catch (error) {
      setIssue({ message: error instanceof Error ? error.message : "Could not save. Check your connection and try again." });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const query = peopleSearch.trim().toLowerCase();
  const visibleFriends = friends.filter(item => item.displayName.toLowerCase().includes(query));
  const visibleContacts = contacts.filter(item => item.name.toLowerCase().includes(query));
  const toggleId = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];

  return (
    <View style={[styles.screen, { paddingTop: top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close add transaction" disabled={saving} onPress={back} style={styles.close}>
          <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Add transaction</Text>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <View style={styles.segment}>
            {(["expense", "income"] as const).map(item => (
              <GradientButton key={item} title={item === "expense" ? "Expense" : "Income"} size="sm"
                variant={type === item ? "primary" : "secondary"} style={styles.flex}
                accessibilityState={{ selected: type === item }} disabled={saving}
                onPress={() => { if (type !== item) { setType(item); setMethodId(undefined); } }} />
            ))}
          </View>
          <View style={styles.amountBox}>
            <Input label={`Amount (${code})`} value={amount} keyboardType="decimal-pad"
              editable={!saving} onChangeText={setAmount} placeholder="0.00" style={styles.amount}
              error={issue?.field === "amount" ? issue.message : undefined} containerStyle={styles.field} />
          </View>
          <Input label="Description" value={name} editable={!saving} onChangeText={setName}
            placeholder={isExpense ? "e.g. Groceries" : "e.g. Salary"}
            error={issue?.field === "title" ? issue.message : undefined} containerStyle={styles.field} />

          <FinanceRow title={isExpense ? "Paid from" : "Deposit into"}
            detail={wallet ? [wallet.name, wallet.purpose, code].filter(Boolean).join(" · ") : "Choose an account"}
            icon={isExpense ? "wallet-outline" : "bank-transfer-in"} onPress={() => open("account")} disabled={saving} />
          {availableMethods.length > 0 && isExpense && <View style={styles.formGroup}>
            <Text style={styles.label}>Payment method (optional)</Text>
            <View style={styles.options}>
              <GradientButton title="None" size="sm" disabled={saving} accessibilityState={{ selected: !methodId }}
                variant={methodId ? "secondary" : "primary"} onPress={() => setMethodId(undefined)} />
              {availableMethods.map(item => <GradientButton key={item.id}
                title={item.lastFour ? `${item.label} · •••• ${item.lastFour}` : item.label}
                size="sm" disabled={saving} accessibilityState={{ selected: methodId === item.id }}
                variant={methodId === item.id ? "primary" : "secondary"} onPress={() => setMethodId(item.id)} />)}
            </View>
          </View>}
          {isExpense && methods?.error && <Text style={styles.detail}>Payment methods could not be loaded.</Text>}
          <FinanceRow title="Category" detail={custom?.name ?? builtIn?.label ?? "Other"} icon="tag-outline"
            disabled={saving} onPress={() => open("category")} />
          <FinanceRow title="Date" detail={date === today ? `Today · ${formatDay(date)}` : formatDay(date)} icon="calendar-blank-outline"
            disabled={saving} onPress={() => setShowDate(value => !value)} />
          {showDate && <Input label="Date (YYYY-MM-DD)" value={date} editable={!saving} onChangeText={setDate}
            maxLength={10} error={issue?.field === "date" ? issue.message : undefined} containerStyle={styles.field} />}

          {isExpense && <FinanceRow title="Split with people" detail={people.length ? `${people.length} selected` : "Optional"}
            icon="account-group-outline" onPress={() => open("people")} disabled={saving} />}
          {people.length > 0 && <View style={styles.amountBox}>
            <Text style={styles.detail}>Paid by you · {formatMoney(total, code)} {code}</Text>
            <Text style={styles.detail}>{ours < 0 ? "Over-allocated by" : "Your share"} · {formatMoney(Math.abs(ours), code)} {code}</Text>
            {code !== appCurrency && <Text style={styles.error}>Choose a wallet in {appCurrency} for a shared expense.</Text>}
            <GradientButton title={splitMode === "equal" ? "Edit equal split" : "Set split amounts"} size="sm"
              disabled={saving || !total} variant="secondary"
              onPress={() => { Keyboard.dismiss(); setShowSplitAmounts(true); }} />
          </View>}
          {showNote ? <Input label="Note (optional)" value={note} onChangeText={setNote} editable={!saving} multiline
            containerStyle={styles.field} /> :
            <FinanceRow title="Add a note" icon="note-text-outline" disabled={saving} onPress={() => setShowNote(true)} />}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(bottom, Spacing.sm) }]}>
          {issue && <Text accessibilityLiveRegion="polite" style={styles.error}>{issue.message}</Text>}
          <GradientButton title={isExpense ? "Save expense" : "Save income"} loading={saving} onPress={() => void save()} />
        </View>
      </KeyboardAvoidingView>

      <OptionSheet visible={sheet === "account"} title="Choose account" onClose={() => setSheet(undefined)}>
        {wallets.map(item => <WalletCard key={item.id} account={item} currency={appCurrency}
          selected={wallet?.id === item.id} onPress={() => {
            setAccountChoice(item.id);
            if (wallet?.id !== item.id) setMethodId(undefined);
            setSheet(undefined);
          }} />)}
        {!wallets.length && <FinanceRow title="Add an account" icon="wallet-plus-outline" onPress={() => {
          setSheet(undefined);
          router.push({ pathname: "/settings/accounts/[id]", params: { id: "new" } });
        }} />}
      </OptionSheet>
      <OptionSheet visible={sheet === "category"} title="Choose category" onClose={() => setSheet(undefined)}>
        {[...Object.entries(Categories).map(([key, item]) => ({ key, label: item.label, icon: item.ionIcon, color: item.color })),
          ...customCategories.map(item => ({ key: item.id, label: item.name, icon: item.icon, color: item.color }))].map(item => (
          <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: category === item.key }}
            style={styles.categoryRow} onPress={() => { setCategory(item.key); setSheet(undefined); }}>
            <CategoryIcon name={item.icon} color={item.color} size={20} contained />
            <Text style={styles.categoryName}>{item.label}</Text>
            {category === item.key && <MaterialCommunityIcons name="check" size={20} color={Colors.primary.main} />}
          </Pressable>
        ))}
      </OptionSheet>
      <OptionSheet visible={sheet === "people"} title="Split with people" onClose={() => setSheet(undefined)}>
        <SearchInput accessibilityLabel="Search people" placeholder="Search people" value={peopleSearch}
          onChangeText={setPeopleSearch} onClear={() => setPeopleSearch("")} />
        {visibleFriends.map(item => <FinanceRow key={item.uid} title={item.displayName} detail="Friend" icon="account-outline"
          selected={friendIds.includes(item.uid)} onPress={() => setFriendIds(ids => toggleId(ids, item.uid))} />)}
        {visibleContacts.map(item => <FinanceRow key={item.id} title={item.name} detail="Private contact" icon="contacts-outline"
          selected={contactIds.includes(item.id)} onPress={() => setContactIds(ids => toggleId(ids, item.id))} />)}
        {!visibleFriends.length && !visibleContacts.length && <Text style={styles.detail}>
          {query ? "No people match your search." : "Add friends or contacts in People to split this expense."}
        </Text>}
        <GradientButton title={people.length ? `Done · ${people.length} selected` : "Done"} onPress={() => setSheet(undefined)} />
      </OptionSheet>
      {showSplitAmounts && <SplitOptionModal visible onClose={() => setShowSplitAmounts(false)}
        onConfirm={(mode, amounts) => { setSplitMode(mode); setSplitAmounts(amounts); }}
        totalAmount={total} selectedFriendIds={friendIds} selectedContactIds={contactIds}
        currentMode={splitMode} currentAmounts={splitAmounts} currency={code} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { ...Typography.pageTitle, flex: 1, color: Colors.text.primary },
  form: { padding: Spacing.lg, gap: Spacing.md },
  segment: { flexDirection: "row", gap: Spacing.sm },
  field: { marginBottom: 0 },
  amountBox: { padding: Spacing.md, backgroundColor: Colors.surface.container, borderRadius: Shape.lg, gap: Spacing.sm },
  amount: Typography.financialTotal,
  formGroup: { gap: Spacing.sm, paddingVertical: Spacing.sm },
  label: { ...Typography.titleSmall, color: Colors.text.primary },
  options: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  error: { ...Typography.bodyMedium, color: Colors.error },
  footer: { paddingTop: Spacing.sm, paddingHorizontal: Spacing.lg, gap: Spacing.sm,
    backgroundColor: Colors.surface.container, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.outline },
  categoryRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.outline, paddingVertical: Spacing.sm },
  categoryName: { ...Typography.titleMedium, color: Colors.text.primary, flex: 1 },
});
