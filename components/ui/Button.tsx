import { Colors, Motion, Shape, Spacing, StateLayer } from '@/constants/theme';
import React from 'react';
import {
    ActivityIndicator,
    Pressable,
    PressableProps,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * M3 Expressive press behavior: buttons rest as full pills and morph to a
 * rounded square while pressed, with a springy scale — the signature
 * shape-morph interaction from Google's Material 3 Expressive.
 */
function useExpressivePress() {
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withSpring(
          pressed.value ? Motion.pressScale : 1,
          Motion.springFast
        ),
      },
    ],
    borderRadius: withSpring(
      pressed.value ? Shape.morph.button.pressed : Shape.morph.button.rest,
      Motion.springBouncy
    ),
  }));

  return {
    animatedStyle,
    onPressIn: () => {
      pressed.value = 1;
    },
    onPressOut: () => {
      pressed.value = 0;
    },
  };
}

interface GradientButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'secondary' | 'error' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  style?: any;
}

export function GradientButton({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  style,
  ...props
}: GradientButtonProps) {
  const { animatedStyle, onPressIn, onPressOut } = useExpressivePress();

  const variantStyles = {
    primary: { bg: Colors.primary.main, text: Colors.primary.onMain },
    secondary: { bg: Colors.secondary.main, text: Colors.secondary.onMain },
    error: { bg: Colors.error, text: Colors.primary.onMain },
    success: { bg: Colors.success, text: Colors.surface.background },
  };

  const sizeStyles = {
    sm: { paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.lg },
    md: { paddingVertical: Spacing.md + 4, paddingHorizontal: Spacing.xl },
    lg: { paddingVertical: Spacing.lg + 2, paddingHorizontal: Spacing.xxl },
  };

  const textSizes = { sm: 14, md: 16, lg: 18 };

  const { bg, text } = variantStyles[variant];

  return (
    <AnimatedPressable
      disabled={disabled || loading}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.button,
        sizeStyles[size],
        { backgroundColor: bg },
        animatedStyle,
        disabled && styles.disabled,
        style,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={text} size="small" />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.text, { color: text, fontSize: textSizes[size] }]}>
            {title}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'filled' | 'tonal' | 'outlined' | 'ghost' | 'text';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  style?: any;
}

export function Button({
  title,
  variant = 'filled',
  size = 'md',
  loading = false,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const { animatedStyle, onPressIn, onPressOut } = useExpressivePress();

  const variantStyles = {
    filled: {
      backgroundColor: Colors.primary.main,
      borderWidth: 0,
      borderColor: undefined as string | undefined,
      textColor: Colors.primary.onMain,
    },
    tonal: {
      backgroundColor: Colors.primary.container,
      borderWidth: 0,
      borderColor: undefined as string | undefined,
      textColor: Colors.primary.onContainer,
    },
    outlined: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: Colors.outline as string | undefined,
      textColor: Colors.primary.main,
    },
    ghost: {
      backgroundColor: Colors.surface.containerHigh,
      borderWidth: 0,
      borderColor: undefined as string | undefined,
      textColor: Colors.text.primary,
    },
    text: {
      backgroundColor: 'transparent',
      borderWidth: 0,
      borderColor: undefined as string | undefined,
      textColor: Colors.primary.main,
    },
  };

  const sizeStyles = {
    sm: { paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.lg },
    md: { paddingVertical: Spacing.md + 2, paddingHorizontal: Spacing.xl },
    lg: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.xxl },
  };

  const textSizes = { sm: 14, md: 16, lg: 18 };

  const variantConfig = variantStyles[variant];

  return (
    <AnimatedPressable
      disabled={disabled || loading}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.button,
        sizeStyles[size],
        {
          backgroundColor: variantConfig.backgroundColor,
          borderWidth: variantConfig.borderWidth,
          ...(variantConfig.borderColor && { borderColor: variantConfig.borderColor }),
        },
        animatedStyle,
        disabled && styles.disabled,
        style,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variantConfig.textColor} size="small" />
      ) : (
        <Text style={[styles.text, { color: variantConfig.textColor, fontSize: textSizes[size] }]}>
          {title}
        </Text>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Shape.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  text: {
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  disabled: {
    opacity: StateLayer.disabled,
  },
});
