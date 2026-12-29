import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { GradientButton } from "@/components/ui/Button";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { budgettBackendEnabled } from "@/config/backend";
import { expressiveColor, Group, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { formatMoney, walletCurrency } from "@/store/currency";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore, type Settlement } from "@/store/transaction-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export default function SettlementsScreen() {
  const Colors = useColors();
  const styles = useSettingsPageStyles();
  const design = useSettlementStyles();
  const accent = { background: Colors.primary.container, ink: Colors.primary.onContainer };
  const blue = expressiveColor(Colors, "blue");
  const uid = useAuthStore(state => state.user?.uid);
  const settlements = useTransactionStore(state => state.settlements);
  const snapshot = useTransactionStore(state => state.settlementSnapshot);
  const currency = useSettingsStore(state => state.currency);
  const accounts = useAccountStore(state => state.accounts);
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<{ title: string; body: string; item: Settlement; status: "completed" | "rejected" }>();
  const [olderPaymentId, setOlderPaymentId] = useState<string>();
  const pending = useRef(false);
  const open = (item: Settlement) => item.status === "pending" || item.status === "requested";
  const mine = settlements.filter(item => item.payerId === uid || item.receiverId === uid);
  const linkedRequests = new Set(mine.flatMap(item => item.requestId ? [item.requestId] : []));
  const olderPayment = mine.find(item => item.id === olderPaymentId && item.status === "pending");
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

    setDecision({ title, body, item, status });
  };

  const applyDecision = async () => {
    if (!decision || pending.current) return;
    const { item, status } = decision;
    pending.current = true;
    setDecision(undefined);
    setBusy(item.id);
    setError("");
    setMessage("");
    setOlderPaymentId(undefined);
    try {
      await useTransactionStore.getState().updateSettlement(item.id, { status });
      setMessage(status === "completed" ? "Receipt confirmed." : item.status === "requested" ? "Request dismissed." : "Payment rejected.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The settlement could not be updated.");
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  };


  return <SettingsPage docked title="Settlements" backFallback="/(tabs)/friends">
    <View style={design.hero}>
      <View style={design.heroIcon}>
        <MaterialCommunityIcons name="cash-check" size={28} color={accent.ink} />
      </View>
      <Text style={design.heroTitle}>Settle up</Text>
      <GradientButton title="New settlement"
        icon={<MaterialCommunityIcons name="plus" size={20} color={Colors.primary.onMain} />}
        onPress={() => router.push({ pathname: "/settle/[friendId]", params: { friendId: "new" } })} />
    </View>
    <ConnectedSegments items={[
      { value: "pending", label: "Pending", icon: "clock-outline", tones: accent },
      { value: "history", label: "Recent history", icon: "history", tones: blue },
    ]} value={history ? "history" : "pending"} onChange={value => setHistory(value === "history")} fill />
    {message ? <Text accessibilityLiveRegion="polite" style={styles.detail}>{message}</Text> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    {!complete && <Text style={styles.detail}>{snapshot?.failed ? "Some settlements could not be loaded." : "Waiting to sync settlements…"}</Text>}
    {complete && !visible.length && <View style={[design.empty, { backgroundColor: blue.background }]}>
      <MaterialCommunityIcons name={history ? "history" : "check-circle-outline"} size={26} color={blue.ink} />
      <Text style={[design.emptyLabel, { color: blue.ink }]}>{history ? "No recent settlements" : "No pending requests or payments"}</Text>
    </View>}
    {visible.map(item => {
      const payer = item.payerId === uid;
      const request = item.status === "requested" || item.kind === "request" || linkedRequests.has(item.id) ||
        (item.ledgerManaged && !item.accountId);
      const payment = !request && (item.kind === "payment" || !!item.accountId || item.status === "pending");
      const other = payer ? item.receiverName : item.payerName;
      const code = walletCurrency(item, currency);
      const wallet = payer ? accounts.find(account => account.id === item.accountId) : undefined;
      const title = request ? payer ? `Request from ${other}` : `Request to ${other}`
        : payment ? payer ? `Payment to ${other}` : `Payment from ${other}`
        : `Older settlement with ${other}`;
      const status = request ? item.status === "requested" ? "Open request" : item.status === "rejected" ? "Request dismissed" : "Request fulfilled"
        : item.status === "pending" ? "Payment recorded · Awaiting receipt"
        : payment && item.status === "completed" ? item.autoApproved ? "Automatically closed" : "Receipt confirmed"
        : payment && item.status === "rejected" && item.ledgerManaged ? "Payment reversed" : "Closed settlement";
      const linked = item.requestId ? mine.find(record => record.id === item.requestId) : undefined;
      const actionable = !item.ledgerManaged || budgettBackendEnabled;
      const tint = expressiveColor(Colors, item.status === "rejected" ? "red" : request ? "violet" : open(item) ? "yellow" : "green");
      return <View key={item.id} style={design.settlement}>
        <View style={[design.settlementHeading, groupedCorners("first", Shape.xxl), { backgroundColor: tint.background }]}>
          <MaterialCommunityIcons name={request ? "cash-clock" : payer ? "arrow-top-right" : "arrow-bottom-left"}
            size={23} color={tint.ink} />
          <View style={design.settlementTitle}>
            <Text accessibilityRole="header" style={[Typography.titleMedium, { color: tint.ink }]}>{title}</Text>
            <Text style={[Typography.bodySmall, { color: tint.ink }]}>{status} · {(item.resolvedAt ?? item.timestamp).toLocaleDateString()}</Text>
          </View>
          <Text style={[Typography.financialValue, { color: tint.ink }]}>{formatMoney(item.amount, code)} {code}</Text>
        </View>
        <View style={[design.settlementDetails, groupedCorners("last", Shape.xxl)]}>
        <Text style={styles.detail}>Payer · {payer ? "You" : item.payerName}   Recipient · {payer ? item.receiverName : "You"}</Text>
        {wallet && <Text style={styles.detail}>Paid from · {wallet.name}</Text>}
        {linked?.status === "requested" && <Text style={styles.detail}>Partially paid · {formatMoney(linked.amount, code)} {code} left on this request</Text>}
        {item.note ? <Text style={styles.detail}>{item.note}</Text> : null}
        {item.status === "requested" && actionable && <View style={styles.row}>
          {payer && <GradientButton title="Record payment" size="sm" disabled={!!busy}
            onPress={() => router.push({ pathname: "/settle/[friendId]", params: { friendId: item.receiverId, requestId: item.id } })} />}
          <GradientButton title="Dismiss request" size="sm" variant="secondary" disabled={!!busy} onPress={() => resolve(item, "rejected")} />
        </View>}
        {open(item) && !actionable && <Text style={styles.detail}>Open this settlement in a build with the settlement service enabled to respond.</Text>}
        {item.status === "pending" && item.ledgerManaged && actionable && !payer && <>
          <View style={styles.row}>
            <GradientButton title="Confirm receipt" size="sm" disabled={!!busy} onPress={() => resolve(item, "completed")} />
            <GradientButton title="Review refund" size="sm" variant="secondary"
              disabled={!!busy} onPress={() => resolve(item, "rejected")} />
          </View>
        </>}
        {item.status === "pending" && !item.ledgerManaged && <GradientButton title={item.kind === "payment" ? "Review payment" : "Review older payment"} size="sm" variant="secondary"
          disabled={!!busy} onPress={() => setOlderPaymentId(item.id)} />}
        {busy === item.id && <Text accessibilityLiveRegion="polite" style={styles.detail}>Saving settlement…</Text>}
        </View>
      </View>;
    })}
    {decision && <ConfirmDialog visible title={decision.title + "?"} message={decision.body}
      confirmText={decision.title} variant={decision.status === "completed" ? "primary" : "danger"}
      onClose={() => setDecision(undefined)} onConfirm={applyDecision} />}
    <OptionSheet visible={!!olderPayment} title={olderPayment?.kind === "payment" ? "Review payment" : "Review older payment"} onClose={() => setOlderPaymentId(undefined)}>
      {olderPayment && <View style={styles.card}>
        <Text style={styles.label}>{formatMoney(olderPayment.amount, walletCurrency(olderPayment, currency))} {walletCurrency(olderPayment, currency)}</Text>
        <Text style={styles.detail}>{olderPayment.payerName} to {olderPayment.receiverName} · {olderPayment.timestamp.toLocaleDateString()}</Text>
        <Text style={styles.detail}>Check the amount and date against your bank or wallet. Contact the other person if the details differ. This entry requires manual review for any refund.</Text>
        {olderPayment.receiverId === uid && <GradientButton title="Confirm receipt" disabled={!!busy}
          onPress={() => { setOlderPaymentId(undefined); resolve(olderPayment, "completed"); }} />}
      </View>}
    </OptionSheet>
  </SettingsPage>;
}


const useSettlementStyles = createThemedStyles(colors => StyleSheet.create({
  hero: { borderRadius: Shape.xxl, backgroundColor: colors.primary.container, padding: Spacing.lg, gap: Spacing.md },
  heroIcon: { width: 52, height: 52, borderRadius: Shape.lg, backgroundColor: colors.surface.container,
    alignItems: "center", justifyContent: "center" },
  heroTitle: { ...Typography.headlineLarge, color: colors.primary.onContainer },
  empty: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: Shape.xxl },
  emptyLabel: { ...Typography.titleMedium, flex: 1 },
  settlement: { gap: Group.gap },
  settlementHeading: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm, padding: Spacing.lg },
  settlementTitle: { flex: 1, minWidth: 120, gap: Spacing.xs },
  settlementDetails: { backgroundColor: colors.surface.containerHigh, padding: Spacing.lg, gap: Spacing.sm },
}));
