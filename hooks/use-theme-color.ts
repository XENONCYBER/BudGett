/**
 * Theme color hook for Budgett Material Expressive theme
 */

import { Colors } from '@/constants/theme';

type ColorKey = 'text' | 'background' | 'tint' | 'icon';

const colorMapping: Record<ColorKey, string> = {
  text: Colors.text.primary,
  background: Colors.surface.background,
  tint: Colors.primary.main,
  icon: Colors.text.secondary,
};

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: ColorKey
) {
  // Always use dark theme values
  const colorFromProps = props.dark;

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return colorMapping[colorName];
  }
}
