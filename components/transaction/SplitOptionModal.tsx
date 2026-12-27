import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { useContactsStore } from "@/store/contacts-store";
import { formatMoney, type CurrencyCode } from "@/store/currency";
import { useFriendsStore } from "@/store/friends-store";
import { equalShares } from "@/store/ledger-math";
import { useState } from "react";
import { Keyboard, Text, View } from "react-native";

export type SplitMode = "equal" | "exact";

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
  const friends = useFriendsStore(state => state.friends);
  const contacts = useContactsStore(state => state.contacts);
  const [mode, setMode] = useState(currentMode);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(currentAmounts).map(([id, amount]) => [id, amount ? String(amount) : ""])),
  );

  const people = [
    ...selectedFriendIds.map(id => ({ id, name: friends.find(item => item.uid === id)?.displayName ?? "Friend" })),
    ...selectedContactIds.map(id => ({ id, name: contacts.find(item => item.id === id)?.name ?? "Private contact" })),
  ];
  const equality = equalShares(totalAmount, people.length + 1);
  const parse = (value: string) => Number(value.replace(",", "."));
  const values = people.map((person, index) => [
    person.id,
    mode === "equal" ? equality[index + 1] : parse(draft[person.id] ?? ""),
  ] as const);
  const valid = values.every(([, value]) => Number.isFinite(value) && value >= 0);
  const remaining = (Math.round(totalAmount * 100) - values.reduce((sum, [, value]) => sum + Math.round(value * 100), 0)) / 100;
  const fmt = (value: number) => `${formatMoney(value, currency)} ${currency}`;

  return <OptionSheet visible={visible} title="Split the expense" onClose={onClose}>
    <View style={styles.card}>
      <Text style={styles.label}>Total paid by you · {fmt(totalAmount)}</Text>
      <View style={styles.row}>
        <GradientButton title="Equal shares" size="sm" variant={mode === "equal" ? "primary" : "secondary"}
          accessibilityState={{ selected: mode === "equal" }} onPress={() => setMode("equal")} />
        <GradientButton title="Exact amounts" size="sm" variant={mode === "exact" ? "primary" : "secondary"}
          accessibilityState={{ selected: mode === "exact" }} onPress={() => setMode("exact")} />
      </View>
      {people.map((person, index) => mode === "equal"
        ? <Text style={styles.detail} key={person.id}>{person.name} · {fmt(equality[index + 1])}</Text>
        : <Input key={person.id} label={`${person.name} (${currency})`} value={draft[person.id] ?? ""} placeholder="0.00"
          keyboardType="decimal-pad" onChangeText={text => {
            if (/^\d*(?:[.,]\d{0,2})?$/.test(text)) setDraft(previous => ({ ...previous, [person.id]: text }));
          }} />)}
      <Text accessibilityLiveRegion="polite" style={remaining < 0 || !valid ? styles.error : styles.detail}>
        {!valid ? "Enter valid share amounts." : remaining < 0 ? `Shares exceed the expense by ${fmt(-remaining)}.` : `Your share · ${fmt(remaining)}`}
      </Text>
      <GradientButton title="Apply split" disabled={!valid || remaining < 0} onPress={() => {
        Keyboard.dismiss();
        onConfirm(mode, Object.fromEntries(values));
        onClose();
      }} />
    </View>
  </OptionSheet>;
}
