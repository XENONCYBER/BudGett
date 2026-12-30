import { defaultNavigationTint, supportsNavigationBlur } from "@/components/navigation/ScrollChrome";
import { useBudgettTheme } from "@/components/ui/BudgettTheme";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { MaterialSwitch } from "@/components/ui/MaterialSwitch";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { Group, Shape, Spacing, Typography, themeColors, themePair, type ThemeColor } from "@/constants/theme";
import { appearanceLabels, navigationBlurPercent, useSettingsStore, type AppearancePreference } from "@/store/settings-store";
import { createElement, useState } from "react";
import { I18nManager, Platform, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";

export default function AppearanceScreen() {
  const { scheme } = useBudgettTheme();
  const styles = useSettingsPageStyles();
  const appearance = useSettingsStore(state => state.appearance);
  const setAppearance = useSettingsStore(state => state.setAppearance);
  const themeColor = useSettingsStore(state => state.themeColor);
  const setThemeColor = useSettingsStore(state => state.setThemeColor);
  const blur = useSettingsStore(state => state.navigationBlur);
  const strength = useSettingsStore(state => state.navigationBlurStrength);
  const opacity = useSettingsStore(state => state.navigationTintOpacity) ?? defaultNavigationTint(scheme === "light");
  const setOpacity = useSettingsStore(state => state.setNavigationTintOpacity);
  const setBlur = useSettingsStore(state => state.setNavigationBlur);
  const setStrength = useSettingsStore(state => state.setNavigationBlurStrength);

  return <SettingsPage title="Appearance" backFallback="/(tabs)/profile">
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Display mode</Text>
      <View style={layout.rows}>
        {(Object.keys(appearanceLabels) as AppearancePreference[]).map(value => <FinanceRow key={value}
          title={appearanceLabels[value]} groupPosition={value === "system" ? "first" : value === "amoled" ? "last" : "middle"}
          icon={value === "light" ? "white-balance-sunny" : value === "system" ? "cellphone" : "weather-night"}
          selected={value === appearance} onPress={() => setAppearance(value)} />)}
      </View>
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Theme color</Text>
      <ChoiceTiles value={themeColor} onChange={setThemeColor}
        items={(Object.keys(themeColors) as ThemeColor[]).map(value => {
          const { primary, secondary } = themePair(value, scheme === "light");
          return {
            value, label: themeColors[value].label,
            art: <View style={[layout.swatch, { backgroundColor: primary.main }]}>
              <View style={[layout.companion, { backgroundColor: secondary.main }]} />
            </View>,
          };
        })} />
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Navigation bars</Text>
      <View style={styles.card}>
        <MaterialSwitch label="Blur behind bars" value={blur && supportsNavigationBlur}
          onValueChange={setBlur} disabled={!supportsNavigationBlur} />
        {blur && supportsNavigationBlur &&
          <PercentSlider label="Blur strength" value={navigationBlurPercent(strength)} onChange={setStrength} />}
        {!supportsNavigationBlur && <Text style={styles.detail}>This device does not support navigation blur.</Text>}
        <PercentSlider label="Tint opacity" value={opacity} onChange={setOpacity} />
      </View>
    </View>
  </SettingsPage>;
}

function PercentSlider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const { colors } = useBudgettTheme();
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);
  const update = (next: number) => {
    const percent = navigationBlurPercent(next);
    if (percent !== value) onChange(percent);
  };
  const drag = (event: GestureResponderEvent) => {
    const x = I18nManager.isRTL ? width - event.nativeEvent.locationX : event.nativeEvent.locationX;
    if (width > 2 * Spacing.sm) update((x - Spacing.sm) / (width - 2 * Spacing.sm) * 100);
  };
  const track = <View pointerEvents="none" style={layout.track}>
    <View style={{ width: `${value}%` }}>
      <View style={[layout.segment, layout.active, { backgroundColor: colors.primary.main }]} />
    </View>
    <View style={layout.remainder}>
      <View style={[layout.segment, layout.inactive, { backgroundColor: colors.primary.container }]}>
        <View style={[layout.stop, { backgroundColor: colors.primary.onContainer }]} />
      </View>
    </View>
    <View style={[layout.thumb, { start: `${value}%`, backgroundColor: colors.primary.main }]} />
  </View>;

  return <View style={layout.control}>
    <View style={layout.caption}>
      <Text style={[layout.captionText, { color: colors.text.primary }]}>{label}</Text>
      <Text style={[layout.value, { color: colors.primary.onContainer, backgroundColor: colors.primary.container }]}>{value}%</Text>
    </View>
    {Platform.OS === "web" ? <View style={layout.slider}>
      {focused && <View pointerEvents="none" style={[layout.focusRing, { borderColor: colors.primary.main }]} />}
      {track}
      {createElement("input", {
        type: "range", min: 0, max: 100, step: 1, value, "aria-label": label,
        "aria-valuetext": `${value}%`, onFocus: () => setFocused(true), onBlur: () => setFocused(false),
        onChange: (event: { currentTarget: { valueAsNumber: number } }) => update(event.currentTarget.valueAsNumber),
        style: { position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "pointer" },
      })}
    </View> : <View style={layout.slider} accessible accessibilityLabel={label} accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: 100, now: value, text: `${value}%` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={event => update(value + (event.nativeEvent.actionName === "increment" ? 1 : -1))}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={drag} onResponderMove={drag} onResponderRelease={drag}>
      {track}
    </View>}
  </View>;
}

const layout = StyleSheet.create({
  control: { paddingTop: Spacing.sm, gap: Spacing.xs },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  captionText: { ...Typography.labelLarge, flexShrink: 1 },
  value: { ...Typography.labelMedium, fontVariant: ["tabular-nums"], minWidth: 48, textAlign: "center", borderRadius: Shape.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  slider: { minHeight: 48, justifyContent: "center", paddingHorizontal: Spacing.sm },
  track: { height: 16, flexDirection: "row" },
  segment: { flex: 1 },
  active: { marginEnd: 6, borderStartStartRadius: Shape.full, borderEndStartRadius: Shape.full, borderStartEndRadius: Shape.xs, borderEndEndRadius: Shape.xs },
  remainder: { flex: 1 },
  inactive: { marginStart: 6, borderStartEndRadius: Shape.full, borderEndEndRadius: Shape.full, borderStartStartRadius: Shape.xs, borderEndStartRadius: Shape.xs, overflow: "hidden" },
  stop: { position: "absolute", end: 5, top: 6, width: 4, height: 4, borderRadius: Shape.full },
  thumb: { position: "absolute", top: -8, marginStart: -2, width: 4, height: 32, borderRadius: Shape.full },
  focusRing: { ...StyleSheet.absoluteFill, borderWidth: 2, borderRadius: Shape.lg },
  rows: { gap: Group.gap },
  swatch: { width: 28, height: 28, borderRadius: Shape.full, overflow: "hidden", justifyContent: "flex-end" },
  companion: { height: 12, borderTopLeftRadius: Shape.full },
});
