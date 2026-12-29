import { ADD_BUTTON_SIZE } from "@/components/navigation/dock-layout";
import { Motion, Shape, Spacing } from "@/constants/theme";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import { Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { useEffect, useState } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function useBrowseKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => setVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  return visible;
}

export function AddTransactionButton() {
  const colors = useColors();
  const styles = useStyles();
  const progress = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({
    borderRadius: Shape.morph.fab.rest + progress.get() * (Shape.morph.fab.pressed - Shape.morph.fab.rest),
    transform: [{ scale: 1 - progress.get() * (1 - Motion.pressScaleSmall) }, { rotate: progress.get() * 45 + "deg" }],
  }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: -progress.get() * 45 + "deg" }] }));
  const setPressed = (pressed: boolean) => {
    progress.set(withSpring(pressed ? 1 : 0, pressed ? Motion.springFast : Motion.springBouncy));
  };

  return <Animated.View style={[styles.shadow, pressStyle]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add transaction"
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => router.navigate("/transaction/create")}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Animated.View style={iconStyle}><MaterialCommunityIcons name="plus" size={26} color={colors.add.text} /></Animated.View>
    </Pressable>
  </Animated.View>;
}

export function BrowseAddFooter({ visible = true }: { visible?: boolean }) {
  const { bottom, left, right } = useSafeAreaInsets();
  const keyboardVisible = useBrowseKeyboardVisible();
  const styles = useStyles();

  if (!visible || keyboardVisible) return null;

  return <View style={[styles.footer, {
    paddingLeft: left + Spacing.lg,
    paddingRight: right + Spacing.lg,
    paddingBottom: bottom + Spacing.sm,
  }]}>
    <AddTransactionButton />
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  pressed: { opacity: 0.82 },
  footer: {
    alignItems: "flex-end",
    paddingTop: Spacing.sm,
  },
  shadow: {
    borderRadius: Shape.morph.fab.rest,
    backgroundColor: colors.add.background,
    elevation: 3,
    shadowColor: "#121916",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 7,
    shadowOpacity: 0.16,
  },
  button: {
    width: ADD_BUTTON_SIZE,
    height: ADD_BUTTON_SIZE,
    borderRadius: Shape.full,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
}));
