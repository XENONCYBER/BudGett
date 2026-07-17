import { Card } from "@/components/ui/GlassCard";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import {
  CURRENCIES,
  CurrencyCode,
  useSettingsStore,
} from "@/store/settings-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuthStore();
  const { profile } = useUserStore();
  const {
    currency,
    setCurrency,
    hapticEnabled,
    setHapticEnabled,
    notificationsEnabled,
    setNotificationsEnabled,
    defaultAccountId,
    setDefaultAccountId,
  } = useSettingsStore();
  const { accounts } = useAccountStore();

  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/(auth)/welcome");
        },
      },
    ]);
  };

  const defaultAccount =
    accounts.find((a) => a.id === defaultAccountId) || accounts[0];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.title}>Settings</Text>
          <View style={{ width: 40 }} />
        </Animated.View>

        {/* General */}
        <Animated.View entering={FadeInDown.delay(200).springify()}>
          <Text style={styles.sectionTitle}>General</Text>
          <Card variant="filled" style={styles.settingCard}>
            {/* Edit Profile */}
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => router.push("/settings/profile")}
            >
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.primary.container },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="account-edit-outline"
                    size={20}
                    color={Colors.primary.onContainer}
                  />
                </View>
                <View>
                  <Text style={styles.settingLabel}>Edit Profile</Text>
                  <Text style={styles.settingValue}>Name, email, avatar</Text>
                </View>
              </View>
              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Manage Accounts */}
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => router.push("/settings/accounts")}
            >
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.tertiary.container },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="wallet-outline"
                    size={20}
                    color={Colors.tertiary.onContainer}
                  />
                </View>
                <View>
                  <Text style={styles.settingLabel}>Manage Accounts</Text>
                  <Text style={styles.settingValue}>Wallets, banks, UPI</Text>
                </View>
              </View>
              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Manage Defaults */}
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => router.push("/settings/defaults")}
            >
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.secondary.container },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="tune-variant"
                    size={20}
                    color={Colors.secondary.onContainer}
                  />
                </View>
                <View>
                  <Text style={styles.settingLabel}>Manage Defaults</Text>
                  <Text style={styles.settingValue}>
                    Default account & category
                  </Text>
                </View>
              </View>
              <MaterialCommunityIcons
                name="chevron-right"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          </Card>
        </Animated.View>

        {/* Preferences */}
        <Animated.View entering={FadeInDown.delay(300).springify()}>
          <Text style={styles.sectionTitle}>Preferences</Text>
          <Card variant="filled" style={styles.settingCard}>
            {/* Currency */}
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => setShowCurrencyPicker(!showCurrencyPicker)}
            >
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.surface.containerHigh },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="currency-usd"
                    size={20}
                    color={Colors.text.primary}
                  />
                </View>
                <View>
                  <Text style={styles.settingLabel}>Currency</Text>
                  <Text style={styles.settingValue}>
                    {CURRENCIES[currency].symbol} {CURRENCIES[currency].name}
                  </Text>
                </View>
              </View>
              <MaterialCommunityIcons
                name={showCurrencyPicker ? "chevron-up" : "chevron-down"}
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>

            {showCurrencyPicker && (
              <View style={styles.picker}>
                {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => {
                  const curr = CURRENCIES[code];
                  const isSelected = currency === code;
                  return (
                    <TouchableOpacity
                      key={code}
                      style={[
                        styles.pickerItem,
                        isSelected && styles.pickerItemSelected,
                      ]}
                      onPress={() => {
                        setCurrency(code);
                        setShowCurrencyPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.pickerText,
                          isSelected && styles.pickerTextSelected,
                        ]}
                      >
                        {curr.symbol} {curr.name} ({curr.code})
                      </Text>
                      {isSelected && (
                        <MaterialCommunityIcons
                          name="check"
                          size={20}
                          color={Colors.primary.onContainer}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View style={styles.divider} />

            {/* Haptic */}
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.surface.containerHigh },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="vibrate"
                    size={20}
                    color={Colors.text.primary}
                  />
                </View>
                <View>
                  <Text style={styles.settingLabel}>Haptic Feedback</Text>
                </View>
              </View>
              <Switch
                value={hapticEnabled}
                onValueChange={setHapticEnabled}
                trackColor={{
                  false: Colors.outline,
                  true: Colors.primary.main,
                }}
                thumbColor={Colors.primary.onMain}
              />
            </View>
          </Card>
        </Animated.View>

        {/* Account Actions */}
        <Animated.View entering={FadeInDown.delay(400).springify()}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Card variant="filled" style={styles.settingCard}>
            <TouchableOpacity style={styles.settingRow} onPress={handleSignOut}>
              <View style={styles.settingInfo}>
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.errorContainer },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="logout"
                    size={20}
                    color={Colors.error}
                  />
                </View>
                <View>
                  <Text style={[styles.settingLabel, { color: Colors.error }]}>
                    Sign Out
                  </Text>
                  <Text style={styles.settingValue}>{profile?.email}</Text>
                </View>
              </View>
            </TouchableOpacity>
          </Card>
        </Animated.View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.lg,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  settingCard: {
    padding: 0,
    overflow: "hidden",
    borderRadius: Shape.xl,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
  },
  settingInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  settingLabel: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  settingValue: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.outlineVariant,
    marginHorizontal: Spacing.lg,
  },
  picker: {
    borderTopWidth: 1,
    borderTopColor: Colors.outlineVariant,
    paddingVertical: Spacing.sm,
  },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  pickerItemSelected: {
    backgroundColor: Colors.primary.container,
  },
  pickerText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  pickerTextSelected: {
    color: Colors.primary.onContainer,
    fontWeight: "600",
  },
});
