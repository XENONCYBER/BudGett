import { Colors, Shape, Spacing } from '@/constants/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  visible: boolean;
  onDismiss?: () => void;
}

export function Toast({ message, type = 'info', visible, onDismiss }: ToastProps) {
  const translateY = React.useRef(new Animated.Value(-100)).current;
  
  React.useEffect(() => {
    if (visible) {
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        friction: 8,
      }).start();
      
      const timer = setTimeout(() => {
        onDismiss?.();
      }, 3000);
      
      return () => clearTimeout(timer);
    } else {
      Animated.timing(translateY, {
        toValue: -100,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);
  
  const config = {
    success: { icon: 'check-circle' as const, bg: Colors.successContainer },
    error: { icon: 'close-circle' as const, bg: Colors.errorContainer },
    warning: { icon: 'alert' as const, bg: Colors.warningContainer },
    info: { icon: 'information' as const, bg: Colors.primary.container },
  };
  
  const { icon, bg } = config[type];
  
  if (!visible) return null;
  
  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }] }]}>
      <TouchableOpacity onPress={onDismiss} activeOpacity={0.9}>
        <View style={[styles.toast, { backgroundColor: bg }]}>
          <MaterialCommunityIcons name={icon} size={24} color={Colors.text.primary} />
          <Text style={styles.message}>{message}</Text>
          <MaterialCommunityIcons name="close" size={20} color={Colors.text.secondary} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// Amount display with color based on positive/negative
interface AmountDisplayProps {
  amount: number;
  showSign?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function AmountDisplay({ amount, showSign = true, size = 'md' }: AmountDisplayProps) {
  const isPositive = amount >= 0;
  const color = isPositive ? Colors.success : Colors.error;
  const sign = showSign ? (isPositive ? '+' : '-') : '';
  
  const sizes = {
    sm: 14,
    md: 18,
    lg: 24,
  };
  
  return (
    <Text style={{ fontSize: sizes[size], fontWeight: '700', color }}>
      {sign}${Math.abs(amount).toFixed(2)}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 60,
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    borderRadius: Shape.full,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  message: {
    flex: 1,
    color: Colors.text.primary,
    fontWeight: '500',
    marginLeft: Spacing.md,
  },
});
