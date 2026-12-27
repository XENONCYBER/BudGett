import { Colors, Shape, Spacing } from '@/constants/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useState } from 'react';
import {
    TextInput as RNTextInput,
    StyleSheet,
    StyleProp,
    Text,
    TextInputProps,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  error,
  leftIcon,
  rightIcon,
  style,
  containerStyle,
  secureTextEntry,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = secureTextEntry === true;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={styles.label}>{label}</Text>
      )}
      <View
        style={[
          styles.inputContainer,
          isFocused && styles.focusBorder,
          error && styles.errorBorder,
        ]}
      >
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <RNTextInput
          style={[styles.input, style]}
          placeholderTextColor={Colors.text.muted}
          selectionColor={Colors.primary.main}
          accessibilityLabel={label}
          onFocus={(event) => { setIsFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setIsFocused(false); onBlur?.(event); }}
          secureTextEntry={isPassword && !showPassword}
          {...props}
        />
        {isPassword && (
          <TouchableOpacity 
            accessibilityRole="button"
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            onPress={() => setShowPassword(!showPassword)}
            style={styles.eyeIcon}
          >
            <MaterialCommunityIcons 
              name={showPassword ? 'eye-off-outline' : 'eye-outline'} 
              size={20} 
              color={Colors.text.muted} 
            />
          </TouchableOpacity>
        )}
        {rightIcon && !isPassword && (
          <View style={styles.rightIcon}>{rightIcon}</View>
        )}
      </View>
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

interface SearchInputProps extends TextInputProps {
  onClear?: () => void;
}

export function SearchInput({
  value,
  onClear,
  style,
  ...props
}: SearchInputProps) {
  return (
    <View style={styles.searchContainer}>
      <MaterialCommunityIcons name="magnify" size={20} color={Colors.text.muted} />
      <RNTextInput
        style={[styles.searchInput, style]}
        placeholderTextColor={Colors.text.muted}
        selectionColor={Colors.primary.main}
        value={value}
        {...props}
      />
      {value && value.length > 0 && onClear && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" style={styles.eyeIcon} onPress={onClear}>
          <MaterialCommunityIcons name="close-circle" size={20} color={Colors.text.muted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  label: {
    color: Colors.text.secondary,
    fontSize: 14,
    marginBottom: Spacing.sm,
    fontWeight: '600',
  },
  // M3 Expressive filled field: tonal surface, big corners, borderless at rest
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.sm,
    paddingHorizontal: Spacing.lg,
    borderWidth: 2,
    borderColor: Colors.outlineInteractive,
  },
  focusBorder: {
    borderColor: Colors.primary.main,
    backgroundColor: Colors.surface.containerHighest,
  },
  errorBorder: {
    borderColor: Colors.error,
  },
  leftIcon: {
    marginRight: Spacing.md,
  },
  rightIcon: {
    marginLeft: Spacing.md,
  },
  eyeIcon: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingVertical: Spacing.lg,
    color: Colors.text.primary,
    fontSize: 16,
  },
  error: {
    color: Colors.error,
    fontSize: 12,
    marginTop: Spacing.xs,
  },
  // Search: full pill, M3E style
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.full,
    paddingHorizontal: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    color: Colors.text.primary,
    fontSize: 16,
  },
});
