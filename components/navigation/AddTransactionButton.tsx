import { ADD_BUTTON_SIZE } from "@/components/navigation/dock-layout";
import { Motion, Shape } from "@/constants/theme";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import { Keyboard, Platform, Pressable, StyleSheet } from "react-native";
import { useEffect, useState } from "react";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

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

const pressMotion = { duration: Motion.addPressDuration, easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };

export function AddTransactionButton() {
  const colors = useColors();
  const styles = useStyles();
  const progress = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - progress.get() * (1 - Motion.pressScale) }],
  }));
  const setPressed = (pressed: boolean) => {
    progress.set(withTiming(pressed ? 1 : 0, pressMotion));
  };

  return <Animated.View style={[styles.shadow, pressStyle]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add transaction"
      pressRetentionOffset={16}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => router.navigate("/transaction/create")}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons name="plus" size={26} color={colors.add.text} />
    </Pressable>
  </Animated.View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  pressed: { opacity: 0.82 },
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
