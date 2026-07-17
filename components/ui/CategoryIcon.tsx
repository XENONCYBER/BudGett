import { Colors, Shape } from '@/constants/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

interface CategoryIconProps {
  /** Icon name — MaterialCommunityIcons glyph */
  name: string;
  color: string;
  size?: number;
  /** Renders inside a solid tonal rounded-square container (M3E style) */
  contained?: boolean;
  containerSize?: number;
  style?: ViewStyle;
}

/**
 * Renders a category icon using MaterialCommunityIcons.
 * Both built-in and custom categories now use MCI glyphs.
 *
 * Contained mode is M3E: a solid accent-colored square with a dark on-color
 * glyph (no alpha-tint glass).
 */
export function CategoryIcon({
  name,
  color,
  size = 20,
  contained = false,
  containerSize = 44,
  style,
}: CategoryIconProps) {
  const isMCI = name in MaterialCommunityIcons.glyphMap;
  // In contained mode the glyph sits on the solid accent — use the dark
  // surface color for contrast (tone-80 accents are light in the dark theme)
  const glyphColor = contained ? Colors.surface.background : color;

  const icon = isMCI ? (
    <MaterialCommunityIcons name={name as any} size={size} color={glyphColor} />
  ) : (
    <MaterialCommunityIcons name="dots-hexagon" size={size} color={glyphColor} />
  );

  if (!contained) return icon;

  return (
    <View
      style={[
        styles.container,
        {
          width: containerSize,
          height: containerSize,
          backgroundColor: color,
        },
        style,
      ]}
    >
      {icon}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Shape.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
