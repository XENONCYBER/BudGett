import { CurrencyChoices } from "@/components/ui/ChoiceTiles";
import { cardBalanceLabel, holdingsNote, statementNote } from "@/components/finance/AccountStrip";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { HeaderAction } from "@/components/ui/HeaderAction";
import { SettingsPage } from "@/components/ui/SettingsPage";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { foregroundOnTint, Motion, Shape, Spacing, Typography } from "@/constants/theme";
import { accountTypeLabels, estimatedNetWorth, summarizeBalances, unpaidStatements } from "@/store/account-overview";
import { getValidAccountIcon, useAccountStore, type Account } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { CURRENCIES, formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import { useFinanceRecords, type CardStatement } from "@/store/finance-accounts";
import type { InvestmentPosition } from "@/store/investments";
import { dayKey } from "@/store/planner-dates";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, LinearTransition, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;
const emptyAccounts: Account[] = [];
const cardMotion = LinearTransition.springify().duration(Motion.surfaceSettleDuration)
  .dampingRatio(1).reduceMotion(ReduceMotion.System);
const detailEntrance = FadeIn.duration(Motion.selectionDuration)
  .easing(Easing.bezier(...Motion.effectEasing)).reduceMotion(ReduceMotion.System);
const chevronMotion = { duration: Motion.selectionDuration,
  easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };

export default function AccountsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const focused = useIsFocused();
  const uid = useAuthStore(state => state.user?.uid);
  const snapshot = useAccountStore(state => state.accountSnapshot);
  const storedAccounts = useAccountStore(state => state.accounts);
  const fallback = useSettingsStore(state => state.currency);
  const positions = useFinanceRecords<InvestmentPosition>(focused ? uid : undefined, "investmentPositions");
  const statements = useFinanceRecords<CardStatement>(focused ? uid : undefined, "cardStatements");
  const reduceMotion = useReducedMotion();
  const [layoutActive, setLayoutActive] = useState(false);
  const layoutTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [expanded, setExpanded] = useState({ id: "total", open: true });
  const [chosenCode, setChosenCode] = useState<CurrencyCode>();
  const [sheet, setSheet] = useState<"currency" | "tools">();

  const ready = !!snapshot && !!uid && snapshot.uid === uid;
  const accounts = ready ? storedAccounts : emptyAccounts;
  const totals = useMemo(() => summarizeBalances(accounts, positions?.items ?? [], fallback), [accounts, positions, fallback]);
  const codes = (Object.keys(CURRENCIES) as CurrencyCode[]).filter(code => totals.has(code));
  const code = chosenCode && codes.includes(chosenCode) ? chosenCode : codes.includes(fallback) ? fallback : codes[0] ?? fallback;
  const summary = totals.get(code);
  const accountsComplete = ready && !snapshot.fromCache && !snapshot.failed;
  const holdingsComplete = !!positions && !positions.fromCache && !positions.error;
  const netWorth = summary ? estimatedNetWorth(summary) : 0;
  const complete = accountsComplete && holdingsComplete && !summary?.incomplete;
  const amount = complete || netWorth !== 0 ? formatMoney(netWorth, code) : "—";
  const status = snapshot?.failed || positions?.error ? "Some balances could not be refreshed."
    : summary?.incomplete ? "Some recorded amounts could not be included."
    : !ready || !positions ? "Loading accounts and holdings…"
    : !accountsComplete || !holdingsComplete ? "Showing available balances while syncing." : undefined;
  const today = dayKey(new Date());
  const unpaid = unpaidStatements(statements?.items ?? []);
  useEffect(() => () => {
    if (layoutTimer.current !== undefined) clearTimeout(layoutTimer.current);
  }, []);
  const openCard = (id: string) => {
    if (!reduceMotion) {
      if (layoutTimer.current !== undefined) clearTimeout(layoutTimer.current);
      setLayoutActive(true);
      layoutTimer.current = setTimeout(() => {
        layoutTimer.current = undefined;
        setLayoutActive(false);
      }, Motion.surfaceSettleDuration * 1.5 + 32);
    }
    setExpanded(previous => ({ id, open: previous.id !== id || !previous.open }));
  };
  const openPanel = (panel: "cards" | "portfolio" | "methods") => {
    setSheet(undefined);
    router.push({ pathname: "/settings/accounts/overview", params: { panel } });
  };
  const openAccount = (id: string) => router.push({ pathname: "/settings/accounts/[id]", params: { id } });
  const summaryMoney = (value: number | undefined, known: boolean) =>
    known || (value !== undefined && value !== 0) ? formatMoney(value ?? 0, code) : "—";
  const totalOpen = expanded.id === "total" && expanded.open;
  const bright = "#4739CE";
  const accountCards = [
    ...accounts.filter(account => account.type !== "credit" && account.type !== "broker"),
    ...accounts.filter(account => account.type === "credit"),
    ...accounts.filter(account => account.type === "broker"),
  ];

  return <SettingsPage title="Accounts" tabScreen headerAction={<>
    <HeaderAction label="Add account" icon="plus" filled onPress={() => openAccount("new")} />
    <HeaderAction label="Account tools" icon="tune-variant" onPress={() => setSheet("tools")} />
  </>}>
      <View style={styles.stack}>
        <ExpandableCard title="Net worth" amount={amount} icon="wallet-outline" tint={bright} detail={`${accounts.length} ${accounts.length === 1 ? "account" : "accounts"} · ${code}`}
          expanded={totalOpen} animateLayout={layoutActive} onPress={() => openCard("total")}>
          {totalOpen && <View style={styles.cardActions}>
            <CardAction label="Breakdown" icon="chart-donut" color="#FFFFFF"
              onPress={() => router.push({ pathname: "/settings/accounts/overview", params: { panel: "overview" } })} />
            {codes.length > 1 && <CardAction label={code} icon="chevron-down" color="#FFFFFF" onPress={() => setSheet("currency")} />}
          </View>}
        </ExpandableCard>
        {accountCards.map(account => {
          const accountCode = walletCurrency(account, fallback);
          const credit = account.type === "credit";
          const broker = account.type === "broker";
          const due = credit && unpaid.find(item => item.walletId === account.id);
          const note = due ? statementNote(due, today)
            : broker ? holdingsNote((positions?.items ?? []).filter(item => item.brokerId === account.id), accountCode) : undefined;
          const tint = /^#[\da-f]{6}$/i.test(account.color) ? account.color : colors.accountTints.stone;
          const id = "wallet:" + account.id;
          const isOpen = expanded.id === id && expanded.open;
          const detail = [accountTypeLabels[account.type], account.purpose?.trim(), accountCode,
            credit ? cardBalanceLabel(account.balance) : broker ? "Broker cash" : undefined].filter(Boolean).join(" · ");
          return <ExpandableCard key={id} title={account.name} icon={getValidAccountIcon(account.icon) as Icon}
            amount={Number.isFinite(account.balance) ? formatMoney(credit ? Math.abs(account.balance) : account.balance, accountCode) : "—"}
            detail={detail} tint={tint} expanded={isOpen} animateLayout={layoutActive} onPress={() => openCard(id)}>
            {isOpen && <View style={styles.cardActions}>
              {note && <Text style={[styles.meta, { color: foregroundOnTint(tint, colors.text.primary) }]}>{note}</Text>}
              <CardAction label="Account details" icon="arrow-top-right" color={foregroundOnTint(tint, colors.text.primary)}
                onPress={() => openAccount(account.id)} />
            </View>}
          </ExpandableCard>;
        })}
      </View>
      {status && <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>}
      {ready && !accountCards.length && !status && <Text style={styles.status}>Add an account to start tracking balances.</Text>}
    <OptionSheet visible={sheet === "currency"} title="Net worth currency" onClose={() => setSheet(undefined)}>
      <CurrencyChoices value={code} options={codes} onChange={item => { setChosenCode(item); setSheet(undefined); }} />
    </OptionSheet>
    <OptionSheet visible={sheet === "tools"} title="Account tools" onClose={() => setSheet(undefined)}>
      <FinanceRow title="Cash and balances" icon="cash" value={summaryMoney(summary?.cash, accountsComplete)} />
      <FinanceRow title="Credit debt" icon="credit-card-outline" value={summaryMoney(summary?.debt, accountsComplete)} />
      <FinanceRow title="Estimated investments" icon="chart-line" value={summaryMoney(summary?.holdings, holdingsComplete)} />
      <FinanceRow title="Wallet transfers" icon="swap-horizontal" onPress={() => {
        setSheet(undefined);
        router.push("/settings/accounts/transfers");
      }} />
      <FinanceRow title="Reconcile a statement" icon="playlist-check" onPress={() => {
        setSheet(undefined);
        router.push("/settings/accounts/reconcile");
      }} />
      <FinanceRow title="Card statements" icon="credit-card-outline" onPress={() => openPanel("cards")} />
      <FinanceRow title="Linked payment methods" icon="contactless-payment" onPress={() => openPanel("methods")} />
      <FinanceRow title="Investment portfolio" icon="chart-line" onPress={() => openPanel("portfolio")} />
    </OptionSheet>
  </SettingsPage>;
}

function ExpandableCard({ title, amount, tint, icon, detail, expanded, animateLayout, onPress, children }: {
  title: string; amount: string; tint: string; icon: Icon; detail: string; expanded: boolean;
  animateLayout: boolean; onPress: () => void; children?: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  const ink = foregroundOnTint(tint, colors.text.primary);
  const rotation = useSharedValue(expanded ? 180 : 0);
  useEffect(() => {
    rotation.set(withTiming(expanded ? 180 : 0, chevronMotion));
  }, [expanded, rotation]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));

  return <Animated.View layout={animateLayout ? cardMotion : undefined} style={[styles.card, { backgroundColor: tint }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={title + ", " + amount} aria-expanded={expanded}
      onPress={onPress} style={({ pressed }) => [styles.cardBody, expanded && styles.openCard, pressed && styles.pressed]}>
      {expanded && <View pointerEvents="none" style={[styles.arc, { borderColor: ink }]} />}
      <View style={styles.cardHeading}>
        <MaterialCommunityIcons name={icon} size={21} color={ink} />
        <Text style={[styles.cardName, { color: ink }]}>{title}</Text>
        {!expanded && <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.collapsedAmount, { color: ink }]}>{amount}</Text>}
        <Animated.View style={chevronStyle}>
          <MaterialCommunityIcons name="chevron-down" size={20} color={ink} />
        </Animated.View>
      </View>
      {expanded && <Animated.View entering={detailEntrance} style={styles.expandedDetails}>
        <Text style={[styles.meta, { color: ink }]}>{detail}</Text>
        <Text style={[styles.amount, { color: ink }]}>{amount}</Text>
      </Animated.View>}
    </Pressable>
    {children && <Animated.View entering={detailEntrance}>{children}</Animated.View>}
  </Animated.View>;
}

function CardAction({ label, icon, color, onPress }: { label: string; icon: Icon; color: string; onPress: () => void }) {
  const styles = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.cardAction, { borderColor: color }, pressed && styles.pressed]}>
    <Text style={[styles.meta, { color }]}>{label}</Text>
    <MaterialCommunityIcons name={icon} size={18} color={color} />
  </Pressable>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  stack: { gap: Spacing.sm },
  card: { borderTopLeftRadius: Shape.xs, borderTopRightRadius: Shape.xl,
    borderBottomLeftRadius: Shape.xl, borderBottomRightRadius: Shape.xl, overflow: "hidden" },
  cardBody: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, minHeight: 54, justifyContent: "center" },
  expandedDetails: { gap: Spacing.xs },
  openCard: { minHeight: 145, gap: Spacing.sm, justifyContent: "space-between", paddingTop: Spacing.lg },
  arc: { position: "absolute", width: 220, height: 180, borderRadius: Shape.full, top: 8, right: -78,
    borderWidth: 26, opacity: 0.13, transform: [{ rotate: "-32deg" }] },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  cardName: { ...Typography.titleMedium, flex: 1, fontWeight: "700" },
  collapsedAmount: { ...Typography.financialValue, maxWidth: "55%", textAlign: "right" },
  amount: { ...Typography.financialTotal, letterSpacing: -1 },
  meta: Typography.labelMedium,
  cardActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm,
    paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  cardAction: { borderRadius: Shape.full, borderWidth: StyleSheet.hairlineWidth, minHeight: 44, paddingHorizontal: Spacing.md,
    flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  status: { ...Typography.bodyMedium, color: colors.text.secondary },
  pressed: { opacity: 0.75 },
}));
