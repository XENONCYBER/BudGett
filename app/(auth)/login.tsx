import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { PasswordResetModal } from "@/components/auth/PasswordResetModal";
import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { emailError } from "@/store/auth-email";
import { useAuthStore } from "@/store/auth-store";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

export default function LoginScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [formError, setFormError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );

  const { signIn, loading, googleLoading } = useAuthStore();
  const [showReset, setShowReset] = useState(false);

  const validateForm = () => {
    const newErrors: typeof errors = {};

    const invalidEmail = emailError(email);
    if (invalidEmail) newErrors.email = invalidEmail;

    if (!password) {
      newErrors.password = "Password is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (loading || googleLoading || !validateForm()) return;
    setFormError("");

    try {
      await signIn(email, password);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not sign in. Try again.");
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoid}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContainer}>
            {/* Back Button */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => router.canGoBack() ? router.back() : router.replace("/(auth)/welcome")}
              style={styles.backBtn}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={Colors.text.primary}
              />
            </TouchableOpacity>

            {/* Header */}
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>Sign in</Text>
              <Text style={styles.subtitle}>
                Use your Budgett account to open your records.
              </Text>
            </View>

            {/* Form */}
            <View style={styles.form}>
              <Input
                label="Email"
                placeholder="your@email.com"
                value={email}
                onChangeText={value => { setEmail(value); setFormError(""); }}
                editable={!loading && !googleLoading}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                error={errors.email}
                leftIcon={
                  <MaterialCommunityIcons
                    name="email-outline"
                    size={20}
                    color={Colors.text.muted}
                  />
                }
              />

              <Input
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={value => { setPassword(value); setFormError(""); }}
                editable={!loading && !googleLoading}
                secureTextEntry
                autoComplete="password"
                error={errors.password}
                leftIcon={
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={20}
                    color={Colors.text.muted}
                  />
                }
              />
            </View>

            {/* Forgot Password */}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setShowReset(true)}
              disabled={loading || googleLoading}
              style={styles.forgotBtn}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            {/* Login Button */}
            {!!formError && <Text accessibilityLiveRegion="polite" style={styles.formError}>{formError}</Text>}
            <View style={styles.actions}>
              <GradientButton
                title="Sign in with email"
                size="lg"
                loading={loading}
                disabled={googleLoading}
                onPress={handleLogin}
              />
              <GoogleSignInButton />
            </View>

            {/* Sign Up Link */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>Don&apos;t have an account? </Text>
              <TouchableOpacity
                onPress={() => router.replace("/(auth)/signup")}
              >
                <Text style={styles.footerLink}>Sign Up</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {showReset && <PasswordResetModal initialEmail={email} onClose={() => setShowReset(false)} />}
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  formError: { ...Typography.bodyMedium, color: Colors.error, marginBottom: Spacing.sm },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  formContainer: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.displaySmall,
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...Typography.bodyLarge,
    color: Colors.text.secondary,
  },
  form: {
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  actions: {
    marginTop: Spacing.md,
  },
  forgotBtn: {
    alignSelf: "flex-end",
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  forgotText: {
    ...Typography.labelLarge,
    color: Colors.primary.main,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.xxl,
  },
  footerText: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
  },
  footerLink: {
    ...Typography.bodyMedium,
    color: Colors.primary.main,
    fontWeight: "700",
  },
}));
