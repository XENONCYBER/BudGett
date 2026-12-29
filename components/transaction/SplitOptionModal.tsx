import { Avatar } from "@/components/ui/Avatar";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Group, groupPositionFor, groupedCorners, Shape, Spacing, Typography } from "@/constants/theme";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { GradientButton } from "@/components/ui/Button";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { useContactsStore } from "@/store/contacts-store";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { useFriendsStore } from "@/store/friends-store";
import { equalShares, parseMoneyInput, remainingSplitAmount } from "@/store/ledger-math";
import { useState } from "react";
import { Keyboard, StyleSheet, Text, TextInput, View } from "react-native";

export type SplitMode = "equal" | "exact";
export const splitPersonKey = (kind: "friend" | "contact", id: string) => `${kind}:${id}`;

export function SplitOptionModal({
  visible, onClose, onConfirm, totalAmount, selectedFriendIds, selectedContactIds, currentMode, currentAmounts, currency,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: (mode: SplitMode, amounts: Record<string, number>) => void;
  totalAmount: number;
  selectedFriendIds: string[];
  selectedContactIds: string[];
  currentMode: SplitMode;
  currentAmounts: Record<string, number>;
  currency: CurrencyCode;
}) {
  const styles = useSettingsPageStyles();
  const design = useSplitStyles();
  const colors = useColors();
  const friends = useFriendsStore(state => state.friends);
  const contacts = useContactsStore(state => state.contacts);
  const [mode, setMode] = useState(currentMode);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [wasVisible, setWasVisible] = useState(false);

  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setMode(currentMode);
      setDraft(currentMode === "exact"
        ? Object.fromEntries(Object.entries(currentAmounts).map(([id, amount]) => [id, amount ? String(amount) : ""]))
        : {});
    }
  }

  const people = [
    ...selectedFriendIds.map(id => ({ id: splitPersonKey("friend", id), name: friends.find(item => item.uid === id)?.displayName ?? "Friend" })),
    ...selectedContactIds.map(id => ({ id: splitPersonKey("contact", id), name: contacts.find(item => item.id === id)?.name ?? "Private contact" })),
  ];
  const equality = equalShares(totalAmount, people.length + 1);
  const values = people.map((person, index) => [
    person.id,
    mode === "equal" ? equality[index + 1] : parseMoneyInput(draft[person.id] ?? "") ?? 0,
  ] as const);
  const valid = people.length > 0 && values.every(([, value]) => value > 0);
  const remaining = remainingSplitAmount(totalAmount, values.map(([, value]) => value));

  return <OptionSheet visible={visible} animateDismissal title="Split expense" onClose={onClose} footer={
    <GradientButton title="Apply split" disabled={!valid || remaining < 0} onPress={() => {
      Keyboard.dismiss();
      onConfirm(mode, Object.fromEntries(values));
      onClose();
    }} />
  }>
    <ConnectedSegments items={[
      { value: "exact", label: "Exact amounts", icon: "tune-variant" },
      { value: "equal", label: "Equal shares", icon: "account-group-outline" },
    ]} value={mode} onChange={next => {
      if (next === "exact" && mode !== "exact") setDraft({});
      setMode(next);
    }} fill />
    <View style={design.group}>
      <View style={[design.row, design.own, remaining < 0 && design.over, groupedCorners("first", Shape.xxl)]}>
        <Avatar name="You" size="sm" />
        <View style={design.person}>
          <Text style={styles.label}>{remaining < 0 ? "Over-allocated" : "You pay"}</Text>
          <Text style={styles.detail}>{remaining < 0 ? "Reduce the other shares to continue" : "Your share of the expense"}</Text>
        </View>
        <Text accessibilityLiveRegion="polite" style={[design.value, design.ownValue, remaining < 0 && styles.error]}>
          {formatMoney(Math.abs(remaining), currency)}
        </Text>
      </View>
      {people.map((person, index) => (
        <View key={person.id} style={[design.row, groupedCorners(groupPositionFor(index + 1, people.length + 1), Shape.xxl)]}>
          <Avatar name={person.name} size="sm" />
          <Text style={[styles.label, design.person]} numberOfLines={2}>{person.name}</Text>
          {mode === "equal" ? <Text style={[design.amountBox, design.value]}>{formatMoney(equality[index + 1], currency)}</Text>
            : <TextInput accessibilityLabel={`${person.name} (${currency})`} style={[design.amountBox, design.value, design.editable]}
              value={draft[person.id] ?? ""}
              selectionColor={colors.primary.main} keyboardType="decimal-pad" onChangeText={text => {
                if (/^\d*(?:[.,]\d{0,2})?$/.test(text)) setDraft(previous => ({ ...previous, [person.id]: text }));
              }} />}
        </View>
      ))}
    </View>
    {!valid && <Text style={styles.error}>Each selected person needs an amount greater than zero.</Text>}
  </OptionSheet>;
}

const useSplitStyles = createThemedStyles(colors => StyleSheet.create({
  group: { marginTop: Spacing.md, gap: Math.max(Group.gap, 5) },
  ownValue: { marginRight: Spacing.md, textAlign: "right" },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.sm,
    backgroundColor: colors.surface.containerHigh },
  own: { backgroundColor: colors.surface.containerHighest },
  over: { backgroundColor: colors.errorContainer },
  person: { flex: 1, minWidth: 0, marginBottom: 0 },
  amountBox: { minWidth: 72, maxWidth: "48%", minHeight: 44, paddingVertical: 10, borderRadius: Shape.md, paddingHorizontal: Spacing.sm,
    backgroundColor: colors.surface.container, textAlign: "right", textAlignVertical: "center" },
  editable: { width: 104, borderWidth: 1, borderColor: colors.outlineInteractive },
  value: { ...Typography.financialValue, color: colors.text.primary, flexShrink: 1 },
}));
