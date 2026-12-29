import { defaultNavigationTint, supportsNavigationBlur } from "@/components/navigation/ScrollChrome";
import { useBudgettTheme } from "@/components/ui/BudgettTheme";
import { ChoiceTiles } from "@/components/ui/ChoiceTiles";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { Group, Shape, themeColors, type ThemeColor } from "@/constants/theme";
import { appearanceLabels, navigationBlurPercent, useSettingsStore, type AppearancePreference } from "@/store/settings-store";
import { createElement, useState } from "react";
import { Platform, StyleSheet, Switch, Text, View, type GestureResponderEvent } from "react-native";

export default function AppearanceScreen() {
  const { scheme, colors } = useBudgettTheme();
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
        items={(Object.keys(themeColors) as ThemeColor[]).map(value => ({
          value, label: themeColors[value].label,
          art: <View style={[layout.swatch, { backgroundColor: themeColors[value][scheme === "light" ? "light" : "dark"][0] }]} />,
        }))} />
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.label}>Navigation bars</Text>
      <View style={styles.card}>
        <View style={[styles.row, layout.switchRow]}>
          <Text style={styles.label}>Blur behind bars</Text>
          <Switch accessibilityLabel="Blur behind bars" value={blur && supportsNavigationBlur}
            onValueChange={setBlur} disabled={!supportsNavigationBlur} trackColor={{ true: colors.primary.main }} />
        </View>
        {blur && supportsNavigationBlur && <>
          <View style={[styles.row, layout.switchRow]}>
            <Text style={styles.detail}>Blur strength</Text>
            <Text style={styles.label}>{navigationBlurPercent(strength)}%</Text>
          </View>
          <PercentSlider label="Blur strength" value={navigationBlurPercent(strength)} onChange={setStrength} />
        </>}
        {!supportsNavigationBlur && <Text style={styles.detail}>This device does not support navigation blur.</Text>}
        <View style={[styles.row, layout.switchRow]}>
          <Text style={styles.detail}>Tint opacity</Text>
          <Text style={styles.label}>{opacity}%</Text>
        </View>
        <PercentSlider label="Tint opacity" value={opacity} onChange={setOpacity} />
      </View>
    </View>
  </SettingsPage>;
}

function PercentSlider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const { colors } = useBudgettTheme();
  const [width, setWidth] = useState(0);
  const update = (next: number) => {
    const percent = navigationBlurPercent(next);
    if (percent !== value) onChange(percent);
  };
  const drag = (event: GestureResponderEvent) => {
    if (width > 0) update((event.nativeEvent.locationX - 11) / Math.max(1, width - 22) * 100);
  };

  if (Platform.OS === "web") {
    return createElement("input", {
      type: "range", min: 0, max: 100, step: 1, value, "aria-label": label,
      onChange: (event: { currentTarget: { valueAsNumber: number } }) => update(event.currentTarget.valueAsNumber),
      style: { width: "100%", minHeight: 44, margin: 0, accentColor: colors.primary.main },
    });
  }
  return <View style={layout.slider} accessible accessibilityLabel={label} accessibilityRole="adjustable"
    accessibilityValue={{ min: 0, max: 100, now: value, text: `${value}%` }}
    accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
    onAccessibilityAction={event => update(value + (event.nativeEvent.actionName === "increment" ? 1 : -1))}
    onLayout={event => setWidth(event.nativeEvent.layout.width)}
    onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
    onResponderGrant={drag} onResponderMove={drag} onResponderRelease={drag}>
    <View pointerEvents="none" style={[layout.track, { backgroundColor: colors.surface.containerHighest }]}>
      <View style={[layout.fill, { width: `${value}%`, backgroundColor: colors.primary.main }]} />
      <View style={[layout.thumb, { left: `${value}%`, backgroundColor: colors.primary.main }]} />
    </View>
  </View>;
}

const layout = StyleSheet.create({
  slider: { minHeight: 44, justifyContent: "center", paddingHorizontal: 11 },
  track: { height: 8, borderRadius: Shape.full },
  fill: { height: 8, borderRadius: Shape.full },
  thumb: { position: "absolute", top: -7, marginLeft: -11, width: 22, height: 22, borderRadius: Shape.full },
  rows: { gap: Group.gap },
  swatch: { width: 26, height: 26, borderRadius: Shape.full },
  switchRow: { justifyContent: "space-between" },
});
