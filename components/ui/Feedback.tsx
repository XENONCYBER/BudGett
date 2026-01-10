import { GradientButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/GlassCard';
import { Colors, Shape, Spacing } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

interface EmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ 
  icon, 
  title, 
  message, 
  actionLabel, 
  onAction 
}: EmptyStateProps) {
  return (
    <Card variant="outlined" style={styles.emptyCard}>
      <View style={styles.iconContainer}>
        <Ionicons name={icon} size={40} color={Colors.text.muted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction && (
        <GradientButton
          title={actionLabel}
          size="md"
          onPress={onAction}
          style={{ marginTop: Spacing.lg }}
        />
      )}
    </Card>
  );
}

// Success animation component  
export function SuccessCheck() {
  const scale = React.useRef(new Animated.Value(0)).current;
  
  React.useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 3,
      tension: 100,
      useNativeDriver: true,
    }).start();
  }, []);
  
  return (
    <Animated.View style={[styles.successContainer, { transform: [{ scale }] }]}>
      <View style={styles.successIcon}>
        <Ionicons name="checkmark-circle" size={64} color={Colors.success} />
      </View>
    </Animated.View>
  );
}

// Loading skeleton component
export function Skeleton({ 
  width = 100, 
  height = 20, 
  borderRadius = 8 
}: { 
  width?: number; 
  height?: number; 
  borderRadius?: number;
}) {
  const opacity = React.useRef(new Animated.Value(0.3)).current;
  
  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.7,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, []);
  
  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: Colors.surface.containerHigh,
        opacity,
      }}
    />
  );
}

// Badge component for notifications
interface BadgeProps {
  count: number;
  variant?: 'error' | 'success' | 'warning' | 'primary';
}

export function Badge({ count, variant = 'error' }: BadgeProps) {
  if (count <= 0) return null;
  
  const colors = {
    error: Colors.error,
    success: Colors.success,
    warning: Colors.warning,
    primary: Colors.primary.main,
  };
  
  return (
    <View style={[styles.badge, { backgroundColor: colors[variant] }]}>
      <Text style={styles.badgeText}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: Shape.xxl,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.text.primary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  message: {
    fontSize: 14,
    color: Colors.text.muted,
    textAlign: 'center',
  },
  successContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.successContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
