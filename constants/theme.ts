// Material color roles shared by the Android light and dark appearances.
const lightRoles = {
  canvas: "#F7F5EE",
  surface: "#FFFDF8",
  tonal: "#E8EDE4",
  raised: "#DCE6DC",
  text: "#17231F",
  supporting: "#485B51",
  edge: "#78877C",
  divider: "#CDD7CE",
  hero: "#163F35",
  onHero: "#FFF6DF",
  primary: "#163F35",
  onPrimary: "#FFF6DF",
  primaryContainer: "#D6E9DB",
  onPrimaryContainer: "#163F35",
  accent: "#824600",
  accentContainer: "#F7E3CC",
  onAccentContainer: "#553418",
  income: "#236B43",
  incomeContainer: "#DAEFDD",
  expense: "#99392E",
  expenseContainer: "#FAE0D9",
  warning: "#784200",
  warningContainer: "#F8E8C1",
  accountTint: { mint: "#DCEBE3", apricot: "#F7E8D7", lilac: "#EEE6F3", stone: "#ECE9DE" },
  category: {
    food: "#964622", transport: "#286378", shopping: "#8B3F69", education: "#644A86", entertainment: "#754680",
    utilities: "#23675F", rent: "#775716", travel: "#375A89", health: "#963E45",
    groceries: "#39652A", subscriptions: "#754680", other: "#53645A",
  },
};

const darkRoles: typeof lightRoles = {
  canvas: "#141218",
  surface: "#1D1B22",
  tonal: "#282530",
  raised: "#332F3C",
  text: "#F1EDF5",
  supporting: "#CAC4D0",
  edge: "#938F99",
  divider: "#484451",
  hero: "#D0BCFF",
  onHero: "#281552",
  primary: "#D0BCFF",
  onPrimary: "#381E72",
  primaryContainer: "#4F378B",
  onPrimaryContainer: "#EADDFF",
  accent: "#FFB68F",
  accentContainer: "#63371F",
  onAccentContainer: "#FFE1CA",
  income: "#BAE59C",
  incomeContainer: "#2E4522",
  expense: "#FFB4AB",
  expenseContainer: "#573632",
  warning: "#FFD28F",
  warningContainer: "#503B20",
  accountTint: { mint: "#283E33", apricot: "#46372F", lilac: "#393442", stone: "#383541" },
  category: {
    food: "#FFB68F", transport: "#8FCDE6", shopping: "#F5B7CE", education: "#D0BCFF", entertainment: "#DFB8E8",
    utilities: "#8CD5C3", rent: "#E7C449", travel: "#A9C7FF", health: "#FFB4AB",
    groceries: "#A6D48E", subscriptions: "#DFB8E8", other: "#BDCEC2",
  },
};

function createPalette(roles: typeof lightRoles) {
  return {
    surface: {
      background: roles.canvas,
      container: roles.surface,
      containerHigh: roles.tonal,
      containerHighest: roles.raised,
    },
    primary: {
      main: roles.primary,
      onMain: roles.onPrimary,
      container: roles.primaryContainer,
      onContainer: roles.onPrimaryContainer,
    },
    secondary: {
      main: roles.income,
      onMain: roles.canvas,
      container: roles.incomeContainer,
      onContainer: roles.income,
    },
    tertiary: {
      main: roles.accent,
      container: roles.accentContainer,
      onContainer: roles.onAccentContainer,
    },
    hero: { background: roles.hero, text: roles.onHero },
    add: { background: roles.primary, text: roles.onPrimary },
    text: { primary: roles.text, secondary: roles.supporting, muted: roles.supporting },
    outline: roles.divider,
    outlineInteractive: roles.edge,
    outlineVariant: roles.divider,
    income: roles.income,
    success: roles.income,
    onSuccess: roles.canvas,
    successContainer: roles.incomeContainer,
    expense: roles.expense,
    error: roles.expense,
    onError: roles.canvas,
    errorContainer: roles.expenseContainer,
    warning: roles.warning,
    warningContainer: roles.warningContainer,
    accountTints: roles.accountTint,
    categoryColors: roles.category,
  };
}

export const BudgettPalettes = {
  light: createPalette(lightRoles),
  dark: createPalette(darkRoles),
  amoled: createPalette({
    ...darkRoles, canvas: "#000000", surface: "#151419", tonal: "#1E1C24", raised: "#292631",
  }),
};

export type BudgettColors = ReturnType<typeof createPalette>;

export const themeColors = {
  lavender: { label: "Lavender", light: ["#62489E", "#FFFFFF", "#EBDCFF", "#2B145D"], dark: ["#D0BCFF", "#381E72", "#4F378B", "#EADDFF"] },
  blue: { label: "Ocean blue", light: ["#275D8E", "#FFFFFF", "#D1E5FF", "#0B3458"], dark: ["#9DCBFA", "#0B3458", "#174872", "#D1E5FF"] },
  green: { label: "Forest green", light: ["#266448", "#FFFFFF", "#CDEDD9", "#103C29"], dark: ["#9DD7B6", "#103C29", "#1B5038", "#CDEDD9"] },
  amber: { label: "Golden amber", light: ["#795500", "#FFFFFF", "#FFE5A1", "#422D00"], dark: ["#FFCF66", "#422D00", "#5E4200", "#FFE5A1"] },
  red: { label: "Red", light: ["#A52C28", "#FFFFFF", "#FFDBD6", "#671410"], dark: ["#FFB4A9", "#671410", "#85201D", "#FFDBD6"] },
  rose: { label: "Rose", light: ["#8D3E60", "#FFFFFF", "#FFD9E7", "#54182F"], dark: ["#F7B2CE", "#54182F", "#702C47", "#FFD9E7"] },
  teal: { label: "Deep teal", light: ["#14666A", "#FFFFFF", "#BFEFF2", "#003639"], dark: ["#8ED5D9", "#003639", "#084F53", "#BFEFF2"] },
  indigo: { label: "Midnight indigo", light: ["#3F519E", "#FFFFFF", "#DCE2FF", "#162564"], dark: ["#B6C4FF", "#162564", "#283A82", "#DCE2FF"] },
  terracotta: { label: "Terracotta", light: ["#9A4628", "#FFFFFF", "#FFDBCE", "#5B1E09"], dark: ["#FFB59B", "#5B1E09", "#7B3117", "#FFDBCE"] },
  olive: { label: "Sage olive", light: ["#4B6524", "#FFFFFF", "#D4F0A8", "#233607"], dark: ["#B4D28A", "#233607", "#364D14", "#D4F0A8"] },
  plum: { label: "Royal plum", light: ["#7E3B8A", "#FFFFFF", "#F8D8FF", "#471152"], dark: ["#EBB2F6", "#471152", "#63256F", "#F8D8FF"] },
  slate: { label: "Cool slate", light: ["#465A6E", "#FFFFFF", "#D3E4F7", "#1C2E3F"], dark: ["#B2C9E0", "#1C2E3F", "#304356", "#D3E4F7"] },
} as const;

export type ThemeColor = keyof typeof themeColors;

const companionColors: Record<ThemeColor, ThemeColor> = {
  lavender: "rose",
  blue: "teal",
  green: "amber",
  amber: "terracotta",
  red: "plum",
  rose: "lavender",
  teal: "indigo",
  indigo: "lavender",
  terracotta: "olive",
  olive: "amber",
  plum: "terracotta",
  slate: "blue",
};

export function themePair(color: ThemeColor, light: boolean) {
  const key = Object.hasOwn(themeColors, color) ? color : "lavender";
  const mode = light ? "light" : "dark";
  const role = (value: ThemeColor) => {
    const [main, onMain, container, onContainer] = themeColors[value][mode];
    return { main, onMain, container, onContainer };
  };
  return { primary: role(key), secondary: role(companionColors[key]) };
}

// Interpolate opaque six-digit hex colors for surfaces between two theme roles.
export function mixColors(from: string, to: string, weight: number) {
  const channels = [1, 3, 5].map(index => {
    const start = parseInt(from.slice(index, index + 2), 16);
    const end = parseInt(to.slice(index, index + 2), 16);
    return Math.round(start + (end - start) * weight).toString(16).padStart(2, "0");
  });
  return "#" + channels.join("");
}

export function applyThemeColor(colors: BudgettColors, color: ThemeColor, light: boolean): BudgettColors {
  const { primary, secondary } = themePair(color, light);
  const { main, onMain } = primary;
  return {
    ...colors, primary, secondary,
    add: { background: main, text: onMain }, hero: { background: main, text: onMain },
  };
}

const expressivePalettes = {
  light: {
    blue: { background: "#DCE7FF", ink: "#234B88" },
    green: { background: "#D2EDDC", ink: "#205E42" },
    red: { background: "#FFDCD7", ink: "#8E302A" },
    yellow: { background: "#FFE7A9", ink: "#684405" },
    violet: { background: "#E9DFFF", ink: "#553984" },
  },
  dark: {
    blue: { background: "#273C60", ink: "#C3D8FF" },
    green: { background: "#244736", ink: "#B6E6C9" },
    red: { background: "#573331", ink: "#FFC7BF" },
    yellow: { background: "#503A20", ink: "#FFE098" },
    violet: { background: "#423358", ink: "#E4D1FF" },
  },
};

export type ExpressiveTone = keyof typeof expressivePalettes.light;

export function expressiveColor(colors: BudgettColors, tone: ExpressiveTone) {
  return (colors.surface.background === BudgettPalettes.light.surface.background ? expressivePalettes.light : expressivePalettes.dark)[tone];
}

function tintLuminance(color: string) {
  const hex = /^#([\da-f]{6})$/i.exec(color)?.[1];
  if (!hex) return undefined;
  const [red, green, blue] = [0, 2, 4].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function foregroundOnTint(color: string, fallback: string) {
  const luminance = tintLuminance(color);
  return luminance === undefined ? fallback : luminance > 0.179 ? "#000000" : "#FFFFFF";
}

export function chartCategoryColor(colors: BudgettColors, key: string, customTint?: string) {
  const palette = colors.categoryColors;
  if (Object.hasOwn(palette, key)) return palette[key as keyof typeof palette];
  const tint = customTint ? tintLuminance(customTint) : undefined;
  const background = tintLuminance(colors.surface.container);
  if (customTint && tint !== undefined && background !== undefined &&
      (Math.max(tint, background) + 0.05) / (Math.min(tint, background) + 0.05) >= 3) return customTint;
  if (!customTint) return palette.other;
  const accents = Object.values(palette);
  const index = Array.from(key).reduce((sum, char) => sum + char.charCodeAt(0), 0) % accents.length;
  return accents[index];
}

// Typography Scale — M3 Expressive emphasized type (bigger, bolder display)
export const Typography = {
  pageTitle: { fontSize: 30, lineHeight: 38, fontWeight: '700' as const },
  financialTotal: { fontSize: 44, lineHeight: 52, fontWeight: '700' as const, fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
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
  dock: 32,
  account: 18,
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
  selectionDuration: 180,
  surfaceOpenDuration: 220,
  surfaceCloseDuration: 150,
  surfaceSettleDuration: 200,
  surfaceEasing: [0.32, 0.72, 0, 1],
  effectEasing: [0.23, 1, 0.32, 1],
  addPressDuration: 110,
  addTransitionDuration: 220,
  // Snappy spatial spring for press/selection feedback
  springFast: { damping: 18, stiffness: 320, mass: 0.7 },
  // Default expressive spring for layout/entrance
  spring: { damping: 16, stiffness: 200, mass: 0.9 },
  // Gentle spring for large surfaces
  springSlow: { damping: 18, stiffness: 120, mass: 1 },
  // Expressive bouncy spring — visible overshoot, for hero moments (FAB, morphs)
  springBouncy: { damping: 12, stiffness: 260, mass: 0.8 },
  // Press-scale targets
  pressScale: 0.97,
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
