import { createThemedStyles } from "@/components/ui/BudgettTheme";
import { GradientButton } from "@/components/ui/Button";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { router } from "expo-router";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function WelcomeScreen() {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  return <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + Spacing.xl, paddingBottom: bottom + Spacing.lg }]}>
    <View style={styles.intro}>
      <View style={styles.mark}>
        <Image source={require("@/assets/icon.png")} style={styles.icon} resizeMode="contain" accessible={false} />
      </View>
      <Text accessibilityRole="header" style={styles.title}>Budgett</Text>
      <Text style={styles.subtitle}>Track accounts, spending, and shared expenses in one place.</Text>
    </View>
    <View style={styles.actions}>
      <GradientButton title="Sign in" onPress={() => router.push("/(auth)/login")} />
      <GradientButton title="Create account" variant="secondary" onPress={() => router.push("/(auth)/signup")} />
    </View>
  </ScrollView>;
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  content: { flexGrow: 1, justifyContent: "space-between", paddingHorizontal: Spacing.xl, gap: Spacing.xxl },
  intro: { flexGrow: 1, justifyContent: "center", gap: Spacing.md },
  mark: { alignSelf: "flex-start", backgroundColor: Colors.surface.container, borderRadius: Shape.xl, padding: Spacing.sm },
  icon: { width: 84, height: 84 },
  title: { ...Typography.displayMedium, color: Colors.text.primary },
  subtitle: { ...Typography.bodyLarge, color: Colors.text.secondary, maxWidth: 320 },
  actions: { gap: Spacing.sm },
}));
