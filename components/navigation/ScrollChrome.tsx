import { ADD_BUTTON_SIZE, DOCK_HEIGHT, DOCK_GAP, DOCK_TAB_COUNT, shouldStackDock } from "@/components/navigation/dock-layout";
import { useBudgettTheme } from "@/components/ui/BudgettTheme";
import { navigationBlurPercent, useSettingsStore } from "@/store/settings-store";
import { Spacing } from "@/constants/theme";
import { BlurTargetView, BlurView } from "expo-blur";
import { useIsFocused } from "expo-router";
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from "react";
import { Platform, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type BlurTarget = RefObject<ComponentRef<typeof View> | null>;
const nativeAndroidBlur = Platform.OS === "android" && Number(Platform.Version) >= 31;
const DockTarget = createContext<BlurTarget | undefined>(undefined);
const SetDockTarget = createContext<Dispatch<SetStateAction<BlurTarget | undefined>> | undefined>(undefined);

export const supportsNavigationBlur = Platform.OS === "web" || Platform.OS === "ios" || nativeAndroidBlur;

export function DockBlurProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<BlurTarget>();
  return <SetDockTarget.Provider value={setTarget}>
    <DockTarget.Provider value={target}>{children}</DockTarget.Provider>
  </SetDockTarget.Provider>;
}

export const useDockBlurTarget = () => useContext(DockTarget);

export function useScrollChrome(docked = false) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [measuredHeader, setMeasuredHeader] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const lastScrollState = useRef(false);
  const target = useRef<ComponentRef<typeof View> | null>(null);
  const focused = useIsFocused();
  const setDockTarget = useContext(SetDockTarget);
  useEffect(() => {
    if (nativeAndroidBlur && docked && focused) setDockTarget?.(target);
  }, [docked, focused, setDockTarget]);
  useEffect(() => () => {
    if (nativeAndroidBlur && docked) setDockTarget?.(current => current === target ? undefined : current);
  }, [docked, setDockTarget]);
  const stacked = shouldStackDock(Math.min(560, width - insets.left - insets.right - 2 * Spacing.sm), fontScale, DOCK_TAB_COUNT);
  const dockHeight = DOCK_HEIGHT + Spacing.xs + Math.max(insets.bottom, Spacing.sm) + (stacked ? ADD_BUTTON_SIZE + DOCK_GAP : 0);
  return {
    top: insets.top,
    topPadding: (measuredHeader || insets.top + 72) + Spacing.md,
    bottomPadding: (docked ? dockHeight : insets.bottom) + Spacing.lg,
    scrolled,
    focused,
    target,
    setMeasuredHeader,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = event.nativeEvent.contentOffset.y;
      const next = offset > (lastScrollState.current ? 2 : 8);
      if (next === lastScrollState.current) return;
      lastScrollState.current = next;
      setScrolled(next);
    },
  };
}

export function ChromeContent({ chrome: { target }, children }: { chrome: ReturnType<typeof useScrollChrome>; children: ReactNode }) {
  return nativeAndroidBlur
    ? <BlurTargetView ref={target} style={styles.content}>{children}</BlurTargetView>
    : <View style={styles.content}>{children}</View>;
}

export function defaultNavigationTint(light: boolean) {
  return light ? 16 : 32;
}

export function ChromeBlur({ target, visible = true, dock = false }: { target?: BlurTarget; visible?: boolean; dock?: boolean }) {
  const { scheme } = useBudgettTheme();
  const enabled = useSettingsStore(state => state.navigationBlur);
  const strength = useSettingsStore(state => state.navigationBlurStrength);
  const opacity = useSettingsStore(state => state.navigationTintOpacity) ?? defaultNavigationTint(scheme === "light");
  const percent = navigationBlurPercent(strength);
  const blurVisible = enabled && percent > 0;
  const webFilter = `blur(${percent * 0.16}px)`;
  const webStyle = { backdropFilter: webFilter, WebkitBackdropFilter: webFilter } as ViewStyle;

  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, !visible && styles.clear]}>
    {blurVisible && Platform.OS === "web" && <View style={[StyleSheet.absoluteFill, webStyle]} />}
    {blurVisible && (Platform.OS === "ios" || (nativeAndroidBlur && !!target)) &&
      <BlurView pointerEvents="none" style={StyleSheet.absoluteFill}
        intensity={visible ? percent / 2 : 0} tint={scheme === "light" ? "systemUltraThinMaterialLight" : "systemUltraThinMaterialDark"}
        blurReductionFactor={nativeAndroidBlur && dock ? 8 : 4}
        blurMethod="dimezisBlurViewSdk31Plus" blurTarget={target} />}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0, 0, 0, ${opacity / 100})` }]} />
  </View>;
}

export function ScrollHeader({ chrome, children }: { chrome: ReturnType<typeof useScrollChrome>; children: ReactNode }) {
  return <View pointerEvents="box-none" style={[styles.header, { paddingTop: chrome.top }]}
    onLayout={event => chrome.setMeasuredHeader(event.nativeEvent.layout.height)}>
    {/* Keep the Android blur attached across the scroll threshold and reapply
        the saved intensity when content comes back under the header. */}
    {(nativeAndroidBlur || chrome.scrolled) && <ChromeBlur target={chrome.target} visible={chrome.scrolled} />}
    {children}
  </View>;
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  clear: { opacity: 0 },
  header: { position: "absolute", zIndex: 2, top: 0, left: 0, right: 0 },
});
