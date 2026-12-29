import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Shape, Spacing } from '@/constants/theme';
import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  variant?: 'filled' | 'outlined' | 'elevated' | 'default' | 'bordered';
}

export function Card({ 
  children, 
  variant = 'filled',
  style,
  ...props 
}: CardProps) {
  const styles = useStyles();
  // Map old variants to new ones
  const actualVariant = variant === 'default' ? 'filled' 
    : variant === 'bordered' ? 'outlined' 
    : variant;
    
  const variantStyles = {
    filled: styles.filled,
    outlined: styles.outlined,
    elevated: styles.elevated,
  };

  return (
    <View 
      style={[styles.base, variantStyles[actualVariant as 'filled' | 'outlined' | 'elevated'], style]}
      {...props}
    >
      {children}
    </View>
  );
}

// Backward compatibility alias for GlassCard
export const GlassCard = Card;

// GradientCard is now just a Card with primary container background
interface GradientCardProps extends ViewProps {
  children: React.ReactNode;
  colors?: readonly [string, string, ...string[]];
}

export function GradientCard({ 
  children, 
  colors,
  style,
  ...props 
}: GradientCardProps) {
  const styles = useStyles();
  // Use primary container color instead of gradient
  return (
    <View style={[styles.base, styles.gradientCard, style]} {...props}>
      {children}
    </View>
  );
}

// Surface component for larger containers
interface SurfaceProps extends ViewProps {
  children: React.ReactNode;
  level?: 'background' | 'container' | 'containerHigh' | 'containerHighest';
}

export function Surface({ 
  children, 
  level = 'container',
  style,
  ...props 
}: SurfaceProps) {
  const Colors = useColors();
  const styles = useStyles();
  const levelColors = {
    background: Colors.surface.background,
    container: Colors.surface.container,
    containerHigh: Colors.surface.containerHigh,
    containerHighest: Colors.surface.containerHighest,
  };

  return (
    <View 
      style={[styles.surface, { backgroundColor: levelColors[level] }, style]}
      {...props}
    >
      {children}
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  base: {
    // M3 Expressive: large friendly corners, tonal (not glassy) surfaces
    borderRadius: Shape.xl,
    padding: Spacing.lg,
  },
  filled: {
    backgroundColor: Colors.surface.container,
  },
  outlined: {
    backgroundColor: Colors.surface.container,
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
  },
  elevated: {
    backgroundColor: Colors.surface.containerHigh,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  gradientCard: {
    backgroundColor: Colors.primary.container,
  },
  surface: {
    borderRadius: Shape.xl,
  },
}));
