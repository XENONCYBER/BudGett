import { Colors, Shape, Spacing } from '@/constants/theme';
import React from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableOpacityProps,
    View,
} from 'react-native';

interface GradientButtonProps extends Omit<TouchableOpacityProps, 'children'> {
  title: string;
  variant?: 'primary' | 'secondary' | 'error' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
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
  const variantStyles = {
    primary: { bg: Colors.primary.main, text: '#FFFFFF' },
    secondary: { bg: Colors.secondary.main, text: Colors.surface.background },
    error: { bg: Colors.error, text: '#FFFFFF' },
    success: { bg: Colors.success, text: Colors.surface.background },
  };

  const sizeStyles = {
    sm: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg },
    md: { paddingVertical: Spacing.md + 2, paddingHorizontal: Spacing.xl },
    lg: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.xxl },
  };

  const textSizes = {
    sm: 14,
    md: 16,
    lg: 18,
  };

  const { bg, text } = variantStyles[variant];

  return (
    <TouchableOpacity
      disabled={disabled || loading}
      style={[
        styles.button,
        sizeStyles[size],
        { backgroundColor: bg },
        disabled && styles.disabled,
        style,
      ]}
      activeOpacity={0.8}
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
    </TouchableOpacity>
  );
}

interface ButtonProps extends Omit<TouchableOpacityProps, 'children'> {
  title: string;
  variant?: 'filled' | 'tonal' | 'outlined' | 'ghost' | 'text';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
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
  const variantStyles = {
    filled: { 
      backgroundColor: Colors.primary.main, 
      borderWidth: 0,
      borderColor: undefined as string | undefined,
      textColor: '#FFFFFF',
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
    sm: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg },
    md: { paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl },
    lg: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.xxl },
  };

  const textSizes = {
    sm: 14,
    md: 16,
    lg: 18,
  };

  const variantConfig = variantStyles[variant];

  return (
    <TouchableOpacity
      disabled={disabled || loading}
      style={[
        styles.button,
        sizeStyles[size],
        { 
          backgroundColor: variantConfig.backgroundColor, 
          borderWidth: variantConfig.borderWidth,
          ...(variantConfig.borderColor && { borderColor: variantConfig.borderColor }),
        },
        disabled && styles.disabled,
        style,
      ]}
      activeOpacity={0.7}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variantConfig.textColor} size="small" />
      ) : (
        <Text style={[styles.text, { color: variantConfig.textColor, fontSize: textSizes[size] }]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Shape.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  text: {
    fontWeight: '600',
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
});
