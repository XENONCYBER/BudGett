import { createThemedStyles } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { emailError } from "@/store/auth-email";
import { useAuthStore } from "@/store/auth-store";
import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

export function PasswordResetModal({ initialEmail, onClose }: {
  initialEmail: string;
  onClose: () => void;
}) {
  const styles = useStyles();
  const resetPassword = useAuthStore((s) => s.resetPassword);
  const [email, setEmail] = useState(initialEmail.trim());
  const [error, setError] = useState<string>();
  const [requestError, setRequestError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [requestedEmail, setRequestedEmail] = useState<string>();
  const inFlight = useRef(false);

  const send = async () => {
    if (inFlight.current) return;
    const validationError = emailError(email);
    setError(validationError);
    setRequestError(undefined);
    if (validationError) return;

    inFlight.current = true;
    setSending(true);
    try {
      await resetPassword(email);
      setRequestedEmail(email.trim());
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.card} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.title}>{requestedEmail ? "Check your email" : "Reset your password"}</Text>
            {requestedEmail ? (
              <>
                <Text style={styles.body} accessibilityLiveRegion="polite">
                  If a reset is available for {requestedEmail}, you’ll receive a link. Check your spam folder
                  if it doesn’t arrive. Open the link to choose a password, then return here to sign in.
                </Text>
                <GradientButton title="Back to sign in" onPress={onClose} />
                <GradientButton title="Try another email" variant="secondary" onPress={() => {
                  setRequestedEmail(undefined);
                  setEmail("");
                }} />
              </>
            ) : (
              <>
                <Text style={styles.body}>Enter the email address for your Budgett account. You’ll need access to that inbox to open the reset link.</Text>
                <Input
                  label="Email"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setError(undefined);
                    setRequestError(undefined);
                  }}
                  editable={!sending}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  error={error}
                  onSubmitEditing={send}
                  returnKeyType="send"
                />
                {requestError && <Text style={styles.error} accessibilityLiveRegion="polite">{requestError}</Text>}
                <GradientButton title="Send reset link" onPress={send} loading={sending} />
                <GradientButton title="Cancel" variant="secondary" onPress={onClose} />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#000A" },
  content: { flexGrow: 1, justifyContent: "center", padding: Spacing.lg },
  card: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
    alignSelf: "center",
    width: "100%",
    maxWidth: 480,
  },
  title: { ...Typography.headlineSmall, color: Colors.text.primary },
  body: { ...Typography.bodyMedium, color: Colors.text.secondary },
  error: { ...Typography.bodyMedium, color: Colors.error },
}));
