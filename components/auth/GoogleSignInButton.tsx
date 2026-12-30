import { useColors } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { googleSignInAvailable } from "@/config/google-auth";
import { Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import Constants, { ExecutionEnvironment } from "expo-constants";
import React, { useState } from "react";
import { Text } from "react-native";

export function GoogleSignInButton() {
  const Colors = useColors();
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const googleLoading = useAuthStore((s) => s.googleLoading);
  const loading = useAuthStore((s) => s.loading);

  const [error, setError] = useState<string>();

  if (!googleSignInAvailable) return <Text style={{ ...Typography.bodyMedium, color: Colors.text.secondary, marginTop: Spacing.sm }}>
    {Constants.executionEnvironment === ExecutionEnvironment.StoreClient
      ? "Google sign-in requires an installed Budgett build. In Expo Go, sign in with email and password."
      : "Google sign-in is unavailable in this build. Use email and password here."}
  </Text>;
  return (
    <>
      <Text style={{ ...Typography.labelMedium, color: Colors.text.secondary, marginTop: Spacing.sm }}>Or use Google</Text>
      <GradientButton
        title="Continue with Google"
        variant="secondary"
        size="lg"
        loading={googleLoading}
        disabled={loading}
        style={{ marginTop: Spacing.sm }}
        onPress={() => {
          setError(undefined);
          void signInWithGoogle().catch((error: Error) => setError(error.message));
        }}
      />
      {error && (
        <Text style={{ ...Typography.bodyMedium, color: Colors.error, marginTop: Spacing.sm }} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </>
  );
}
