/**
 * Budgett Dark Theme - Pink/Magenta Accent
 * Inspired by modern finance app designs
 */

// Color Palette - Premium Dark Theme with Pink Accent
export const Colors = {
  // Primary surfaces (dark theme)
  surface: {
    background: '#0A0A0B',
    container: '#141416',
    containerHigh: '#1C1C1F',
    containerHighest: '#252528',
    inverse: '#E6E1E5',
  },

  // Primary accent - Vibrant Pink/Magenta
  primary: {
    main: '#FF0054',
    light: '#FF4081',
    dark: '#D50048',
    container: '#3D0016',
    onContainer: '#FFD9E2',
  },

  // Secondary - Cyan/Teal
  secondary: {
    main: '#00D9FF',
    light: '#67E8F9',
    container: '#003D47',
    onContainer: '#A5F3FC',
  },

  // Tertiary - Orange
  tertiary: {
    main: '#FF9500',
    container: '#3D2400',
    onContainer: '#FFE0B2',
  },

  // Status colors
  income: '#4ADE80',
  expense: '#FF0054',
  success: '#4ADE80',
  successContainer: '#1A3D2E',
  error: '#FF0054',
  errorContainer: '#3D0016',
  warning: '#FBBF24',
  warningContainer: '#3D3A1A',
  danger: '#FF0054',

  // Text colors
  text: {
    primary: '#FFFFFF',
    secondary: '#A1A1AA',
    muted: '#71717A',
    inverse: '#0A0A0B',
  },

  // Border/outline
  outline: '#27272A',
  outlineVariant: '#1F1F22',

  // Gradient presets
  gradients: {
    primary: ['#FF0054', '#FF4081'] as const,
    accent: ['#FF0054', '#FF9500'] as const,
    income: ['#4ADE80', '#22C55E'] as const,
    expense: ['#FF0054', '#D50048'] as const,
    card: ['#1C1C1F', '#252528'] as const,
    danger: ['#FF0054', '#D50048'] as const,
    success: ['#4ADE80', '#22C55E'] as const,
    wallet: ['#FF0054', '#FF9500', '#FBBF24'] as const,
  },

  // Account type colors
  accountColors: {
    upi: '#FF0054',
    cash: '#4ADE80',
    bank: '#00D9FF',
    custom: '#FF9500',
  },

  // Category colors - vibrant
  categoryColors: {
    food: '#FF9500',
    transport: '#00D9FF',
    shopping: '#FF0054',
    entertainment: '#A855F7',
    utilities: '#14B8A6',
    rent: '#FBBF24',
    travel: '#3B82F6',
    health: '#EF4444',
    groceries: '#4ADE80',
    subscriptions: '#EC4899',
    other: '#6B7280',
  },

  // Backward compatibility
  accent: {
    purple: '#FF0054',
    cyan: '#00D9FF',
    blue: '#3B82F6',
    pink: '#FF0054',
  },

  background: {
    primary: '#0A0A0B',
    secondary: '#141416',
    tertiary: '#1C1C1F',
    card: '#141416',
    elevated: '#1C1C1F',
  },

  border: {
    default: '#27272A',
    focus: '#FF0054',
  },
} as const;

// Typography Scale
export const Typography = {
  displayLarge: { fontSize: 48, lineHeight: 56, fontWeight: '700' as const },
  displayMedium: { fontSize: 36, lineHeight: 44, fontWeight: '600' as const },
  displaySmall: { fontSize: 28, lineHeight: 36, fontWeight: '600' as const },

  headlineLarge: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  headlineMedium: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  headlineSmall: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },

  titleLarge: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  titleMedium: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  titleSmall: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },

  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  bodySmall: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },

  labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  labelMedium: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  labelSmall: { fontSize: 11, lineHeight: 14, fontWeight: '500' as const },

  amountLarge: { fontSize: 40, lineHeight: 48, fontWeight: '700' as const },
  amountMedium: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },
} as const;

// Shape System
export const Shape = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  full: 9999,
} as const;

// Spacing
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

// Transaction Categories with Ionicons names
export const Categories = {
  food: { icon: '🍕', ionIcon: 'restaurant', color: '#FF9500', label: 'Food & Drinks' },
  transport: { icon: '🚕', ionIcon: 'car', color: '#00D9FF', label: 'Transport' },
  shopping: { icon: '🛍️', ionIcon: 'bag', color: '#FF0054', label: 'Shopping' },
  education: { icon: '🎓', ionIcon: 'school', color: '#A855F7', label: 'Education' },
  groceries: { icon: '🥬', ionIcon: 'cart', color: '#4ADE80', label: 'Groceries' },
  entertainment: { icon: '🎬', ionIcon: 'film', color: '#EC4899', label: 'Entertainment' },
  utilities: { icon: '💡', ionIcon: 'bulb', color: '#14B8A6', label: 'Utilities' },
  health: { icon: '💊', ionIcon: 'medkit', color: '#EF4444', label: 'Health' },
  subscriptions: { icon: '📱', ionIcon: 'phone-portrait', color: '#8B5CF6', label: 'Subscriptions' },
  travel: { icon: '✈️', ionIcon: 'airplane', color: '#3B82F6', label: 'Travel' },
  rent: { icon: '🏠', ionIcon: 'home', color: '#FBBF24', label: 'Rent' },
  other: { icon: '💳', ionIcon: 'card', color: '#6B7280', label: 'Other' },
} as const;

export type CategoryKey = keyof typeof Categories;
