import { equalShares } from "@/store/ledger-math";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { useUserStore } from "@/store/user-store";

import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type SplitMode = "equal" | "exact";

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
  const insets = useSafeAreaInsets();
  const { friends } = useFriendsStore();
  const { contacts } = useContactsStore();
  const { profile } = useUserStore();
  const { getCurrencySymbol } = useSettingsStore();
  const symbol = getCurrencySymbol();

  // Internal state
  const [mode, setMode] = useState<SplitMode>(currentMode);
  const [values, setValues] = useState<Record<string, string>>({});

  // Prepare participants: Only Selected Friends + Selected Contacts (not self)
  const participants = [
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

  // Calculate totals
  const othersTotal = participants.reduce(
    (sum, p) => sum + (parseFloat(values[p.uid] || "0") || 0),
    0
  );
  const yourShare = Math.max(0, totalAmount - othersTotal);
  const isOverBudget = othersTotal > totalAmount;

  // Reset state when opening
  useEffect(() => {
    if (visible) {
      setMode(currentMode === "exact" ? "exact" : currentMode);
      const initValues: Record<string, string> = {};
      if (currentMode === "equal") {
        // Equal split among all (including self)
        const shares = equalShares(Math.max(0, totalAmount), participants.length + 1);
        participants.forEach((p, i) => (initValues[p.uid] = shares[i + 1].toFixed(2)));
      } else {
        // Custom mode - use empty string for cleaner UX (user can type directly)
        participants.forEach((p) => {
          const existing = currentAmounts[p.uid];
          // Only show value if it was previously set and > 0
          initValues[p.uid] =
            existing && existing > 0 ? existing.toString() : "";
        });
      }
      setValues(initValues);
    }
  }, [visible, totalAmount, selectedFriendIds, selectedContactIds]);

  // Handle mode change
  const handleModeChange = (newMode: SplitMode) => {
    setMode(newMode);
    if (newMode === "equal") {
      // Equal split among all (including self)
      const shares = equalShares(Math.max(0, totalAmount), participants.length + 1);
      const newValues: Record<string, string> = {};
      participants.forEach((p, i) => (newValues[p.uid] = shares[i + 1].toFixed(2)));
      setValues(newValues);
    } else {
      // Custom mode - use empty string for cleaner UX
      const newValues: Record<string, string> = {};
      participants.forEach((p) => {
        const existing = currentAmounts[p.uid];
        newValues[p.uid] = existing && existing > 0 ? existing.toString() : "";
      });
      setValues(newValues);
    }
  };

  const handleValueChange = (uid: string, text: string) => {
    // Only allow valid decimal numbers
    if (!/^(\d*\.?\d*)$/.test(text)) return;

    // If user types something, just set directly - the input handles selection
    setValues((prev) => ({ ...prev, [uid]: text }));
  };

  const handleConfirm = () => {
    if (isOverBudget) return;
    let finalAmounts: Record<string, number> = {};

    if (mode === "equal") {
      const shares = equalShares(Math.max(0, totalAmount), participants.length + 1);
      participants.forEach((p, i) => (finalAmounts[p.uid] = shares[i + 1]));
    } else {
      // Custom mode - just use what they entered
      participants.forEach((p) => {
        finalAmounts[p.uid] = parseFloat(values[p.uid] || "0") || 0;
      });
    }

    onConfirm(mode, finalAmounts);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.container,
              { paddingBottom: insets.bottom + Spacing.lg },
            ]}
          >
            {/* Handle Bar */}
            <View style={styles.handleBar} />

            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
              <Text style={styles.title}>Adjust Split</Text>
              <TouchableOpacity
                onPress={handleConfirm}
                style={[styles.doneBtn, !isOverBudget && styles.doneBtnActive]}
              >
                <Text
                  style={[
                    styles.doneText,
                    !isOverBudget && styles.doneTextActive,
                  ]}
                >
                  Done
                </Text>
              </TouchableOpacity>
            </View>

            {/* Total Amount Display */}
            <View style={styles.totalDisplay}>
              <Text style={styles.totalLabel}>Total Expense</Text>
              <Text style={styles.totalValue}>
                {symbol}
                {totalAmount.toFixed(2)}
              </Text>
            </View>

            {/* Split Mode Toggle — M3 segmented button */}
            <View style={styles.modeToggle}>
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === "equal" && styles.modeBtnActive,
                ]}
                onPress={() => handleModeChange("equal")}
              >
                <MaterialCommunityIcons
                  name={mode === "equal" ? "check" : "account-group"}
                  size={16}
                  color={
                    mode === "equal"
                      ? Colors.secondary.onContainer
                      : Colors.text.muted
                  }
                />
                <Text
                  style={[
                    styles.modeBtnText,
                    mode === "equal" && styles.modeBtnTextActive,
                  ]}
                >
                  Split Equally
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === "exact" && styles.modeBtnActive,
                ]}
                onPress={() => handleModeChange("exact")}
              >
                <MaterialCommunityIcons
                  name={mode === "exact" ? "check" : "pencil"}
                  size={16}
                  color={
                    mode === "exact"
                      ? Colors.secondary.onContainer
                      : Colors.text.muted
                  }
                />
                <Text
                  style={[
                    styles.modeBtnText,
                    mode === "exact" && styles.modeBtnTextActive,
                  ]}
                >
                  Custom Amounts
                </Text>
              </TouchableOpacity>
            </View>

            {/* Your Share Summary */}
            <View
              style={[
                styles.yourShareBox,
                isOverBudget && styles.yourShareBoxError,
              ]}
            >
              <View style={styles.yourShareLeft}>
                <View style={styles.yourAvatar}>
                  <Text style={styles.yourAvatarText}>Y</Text>
                </View>
                <View>
                  <Text style={styles.yourShareLabel}>You pay</Text>
                  <Text style={styles.yourShareSubtext}>
                    {isOverBudget ? "Split exceeds total!" : "Remaining amount"}
                  </Text>
                </View>
              </View>
              <Text
                style={[
                  styles.yourShareAmount,
                  isOverBudget && styles.yourShareAmountError,
                ]}
              >
                {symbol}
                {yourShare.toFixed(2)}
              </Text>
            </View>

            {/* Participants List */}
            <Text style={styles.sectionLabel}>
              {mode === "exact"
                ? "Enter amount for each person:"
                : "They owe you:"}
            </Text>
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {participants.map((p) => {
                const amount = parseFloat(values[p.uid] || "0") || 0;
                return (
                  <View key={p.uid} style={styles.row}>
                    <View style={styles.userInfo}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {p.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.userDetails}>
                        <Text style={styles.userName}>{p.name}</Text>
                        {p.type === "contact" && (
                          <View style={styles.contactBadge}>
                            <Text style={styles.contactBadgeText}>Contact</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={styles.amountSection}>
                      {mode === "equal" ? (
                        <View style={styles.readOnlyWrap}>
                          <Text style={styles.currencyPrefix}>{symbol}</Text>
                          <Text style={styles.readOnlyAmount}>
                            {equalShares(Math.max(0, totalAmount), participants.length + 1)[participants.indexOf(p) + 1].toFixed(2)}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.inputWrap}>
                          <Text style={styles.currencyPrefix}>{symbol}</Text>
                          <TextInput
                            style={styles.input}
                            value={values[p.uid] || ""}
                            onChangeText={(t) => handleValueChange(p.uid, t)}
                            keyboardType="decimal-pad"
                            placeholder="0"
                            placeholderTextColor={Colors.text.muted}
                          />
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  container: {
    backgroundColor: Colors.surface.background,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    maxHeight: "90%",
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  handleBar: {
    width: 36,
    height: 4,
    backgroundColor: Colors.text.muted,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    opacity: 0.4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.full,
  },
  title: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  doneBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
  },
  doneBtnActive: {
    backgroundColor: Colors.primary.main,
  },
  doneText: {
    ...Typography.labelLarge,
    color: Colors.text.muted,
    fontWeight: "600",
  },
  doneTextActive: {
    color: Colors.primary.onMain,
  },
  totalDisplay: {
    alignItems: "center",
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.md,
    backgroundColor: Colors.secondary.container,
    borderRadius: Shape.xxl,
  },
  totalLabel: {
    ...Typography.labelMedium,
    color: Colors.secondary.onContainer,
    opacity: 0.8,
    marginBottom: Spacing.xs,
  },
  totalValue: {
    ...Typography.amountMedium,
    color: Colors.secondary.onContainer,
  },
  // Mode Toggle
  modeToggle: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.full,
    padding: Spacing.xs,
    marginBottom: Spacing.lg,
    gap: Spacing.xs,
  },
  modeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    gap: Spacing.sm,
  },
  modeBtnActive: {
    backgroundColor: Colors.secondary.container,
  },
  modeBtnText: {
    ...Typography.labelMedium,
    color: Colors.text.muted,
  },
  modeBtnTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  // Your Share Box
  yourShareBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  yourShareBoxError: {
    backgroundColor: Colors.errorContainer,
  },
  yourShareLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  yourAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
  },
  yourAvatarText: {
    ...Typography.titleMedium,
    color: Colors.primary.onMain,
    fontWeight: "600",
  },
  yourShareLabel: {
    ...Typography.bodyLarge,
    color: Colors.primary.onContainer,
    fontWeight: "600",
  },
  yourShareSubtext: {
    ...Typography.labelSmall,
    color: Colors.primary.onContainer,
    opacity: 0.7,
  },
  yourShareAmount: {
    ...Typography.titleLarge,
    color: Colors.primary.onContainer,
    fontWeight: "700",
  },
  yourShareAmountError: {
    color: Colors.primary.onContainer,
  },
  // Section Label
  sectionLabel: {
    ...Typography.titleSmall,
    color: Colors.text.primary,
    marginBottom: Spacing.md,
    fontWeight: "600",
  },
  // List
  list: {
    flex: 1,
    minHeight: 150,
  },
  listContent: {
    paddingBottom: Spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outlineVariant,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    ...Typography.titleMedium,
    color: Colors.text.secondary,
    fontWeight: "600",
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  contactBadge: {
    backgroundColor: Colors.successContainer,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Shape.full,
    alignSelf: "flex-start",
    marginTop: 2,
  },
  contactBadgeText: {
    ...Typography.labelSmall,
    color: Colors.income,
    fontSize: 10,
  },
  amountSection: {
    alignItems: "flex-end",
  },
  readOnlyWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.md,
  },
  currencyPrefix: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginRight: 2,
  },
  readOnlyAmount: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
    paddingHorizontal: Spacing.md,
    minWidth: 120,
    borderWidth: 2,
    borderColor: Colors.primary.main,
  },
  input: {
    ...Typography.titleMedium,
    color: Colors.primary.main,
    fontWeight: "700",
    paddingVertical: Spacing.sm,
    textAlign: "right",
    flex: 1,
    minWidth: 60,
  },
});
