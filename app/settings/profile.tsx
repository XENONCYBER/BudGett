// Edit Profile Screen with Firebase backend
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/GlassCard";
import { Colors, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { profile, updateProfile, loading: storeLoading } = useUserStore();

  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || ""
  );
  const [username, setUsername] = useState(profile?.username || "");
  const [loading, setLoading] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleDisplayNameChange = (text: string) => {
    setDisplayName(text);
    setHasChanges(text !== (profile?.displayName || ""));
  };

  const handleSave = async () => {
    if (!displayName.trim()) {
      Alert.alert("Error", "Display name cannot be empty");
      return;
    }

    if (displayName.trim().length < 2) {
      Alert.alert("Error", "Display name must be at least 2 characters");
      return;
    }

    setLoading(true);
    try {
      await updateProfile({ displayName: displayName.trim() });
      Alert.alert("Success", "Profile updated successfully", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  const isLoading = loading || storeLoading;
  const canSave = hasChanges && displayName.trim().length >= 2 && !isLoading;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Edit Profile</Text>
        <TouchableOpacity
          onPress={handleSave}
          disabled={!canSave}
          style={styles.saveBtn}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={Colors.primary.main} />
          ) : (
            <Text
              style={[styles.saveText, !canSave && styles.saveTextDisabled]}
            >
              Save
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View entering={FadeInDown.delay(100)} style={styles.content}>
          {/* Avatar Section */}
          <View style={styles.avatarSection}>
            <Avatar
              name={displayName || "User"}
              size="xl"
              imageUrl={profile?.avatarUrl}
            />
            <TouchableOpacity style={styles.changeAvatarBtn}>
              <Ionicons
                name="camera-outline"
                size={16}
                color={Colors.primary.main}
              />
              <Text style={styles.changeAvatarText}>Change Photo</Text>
            </TouchableOpacity>
          </View>

          {/* Form */}
          <Card variant="filled" style={styles.formCard}>
            {/* Display Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={handleDisplayNameChange}
                placeholder="Enter your name"
                placeholderTextColor={Colors.text.muted}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={50}
              />
            </View>

            <View style={styles.divider} />

            {/* Username (read-only) */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Username</Text>
              <View style={styles.readOnlyContainer}>
                <Text style={styles.readOnlyText}>@{username}</Text>
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color={Colors.text.muted}
                />
              </View>
            </View>

            <View style={styles.divider} />

            {/* Email (read-only) */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
              <View style={styles.readOnlyContainer}>
                <Text style={styles.readOnlyText}>
                  {profile?.email || user?.email}
                </Text>
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color={Colors.text.muted}
                />
              </View>
            </View>
          </Card>

          <Text style={styles.hint}>
            Your display name will be visible to friends when splitting
            expenses. Username and email cannot be changed.
          </Text>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
  },
  saveBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    minWidth: 50,
    alignItems: "center",
  },
  saveText: {
    ...Typography.labelLarge,
    color: Colors.primary.main,
  },
  saveTextDisabled: {
    color: Colors.text.muted,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    padding: Spacing.lg,
  },
  avatarSection: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  changeAvatarBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    backgroundColor: Colors.surface.container,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  changeAvatarText: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
  },
  formCard: {
    padding: 0,
    overflow: "hidden",
  },
  inputGroup: {
    padding: Spacing.lg,
  },
  label: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  input: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 0,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginHorizontal: Spacing.lg,
  },
  readOnlyContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  readOnlyText: {
    ...Typography.bodyLarge,
    color: Colors.text.muted,
  },
  hint: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.lg,
    textAlign: "center",
    paddingHorizontal: Spacing.lg,
    lineHeight: 18,
  },
});
