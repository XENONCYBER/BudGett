import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { useContactsStore } from "@/store/contacts-store";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { useFriendsStore } from "@/store/friends-store";
import { equalShares, parseMoneyInput, remainingSplitAmount } from "@/store/ledger-math";
import { useState } from "react";
import { Keyboard, Text, View } from "react-native";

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
  const friends = useFriendsStore(state => state.friends);
  const contacts = useContactsStore(state => state.contacts);
  const [mode, setMode] = useState(currentMode);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(currentAmounts).map(([id, amount]) => [id, amount ? String(amount) : ""])),
  );

  const people = [
    ...selectedFriendIds.map(id => ({ id: splitPersonKey("friend", id), name: friends.find(item => item.uid === id)?.displayName ?? "Friend" })),
    ...selectedContactIds.map(id => ({ id: splitPersonKey("contact", id), name: contacts.find(item => item.id === id)?.name ?? "Private contact" })),
  ];
  const equality = equalShares(totalAmount, people.length + 1);
  const values = people.map((person, index) => [
    person.id,
    mode === "equal" ? equality[index + 1] : parseMoneyInput(draft[person.id] ?? "") ?? 0,
  ] as const);
  const valid = values.every(([, value]) => value > 0);
  const remaining = remainingSplitAmount(totalAmount, values.map(([, value]) => value));
  const fmt = (value: number) => `${formatMoney(value, currency)} ${currency}`;

  return <OptionSheet visible={visible} title="Split the expense" onClose={onClose} footer={
    <GradientButton title="Apply split" disabled={!valid || remaining < 0} onPress={() => {
      Keyboard.dismiss();
      onConfirm(mode, Object.fromEntries(values));
      onClose();
    }} />
  }>
    <View style={styles.card}>
      <Text style={styles.label}>Total paid by you · {fmt(totalAmount)}</Text>
      <ConnectedSegments items={[{ value: "equal", label: "Equal shares" }, { value: "exact", label: "Exact amounts" }]}
        value={mode} onChange={setMode} fill />
      {people.map((person, index) => mode === "equal"
        ? <Text style={styles.detail} key={person.id}>{person.name} · {fmt(equality[index + 1])}</Text>
        : <Input key={person.id} label={`${person.name} (${currency})`} value={draft[person.id] ?? ""} placeholder="0.00"
          keyboardType="decimal-pad" onChangeText={text => {
            if (/^\d*(?:[.,]\d{0,2})?$/.test(text)) setDraft(previous => ({ ...previous, [person.id]: text }));
          }} />)}
      <Text accessibilityLiveRegion="polite" style={remaining < 0 || !valid ? styles.error : styles.detail}>
        {remaining < 0 ? `Shares exceed the expense by ${fmt(-remaining)}.` : `Remaining · Your share · ${fmt(remaining)}`}
      </Text>
      {!valid && <Text style={styles.error}>Each selected person needs an amount greater than zero.</Text>}
    </View>
  </OptionSheet>;
}
