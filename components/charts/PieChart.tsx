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
  innerRadius?: number; // For donut chart
  showLabels?: boolean;
  showCenter?: boolean;
  centerLabel?: string;
  centerValue?: string;
}

export function PieChart({
  data,
  size = 200,
  innerRadius = 60,
  showLabels = true,
  showCenter = true,
  centerLabel,
  centerValue,
}: PieChartProps) {
  const radius = size / 2;
  const center = size / 2;

  const { segments, total } = useMemo(() => {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    let currentAngle = -90; // Start from top

    const segments = data.map((item) => {
      const percentage = total > 0 ? item.value / total : 0;
      const angle = percentage * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;
      currentAngle = endAngle;

      return {
        ...item,
        percentage,
        startAngle,
        endAngle,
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
            strokeWidth={innerRadius > 0 ? radius - innerRadius : 2}
          />
        </Svg>
        <View
          style={[
            styles.centerContent,
            { width: innerRadius * 1.8, height: innerRadius * 1.8 },
          ]}
        >
          <Text style={styles.emptyText}>No data</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <View style={[styles.container, { width: size, height: size }]}>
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
                      r={(radius - 2 + innerRadius) / 2}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth={radius - 2 - innerRadius}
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
                    innerRadius
                  )}
                  fill={segment.color}
                />
              );
            })}
          </G>
        </Svg>

        {/* Center content */}
        {showCenter && innerRadius > 0 && (
          <View
            style={[
              styles.centerContent,
              { width: innerRadius * 1.6, height: innerRadius * 1.6 },
            ]}
          >
            {centerLabel && (
              <Text style={styles.centerLabel}>{centerLabel}</Text>
            )}
            {centerValue && (
              <Text style={styles.centerValue}>{centerValue}</Text>
            )}
          </View>
        )}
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
                {segment.icon} {segment.label}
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
      innerRadius={size * 0.35}
      showLabels={false}
      showCenter={false}
    />
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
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
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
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
