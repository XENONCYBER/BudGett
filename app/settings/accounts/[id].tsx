import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useSettingsStore } from "@/store/settings-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import {
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ACCOUNT_TYPES = [
  { id: "cash", label: "Cash", icon: "cash" },
  { id: "upi", label: "UPI", icon: "cellphone-wireless" },
  { id: "bank", label: "Bank", icon: "bank" },
  { id: "custom", label: "Other", icon: "wallet" },
] as const;

const COLORS = [
  "#D0BCFF", // Lavender
  "#A6D48E", // Green
  "#A9C7FF", // Blue
  "#FFB68F", // Peach
  "#DFB8E8", // Lilac
  "#F5B7CE", // Pink
  "#8FCDE6", // Sky
  "#CBDD87", // Lime
];

export default function AccountFormScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";

  const { accounts, addAccount, updateAccount, loading } = useAccountStore();
  const getCurrencySymbol = useSettingsStore((s) => s.getCurrencySymbol);

  const existingAccount = accounts.find((a) => a.id === id);

  const [name, setName] = useState(existingAccount?.name || "");
  const [balance, setBalance] = useState(
    existingAccount?.balance?.toString() || "0"
  );
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]["id"]>(
    existingAccount?.type || "cash"
  );
  const [color, setColor] = useState(existingAccount?.color || COLORS[1]);
  const [icon, setIcon] = useState(
    existingAccount?.icon || ACCOUNT_TYPES[0].icon
  );

  useEffect(() => {
    // Determine icon based on type if it wasn't manually set to something custom
    // Simple logic: if type changes, update icon to default for that type
    const defaultIcon = ACCOUNT_TYPES.find((t) => t.id === type)?.icon || "wallet";
    if (!existingAccount || existingAccount.type !== type) {
      setIcon(defaultIcon);
    }
  }, [type]);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert("Error", "Please enter an account name");
      return;
    }

    const parsedBalance = parseFloat(balance);
    if (isNaN(parsedBalance)) {
      Alert.alert("Error", "Please enter a valid balance");
      return;
    }

    try {
      if (isNew) {
        await addAccount({
          name,
          balance: parsedBalance,
          type,
          color,
          icon,
          isDefault: false,
        });
      } else {
        await updateAccount(id, {
          name,
          balance: parsedBalance,
          type,
          color,
          icon,
        });
      }
      router.back();
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to save account");
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>
          {isNew ? "Add Account" : "Edit Account"}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Name */}
        <Input
          label="Account Name"
          placeholder="e.g. HDFC Bank, Pocket Cash"
          value={name}
          onChangeText={setName}
          containerStyle={styles.input}
        />

        {/* Balance */}
        <Input
          label="Current Balance"
          placeholder="0.00"
          value={balance}
          onChangeText={setBalance}
          keyboardType="numeric"
          containerStyle={styles.input}
          leftIcon={<Text style={{ color: Colors.text.muted }}>{getCurrencySymbol()}</Text>}
        />

        {/* Account Type */}
        <Text style={styles.label}>Account Type</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.typeScroll}
        >
          {ACCOUNT_TYPES.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[
                styles.typeCard,
                type === t.id && {
                  backgroundColor: Colors.primary.container,
                },
              ]}
              onPress={() => setType(t.id)}
            >
              <MaterialCommunityIcons name={t.icon as any} size={24} color={type === t.id ? Colors.primary.onContainer : Colors.text.muted} style={{ marginBottom: 8 }} />
              <Text
                style={[
                  styles.typeLabel,
                  type === t.id && { color: Colors.primary.onContainer },
                ]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Color Picker */}
        <Text style={styles.label}>Color Theme</Text>
        <View style={styles.colorGrid}>
          {COLORS.map((c) => (
            <TouchableOpacity
              key={c}
              style={[
                styles.colorCircle,
                { backgroundColor: c },
                color === c && styles.colorSelected,
              ]}
              onPress={() => setColor(c)}
            >
              {color === c && (
                <Ionicons name="checkmark" size={16} color="#FFF" />
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}
      >
        <GradientButton
          title={isNew ? "Create Account" : "Save Changes"}
          onPress={handleSave}
          loading={loading}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  backBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
  },
  title: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
  },
  content: {
    padding: Spacing.lg,
  },
  input: {
    marginBottom: Spacing.lg,
  },
  label: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  typeScroll: {
    flexDirection: "row",
    marginBottom: Spacing.xl,
  },
  typeCard: {
    width: 80,
    height: 80,
    borderRadius: Shape.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface.container,
    marginRight: Spacing.md,
  },
  typeLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  colorGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  colorCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  colorSelected: {
    borderWidth: 2,
    borderColor: Colors.text.primary,
    transform: [{ scale: 1.1 }],
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
});
