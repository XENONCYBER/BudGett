import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { foregroundOnTint } from "@/constants/theme";
import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";

interface AvatarProps {
  name: string;
  imageUrl?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  showBadge?: boolean;
  badgeColor?: string;
  color?: string; // Custom avatar color (from user profile)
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
  "#D0BCFF",
  "#CBDD87",
  "#FFB68F",
  "#F97316", // Orange
  "#10B981", // Green
  "#3B82F6", // Blue
];

function getColorFromName(name: string): string {
  const charCode = name.charCodeAt(0) || 0;
  return colorPalette[charCode % colorPalette.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function Avatar({
  name,
  imageUrl,
  size = "md",
  showBadge = false,
  badgeColor: suppliedBadgeColor,
  color,
}: AvatarProps) {
  const Colors = useColors();
  const badgeColor = suppliedBadgeColor ?? Colors.success;
  const styles = useStyles();
  const dimensions = sizeMap[size];
  // Use provided color, or fall back to name-based color
  const backgroundColor = color || getColorFromName(name);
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
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={{
              width: dimensions.container,
              height: dimensions.container,
              borderRadius: dimensions.container / 2,
            }}
          />
        ) : (
          <Text style={[styles.initials, { fontSize: dimensions.text,
            color: foregroundOnTint(backgroundColor, Colors.primary.onContainer) }]}>
            {initials}
          </Text>
        )}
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

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  container: {
    position: "relative",
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontWeight: "600",
  },
  badge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    borderWidth: 2,
    borderColor: Colors.surface.background,
  },
}));
