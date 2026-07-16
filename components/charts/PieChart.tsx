import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { Colors, Spacing, Typography } from "@/constants/theme";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";

export interface PieChartData {
  label: string;
  value: number;
  color: string;
  icon?: string;
}

interface PieChartProps {
  data: PieChartData[];
  size?: number;
  innerRadius?: number; // For donut chart (0-1 ratio)
  showLabels?: boolean;
  showCenter?: boolean;
  centerLabel?: string;
  centerValue?: string;
  showIcons?: boolean; // Show floating icons around the chart
}

export function PieChart({
  data,
  size = 200,
  innerRadius = 0.5,
  showLabels = true,
  showCenter = true,
  centerLabel,
  centerValue,
  showIcons = true,
}: PieChartProps) {
  const radius = size / 2;
  const center = size / 2;
  const actualInnerRadius = radius * innerRadius;
  const ICON_SIZE = 36; // floating badge diameter
  const iconDistance = radius + 26; // distance from center for icon centers
  // Container must fully contain the icon badges: icon centers sit at
  // radius+26, so the container needs radius+26+ICON_SIZE/2 per side.
  const containerPad = 26 + ICON_SIZE / 2 + 4;

  const { segments, total } = useMemo(() => {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    let currentAngle = -90; // Start from top

    const segments = data.map((item) => {
      const percentage = total > 0 ? item.value / total : 0;
      const angle = percentage * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;
      const midAngle = (startAngle + endAngle) / 2;
      currentAngle = endAngle;

      return {
        ...item,
        percentage,
        startAngle,
        endAngle,
        midAngle,
      };
    });

    return { segments, total };
  }, [data]);

  // Convert polar coordinates to cartesian
  const polarToCartesian = (angle: number, r: number) => {
    const radians = (angle * Math.PI) / 180;
    return {
      x: center + r * Math.cos(radians),
      y: center + r * Math.sin(radians),
    };
  };

  // Create arc path
  const createArc = (
    startAngle: number,
    endAngle: number,
    outerR: number,
    innerR: number
  ) => {
    const start = polarToCartesian(startAngle, outerR);
    const end = polarToCartesian(endAngle, outerR);
    const innerStart = polarToCartesian(endAngle, innerR);
    const innerEnd = polarToCartesian(startAngle, innerR);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    return `
      M ${start.x} ${start.y}
      A ${outerR} ${outerR} 0 ${largeArc} 1 ${end.x} ${end.y}
      L ${innerStart.x} ${innerStart.y}
      A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerEnd.x} ${innerEnd.y}
      Z
    `;
  };

  // Calculate icon positions
  const iconPositions = useMemo(() => {
    return segments
      .filter((seg) => seg.percentage >= 0.04) // Only show icons for segments >= 4%
      .map((segment) => {
        const pos = polarToCartesian(segment.midAngle, iconDistance);
        return {
          ...segment,
          iconX: pos.x,
          iconY: pos.y,
        };
      });
  }, [segments, iconDistance]);

  if (data.length === 0 || total === 0) {
    return (
      <View style={[styles.container, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius - 2}
            fill="none"
            stroke={Colors.outline}
            strokeWidth={actualInnerRadius > 0 ? radius - actualInnerRadius : 2}
          />
        </Svg>
        <View
          style={[
            styles.centerContent,
            { width: actualInnerRadius * 1.6, height: actualInnerRadius * 1.6 },
          ]}
        >
          <Text style={styles.emptyText}>No data</Text>
        </View>
      </View>
    );
  }

  // Container size needs to accommodate icons
  const containerSize = size + containerPad * 2;

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.chartWithIcons,
          { width: containerSize, height: containerSize },
        ]}
      >
        {/* Main Chart */}
        <View
          style={[
            styles.chartContainer,
            {
              width: size,
              height: size,
              top: (containerSize - size) / 2,
              left: (containerSize - size) / 2,
            },
          ]}
        >
          <Svg width={size} height={size}>
            <G>
              {segments.map((segment, index) => {
                // Handle full circle case
                if (segment.percentage >= 0.999) {
                  return (
                    <G key={index}>
                      <Circle
                        cx={center}
                        cy={center}
                        r={(radius - 2 + actualInnerRadius) / 2}
                        fill="none"
                        stroke={segment.color}
                        strokeWidth={radius - 2 - actualInnerRadius}
                      />
                    </G>
                  );
                }

                // Skip if too small
                if (segment.percentage < 0.01) return null;

                return (
                  <Path
                    key={index}
                    d={createArc(
                      segment.startAngle,
                      segment.endAngle,
                      radius - 2,
                      actualInnerRadius
                    )}
                    fill={segment.color}
                    // M3E: thin surface-colored seams between slices
                    stroke={Colors.surface.background}
                    strokeWidth={2}
                  />
                );
              })}
            </G>
          </Svg>

          {/* Center content */}
          {showCenter && actualInnerRadius > 0 && (
            <View
              style={[
                styles.centerContent,
                {
                  width: actualInnerRadius * 1.6,
                  height: actualInnerRadius * 1.6,
                },
              ]}
            >
              {centerLabel && (
                <Text style={styles.centerLabel}>{centerLabel}</Text>
              )}
              {centerValue && (
                <Text
                  style={styles.centerValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {centerValue}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Floating Icons — centered on their slice's mid-angle */}
        {showIcons &&
          iconPositions.map((segment, index) => {
            const adjustedX =
              segment.iconX + (containerSize - size) / 2 - ICON_SIZE / 2;
            const adjustedY =
              segment.iconY + (containerSize - size) / 2 - ICON_SIZE / 2;

            return (
              <View
                key={`icon-${index}`}
                style={[
                  styles.floatingIcon,
                  {
                    width: ICON_SIZE,
                    height: ICON_SIZE,
                    borderRadius: ICON_SIZE / 2,
                    left: adjustedX,
                    top: adjustedY,
                    backgroundColor: segment.color,
                  },
                ]}
              >
                <CategoryIcon
                  name={segment.icon || "circle"}
                  size={18}
                  color={Colors.surface.background}
                />
              </View>
            );
          })}
      </View>

      {/* Legend */}
      {showLabels && (
        <View style={styles.legend}>
          {segments.map((segment, index) => (
            <View key={index} style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: segment.color }]}
              />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {segment.label}
              </Text>
              <Text style={styles.legendPercent}>
                {(segment.percentage * 100).toFixed(0)}%
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Compact version for dashboard
export function MiniPieChart({
  data,
  size = 80,
}: {
  data: PieChartData[];
  size?: number;
}) {
  return (
    <PieChart
      data={data}
      size={size}
      innerRadius={0.35}
      showLabels={false}
      showCenter={false}
      showIcons={false}
    />
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
  },
  chartWithIcons: {
    position: "relative",
  },
  chartContainer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  centerContent: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  centerLabel: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  centerValue: {
    ...Typography.headlineSmall,
    color: Colors.text.primary,
    fontWeight: "800",
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  floatingIcon: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    // M3E: flat tonal badge with a surface ring, no glow shadows
    borderWidth: 3,
    borderColor: Colors.surface.background,
  },
  legend: {
    marginTop: Spacing.lg,
    width: "100%",
    paddingHorizontal: Spacing.md,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.sm,
  },
  legendLabel: {
    ...Typography.bodySmall,
    color: Colors.text.primary,
    flex: 1,
  },
  legendPercent: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    fontWeight: "600",
  },
});
