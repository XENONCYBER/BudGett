import { Colors } from '@/constants/theme';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface AvatarProps {
  name: string;
  imageUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  badgeColor?: string;
}

const sizeMap = {
  xs: { container: 24, text: 10 },
  sm: { container: 32, text: 12 },
  md: { container: 40, text: 14 },
  lg: { container: 56, text: 20 },
  xl: { container: 80, text: 28 },
};

// Material Expressive color palette
const colorPalette = [
  Colors.primary.main,
  Colors.secondary.main,
  Colors.tertiary.main,
  '#F97316', // Orange
  '#10B981', // Green
  '#3B82F6', // Blue
];

function getColorFromName(name: string): string {
  const charCode = name.charCodeAt(0) || 0;
  return colorPalette[charCode % colorPalette.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function Avatar({ 
  name, 
  imageUrl, 
  size = 'md',
  showBadge = false,
  badgeColor = Colors.success,
}: AvatarProps) {
  const dimensions = sizeMap[size];
  const backgroundColor = getColorFromName(name);
  const initials = getInitials(name);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.avatar,
          {
            width: dimensions.container,
            height: dimensions.container,
            borderRadius: dimensions.container / 2,
            backgroundColor,
          },
        ]}
      >
        <Text
          style={[
            styles.initials,
            { fontSize: dimensions.text },
          ]}
        >
          {initials}
        </Text>
      </View>
      {showBadge && (
        <View
          style={[
            styles.badge,
            {
              width: dimensions.container * 0.3,
              height: dimensions.container * 0.3,
              borderRadius: dimensions.container * 0.15,
              backgroundColor: badgeColor,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    borderWidth: 2,
    borderColor: Colors.surface.background,
  },
});
