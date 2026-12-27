/**
 * Budgett — Material 3 Expressive Dark Theme (violet seed #6750A4)
 *
 * Proper M3 dark tonal roles: light pastel accents (tone ~80) with dark
 * on-colors (tone ~20), warm violet-tinted neutral surfaces, expressive
 * shape scale, emphasized type and springy motion tokens.
 */

// Color Palette — M3 Expressive dark scheme
export const Colors = {
  // Tonal surfaces (violet-tinted neutrals, M3 surface container system)
  surface: {
    background: '#141218',
    container: '#1D1B22',
    containerHigh: '#282530',
    containerHighest: '#332F3C',
    inverse: '#E6E0E9',
  },

  // Primary — soft lavender (M3 violet tone 80)
  primary: {
    main: '#D0BCFF',
    light: '#EADDFF',
    dark: '#B69DF8',
    onMain: '#381E72',
    container: '#4F378B',
    onContainer: '#EADDFF',
    fixed: '#EADDFF',
    fixedDim: '#D0BCFF',
  },

  // Secondary — fresh lime green (expressive accent)
  secondary: {
    main: '#CBDD87',
    light: '#E2F3A2',
    onMain: '#2C3400',
    container: '#414B14',
    onContainer: '#E2F3A2',
  },

  // Tertiary — warm peach
  tertiary: {
    main: '#FFB68F',
    onMain: '#522300',
    container: '#6F3812',
    onContainer: '#FFDBC8',
  },

  // Status colors
  income: '#A6D48E',
  expense: '#FFB4AB',
  success: '#A6D48E',
  successContainer: '#2E4B22',
  error: '#FFB4AB',
  errorContainer: '#8C1D18',
  warning: '#E7C449',
  warningContainer: '#574400',
  danger: '#FFB4AB',

  // Text colors
  text: {
    primary: '#E6E0E9',
    secondary: '#CAC4D0',
    muted: '#A09BA7',
    inverse: '#322F35',
  },

  // Border/outline
  outline: '#49454F',
  outlineInteractive: '#827B8A',
  outlineVariant: '#332F3C',

  // Gradient presets
  gradients: {
    primary: ['#D0BCFF', '#B69DF8'] as const,
    accent: ['#D0BCFF', '#FFB68F'] as const,
    income: ['#A6D48E', '#7AB56A'] as const,
    expense: ['#FFB4AB', '#E58E85'] as const,
    card: ['#1D1B22', '#282530'] as const,
    danger: ['#FFB4AB', '#E58E85'] as const,
    success: ['#A6D48E', '#7AB56A'] as const,
    wallet: ['#4F378B', '#6F3812'] as const,
  },

  // Account type colors
  accountColors: {
    upi: '#D0BCFF',
    cash: '#A6D48E',
    bank: '#8FCDE6',
    custom: '#FFB68F',
  },

  // Category colors — pastel tone-80 set, cohesive on dark surfaces
  categoryColors: {
    food: '#FFB68F',
    transport: '#8FCDE6',
    shopping: '#F5B7CE',
    entertainment: '#D0BCFF',
    utilities: '#8CD5C3',
    rent: '#E7C449',
    travel: '#A9C7FF',
    health: '#FFB4AB',
    groceries: '#A6D48E',
    subscriptions: '#DFB8E8',
    other: '#938F99',
  },

  // Backward compatibility
  accent: {
    purple: '#D0BCFF',
    cyan: '#8FCDE6',
    blue: '#A9C7FF',
    pink: '#F5B7CE',
  },

  background: {
    primary: '#141218',
    secondary: '#1D1B22',
    tertiary: '#282530',
    card: '#1D1B22',
    elevated: '#282530',
  },

  border: {
    default: '#49454F',
    focus: '#D0BCFF',
  },
} as const;

// Typography Scale — M3 Expressive emphasized type (bigger, bolder display)
export const Typography = {
  pageTitle: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },
  financialTotal: { fontSize: 38, lineHeight: 46, fontWeight: '700' as const, fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
  financialValue: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const, fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
  displayLarge: { fontSize: 52, lineHeight: 60, fontWeight: '800' as const, letterSpacing: -1 },
  displayMedium: { fontSize: 40, lineHeight: 48, fontWeight: '700' as const, letterSpacing: -0.5 },
  displaySmall: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const, letterSpacing: -0.25 },

  headlineLarge: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },
  headlineMedium: { fontSize: 22, lineHeight: 30, fontWeight: '700' as const },
  headlineSmall: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },

  titleLarge: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  titleMedium: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  titleSmall: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },

  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  bodySmall: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },

  labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  labelMedium: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  labelSmall: { fontSize: 11, lineHeight: 14, fontWeight: '500' as const },

  amountLarge: { fontSize: 44, lineHeight: 52, fontWeight: '800' as const, letterSpacing: -1 },
  amountMedium: { fontSize: 30, lineHeight: 38, fontWeight: '700' as const, letterSpacing: -0.5 },
} as const;

// Shape System — M3 Expressive: big, friendly corner radii
export const Shape = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 28,
  xxl: 32,
  full: 9999,
  // M3E shape-morph pairs: rest → pressed corner radius for interactive surfaces
  morph: {
    button: { rest: 9999, pressed: 16 },
    card: { rest: 24, pressed: 28 },
    fab: { rest: 20, pressed: 28 },
  },
} as const;

// M3E connected-group helpers — segments sit 3px apart; outer ends get big
// friendly corners, inner seams stay tight (same pattern as the home
// Quick/Settle/Stats button group).
export const Group = {
  gap: 3,
  outer: Shape.lg, // 24
  inner: Shape.xs, // 8
} as const;

export type GroupPosition = 'single' | 'first' | 'middle' | 'last';

/** Corner radii for an item in a vertical M3E connected group. */
export function groupedCorners(
  position: GroupPosition,
  outer: number = Group.outer,
  inner: number = Group.inner
) {
  switch (position) {
    case 'single':
      return { borderRadius: outer };
    case 'first':
      return {
        borderTopLeftRadius: outer,
        borderTopRightRadius: outer,
        borderBottomLeftRadius: inner,
        borderBottomRightRadius: inner,
      };
    case 'last':
      return {
        borderTopLeftRadius: inner,
        borderTopRightRadius: inner,
        borderBottomLeftRadius: outer,
        borderBottomRightRadius: outer,
      };
    default:
      return { borderRadius: inner };
  }
}

/** Corner radii for an item in a horizontal M3E connected group. */
export function groupedCornersH(
  position: GroupPosition,
  outer: number = Group.outer,
  inner: number = Group.inner
) {
  switch (position) {
    case 'single':
      return { borderRadius: outer };
    case 'first':
      return {
        borderTopLeftRadius: outer,
        borderBottomLeftRadius: outer,
        borderTopRightRadius: inner,
        borderBottomRightRadius: inner,
      };
    case 'last':
      return {
        borderTopLeftRadius: inner,
        borderBottomLeftRadius: inner,
        borderTopRightRadius: outer,
        borderBottomRightRadius: outer,
      };
    default:
      return { borderRadius: inner };
  }
}

/** Position of index i within a group of n items. */
export function groupPositionFor(index: number, count: number): GroupPosition {
  if (count <= 1) return 'single';
  if (index === 0) return 'first';
  if (index === count - 1) return 'last';
  return 'middle';
}

// State layer opacities (M3 interaction states)
export const StateLayer = {
  hover: 0.08,
  press: 0.12,
  drag: 0.16,
  disabled: 0.38,
  disabledContainer: 0.12,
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

// Motion tokens — M3 Expressive springy motion (use with reanimated withSpring)
export const Motion = {
  // Snappy spatial spring for press/selection feedback
  springFast: { damping: 18, stiffness: 320, mass: 0.7 },
  // Default expressive spring for layout/entrance
  spring: { damping: 16, stiffness: 200, mass: 0.9 },
  // Gentle spring for large surfaces
  springSlow: { damping: 18, stiffness: 120, mass: 1 },
  // Expressive bouncy spring — visible overshoot, for hero moments (FAB, morphs)
  springBouncy: { damping: 12, stiffness: 260, mass: 0.8 },
  // Press-scale targets
  pressScale: 0.96,
  pressScaleSmall: 0.92,
} as const;

// Transaction Categories — MaterialCommunityIcons (characterful, filled style)
export const Categories = {
  food: { icon: '🍕', ionIcon: 'silverware-fork-knife', color: '#FFB68F', label: 'Food & Drinks' },
  transport: { icon: '🚕', ionIcon: 'train-car', color: '#8FCDE6', label: 'Transport' },
  shopping: { icon: '🛍️', ionIcon: 'shopping', color: '#F5B7CE', label: 'Shopping' },
  education: { icon: '🎓', ionIcon: 'school', color: '#D0BCFF', label: 'Education' },
  groceries: { icon: '🥬', ionIcon: 'basket', color: '#A6D48E', label: 'Groceries' },
  entertainment: { icon: '🎬', ionIcon: 'movie-open', color: '#DFB8E8', label: 'Entertainment' },
  utilities: { icon: '💡', ionIcon: 'lightning-bolt', color: '#8CD5C3', label: 'Utilities' },
  health: { icon: '💊', ionIcon: 'heart-pulse', color: '#FFB4AB', label: 'Health' },
  subscriptions: { icon: '📱', ionIcon: 'refresh-circle', color: '#DFB8E8', label: 'Subscriptions' },
  travel: { icon: '✈️', ionIcon: 'airplane', color: '#A9C7FF', label: 'Travel' },
  rent: { icon: '🏠', ionIcon: 'home-city', color: '#E7C449', label: 'Rent' },
  other: { icon: '💳', ionIcon: 'dots-hexagon', color: '#938F99', label: 'Other' },
} as const;

export type CategoryKey = keyof typeof Categories;
