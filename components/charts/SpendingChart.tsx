import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Motion, Spacing, Typography } from "@/constants/theme";
import React, { useEffect, useId, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from "react-native-svg";

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const markerMotion = { duration: 140, easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };

function PaceMarker({ x, y, bottom, color, fill }: {
  x: number; y: number; bottom: number; color: string; fill: string;
}) {
  const positionX = useSharedValue(x);
  const positionY = useSharedValue(y);

  useEffect(() => {
    positionX.set(withTiming(x, markerMotion));
    positionY.set(withTiming(y, markerMotion));
  }, [x, y, positionX, positionY]);

  const dot = useAnimatedProps(() => ({ cx: positionX.get(), cy: positionY.get() }));
  const line = useAnimatedProps(() => ({ x1: positionX.get(), x2: positionX.get(), y1: positionY.get() }));
  return <>
    <AnimatedLine animatedProps={line} y2={bottom} stroke={color} opacity={0.65} strokeDasharray="4 4" />
    <AnimatedCircle animatedProps={dot} r={6} fill={fill} stroke={color} strokeWidth={3} />
  </>;
}

interface SpendingChartProps {
  data: number[];
  labels?: string[];
  height?: number;
  color?: string;
  selectedIndex?: number;
  onSelect?: (index: number) => void;
  mode?: "bars" | "line";
  target?: number;
  minimal?: boolean;
  labelColor?: string;
  accessibilityLabel?: string;
}

export const SpendingChart = React.memo(function SpendingChart({
  data,
  labels = [],
  height = 174,
  color,
  selectedIndex,
  onSelect,
  mode = "bars",
  target,
  minimal = false,
  labelColor,
  accessibilityLabel,
}: SpendingChartProps) {
  const colors = useColors();
  const styles = useStyles();
  const gradient = "trend" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [width, setWidth] = useState(0);
  const tone = color ?? colors.primary.main;
  const top = 12;
  const bottom = height - 8;
  const span = bottom - top;
  const peak = Math.max(1, target ?? 0, ...data);
  const step = (width - 8) / Math.max(1, data.length);
  const points = useMemo(() => data.map((value, index) => ({
    x: 4 + (index + 0.5) * step,
    y: bottom - value * span / peak,
  })), [bottom, data, peak, span, step]);
  const marker = selectedIndex === undefined ? undefined : points[selectedIndex];
  const barWidth = Math.min(28, Math.max(2, step * 0.68));
  const { line, area } = useMemo(() => {
    if (mode !== "line" || !points.length) return { line: "", area: "" };
    const first = points[0];
    const last = points[points.length - 1];
    let line = "M " + first.x + " " + first.y;
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1];
      const to = points[index];
      const middle = (from.x + to.x) / 2;
      line += ` C ${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
    }
    return { line, area: line + ` L ${last.x} ${bottom} L ${first.x} ${bottom} Z` };
  }, [mode, points, bottom]);
  const tickCount = Math.min(minimal ? 3 : 4, labels.length);
  const grid = Array.from({ length: tickCount }, (_, index) =>
    Math.round(index * (labels.length - 1) / Math.max(1, tickCount - 1)));

  if (!data.length) return null;
  const chart = width > 8 && <Svg width={width} height={height}>
    <Defs>
      <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={tone} stopOpacity={0.34} />
        <Stop offset="1" stopColor={tone} stopOpacity={0.025} />
      </LinearGradient>
    </Defs>
    {mode === "line" ? <>
      {!minimal && [0, 1, 2].map(i => <Line key={i} x1={4} x2={width - 4} y1={top + i * span / 2} y2={top + i * span / 2}
        stroke={colors.outlineInteractive} opacity={0.35} strokeDasharray={i === 2 ? undefined : "3 5"} />)}
      {target !== undefined && target > 0 && <Line x1={4} x2={width - 4}
        y1={bottom - target * span / peak} y2={bottom - target * span / peak}
        stroke={colors.expense} strokeWidth={1} strokeDasharray="5 5" />}
      {!!area && <Path d={area} fill={`url(#${gradient})`} />}
      {!!line && <Path d={line} stroke={tone} strokeWidth={3} fill="none" strokeLinecap="round" />}
      {points.length === 1 && !marker && <Circle cx={points[0].x} cy={points[0].y} r={4} fill={tone} />}
      {marker && <PaceMarker key={`${width}:${height}`} x={marker.x} y={marker.y} bottom={bottom}
        color={tone} fill={colors.surface.container} />}
    </> : points.map((point, index) => {
      const selected = selectedIndex === index;
      const amountHeight = data[index] > 0 ? Math.max(5, bottom - point.y) : 0;
      return <React.Fragment key={index}>
        <Rect x={point.x - barWidth / 2} y={top} width={barWidth} height={span} rx={barWidth / 2}
          fill={selected ? colors.primary.container : colors.surface.containerHigh} />
        {amountHeight > 0 && <Rect x={point.x - barWidth / 2} y={bottom - amountHeight}
          width={barWidth} height={amountHeight} rx={Math.min(barWidth / 2, amountHeight / 2)}
          fill={tone} opacity={selected ? 1 : 0.6} />}
      </React.Fragment>;
    })}
  </Svg>;

  return <View style={styles.container} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {chart && (onSelect ? <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (mode === "line" ? "Explore spending pace" : "Explore trend")}
      onPress={({ nativeEvent }) => {
        const x = nativeEvent.locationX ?? (nativeEvent as { offsetX?: number }).offsetX;
        const index = x === undefined ? data.length - 1 : Math.floor((x - 4) / step);
        onSelect(Math.max(0, Math.min(data.length - 1, index)));
      }}>
      <View pointerEvents="none" aria-hidden>{chart}</View>
    </Pressable> : chart)}
    {!!grid.length && <View style={styles.labels}>
      {grid.map(index => <Text key={index} style={[styles.label, selectedIndex === index && styles.selectedLabel,
        labelColor ? { color: labelColor } : undefined]}>{labels[index]}</Text>)}
    </View>}
  </View>;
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
  color: suppliedColor,
  label,
}: ProgressRingProps) {
  const Colors = useColors();
  const color = suppliedColor ?? Colors.primary.main;
  const styles = useStyles();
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

const useStyles = createThemedStyles(Colors => StyleSheet.create({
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
    fontSize: 12,
    textAlign: 'center',
    flexShrink: 1,
  },
  selectedLabel: { color: Colors.text.primary, fontWeight: "700" },
  ringLabel: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
  },
  ringSubLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
}));
