import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import { useUserStore } from "@/store/user-store";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {}
  );

  const { signIn, resetPassword, loading } = useAuthStore();
  const { fetchProfile } = useUserStore();

  const handleForgotPassword = async () => {
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setErrors({ email: "Enter your email above, then tap Forgot Password" });
      return;
    }
    try {
      await resetPassword(email);
      Alert.alert(
        "Reset Email Sent",
        `A password reset link has been sent to ${email}. Check your inbox.`
      );
    } catch (error: any) {
      Alert.alert("Reset Failed", error.message || "Please try again");
    }
  };

  const validateForm = () => {
    const newErrors: typeof errors = {};

    if (!email) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = "Please enter a valid email";
    }

    if (!password) {
      newErrors.password = "Password is required";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (!validateForm()) return;

    try {
      await signIn(email, password);
      // Fetch profile after successful sign in
      const user = useAuthStore.getState().user;
      if (user) {
        await fetchProfile(user.uid);
      }
      router.replace("/(tabs)");
    } catch (error: any) {
      // Show specific error message
      if (error.message === "Incorrect password") {
        setErrors({ password: "Wrong password. Please try again." });
      } else {
        Alert.alert("Login Failed", error.message || "Please try again");
      }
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
          <Animated.View
            entering={FadeInDown.delay(100).springify()}
            style={styles.formContainer}
          >
            {/* Back Button */}
            <TouchableOpacity
              onPress={() => router.back()}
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
              <Text style={styles.title}>Welcome back</Text>
              <Text style={styles.subtitle}>
                Sign in to continue tracking expenses
              </Text>
            </View>

            {/* Form */}
            <View style={styles.form}>
              <Input
                label="Email"
                placeholder="your@email.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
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
                onChangeText={setPassword}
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
              onPress={handleForgotPassword}
              style={styles.forgotBtn}
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* Login Button */}
            <View style={styles.actions}>
              <GradientButton
                title="Sign In"
                size="lg"
                loading={loading}
                onPress={handleLogin}
              />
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
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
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
    width: 44,
    height: 44,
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
});
