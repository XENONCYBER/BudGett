import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export type SplitMode = "equal" | "exact" | "percent";

interface SplitOptionModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (mode: SplitMode, amounts: Record<string, number>) => void;
  totalAmount: number;
  selectedFriendIds: string[];
  selectedContactIds?: string[];
  currentMode: SplitMode;
  currentAmounts: Record<string, number>;
}

export function SplitOptionModal({
  visible,
  onClose,
  onConfirm,
  totalAmount,
  selectedFriendIds,
  selectedContactIds = [],
  currentMode,
  currentAmounts,
}: SplitOptionModalProps) {
  const { friends } = useFriendsStore();
  const { contacts } = useContactsStore();
  const { profile } = useUserStore();

  // Internal state
  const [mode, setMode] = useState<SplitMode>(currentMode);
  // Map of uid -> amount (or percentage)
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  // Prepare participants: Self + Selected Friends + Selected Contacts
  const participants = [
    { uid: "self", name: "You", avatar: null, type: "self" as const },
    ...selectedFriendIds.map((id) => {
      const f = friends.find((fr) => fr.uid === id);
      return {
        uid: id,
        name: f?.displayName || "Unknown",
        avatar: null,
        type: "friend" as const,
      };
    }),
    ...selectedContactIds.map((id) => {
      const c = contacts.find((ct) => ct.id === id);
      return {
        uid: id,
        name: c?.name || "Unknown",
        avatar: null,
        type: "contact" as const,
      };
    }),
  ];

  // Reset state when opening
  useEffect(() => {
    if (visible) {
      setMode(currentMode);
      // Convert current numbers to strings for input
      const initValues: Record<string, string> = {};
      if (currentMode === "equal") {
        const split = totalAmount / participants.length;
        participants.forEach((p) => (initValues[p.uid] = split.toFixed(2)));
      } else {
        participants.forEach((p) => {
          initValues[p.uid] = (currentAmounts[p.uid] || 0).toString();
        });
      }
      setValues(initValues);
      setError(null);
    }
  }, [visible, totalAmount, selectedFriendIds, selectedContactIds]);

  // Handle Equal Split
  useEffect(() => {
    if (mode === "equal") {
      const split = totalAmount / participants.length;
      const newValues: Record<string, string> = {};
      participants.forEach((p) => (newValues[p.uid] = split.toFixed(2)));
      setValues(newValues);
      setError(null);
    }
  }, [mode, totalAmount, participants.length]);

  const handleValueChange = (uid: string, text: string) => {
    // Allow only numbers and one decimal point
    if (!/^(\d*\.?\d*)$/.test(text)) return;

    setValues((prev) => ({ ...prev, [uid]: text }));
  };

  const validateAndConfirm = () => {
    let finalAmounts: Record<string, number> = {};
    let sum = 0;

    if (mode === "equal") {
      // Re-calculate to be safe
      const split = totalAmount / participants.length;
      participants.forEach((p) => (finalAmounts[p.uid] = split));
    } else if (mode === "exact") {
      participants.forEach((p) => {
        const val = parseFloat(values[p.uid] || "0");
        finalAmounts[p.uid] = val;
        sum += val;
      });

      // Tolerance for floating point
      if (Math.abs(sum - totalAmount) > 0.05) {
        setError(`Total must equal ${totalAmount}. Current: ${sum.toFixed(2)}`);
        return;
      }
    } else if (mode === "percent") {
      participants.forEach((p) => {
        const pct = parseFloat(values[p.uid] || "0");
        sum += pct;
        finalAmounts[p.uid] = (pct / 100) * totalAmount;
      });

      if (Math.abs(sum - 100) > 0.1) {
        setError(`Total percentage must be 100%. Current: ${sum.toFixed(1)}%`);
        return;
      }
    }

    onConfirm(mode, finalAmounts);
    onClose();
  };

  // Remaining amount helper
  const getRemaining = () => {
    if (mode === "equal") return 0;
    let sum = 0;
    participants.forEach((p) => (sum += parseFloat(values[p.uid] || "0")));

    if (mode === "percent") return 100 - sum;
    return totalAmount - sum;
  };

  const remaining = getRemaining();
  const remainingColor =
    Math.abs(remaining) < 0.05 ? Colors.success : Colors.error;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.container, { paddingBottom: Spacing.xl }]}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text style={styles.title}>Split Options</Text>
            <TouchableOpacity
              onPress={validateAndConfirm}
              style={styles.doneBtn}
            >
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabs}>
            {(["equal", "exact", "percent"] as SplitMode[]).map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.tab, mode === m && styles.activeTab]}
                onPress={() => setMode(m)}
              >
                <Text
                  style={[styles.tabText, mode === m && styles.activeTabText]}
                >
                  {m === "equal" ? "=" : m === "percent" ? "%" : "1.23"}
                </Text>
                <Text
                  style={[styles.tabLabel, mode === m && styles.activeTabLabel]}
                >
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Validation Status */}
          {mode !== "equal" && (
            <View style={styles.status}>
              <Text style={[styles.statusText, { color: remainingColor }]}>
                {mode === "percent"
                  ? `${remaining.toFixed(1)}% remaining`
                  : `${remaining > 0 ? "Left" : "Over"}: ${Math.abs(
                      remaining
                    ).toFixed(2)}`}
              </Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Participants List */}
          <ScrollView style={styles.list}>
            {participants.map((p) => (
              <View key={p.uid} style={styles.row}>
                <View style={styles.user}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {p.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.userName}>
                    {p.uid === "self" ? "You" : p.name}
                  </Text>
                </View>

                {mode === "equal" ? (
                  <Text style={styles.readOnlyAmount}>
                    {(totalAmount / participants.length).toFixed(2)}
                  </Text>
                ) : (
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={values[p.uid] || ""}
                      onChangeText={(t) => handleValueChange(p.uid, t)}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={Colors.text.muted}
                    />
                    {mode === "percent" && <Text style={styles.suffix}>%</Text>}
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  container: {
    backgroundColor: Colors.surface.background,
    borderTopLeftRadius: Shape.xl,
    borderTopRightRadius: Shape.xl,
    height: "80%",
    padding: Spacing.lg,
  },
  // ...
  activeTab: {
    backgroundColor: Colors.surface.container,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  // ...
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
  },
  // ...
  input: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    padding: Spacing.xs,
    textAlign: "right",
    minWidth: 40,
  },
  // ...
});
