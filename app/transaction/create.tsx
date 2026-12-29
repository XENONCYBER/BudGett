import { SubpageHeader } from "@/components/ui/SettingsPage";
import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { useBrowseKeyboardVisible } from "@/components/navigation/AddTransactionButton";
import { SplitOptionModal, splitPersonKey, type SplitMode } from "@/components/transaction/SplitOptionModal";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Avatar } from "@/components/ui/Avatar";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { Input, SearchInput } from "@/components/ui/Input";
import { ConnectedGrid } from "@/components/ui/ConnectedGrid";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { WalletCard } from "@/components/ui/WalletCard";
import { Categories, chartCategoryColor, expressiveColor, Group, groupPositionFor, groupedCorners, groupedCornersH, Shape, Spacing, Typography, type CategoryKey } from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { useContactsStore } from "@/store/contacts-store";
import { CURRENCIES, formatMoney, walletCurrency } from "@/store/currency";
import { canLinkMethod, paymentMethodLabel, useFinanceRecords, type PaymentMethod } from "@/store/finance-accounts";
import { useFriendsStore } from "@/store/friends-store";
import { equalShares, parseMoneyInput, remainingSplitAmount } from "@/store/ledger-math";
import { dateForDay, dayKey, formatDay } from "@/store/planner-dates";
import { useQuickTransactionStore } from "@/store/quick-transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import { playTransactionFeedback } from "@/store/transaction-feedback";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type EntryType = "expense" | "income";
type Sheet = "account" | "method" | "date";
const Calendar = lazy(() => import("react-native-calendars").then(({ Calendar }) => ({ default: Calendar })));

export default function CreateTransactionScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const chrome = useScrollChrome();
  const { account: initialAccount, preset: presetId } = useLocalSearchParams<{ account?: string; preset?: string }>();
  const [preset] = useState(() => useQuickTransactionStore.getState().quickTransactions.find(item => item.id === presetId));
  const appCurrency = useSettingsStore(state => state.currency);
  const defaultAccountId = useSettingsStore(state => state.defaultAccountId);
  const defaultCategoryId = useSettingsStore(state => state.defaultCategoryId);
  const accounts = useAccountStore(state => state.accounts);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const uid = useAuthStore(state => state.user?.uid);
  const displayName = useUserStore(state => state.profile?.displayName);
  const customCategories = useCategoryStore(state => state.customCategories);
  const friends = useFriendsStore(state => state.friends);
  const contacts = useContactsStore(state => state.contacts);
  const keyboardVisible = useBrowseKeyboardVisible();

  const [type, setType] = useState<EntryType>(preset?.type ?? "expense");
  const [name, setName] = useState(preset?.title ?? "");
  const [amount, setAmount] = useState(preset ? String(Math.abs(preset.amount)) : "");
  const [accountChoice, setAccountChoice] = useState(preset?.accountId ?? (typeof initialAccount === "string" ? initialAccount : undefined));
  const [category, setCategory] = useState(() => {
    const code = preset?.category ?? defaultCategoryId;
    return code && (Object.hasOwn(Categories, code) || customCategories.some(item => item.id === code)) ? code : "other";
  });
  const [note, setNote] = useState(preset?.note ?? "");
  const today = dayKey(new Date());
  const [date, setDate] = useState(today);
  const [draftDate, setDraftDate] = useState(date);
  const [dateError, setDateError] = useState<string>();
  const [methodId, setMethodId] = useState<string>();
  const [sheet, setSheet] = useState<Sheet>();
  const [peopleSearch, setPeopleSearch] = useState("");
  const [showPeopleSearch, setShowPeopleSearch] = useState(false);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [contactIds, setContactIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>("exact");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number>>({});
  const [showSplitAmounts, setShowSplitAmounts] = useState(false);
  const [issue, setIssue] = useState<{ field?: "title" | "amount"; message: string }>();
  const [saving, setSaving] = useState(false);
  const [amountFocused, setAmountFocused] = useState(false);
  const pending = useRef(false);
  const committed = useRef(false);
  const amountInput = useRef<TextInputInstance>(null);
  const form = useRef<ScrollViewInstance>(null);
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => pending.current);
    return () => subscription.remove();
  }, []));

  const walletsReady = !!uid && snapshot?.uid === uid;
  const wallets = walletsReady ? accounts.filter(account => account.type !== "broker") : [];
  const wallet = accountChoice
    ? wallets.find(account => account.id === accountChoice)
    : wallets.find(account => account.id === defaultAccountId) ?? wallets.find(account => account.isDefault) ?? wallets[0];
  const code = walletCurrency(wallet, appCurrency);
  const isExpense = type === "expense";
  const methods = useFinanceRecords<PaymentMethod>(isExpense && wallet && canLinkMethod(wallet) ? uid : undefined, "paymentMethods");
  const availableMethods = methods?.items.filter(item => item.walletId === wallet?.id && !item.archived) ?? [];
  const selectedMethod = availableMethods.find(item => item.id === methodId);
  const hasMethodSelector = isExpense && (availableMethods.length > 0 || !!methodId);
  const total = parseMoneyInput(amount) ?? 0;
  const people = isExpense ? [
    ...friendIds.map(id => ({ key: splitPersonKey("friend", id), name: friends.find(item => item.uid === id)?.displayName ?? "Friend" })),
    ...contactIds.map(id => ({ key: splitPersonKey("contact", id), name: contacts.find(item => item.id === id)?.name ?? "Private contact" })),
  ] : [];
  const equal = equalShares(total, people.length + 1);
  const shares = people.map((person, index) => ({ ...person,
    amount: splitMode === "equal" ? equal[index + 1] : splitAmounts[person.key] ?? 0 }));
  const sharesByKey = new Map(shares.map(person => [person.key, person.amount]));
  const ours = remainingSplitAmount(total, shares.map(person => person.amount));
  const categoryItems = [
    ...Object.entries(Categories).map(([key, item]) => ({ key, label: item.label, icon: item.ionIcon })),
    ...customCategories.map(item => ({ key: item.id, label: item.name, icon: item.icon, customColor: item.color })),
  ];
  const amountTint = expressiveColor(Colors, isExpense ? "red" : "green");
  const pickNow = () => { setDate(dayKey(new Date())); setDateError(undefined); };

  const open = (next: Sheet) => {
    Keyboard.dismiss();
    if (next === "date") {
      setDraftDate(date);
      setDateError(undefined);
    }
    setSheet(next);
  };

  const clearIssue = () => { if (issue) setIssue(undefined); };
  const chooseDate = (value: string) => {
    try {
      dateForDay(value);
    } catch {
      setDateError("Use a valid date in YYYY-MM-DD format.");
      return;
    }
    Keyboard.dismiss();
    setDate(value);
    clearIssue();
    setSheet(undefined);
  };

  const back = () => {
    if (pending.current || committed.current) return;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/activity");
  };

  const save = async () => {
    if (pending.current || committed.current) return;
    if (!total) {
      setIssue({ field: "amount", message: "Enter an amount greater than zero with up to two decimal places." });
      form.current?.scrollTo({ y: 0 });
      amountInput.current?.focus();
      return;
    }
    if (!name.trim()) {
      setIssue({ field: "title", message: "Enter what this transaction was for." });
      form.current?.scrollTo({ y: 0 });
      return;
    }
    if (!wallet || !uid) { setIssue({ message: "Choose an available account before saving." }); return; }
    if (methodId && !selectedMethod) { setIssue({ message: "Choose an available payment method or select None." }); return; }
    if (people.length && code !== appCurrency) {
      setIssue({ message: `Shared expenses use ${appCurrency}. Choose an account in that currency.` });
      return;
    }
    if (ours < 0) { setIssue({ message: "The selected shares exceed the total expense." }); return; }
    if (shares.some(person => person.amount <= 0)) {
      setIssue({ message: "Assign an amount to each selected person or remove them from the split." });
      return;
    }

    let entryDate: Date;
    try {
      const now = new Date();
      entryDate = date === dayKey(now) ? now : dateForDay(date);
    } catch {
      open("date");
      setDateError("Use a valid date in YYYY-MM-DD format.");
      return;
    }

    pending.current = true;
    setSaving(true);
    setIssue(undefined);
    let id: string;
    try {
      const splitFriends = isExpense ? friendIds.map(id => {
        const friend = friends.find(item => item.uid === id);
        if (!friend) throw new Error("A selected friend is unavailable. Review the split and try again.");
        return { uid: id, name: friend.displayName, username: friend.username || "", amount: sharesByKey.get(splitPersonKey("friend", id)) ?? 0 };
      }) : [];
      const splitContacts = isExpense ? contactIds.map(id => {
        const contact = contacts.find(item => item.id === id);
        if (!contact) throw new Error("A selected contact is unavailable. Review the split and try again.");
        return { id, name: contact.name, amount: sharesByKey.get(splitPersonKey("contact", id)) ?? 0 };
      }) : [];
      const participants = [
        ...splitFriends.map(person => ({ uid: person.uid, displayName: person.name, username: person.username, amount: person.amount, status: "active" as const })),
        ...splitContacts.map(person => ({ uid: person.id, displayName: person.name, username: "", amount: person.amount, status: "active" as const })),
      ];
      id = await useTransactionStore.getState().addTransaction({
        title: name.trim(), amount: isExpense ? -total : total, category: category as CategoryKey,
        date: entryDate, createdBy: uid, createdByName: displayName || "You", participants,
        accountId: wallet.id, type, note: note.trim() || null,
      }, { friends: splitFriends, contacts: splitContacts }, selectedMethod?.id);

    } catch (error) {
      setIssue({ message: error instanceof Error ? error.message : "Could not save. Check your connection and try again." });
      return;
    } finally {
      pending.current = false;
      setSaving(false);
    }
    committed.current = true;
    if (useAuthStore.getState().user?.uid !== uid) return;
    void playTransactionFeedback();
    Keyboard.dismiss();
    router.replace({ pathname: "/transaction/[id]", params: { id, saved: type } });
    if (preset) useQuickTransactionStore.getState().recordUsage(preset.id);
  };

  const query = peopleSearch.trim().toLowerCase();
  const visibleFriends = friends.filter(item => item.displayName.toLowerCase().includes(query));
  const visibleContacts = contacts.filter(item => item.name.toLowerCase().includes(query));
  const toggleId = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <ChromeContent chrome={chrome}>
          <ScrollView ref={form} onScroll={chrome.onScroll} scrollEventThrottle={32} contentContainerStyle={[styles.form, { paddingTop: chrome.topPadding }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            <View style={styles.heroGroup}><View style={styles.segment}>
              {(["expense", "income"] as const).map(item => {
                const tint = expressiveColor(Colors, item === "expense" ? "red" : "green");
                return (
                <Pressable key={item} accessibilityRole="tab"
                  aria-selected={type === item} disabled={saving}
                  style={({ pressed }) => [styles.segmentOption, item === "expense" ? styles.segmentFirst : styles.segmentLast, (type === item || pressed) && { backgroundColor: tint.background }]}
                  onPress={() => { if (type !== item) { setType(item); setMethodId(undefined); clearIssue(); } }}>
                  <MaterialCommunityIcons name={item === "expense" ? "arrow-top-right" : "arrow-bottom-left"} size={19}
                    color={tint.ink} />
                  <Text style={[styles.segmentLabel, type === item && { color: tint.ink, fontWeight: "700" }]}>
                    {item === "expense" ? "Expense" : "Income"}
                  </Text>
                </Pressable>
                );
              })}
            </View>
            <View style={[styles.captureAmount, { backgroundColor: amountTint.background },
              amountFocused && styles.fieldFocused, issue?.field === "amount" && styles.fieldError]}>
              <View style={styles.amountRow}>
                <Text style={[styles.amountSymbol, { color: amountTint.ink }]}>{CURRENCIES[code].symbol}</Text>
                <TextInput ref={amountInput} accessibilityLabel={`Amount in ${code}`} value={amount} keyboardType="decimal-pad"
                  editable={!saving} onChangeText={value => { setAmount(value); clearIssue(); }}
                  onFocus={() => setAmountFocused(true)} onBlur={() => setAmountFocused(false)}
                  placeholder="0.00" placeholderTextColor={amountTint.ink} selectionColor={Colors.primary.main}
                  underlineColorAndroid="transparent" style={[styles.amount, { color: amountTint.ink }]} />
              </View>
              {issue?.field === "amount" && <Text accessibilityLiveRegion="polite" style={styles.error}>{issue.message}</Text>}
            </View></View>
            {!!presetId && !preset && <Text style={styles.detail}>Preset unavailable. You can enter a transaction below.</Text>}
            <Input label="Description" leftIcon={<MaterialCommunityIcons name="text-short" size={22} color={Colors.text.secondary} />} value={name} editable={!saving} onChangeText={value => { setName(value); clearIssue(); }}
              placeholder={isExpense ? "e.g. Groceries" : "e.g. Salary"}
              error={issue?.field === "title" ? issue.message : undefined} containerStyle={styles.field} />

            <View style={styles.selectorGroup}>
              <FinanceRow style={groupedCorners(hasMethodSelector ? "first" : "single")} title={isExpense ? "Paid from" : "Deposit into"}
                detail={wallet ? [wallet.name, wallet.purpose, code].filter(Boolean).join(" · ")
                  : !walletsReady ? "Loading accounts…" : accountChoice ? "Account unavailable · Choose another" : "Choose an account"}
                icon={(wallet ? getValidAccountIcon(wallet.icon) : isExpense ? "wallet-outline" : "bank-transfer-in") as keyof typeof MaterialCommunityIcons.glyphMap}
                onPress={() => open("account")} disabled={saving} />
              {hasMethodSelector && <FinanceRow style={groupedCorners("last")} title="Payment method"
                detail={selectedMethod ? paymentMethodLabel(selectedMethod) : methodId ? "Unavailable · Choose a method or None" : "Optional"}
                icon="contactless-payment" disabled={saving} onPress={() => open("method")} />}
              {isExpense && methods?.error && <Text style={styles.rowMessage}>Payment methods could not be loaded.</Text>}
            </View>
            <View style={styles.dateRow}>
              <FinanceRow style={[styles.dateField, groupedCornersH("first", Shape.lg)]}
                title="Date" detail={date === today ? `Today · ${formatDay(date)}` : formatDay(date)}
                icon="calendar-blank-outline" disabled={saving} onPress={() => open("date")} />
              <Pressable accessibilityRole="button" accessibilityLabel="Now" disabled={saving} onPress={pickNow}
                style={({ pressed }) => [styles.now, groupedCornersH("last", Shape.lg), pressed && styles.pressed]}>
                <MaterialCommunityIcons name="clock-outline" size={18} color={Colors.primary.onContainer} />
                <Text style={styles.nowLabel}>Now</Text>
              </Pressable>
            </View>

            <ConnectedGrid items={categoryItems} renderTile={(item, corners) => {
                const active = category === item.key;
                const tint = chartCategoryColor(Colors, item.key, "customColor" in item ? item.customColor : undefined);
                return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} aria-selected={active}
                  disabled={saving} onPress={() => setCategory(item.key)}
                  style={({ pressed }) => [styles.categoryTile, corners,
                    active && styles.categoryActive, pressed && styles.pressed]}>
                  <CategoryIcon name={item.icon} color={tint} size={20} contained />
                  <Text style={styles.categoryName}>{item.label}</Text>
                  {active && <MaterialCommunityIcons name="check" size={15} color={Colors.primary.main} style={styles.categoryCheck} />}
                </Pressable>;
            }} />
            <Input label="Note (optional)" style={styles.note} value={note} onChangeText={setNote} editable={!saving} multiline
              placeholder="Add details…" containerStyle={styles.field} />
            {isExpense && <View style={styles.split}>
              {(people.length > 0 || friends.length + contacts.length > 3) && <View style={styles.splitControls}>
                {people.length > 0 && <>
                  <View style={styles.selectedPeople}>
                    <MaterialCommunityIcons name="account-group" size={18} color={Colors.primary.onContainer} />
                    <Text style={styles.selectedPeopleText}>{people.length} selected</Text>
                  </View>
                  <GradientButton title="Clear" size="sm" variant="errorTonal" disabled={saving}
                    onPress={() => { setFriendIds([]); setContactIds([]); clearIssue(); }} />
                </>}
                {friends.length + contacts.length > 3 && <GradientButton title={showPeopleSearch ? "Close search" : "Search"}
                  size="sm" variant="secondary" disabled={saving}
                  icon={<MaterialCommunityIcons name={showPeopleSearch ? "close" : "magnify"} size={18} color={Colors.text.primary} />}
                  onPress={() => { setShowPeopleSearch(!showPeopleSearch); setPeopleSearch(""); }} />}
              </View>}
              {showPeopleSearch && <SearchInput accessibilityLabel="Search people" placeholder="Search friends & contacts…"
                value={peopleSearch} onChangeText={setPeopleSearch} onClear={() => setPeopleSearch("")} editable={!saving} autoFocus />}
              <SplitPeopleGroup title="Friends" people={visibleFriends.map(person => ({
                id: person.uid, name: person.displayName, imageUrl: person.avatarUrl,
              }))} selected={friendIds} saving={saving} onSelect={id => { setFriendIds(ids => toggleId(ids, id)); clearIssue(); }} />
              <SplitPeopleGroup title="Contacts" people={visibleContacts} selected={contactIds}
                saving={saving} onSelect={id => { setContactIds(ids => toggleId(ids, id)); clearIssue(); }} />
              {!visibleFriends.length && !visibleContacts.length && <Text style={styles.detail}>
                {query ? "No people match your search." : "Add friends or contacts in People to split this expense."}
              </Text>}
            </View>}
            {people.length > 0 && <View style={styles.splitSummary}>
              <View style={[styles.splitHero, groupedCorners("first", Shape.xxl)]}>
                <View style={styles.splitPersonal}>
                  <MaterialCommunityIcons name="wallet-outline" size={22} color={Colors.primary.onContainer} />
                  <Text style={styles.splitHeroLabel}>{ours < 0 ? "Over-allocated by" : "You pay"}</Text>
                  <Text style={[styles.splitHeroAmount, ours < 0 && styles.error]}>
                    {formatMoney(Math.abs(ours), code)}
                  </Text>
                </View>
                <GradientButton title="Adjust split" size="sm" disabled={saving || !total}
                  icon={<MaterialCommunityIcons name="tune-variant" size={18} color={Colors.primary.onMain} />}
                  onPress={() => { Keyboard.dismiss(); setShowSplitAmounts(true); }} />
              </View>
              {shares.slice(0, 3).map((person, index, preview) =>
                <View key={person.key} style={[styles.splitPerson, groupedCorners(groupPositionFor(index + 1, preview.length + 1 + Number(shares.length > 3 || code !== appCurrency)), Shape.xxl)]}>
                  <Avatar name={person.name} size="sm" />
                  <Text style={styles.splitPersonLabel}>{person.name}</Text>
                  <Text style={styles.splitPersonAmount}>{formatMoney(person.amount, code)}</Text>
                </View>)}
              {(shares.length > 3 || code !== appCurrency) && <View style={[styles.splitFoot, groupedCorners("last", Shape.xxl)]}>
                {shares.length > 3 && <Text style={styles.detail}>+{shares.length - 3} more</Text>}
                {code !== appCurrency && <Text style={styles.error}>Choose a wallet in {appCurrency} for a shared expense.</Text>}
              </View>}
            </View>}
          </ScrollView>
        </ChromeContent>
        <View style={[styles.footer, { paddingBottom: keyboardVisible ? Spacing.sm : Math.max(bottom, Spacing.sm) }]}>
          {issue && !issue.field && <Text accessibilityLiveRegion="polite" style={styles.error}>{issue.message}</Text>}
          <GradientButton title={isExpense ? "Add Expense" : "Add Income"} size="lg"
            loading={saving} onPress={() => void save()} />
        </View>
      </KeyboardAvoidingView>
      <ScrollHeader chrome={chrome}>
        <SubpageHeader title="New transaction"
          leading={<Pressable accessibilityRole="button" accessibilityLabel="Close add transaction" disabled={saving} onPress={back} style={styles.close}>
            <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
          </Pressable>} />
      </ScrollHeader>

      <OptionSheet visible={sheet === "account"} title="Choose account" onClose={() => setSheet(undefined)}>
        {wallets.map(item => <WalletCard key={item.id} account={item} currency={appCurrency}
          selected={wallet?.id === item.id} onPress={() => {
            setAccountChoice(item.id);
            if (wallet?.id !== item.id) setMethodId(undefined);
            clearIssue();
            setSheet(undefined);
          }} />)}
        {!walletsReady && <Text style={styles.rowMessage}>Waiting for accounts…</Text>}
        {walletsReady && !wallets.length && <FinanceRow title="Add an account" icon="wallet-plus-outline" onPress={() => {
          setSheet(undefined);
          router.push({ pathname: "/settings/accounts/[id]", params: { id: "new" } });
        }} />}
      </OptionSheet>
      <OptionSheet visible={sheet === "method"} title="Payment method" onClose={() => setSheet(undefined)}>
        <FinanceRow title="None" icon="minus-circle-outline" selected={!methodId}
          onPress={() => { setMethodId(undefined); clearIssue(); setSheet(undefined); }} />
        {availableMethods.map(item => <FinanceRow key={item.id} title={paymentMethodLabel(item)}
          detail={item.kind === "debit" ? "Debit card" : "UPI"} icon={item.kind === "debit" ? "credit-card-outline" : "qrcode-scan"}
          selected={item.id === methodId} onPress={() => { setMethodId(item.id); clearIssue(); setSheet(undefined); }} />)}
      </OptionSheet>
      {sheet === "date" && <OptionSheet visible title="Transaction date" onClose={() => setSheet(undefined)}
        footer={<GradientButton title="Use date" size="sm" onPress={() => chooseDate(draftDate)} />}>
        <View style={styles.dateOptions}>
          <Input label="Enter a date (YYYY-MM-DD)" value={draftDate}
            onChangeText={value => { setDraftDate(value); setDateError(undefined); }}
            maxLength={10} error={dateError} containerStyle={styles.field} />
          <Suspense fallback={<ActivityIndicator accessibilityLabel="Loading calendar" color={Colors.primary.main} />}>
            <Calendar initialDate={date}
              markedDates={{ [date]: { selected: true } }}
              onDayPress={day => chooseDate(day.dateString)}
              theme={{
                calendarBackground: Colors.surface.container, monthTextColor: Colors.text.primary,
                dayTextColor: Colors.text.primary, textSectionTitleColor: Colors.text.secondary,
                textDisabledColor: Colors.text.muted, todayTextColor: Colors.primary.main,
                selectedDayBackgroundColor: Colors.primary.main, selectedDayTextColor: Colors.primary.onMain,
                arrowColor: Colors.primary.main,
              }} />
          </Suspense>
        </View>
      </OptionSheet>}
      <SplitOptionModal visible={showSplitAmounts} onClose={() => setShowSplitAmounts(false)}
        onConfirm={(mode, amounts) => { setSplitMode(mode); setSplitAmounts(mode === "exact" ? amounts : {}); clearIssue(); }}
        totalAmount={total} selectedFriendIds={friendIds} selectedContactIds={contactIds}
        currentMode={splitMode} currentAmounts={splitAmounts} currency={code} />
    </View>
  );
}

function SplitPeopleGroup({ title, people, selected, saving, onSelect }: {
  title: "Friends" | "Contacts";
  people: { id: string; name: string; imageUrl?: string; color?: string }[];
  selected: readonly string[];
  saving: boolean;
  onSelect: (id: string) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const tint = expressiveColor(colors, title === "Friends" ? "blue" : "violet");
  if (!people.length) return null;
  return <View style={styles.splitGroup}>
    <Text style={styles.detail}>{title}</Text>
    <ConnectedGrid items={people} renderTile={(person, corners) => {
        const active = selected.includes(person.id);
        return <Pressable key={person.id} accessibilityRole="button" accessibilityLabel={person.name}
          accessibilityState={{ selected: active, disabled: saving }} disabled={saving} onPress={() => onSelect(person.id)}
          style={({ pressed }) => [styles.personChip, corners, (pressed || active) && { backgroundColor: tint.background }]}>
          <Avatar name={person.name} imageUrl={person.imageUrl} color={person.color} size="md" />
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.personName, active && { color: tint.ink }]}>{person.name}</Text>
          {active && <MaterialCommunityIcons name="check-circle" size={18} color={tint.ink} style={styles.personCheck} />}
        </Pressable>;
    }} />
  </View>;
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  flex: { flex: 1 },
  close: { width: 48, height: 48, borderRadius: Shape.full, alignItems: "center", justifyContent: "center" },
  form: { padding: Spacing.xl, gap: Spacing.lg },
  heroGroup: { gap: Group.gap },
  segment: { flexDirection: "row", gap: Group.gap },
  segmentOption: { flex: 1, minHeight: 52, padding: Spacing.sm, borderRadius: Shape.xs,
    backgroundColor: Colors.surface.container, flexDirection: "row", flexWrap: "wrap", alignContent: "center",
    alignItems: "center", justifyContent: "center", overflow: "hidden", gap: Spacing.xs },
  segmentFirst: { borderTopLeftRadius: Shape.xxl },
  segmentLast: { borderTopRightRadius: Shape.xxl },
  segmentLabel: { ...Typography.labelLarge, color: Colors.text.secondary, flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.72 },
  field: { marginBottom: 0 },
  captureAmount: { alignItems: "center", padding: Spacing.xl, gap: Spacing.xs, borderColor: "transparent",
    borderWidth: 2, borderTopLeftRadius: Shape.xs, borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xxl, borderBottomRightRadius: Shape.xxl },
  amountRow: { flexDirection: "row", maxWidth: "100%", alignItems: "center", gap: Spacing.xs },
  amountSymbol: Typography.amountLarge,
  fieldFocused: { borderColor: Colors.primary.main },
  fieldError: { borderColor: Colors.error },
  splitSummary: { gap: Group.gap },
  splitHero: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm,
    backgroundColor: Colors.primary.container, padding: Spacing.md },
  splitPersonal: { flex: 1, minWidth: 120, gap: Spacing.xs },
  splitHeroLabel: { ...Typography.labelLarge, color: Colors.primary.onContainer },
  splitHeroAmount: { ...Typography.displaySmall, color: Colors.primary.onContainer },
  splitPerson: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md,
    backgroundColor: Colors.surface.containerHigh },
  splitPersonLabel: { ...Typography.labelLarge, color: Colors.text.primary, flex: 1 },
  splitPersonAmount: { ...Typography.financialValue, color: Colors.text.primary },
  splitFoot: { padding: Spacing.md, backgroundColor: Colors.surface.container, gap: Spacing.xs },
  split: { gap: Spacing.md },
  splitControls: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs },
  selectedPeople: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.xs,
    backgroundColor: Colors.primary.container, borderRadius: Shape.full, paddingHorizontal: Spacing.md },
  selectedPeopleText: { ...Typography.labelLarge, color: Colors.primary.onContainer },
  splitGroup: { gap: Spacing.xs },
  personChip: { flex: 1, minWidth: 0, minHeight: 82, alignItems: "center", justifyContent: "center",
    padding: Spacing.sm, gap: Spacing.xs, overflow: "hidden", backgroundColor: Colors.surface.containerHigh },
  personName: { ...Typography.labelMedium, textAlign: "center", color: Colors.text.primary },
  personCheck: { position: "absolute", top: Spacing.xs, right: Spacing.xs },
  amount: { ...Typography.amountLarge, fontVariant: ["tabular-nums"], minWidth: 100, flexShrink: 1,
    minHeight: 60, outlineWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
  selectorGroup: { gap: Group.gap },
  dateRow: { flexDirection: "row", gap: Group.gap },
  dateField: { flex: 1 },
  now: { paddingHorizontal: Spacing.lg, justifyContent: "center", alignItems: "center", flexDirection: "row",
    gap: Spacing.xs, overflow: "hidden", backgroundColor: Colors.primary.container },
  nowLabel: { ...Typography.labelLarge, color: Colors.primary.onContainer },
  categoryTile: { flex: 1, minWidth: 0, minHeight: 80, padding: Spacing.sm, gap: Spacing.xs,
    alignItems: "center", justifyContent: "center", backgroundColor: Colors.surface.container, overflow: "hidden" },
  categoryActive: { backgroundColor: Colors.surface.containerHighest },
  categoryCheck: { position: "absolute", top: Spacing.sm, right: Spacing.sm },
  note: { minHeight: 72, textAlignVertical: "top" },
  dateOptions: { gap: Spacing.sm, paddingBottom: Spacing.sm },
  label: { ...Typography.titleMedium, color: Colors.text.primary },
  rowMessage: { ...Typography.bodyMedium, color: Colors.text.secondary, padding: Spacing.sm },
  detail: { ...Typography.bodyMedium, color: Colors.text.secondary },
  error: { ...Typography.bodyMedium, color: Colors.error },
  footer: { paddingTop: Spacing.sm, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  categoryName: { ...Typography.labelMedium, color: Colors.text.primary, textAlign: "center" },
}));
