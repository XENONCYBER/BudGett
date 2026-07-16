import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { router } from "expo-router";
import React from "react";
import {
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={[styles.content, { paddingTop: insets.top + 40 }]}>
        {/* Logo */}
        <Animated.View
          entering={FadeIn.duration(800).delay(200)}
          style={styles.logoContainer}
        >
          <Image
            source={require("@/assets/adaptive-icon.png")}
            style={styles.heroLogo}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Text Content */}
        <Animated.View
          entering={FadeInDown.duration(600).delay(400).springify()}
          style={styles.textSection}
        >
          <Text style={styles.title}>Budgett</Text>

          <View style={styles.featureList}>
            <View style={styles.featureItem}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.featureText}>
                Split expenses with friends instantly
              </Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.featureText}>
                Track your spending effortlessly
              </Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.featureText}>Settle debts with one tap</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.featureText}>
                Sync in real-time with everyone
              </Text>
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Buttons */}
      <Animated.View
        entering={FadeInDown.duration(600).delay(600).springify()}
        style={[styles.bottomSection, { paddingBottom: insets.bottom + 48 }]}
      >
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.registerBtn}
            onPress={() => router.push("/(auth)/signup")}
            activeOpacity={0.8}
          >
            <Text style={styles.registerBtnText}>Register</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.8}
          >
            <Text style={styles.signInBtnText}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  heroLogo: {
    width: width * 0.5,
    height: width * 0.5,
  },
  textSection: {
    alignItems: "center",
  },
  title: {
    ...Typography.displayMedium,
    color: Colors.text.primary,
    marginBottom: Spacing.xl,
  },
  featureList: {
    alignSelf: "stretch",
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.xxl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  bullet: {
    ...Typography.titleLarge,
    color: Colors.primary.onContainer,
  },
  featureText: {
    ...Typography.bodyLarge,
    color: Colors.primary.onContainer,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
  },
  buttonRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  registerBtn: {
    flex: 1,
    height: 56,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  registerBtnText: {
    ...Typography.labelLarge,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  signInBtn: {
    flex: 1,
    height: 56,
    borderRadius: Shape.full,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
  },
  signInBtnText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "600",
  },
});
