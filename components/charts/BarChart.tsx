import { Colors, Spacing, Typography } from "@/constants/theme";
import React from "react";
import { Dimensions, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export interface BarChartData {
  label: string;
  value: number;
  color?: string;
  secondaryValue?: number; // For comparison bars
}

interface BarChartProps {
  data: BarChartData[];
  height?: number;
  showLabels?: boolean;
  showValues?: boolean;
  horizontal?: boolean;
  barColor?: string;
  secondaryColor?: string;
  maxValue?: number;
  formatValue?: (value: number) => string;
}

export function BarChart({
  data,
  height = 200,
  showLabels = true,
  showValues = true,
  horizontal = false,
  barColor = Colors.primary.main,
  secondaryColor = Colors.text.muted,
  maxValue,
  formatValue = (v) => v.toFixed(0),
}: BarChartProps) {
  const chartWidth = SCREEN_WIDTH - Spacing.xl * 2;
  const chartHeight = height - (showLabels ? 40 : 0);
  const barPadding = 8;
  
  if (data.length === 0) {
    return (
      <View style={[styles.container, { height }]}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No data available</Text>
        </View>
      </View>
    );
  }

  const hasSecondary = data.some(d => d.secondaryValue !== undefined);
  const allValues = data.flatMap(d => 
    d.secondaryValue !== undefined ? [d.value, d.secondaryValue] : [d.value]
  );
  const max = maxValue || Math.max(...allValues, 1);
  
  const barWidth = hasSecondary 
    ? (chartWidth - (data.length + 1) * barPadding) / data.length / 2
    : (chartWidth - (data.length + 1) * barPadding) / data.length;

  const getBarHeight = (value: number) => {
    return Math.max((value / max) * (chartHeight - 40), 2);
  };

  if (horizontal) {
    // Horizontal bar chart
    const rowHeight = hasSecondary ? 60 : 40;
    const totalHeight = data.length * rowHeight + 20;
    
    return (
      <View style={[styles.container, { height: totalHeight }]}>
        <Svg width={chartWidth} height={totalHeight}>
          <Defs>
            <LinearGradient id="barGradient" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={barColor} stopOpacity="1" />
              <Stop offset="1" stopColor={barColor} stopOpacity="0.6" />
            </LinearGradient>
            <LinearGradient id="secondaryGradient" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={secondaryColor} stopOpacity="0.6" />
              <Stop offset="1" stopColor={secondaryColor} stopOpacity="0.3" />
            </LinearGradient>
          </Defs>
          
          {data.map((item, index) => {
            const y = index * rowHeight + 10;
            const barHeight = 20;
            const labelWidth = 80;
            const barMaxWidth = chartWidth - labelWidth - 50;
            const primaryWidth = (item.value / max) * barMaxWidth;
            const secondaryWidth = item.secondaryValue 
              ? (item.secondaryValue / max) * barMaxWidth 
              : 0;

            return (
              <G key={index}>
                {/* Label */}
                <SvgText
                  x={0}
                  y={y + barHeight / 2 + 5}
                  fontSize={11}
                  fill={Colors.text.muted}
                  textAnchor="start"
                >
                  {item.label}
                </SvgText>

                {/* Secondary bar (behind) */}
                {item.secondaryValue !== undefined && (
                  <Rect
                    x={labelWidth}
                    y={y + barHeight + 4}
                    width={secondaryWidth}
                    height={barHeight - 6}
                    rx={4}
                    fill="url(#secondaryGradient)"
                  />
                )}

                {/* Primary bar */}
                <Rect
                  x={labelWidth}
                  y={y}
                  width={primaryWidth}
                  height={barHeight}
                  rx={4}
                  fill={item.color || "url(#barGradient)"}
                />

                {/* Value */}
                {showValues && (
                  <SvgText
                    x={labelWidth + primaryWidth + 8}
                    y={y + barHeight / 2 + 5}
                    fontSize={12}
                    fontWeight="600"
                    fill={Colors.text.primary}
                  >
                    {formatValue(item.value)}
                  </SvgText>
                )}
              </G>
            );
          })}
        </Svg>
      </View>
    );
  }

  // Vertical bar chart (default)
  return (
    <View style={[styles.container, { height }]}>
      <Svg width={chartWidth} height={chartHeight}>
        <Defs>
          <LinearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={barColor} stopOpacity="1" />
            <Stop offset="1" stopColor={barColor} stopOpacity="0.4" />
          </LinearGradient>
          <LinearGradient id="secondaryGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={secondaryColor} stopOpacity="0.6" />
            <Stop offset="1" stopColor={secondaryColor} stopOpacity="0.2" />
          </LinearGradient>
        </Defs>

        {data.map((item, index) => {
          const groupWidth = hasSecondary ? barWidth * 2 + 4 : barWidth;
          const x = barPadding + index * (groupWidth + barPadding);
          const barH = getBarHeight(item.value);
          const barY = chartHeight - 20 - barH;

          return (
            <G key={index}>
              {/* Secondary bar (comparison) */}
              {item.secondaryValue !== undefined && (
                <Rect
                  x={x + barWidth + 4}
                  y={chartHeight - 20 - getBarHeight(item.secondaryValue)}
                  width={barWidth}
                  height={getBarHeight(item.secondaryValue)}
                  rx={4}
                  fill="url(#secondaryGradient)"
                />
              )}

              {/* Primary bar */}
              <Rect
                x={x}
                y={barY}
                width={barWidth}
                height={barH}
                rx={4}
                fill={item.color || "url(#barGradient)"}
              />

              {/* Value on top */}
              {showValues && barH > 20 && (
                <SvgText
                  x={hasSecondary ? x + barWidth + 2 : x + barWidth / 2}
                  y={barY - 6}
                  fontSize={10}
                  fontWeight="600"
                  fill={Colors.text.secondary}
                  textAnchor="middle"
                >
                  {formatValue(item.value)}
                </SvgText>
              )}
            </G>
          );
        })}
      </Svg>

      {/* Labels */}
      {showLabels && (
        <View style={styles.labels}>
          {data.map((item, index) => (
            <Text
              key={index}
              style={[
                styles.label,
                { 
                  width: hasSecondary 
                    ? (barWidth * 2 + 4 + barPadding)
                    : (barWidth + barPadding),
                },
              ]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

// Compact bar chart for comparison display
export function MiniBarChart({
  data,
  height = 100,
}: {
  data: BarChartData[];
  height?: number;
}) {
  return (
    <BarChart
      data={data}
      height={height}
      showLabels={false}
      showValues={false}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  labels: {
    flexDirection: "row",
    paddingHorizontal: 8,
    marginTop: Spacing.xs,
  },
  label: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    textAlign: "center",
  },
});
