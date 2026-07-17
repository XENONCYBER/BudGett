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
  ...props
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = secureTextEntry !== undefined;

  return (
    <View style={[styles.container, containerStyle]}>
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
      <MaterialCommunityIcons name="magnify" size={20} color={Colors.text.muted} />
      <RNTextInput
        style={[styles.searchInput, style]}
        placeholderTextColor={Colors.text.muted}
        selectionColor={Colors.primary.main}
        value={value}
        {...props}
      />
      {value && value.length > 0 && onClear && (
        <TouchableOpacity onPress={onClear}>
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
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    borderWidth: 2,
    borderColor: 'transparent',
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
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    color: Colors.text.primary,
    fontSize: 16,
  },
});
