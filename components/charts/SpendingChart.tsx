import { Colors, Spacing, Typography } from '@/constants/theme';
import React, { useMemo } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

interface SpendingChartProps {
  data: number[];
  labels?: string[];
  height?: number;
  showLabels?: boolean;
}

// Memoized: path generation over the data array is non-trivial and the chart
// re-renders with its parent otherwise
export const SpendingChart = React.memo(function SpendingChart({
  data,
  labels = [],
  height = 120,
  showLabels = true,
}: SpendingChartProps) {
  const width = Dimensions.get('window').width - Spacing.xl * 2;
  const chartWidth = width - 40;
  const chartHeight = height - 30;

  const { linePath, areaPath } = useMemo(() => {
    if (data.length === 0) return { linePath: '', areaPath: '' };

    const maxValue = Math.max(...data, 1);
    const minValue = Math.min(...data);
    const range = maxValue - minValue || 1;

    // Create smooth curve path
    const points = data.map((value, index) => ({
      x: (index / (data.length - 1)) * chartWidth + 20,
      y: chartHeight - ((value - minValue) / range) * (chartHeight - 20) + 10,
    }));

    if (points.length < 2) return { linePath: '', areaPath: '' };

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cp1x = prev.x + (curr.x - prev.x) / 3;
      const cp2x = prev.x + (curr.x - prev.x) * 2 / 3;
      d += ` C ${cp1x} ${prev.y}, ${cp2x} ${curr.y}, ${curr.x} ${curr.y}`;
    }

    const area = `${d} L ${points[points.length - 1].x} ${chartHeight} L ${points[0].x} ${chartHeight} Z`;
    return { linePath: d, areaPath: area };
  }, [data, chartWidth, chartHeight]);

  if (data.length === 0) return null;

  return (
    <View style={[styles.container, { height }]}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={Colors.primary.main} stopOpacity="0.3" />
            <Stop offset="1" stopColor={Colors.primary.main} stopOpacity="0" />
          </LinearGradient>
        </Defs>

        {/* Area fill */}
        <Path
          d={areaPath}
          fill="url(#gradient)"
        />

        {/* Line */}
        <Path
          d={linePath}
          stroke={Colors.primary.main}
          strokeWidth={2.5}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {/* Labels */}
      {showLabels && labels.length > 0 && (
        <View style={styles.labels}>
          {labels.map((label, index) => {
            // Logic to prevent label overcrowding
            const showLabel = labels.length <= 7 || index % Math.ceil(labels.length / 5) === 0;
            return (
              <Text key={index} style={[styles.label, { opacity: showLabel ? 1 : 0 }]}>
                {label}
              </Text>
            );
          })}
        </View>
      )}
    </View>
  );
});

interface ProgressRingProps {
  progress: number; // 0-100
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
}

export function ProgressRing({
  progress,
  size = 80,
  strokeWidth = 8,
  color = Colors.primary.main,
  label,
}: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (progress / 100) * circumference;
  
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        {/* Background ring */}
        <Path
          d={`M ${size / 2} ${strokeWidth / 2} A ${radius} ${radius} 0 1 1 ${size / 2 - 0.01} ${strokeWidth / 2}`}
          stroke={Colors.surface.containerHigh}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress ring */}
        <Path
          d={`M ${size / 2} ${strokeWidth / 2} A ${radius} ${radius} 0 1 1 ${size / 2 - 0.01} ${strokeWidth / 2}`}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={strokeDashoffset}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.ringLabel}>{Math.round(progress)}%</Text>
        {label && <Text style={styles.ringSubLabel}>{label}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    marginTop: Spacing.xs,
  },
  label: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    fontSize: 9,
    textAlign: 'center',
    flex: 1,
    maxWidth: 40,
  },
  ringLabel: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  ringSubLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
});
