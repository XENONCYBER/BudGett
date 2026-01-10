import { Colors, Shape, Spacing } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
    TextInput as RNTextInput,
    StyleSheet,
    Text,
    TextInputProps,
    TouchableOpacity,
    View,
} from 'react-native';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function Input({
  label,
  error,
  leftIcon,
  rightIcon,
  style,
  secureTextEntry,
  ...props
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = secureTextEntry !== undefined;

  return (
    <View style={styles.container}>
      {label && (
        <Text style={styles.label}>{label}</Text>
      )}
      <View
        style={[
          styles.inputContainer,
          error && styles.errorBorder,
          isFocused && styles.focusBorder,
        ]}
      >
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <RNTextInput
          style={[styles.input, style]}
          placeholderTextColor={Colors.text.muted}
          selectionColor={Colors.primary.main}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          secureTextEntry={isPassword && !showPassword}
          {...props}
        />
        {isPassword && (
          <TouchableOpacity 
            onPress={() => setShowPassword(!showPassword)}
            style={styles.eyeIcon}
          >
            <Ionicons 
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
      {error && <Text style={styles.error}>{error}</Text>}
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
      <Ionicons name="search-outline" size={20} color={Colors.text.muted} />
      <RNTextInput
        style={[styles.searchInput, style]}
        placeholderTextColor={Colors.text.muted}
        selectionColor={Colors.primary.main}
        value={value}
        {...props}
      />
      {value && value.length > 0 && onClear && (
        <TouchableOpacity onPress={onClear}>
          <Ionicons name="close-circle" size={20} color={Colors.text.muted} />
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
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.md,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  focusBorder: {
    borderColor: Colors.primary.main,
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
    marginLeft: Spacing.sm,
    padding: Spacing.xs,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.lg,
    color: Colors.text.primary,
    fontSize: 16,
  },
  error: {
    color: Colors.error,
    fontSize: 12,
    marginTop: Spacing.xs,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.md,
    paddingHorizontal: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    color: Colors.text.primary,
    fontSize: 16,
  },
});
