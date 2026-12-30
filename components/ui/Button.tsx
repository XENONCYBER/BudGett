import { useColors } from "@/components/ui/BudgettTheme";
import { Shape, Spacing, StateLayer } from '@/constants/theme';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    PressableProps,
    StyleSheet,
    StyleProp,
    ViewStyle,
    Text,
    View,
} from 'react-native';
interface GradientButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'secondary' | 'capture' | 'error' | 'errorTonal' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function GradientButton({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  style,
  accessibilityState,
  onFocus,
  onBlur,
  ...props
}: GradientButtonProps) {
  const Colors = useColors();
  const [focused, setFocused] = useState(false);
  const variantStyles = {
    primary: { bg: Colors.primary.main, text: Colors.primary.onMain },
    secondary: { bg: Colors.surface.containerHigh, text: Colors.text.primary },
    capture: { bg: Colors.add.background, text: Colors.add.text },
    error: { bg: Colors.error, text: Colors.onError },
    errorTonal: { bg: Colors.errorContainer, text: Colors.error },
    success: { bg: Colors.success, text: Colors.onSuccess },
  };

  const sizeStyles = {
    sm: { paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.lg },
    md: { paddingVertical: Spacing.md + 4, paddingHorizontal: Spacing.xl },
    lg: { paddingVertical: Spacing.lg + 2, paddingHorizontal: Spacing.xxl },
  };

  const textSizes = { sm: 14, md: 16, lg: 18 };

  const { bg, text } = variantStyles[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      style={({ pressed }) => [
        styles.button,
        sizeStyles[size],
        { backgroundColor: bg },
        focused && { borderColor: text },
        pressed && styles.pressed,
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
    </Pressable>
  );
}

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'filled' | 'tonal' | 'outlined' | 'ghost' | 'text';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: (color: string) => React.ReactNode;
  trailingIcon?: (color: string) => React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  title,
  variant = 'filled',
  size = 'md',
  loading = false,
  icon,
  trailingIcon,
  disabled,
  style,
  accessibilityState,
  onFocus,
  onBlur,
  ...props
}: ButtonProps) {
  const Colors = useColors();
  const [focused, setFocused] = useState(false);
  const variantStyles = {
    filled: {
      backgroundColor: Colors.primary.main,
      borderColor: undefined as string | undefined,
      textColor: Colors.primary.onMain,
    },
    tonal: {
      backgroundColor: Colors.primary.container,
      borderColor: undefined as string | undefined,
      textColor: Colors.primary.onContainer,
    },
    outlined: {
      backgroundColor: 'transparent',
      borderColor: Colors.outlineInteractive as string | undefined,
      textColor: Colors.primary.main,
    },
    ghost: {
      backgroundColor: Colors.surface.containerHigh,
      borderColor: undefined as string | undefined,
      textColor: Colors.text.primary,
    },
    text: {
      backgroundColor: 'transparent',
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      style={({ pressed }) => [
        styles.button,
        sizeStyles[size],
        {
          backgroundColor: variantConfig.backgroundColor,
          borderColor: focused ? variantConfig.textColor : variantConfig.borderColor ?? 'transparent',
        },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variantConfig.textColor} size="small" />
      ) : (
        <View style={styles.content}>
          {icon?.(variantConfig.textColor)}
          <Text style={[styles.text, { color: variantConfig.textColor, fontSize: textSizes[size] }]}>{title}</Text>
          {trailingIcon?.(variantConfig.textColor)}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Shape.full,
    borderWidth: 2,
    borderColor: 'transparent',
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  content: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  text: {
    flexShrink: 1,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  pressed: { opacity: 0.76 },
  disabled: {
    opacity: StateLayer.disabled,
  },
});
