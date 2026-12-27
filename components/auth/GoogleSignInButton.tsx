import { GradientButton } from "@/components/ui/Button";
import { googleSignInAvailable } from "@/config/google-auth";
import { Colors, Spacing, Typography } from "@/constants/theme";
import { useAuthStore } from "@/store/auth-store";
import React, { useState } from "react";
import { Text } from "react-native";

export function GoogleSignInButton() {
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const googleLoading = useAuthStore((s) => s.googleLoading);
  const loading = useAuthStore((s) => s.loading);

  const [error, setError] = useState<string>();

  if (!googleSignInAvailable) return null;
  return (
    <>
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
