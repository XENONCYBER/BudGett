import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { HeaderAction } from "@/components/ui/HeaderAction";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { GradientButton } from "@/components/ui/Button";
import { AccountDropdown } from "@/components/ui/AccountDropdown";
import { formatMoney, walletCurrency } from "@/store/currency";
import { Input } from "@/components/ui/Input";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { Categories, chartCategoryColor, expressiveColor, Group, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useCategoryStore } from "@/store/category-store";
import { parseMoneyInput } from "@/store/ledger-math";
import { dateForDay, formatDay, dayKey, type Frequency } from "@/store/planner-dates";
import { advanceRecurrence, removePlannerEntry, saveRecurrence, usePlanner, type Recurrence } from "@/store/planner";
import { useSettingsStore } from "@/store/settings-store";
import { Redirect, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useState } from "react";
import { ActivityIndicator, Keyboard, StyleSheet, Text, View } from "react-native";

const Calendar = lazy(() => import("react-native-calendars").then(({ Calendar }) => ({ default: Calendar })));

function CategoryChoices({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
    const colors = useColors();
    const custom = useCategoryStore(state => state.customCategories);
    const items = [...Object.entries(Categories).map(([id, item]) => ({
        id, name: item.label, icon: item.ionIcon, color: undefined,
    })), ...custom];
    return <ChoiceTiles value={selected} onChange={onSelect} items={items.map(item => ({
        value: item.id, label: item.name, art: <CategoryIcon name={item.icon} size={20}
            color={chartCategoryColor(colors, item.id, item.color)} contained />,
    }))} />;
}

export default function PlannerScreen() {
    const { tab } = useLocalSearchParams<{ tab?: string }>();
    const uid = useAuthStore(state => state.user?.uid);
    if (tab === "budgets") return <Redirect href="/(tabs)/budgets" />;
    return uid ? <RecurringSection key={uid} uid={uid} /> : null;
}

function RecurringSection({ uid }: { uid: string }) {
    const colors = useColors();
    const styles = useSettingsPageStyles();
    const design = usePlannerStyles();
    const saved = usePlanner<Recurrence>(uid, "recurrences");
    const accounts = useAccountStore(state => state.accounts);
    const currency = useSettingsStore(state => state.currency);
    const [selected, setSelected] = useState<string>();
    const [decision, setDecision] = useState<{ item: Recurrence; action: "record" | "skip" | "remove" }>();
    const [status, setStatus] = useState("");
    const [showCalendar, setShowCalendar] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Recurrence>();
    const [title, setTitle] = useState("");
    const [amount, setAmount] = useState("");
    const [type, setType] = useState<Recurrence["type"]>("expense");
    const [walletId, setWallet] = useState("");
    const [category, setCategory] = useState("other");
    const [frequency, setFrequency] = useState<Frequency>("monthly");
    const today = dayKey(new Date());
    const [nextDue, setNextDue] = useState(today);
    const { busy, error, run: action } = useFinanceAction();
    const editCurrency = walletCurrency(accounts.find(wallet => wallet.id === walletId), currency);
    const openForm = (entry?: Recurrence) => {
        setEditing(entry);
        setTitle(entry?.title ?? "");
        setAmount(entry ? String(entry.amount) : "");
        setType(entry?.type ?? "expense");
        setWallet(entry?.walletId ?? accounts[0]?.id ?? "");
        setCategory(entry?.category ?? "other");
        setFrequency(entry?.frequency ?? "monthly");
        setNextDue(entry?.nextDue ?? today);
        setShowCalendar(false);
        setShowForm(true);
    };

    const entries = saved?.entries.slice().sort((a, b) => a.nextDue.localeCompare(b.nextDue)) ?? [];
    const due = entries.filter(item => item.nextDue <= today);
    const upcoming = entries.filter(item => item.nextDue > today);
    const selectedEntry = entries.find(item => item.id === selected);
    const summaryTint = { background: colors.primary.container, ink: colors.primary.onContainer };
    const dueTint = expressiveColor(colors, "yellow");
    const closeEntry = () => setSelected(undefined);
    const act = (item: Recurrence, intent: "record" | "skip" | "remove") => {
        closeEntry();
        setDecision({ item, action: intent });
    };
    const applyDecision = () => {
        if (!decision) return;
        const { item, action: intent } = decision;
        setDecision(undefined);
        void action(async () => {
            if (intent === "remove") {
                await removePlannerEntry(uid, "recurrences", item.id);
                setStatus("Recurring entry removed.");
                return;
            }
            const result = await advanceRecurrence(uid, item.id, item.nextDue, intent === "record", item);
            setStatus(result === "recorded" ? "Entry recorded. The schedule has advanced."
                : result === "skipped" ? "Occurrence skipped." : "The schedule already advanced.");
        });
    };
    const renderEntry = (item: Recurrence) => {
        const wallet = accounts.find(account => account.id === item.walletId);
        const code = walletCurrency(item, walletCurrency(wallet, currency));
        const tint = expressiveColor(colors, item.type === "income" ? "green" : item.nextDue <= today ? "yellow" : "blue");
        const timing = item.nextDue < today ? "Overdue" : item.nextDue === today ? "Due today" : "Due";
        return <View key={item.id} style={design.entry}>
            <View style={[design.entryTop, { backgroundColor: tint.background }, groupedCorners("first", Shape.xxl)]}>
                <MaterialCommunityIcons name={item.type === "income" ? "arrow-bottom-left" : "calendar-clock"} size={25} color={tint.ink} />
                <View style={design.entryBody}>
                    <Text style={[design.title, { color: tint.ink }]}>{item.title}</Text>
                    <Text style={[Typography.bodySmall, { color: tint.ink }]}>{timing} · {formatDay(item.nextDue)}</Text>
                </View>
                <Text style={[design.amount, { color: tint.ink }]}>{formatMoney(item.amount, code)}</Text>
            </View>
            <View style={[design.entryFooter, groupedCorners("last", Shape.xxl)]}>
                <View style={design.entryBody}>
                    <Text style={design.walletName}>{wallet?.name ?? "Account unavailable"}</Text>
                    <Text style={styles.detail}>{item.frequency[0].toUpperCase() + item.frequency.slice(1)} · {code}</Text>
                </View>
                {item.nextDue <= today && <GradientButton title="Record" accessibilityLabel={"Record " + item.title}
                    size="sm" disabled={busy || !wallet} onPress={() => act(item, "record")} />}
                <HeaderAction label={item.title + " options"} icon="dots-horizontal" disabled={busy}
                    onPress={() => setSelected(item.id)} />
            </View>
        </View>;
    };

    return <SettingsPage title="Planner" backFallback="/(tabs)"
        headerAction={<HeaderAction label="Add recurring entry" icon="plus" filled disabled={busy} onPress={() => openForm()} />}>
        <View style={[design.hero, { backgroundColor: summaryTint.background }]}>
            <MaterialCommunityIcons name="calendar-clock-outline" size={31} color={summaryTint.ink} />
            <Text style={[design.heroTitle, { color: summaryTint.ink }]}>Recurring entries</Text>
            <Text style={[Typography.bodyMedium, { color: summaryTint.ink }]}>
                Confirm scheduled bills and income before they change a balance.
            </Text>
            {due.length > 0 && <View style={[design.badge, { backgroundColor: dueTint.background }]}>
                <Text style={[Typography.labelLarge, { color: dueTint.ink }]}>{due.length} due</Text>
            </View>}
        </View>
        <OptionSheet visible={showForm} title={editing ? "Edit recurring entry" : "Add recurring entry"}
            onClose={() => { if (!busy) setShowForm(false); }} footer={
            <View style={styles.row}>
                <GradientButton title="Cancel" variant="secondary" disabled={busy} onPress={() => setShowForm(false)} />
                <GradientButton title="Save" loading={busy} disabled={!walletId} onPress={() => void action(async () => {
                    const value = parseMoneyInput(amount);
                    if (!value) throw new Error("Enter a positive amount with up to two decimal places.");
                    await saveRecurrence(uid, { title, amount: value, type, walletId, category, frequency, nextDue,
                        currency: editCurrency }, editing);
                    setShowForm(false);
                })} />
            </View>
            }>
            <View style={design.formGroup}>
                <ConnectedSegments items={[
                    { value: "expense", label: "Expense", icon: "arrow-top-right" },
                    { value: "income", label: "Income", icon: "arrow-bottom-left" },
                ]} value={type} onChange={setType} disabled={busy} fill />
                <Input label="Name" value={title} onChangeText={setTitle} maxLength={100} editable={!busy} />
                <Input label={`Amount (${editCurrency})`} value={amount} onChangeText={setAmount}
                    keyboardType="decimal-pad" editable={!busy} />
                <AccountDropdown label={type === "income" ? "Deposit into wallet" : "Pay from wallet"} value={walletId}
                    wallets={accounts} currency={currency} disabled={busy} onChange={id => {
                        const after = walletCurrency(accounts.find(wallet => wallet.id === id), currency);
                        if (editCurrency !== after) setAmount("");
                        setWallet(id);
                    }} />
            </View>
            <View style={design.formGroup}>
                <Text style={design.title}>Schedule</Text>
                <View style={design.dateRow}>
                    <Input label="Next due date (YYYY-MM-DD)" value={nextDue} onChangeText={setNextDue}
                        maxLength={10} editable={!busy} containerStyle={design.dateField} />
                    <HeaderAction label={showCalendar ? "Hide calendar" : "Choose next due date from calendar"}
                        icon={showCalendar ? "calendar-remove-outline" : "calendar-month-outline"} filled disabled={busy}
                        onPress={() => { Keyboard.dismiss(); setShowCalendar(!showCalendar); }} />
                </View>
                {showCalendar && <Suspense fallback={<ActivityIndicator accessibilityLabel="Loading calendar" />}>
                    <Calendar initialDate={calendarDay(nextDue, today)} markedDates={{ [nextDue]: { selected: true } }}
                        onDayPress={day => { setNextDue(day.dateString); setShowCalendar(false); }}
                        theme={{
                            calendarBackground: colors.surface.containerHigh, monthTextColor: colors.text.primary,
                            dayTextColor: colors.text.primary, textSectionTitleColor: colors.text.secondary,
                            textDisabledColor: colors.text.muted, todayTextColor: colors.primary.main,
                            selectedDayBackgroundColor: colors.primary.main, selectedDayTextColor: colors.primary.onMain,
                            arrowColor: colors.primary.main,
                        }} />
                </Suspense>}
                <ConnectedSegments items={[{ value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }]}
                    value={frequency} onChange={setFrequency} disabled={busy} fill />
            </View>
            <View style={design.formGroup}>
                <Text style={design.title}>Category</Text>
                <CategoryChoices selected={category} onSelect={value => { if (!busy) setCategory(value); }} />
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </OptionSheet>
        {((!showForm && error) || saved?.error) && <Text accessibilityRole="alert" style={styles.error}>{error || saved?.error}</Text>}
        {!!status && <Text accessibilityLiveRegion="polite" style={styles.label}>{status}</Text>}
        {(!saved || saved.fromCache && !saved.error) && <Text style={styles.detail}>Checking recurring entries…</Text>}
        {saved && !saved.fromCache && !entries.length && <View style={design.empty}>
            <Text style={design.title}>No recurring entries yet</Text>
            <GradientButton title="Create a schedule" variant="secondary" disabled={busy} onPress={() => openForm()} />
        </View>}
        {!!due.length && <>
            <Text accessibilityRole="header" style={design.heading}>Due and overdue</Text>
            {due.map(renderEntry)}
        </>}
        {!!upcoming.length && <>
            <Text accessibilityRole="header" style={design.heading}>Upcoming</Text>
            {upcoming.map(renderEntry)}
        </>}
        <OptionSheet visible={!!selectedEntry} title={selectedEntry?.title ?? "Recurring entry"} onClose={closeEntry}>
            {selectedEntry && <>
                <FinanceRow title="Edit recurring entry" detail="Amount, income or expense, account, and schedule" icon="pencil-outline"
                    onPress={() => { closeEntry(); openForm(selectedEntry); }} />
                {selectedEntry.nextDue <= today && <FinanceRow title="Skip this occurrence" icon="skip-next-outline"
                    onPress={() => act(selectedEntry, "skip")} />}
                <FinanceRow title="Remove schedule" icon="trash-can-outline" onPress={() => act(selectedEntry, "remove")} />
            </>}
        </OptionSheet>
        {decision && <ConfirmDialog visible
            title={decision.action === "record" ? "Record scheduled entry?" : decision.action === "skip" ? "Skip this occurrence?" : "Remove schedule?"}
            message={decision.action === "remove" ? "Entries already recorded stay in your history."
                : decision.item.title + " · " + formatDay(decision.item.nextDue)}
            confirmText={decision.action === "record" ? "Record" : decision.action === "skip" ? "Skip" : "Remove"}
            variant={decision.action === "remove" ? "danger" : "primary"}
            onClose={() => setDecision(undefined)} onConfirm={applyDecision} />}
    </SettingsPage>;
}



function calendarDay(value: string, fallback: string) {
    try { return dayKey(dateForDay(value)); } catch { return fallback; }
}

const usePlannerStyles = createThemedStyles(colors => StyleSheet.create({
    formGroup: { backgroundColor: colors.surface.containerHigh, borderRadius: Shape.xl, padding: Spacing.md, gap: Spacing.sm },
    dateRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
    dateField: { flex: 1, minWidth: 0 },
    hero: { padding: Spacing.xl, borderRadius: Shape.xxl, gap: Spacing.sm },
    heroTitle: Typography.headlineLarge,
    badge: { alignSelf: "flex-start", paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md, borderRadius: Shape.full },
    heading: { ...Typography.headlineSmall, color: colors.text.primary },
    entry: { gap: Group.gap },
    entryTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.md, padding: Spacing.lg },
    entryBody: { flex: 1, minWidth: 100, gap: 2 },
    entryFooter: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm,
        backgroundColor: colors.surface.container, padding: Spacing.md },
    title: { ...Typography.titleMedium, color: colors.text.primary },
    walletName: { ...Typography.labelLarge, color: colors.text.primary },
    amount: { ...Typography.amountMedium, maxWidth: "62%", textAlign: "right" },
    empty: { backgroundColor: colors.surface.container, borderRadius: Shape.xxl, padding: Spacing.lg, gap: Spacing.md },
}));
