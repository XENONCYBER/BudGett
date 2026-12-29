import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
// Edit Profile Screen with Firebase backend
import { Avatar } from "@/components/ui/Avatar";
import { googleSignInAvailable } from "@/config/google-auth";
import {
    Group,
    Shape,
    Spacing,
    Typography,
    groupedCorners,
} from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import React, { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    AppState,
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

export default function EditProfileScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome();
  const { user, changePassword, addPasswordWithGoogle, connectGoogle, googleLoading, refreshSignInMethods } = useAuthStore();
  const {
    profile,
    updateProfile,
    checkUsernameAvailable,
    loading: storeLoading,
  } = useUserStore();

  const [displayNameDraft, setDisplayName] = useState<string>();
  const [usernameDraft, setUsername] = useState<string>();
  const [avatarDraft, setAvatarUrl] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState<{ name: string; available: boolean }>();
  const originalName = profile?.displayName ?? "";
  const originalUsername = profile?.username ?? "";
  const originalAvatar = profile?.avatarUrl ?? "";
  const displayName = displayNameDraft ?? originalName;
  const username = usernameDraft ?? originalUsername;
  const avatarUrl = avatarDraft ?? originalAvatar;
  const hasChanges = displayName !== originalName || username !== originalUsername || avatarUrl !== originalAvatar;
  const changedUsername = !!username && username !== originalUsername;
  const usernameFormatValid = /^[a-z0-9_]{3,20}$/.test(username);
  const nameToCheck = changedUsername && usernameFormatValid ? username : undefined;
  const checked = usernameCheck?.name === nameToCheck ? usernameCheck?.available : undefined;
  const usernameAvailable = !changedUsername ? null : !usernameFormatValid ? false : checked ?? null;
  const checkingUsername = !!nameToCheck && checked === undefined;

  // Change password form
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const canAddPassword = !!user?.email && user.hasGoogle && !user.hasPassword && googleSignInAvailable;
  const usesPassword = !!user?.hasPassword;

  useFocusEffect(useCallback(() => {
    // Firebase's hosted password page can change the available methods while the app is backgrounded.
    const refresh = () => { void refreshSignInMethods().catch(() => {}); };
    refresh();
    const subscription = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => subscription.remove();
  }, [refreshSignInMethods]));

  const canChangePassword =
    (canAddPassword || (usesPassword && currentPassword.length > 0)) &&
    newPassword.length >= 6 &&
    newPassword === confirmPassword &&
    !changingPassword &&
    !googleLoading;

  const handleConnectGoogle = async () => {
    try {
      if (await connectGoogle()) {
        Alert.alert("Google connected", "You can sign in to this Budgett account with Google.");
      }
    } catch (error) {
      Alert.alert("Could not connect Google", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const handleChangePassword = async () => {
    if (!canChangePassword) return;
    setChangingPassword(true);
    try {
      if (usesPassword) await changePassword(currentPassword, newPassword);
      else if (!await addPasswordWithGoogle(newPassword)) return;
      setShowPasswordForm(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      Alert.alert(usesPassword ? "Password updated" : "Password added",
        "You can sign in to this Budgett account with your email and password.");
    } catch (error) {
      Alert.alert("Could not save password", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setChangingPassword(false);
    }
  };

  // Debounced username availability check
  useEffect(() => {
    if (!nameToCheck) return;
    let current = true;
    const timeoutId = setTimeout(async () => {
      let available = false;
      try {
        available = await checkUsernameAvailable(nameToCheck);
      } catch {
        // A failed check leaves this username unavailable until retried.
      }
      if (current) setUsernameCheck({ name: nameToCheck, available });
    }, 500);

    return () => {
      current = false;
      clearTimeout(timeoutId);
    };
  }, [nameToCheck, checkUsernameAvailable]);

  // Upload image to Firebase Storage and return download URL
  const uploadImageToStorage = async (uri: string): Promise<string> => {
    if (!user?.uid) throw new Error("User not authenticated");

    // Fetch the image as blob
    const response = await fetch(uri);
    const blob = await response.blob();

    // Create a reference in Firebase Storage
    const storage = getStorage();
    const imageRef = ref(storage, `avatars/${user.uid}/profile.jpg`);

    // Upload the image
    await uploadBytes(imageRef, blob);

    // Get the download URL
    const downloadUrl = await getDownloadURL(imageRef);
    return downloadUrl;
  };

  const handleUsernameChange = (text: string) => {
    const sanitized = text.toLowerCase().replace(/[^a-z0-9_]/g, "");
    setUsername(sanitized);
  };

  const handleChangePhoto = async () => {
    try {
      // Request permission
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Please allow access to your photo library to change your profile photo."
        );
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        const selectedImage = result.assets[0].uri;
        setAvatarUrl(selectedImage);
      }
    } catch {
      Alert.alert("Error", "Failed to pick image");
    }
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
      const updates: { displayName?: string; avatarUrl?: string; username?: string } = {
        displayName: displayName.trim(),
      };

      // Include username if changed
      if (username !== originalUsername) {
        updates.username = username.toLowerCase();
      }

      // Upload image to Firebase Storage if changed and it's a local file
      if (avatarUrl && avatarUrl !== profile?.avatarUrl) {
        // Check if it's a local file URI (not already a Firebase URL)
        if (
          avatarUrl.startsWith("file://") ||
          avatarUrl.startsWith("content://")
        ) {
          const uploadedUrl = await uploadImageToStorage(avatarUrl);
          updates.avatarUrl = uploadedUrl;
          setAvatarUrl(uploadedUrl); // Update local state with Firebase URL
        } else {
          updates.avatarUrl = avatarUrl;
        }
      }

      await updateProfile(updates);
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
  const usernameValid = username === originalUsername || usernameAvailable === true;
  const canSave = hasChanges && displayName.trim().length >= 2 && usernameValid && !isLoading && !checkingUsername;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ChromeContent chrome={chrome}>
        <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
          contentContainerStyle={[styles.scrollContent, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.content}>
            {/* Avatar Section */}
            <View style={styles.avatarSection}>
              <Avatar
                name={displayName || "User"}
                size="xl"
                imageUrl={avatarUrl || undefined}
                color={profile?.avatarColor}
              />
              <TouchableOpacity
                style={styles.changeAvatarBtn}
                onPress={handleChangePhoto}
              >
                <MaterialCommunityIcons
                  name="camera-outline"
                  size={16}
                  color={Colors.primary.onContainer}
                />
                <Text style={styles.changeAvatarText}>Change Photo</Text>
              </TouchableOpacity>
            </View>

            {/* Form — M3E vertical connected group */}
            <View style={styles.formGroup}>
              {/* Display Name */}
              <View style={[styles.inputGroup, groupedCorners("first")]}>
                <View style={styles.inputIcon}>
                  <MaterialCommunityIcons
                    name="account"
                    size={20}
                    color={Colors.primary.onContainer}
                  />
                </View>
                <View style={styles.inputContent}>
                  <Text style={styles.label}>Display Name</Text>
                  <TextInput
                    style={styles.input}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="Enter your name"
                    placeholderTextColor={Colors.text.muted}
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={50}
                  />
                </View>
              </View>

              {/* Username (editable with availability check) */}
              <View style={[styles.inputGroup, groupedCorners("middle")]}>
                <View
                  style={[
                    styles.inputIcon,
                    { backgroundColor: Colors.secondary.container },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="at"
                    size={20}
                    color={Colors.secondary.onContainer}
                  />
                </View>
                <View style={styles.inputContent}>
                  <Text style={styles.label}>Username</Text>
                  <View style={styles.usernameInputContainer}>
                    <TextInput
                      style={styles.usernameInput}
                      value={username}
                      onChangeText={handleUsernameChange}
                      placeholder="username"
                      placeholderTextColor={Colors.text.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={20}
                    />
                    {checkingUsername ? (
                      <ActivityIndicator
                        size="small"
                        color={Colors.primary.main}
                      />
                    ) : username !== originalUsername &&
                      usernameAvailable !== null ? (
                      <MaterialCommunityIcons
                        name={
                          usernameAvailable ? "check-circle" : "close-circle"
                        }
                        size={20}
                        color={usernameAvailable ? Colors.income : Colors.expense}
                      />
                    ) : null}
                  </View>
                  {username !== originalUsername &&
                    !checkingUsername &&
                    usernameAvailable === false && (
                      <Text style={styles.usernameError}>
                        Username taken or invalid (3-20 chars, a-z, 0-9, _)
                      </Text>
                    )}
                </View>
              </View>

              {/* Email (read-only) */}
              <View style={[styles.inputGroup, groupedCorners("last")]}>
                <View
                  style={[
                    styles.inputIcon,
                    { backgroundColor: Colors.surface.containerHighest },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="email-outline"
                    size={20}
                    color={Colors.text.secondary}
                  />
                </View>
                <View style={styles.inputContent}>
                  <Text style={styles.label}>Email</Text>
                  <View style={styles.readOnlyContainer}>
                    <Text style={styles.readOnlyText}>
                      {user?.email || profile?.email}
                    </Text>
                    <MaterialCommunityIcons
                      name="lock-outline"
                      size={16}
                      color={Colors.text.muted}
                    />
                  </View>
                </View>
              </View>
            </View>

            <Text style={styles.hint}>
              Your display name and username will be visible to friends.
              Username must be 3-20 characters (a-z, 0-9, underscore).
            </Text>

            {/* Security */}
            <Text accessibilityRole="header" style={styles.sectionTitle}>Sign-in methods</Text>
            <Text style={styles.hint}>Connect a sign-in method here to keep using this account and its records.</Text>
            {user?.hasGoogle ? (
              <View style={styles.securityRow}>
                <Text style={styles.securityRowText}>Google connected</Text>
              </View>
            ) : user?.email && googleSignInAvailable ? (
              <TouchableOpacity
                style={styles.securityRow}
                accessibilityRole="button"
                onPress={handleConnectGoogle}
                disabled={googleLoading || changingPassword}
              >
                <View style={styles.securityIcon}>
                  <MaterialCommunityIcons name="google" size={20} color={Colors.tertiary.onContainer} />
                </View>
                <Text style={styles.securityRowText}>Connect Google</Text>
                {googleLoading && <ActivityIndicator size="small" color={Colors.primary.main} />}
              </TouchableOpacity>
            ) : <View style={styles.securityRow}>
              <Text style={styles.securityRowText}>Google connection is unavailable in this build</Text>
            </View>}
            {user?.hasGoogle && !usesPassword && !googleSignInAvailable &&
              <Text style={styles.hint}>Open Budgett on a device where Google sign-in is available to add a password.</Text>}
            {(usesPassword || canAddPassword) && (!showPasswordForm ? (
              <TouchableOpacity
                style={styles.securityRow}
                accessibilityRole="button"
                onPress={() => setShowPasswordForm(true)}
                activeOpacity={0.7}
                disabled={googleLoading}
              >
                <View style={styles.securityIcon}>
                  <MaterialCommunityIcons
                    name="key"
                    size={20}
                    color={Colors.tertiary.onContainer}
                  />
                </View>
                <Text style={styles.securityRowText}>{usesPassword ? "Email and password · Change password" : "Add an email password"}</Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={Colors.text.muted}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.formGroup}>
                {!usesPassword && <Text style={styles.hint}>Confirm your connected Google account to add a password to this sign-in.</Text>}
                {usesPassword && <View style={[styles.inputGroup, groupedCorners("first")]}>
                  <View
                    style={[
                      styles.inputIcon,
                      { backgroundColor: Colors.tertiary.container },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="lock-outline"
                      size={20}
                      color={Colors.tertiary.onContainer}
                    />
                  </View>
                  <View style={styles.inputContent}>
                    <Text style={styles.label}>Current Password</Text>
                    <TextInput
                      accessibilityLabel="Current password"
                      style={styles.input}
                      value={currentPassword}
                      onChangeText={setCurrentPassword}
                      placeholder="Enter current password"
                      placeholderTextColor={Colors.text.muted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="current-password"
                    />
                  </View>
                </View>}
                <View style={[styles.inputGroup, groupedCorners(usesPassword ? "middle" : "first")]}>
                  <View
                    style={[
                      styles.inputIcon,
                      { backgroundColor: Colors.tertiary.container },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="lock-plus-outline"
                      size={20}
                      color={Colors.tertiary.onContainer}
                    />
                  </View>
                  <View style={styles.inputContent}>
                    <Text style={styles.label}>New Password</Text>
                    <TextInput
                      accessibilityLabel="New password"
                      style={styles.input}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="At least 6 characters"
                      placeholderTextColor={Colors.text.muted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="new-password"
                    />
                  </View>
                </View>
                <View style={[styles.inputGroup, groupedCorners("last")]}>
                  <View
                    style={[
                      styles.inputIcon,
                      { backgroundColor: Colors.tertiary.container },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="lock-check-outline"
                      size={20}
                      color={Colors.tertiary.onContainer}
                    />
                  </View>
                  <View style={styles.inputContent}>
                    <Text style={styles.label}>Confirm New Password</Text>
                    <TextInput
                      accessibilityLabel="Confirm new password"
                      style={styles.input}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="Repeat new password"
                      placeholderTextColor={Colors.text.muted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="new-password"
                    />
                  </View>
                </View>
                <View style={styles.passwordActions}>
                  <TouchableOpacity
                    style={styles.passwordCancelBtn}
                    disabled={changingPassword}
                    onPress={() => {
                      setShowPasswordForm(false);
                      setCurrentPassword("");
                      setNewPassword("");
                      setConfirmPassword("");
                    }}
                  >
                    <Text style={styles.passwordCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.passwordSaveBtn,
                      !canChangePassword && styles.passwordSaveBtnDisabled,
                    ]}
                    disabled={!canChangePassword}
                    onPress={handleChangePassword}
                  >
                    {changingPassword ? (
                      <ActivityIndicator
                        size="small"
                        color={Colors.primary.onMain}
                      />
                    ) : (
                      <Text style={styles.passwordSaveText}>
                        {usesPassword ? "Update password" : "Verify with Google"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </Animated.View>
        </ScrollView>
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.text.primary} />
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
      </ScrollHeader>
    </KeyboardAvoidingView>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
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
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flexShrink: 1,
    ...Typography.titleLarge,
    fontWeight: "700",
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
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.container,
  },
  changeAvatarText: {
    ...Typography.labelMedium,
    color: Colors.primary.onContainer,
  },
  // Form — M3E vertical connected group
  formGroup: {
    gap: Group.gap,
  },
  inputGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
  },
  inputIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    backgroundColor: Colors.primary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  inputContent: {
    flex: 1,
  },
  label: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: 2,
  },
  input: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    paddingVertical: Spacing.xs,
    paddingHorizontal: 0,
  },
  readOnlyContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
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
  // Security section
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
  },
  securityIcon: {
    width: 40,
    height: 40,
    borderRadius: Shape.md,
    backgroundColor: Colors.tertiary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  securityRowText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "600",
    flex: 1,
  },
  passwordActions: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  passwordCancelBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
  },
  passwordCancelText: {
    ...Typography.labelLarge,
    color: Colors.text.primary,
  },
  passwordSaveBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
  },
  passwordSaveBtnDisabled: {
    opacity: 0.38,
  },
  passwordSaveText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
  },
  // Username input styles
  usernameInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  usernameInput: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    flex: 1,
    paddingVertical: Spacing.xs,
  },
  usernameError: {
    ...Typography.labelSmall,
    color: Colors.expense,
    marginTop: Spacing.xs,
  },
}));
