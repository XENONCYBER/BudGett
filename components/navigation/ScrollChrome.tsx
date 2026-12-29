import { ADD_BUTTON_SIZE, DOCK_HEIGHT, DOCK_GAP, DOCK_TAB_COUNT, shouldStackDock } from "@/components/navigation/dock-layout";
import { useBudgettTheme } from "@/components/ui/BudgettTheme";
import { Spacing } from "@/constants/theme";
import { BlurTargetView, BlurView } from "expo-blur";
import { useIsFocused } from "expo-router";
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from "react";
import { Platform, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type BlurTarget = RefObject<ComponentRef<typeof View> | null>;
const DockTarget = createContext<BlurTarget | undefined>(undefined);
const SetDockTarget = createContext<Dispatch<SetStateAction<BlurTarget | undefined>> | undefined>(undefined);
const nativeAndroidBlur = Platform.OS === "android" && Number(Platform.Version) >= 31;
const webBlur = { backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" } as ViewStyle;

export function DockBlurProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<BlurTarget>();
  return <SetDockTarget.Provider value={setTarget}>
    <DockTarget.Provider value={target}>{children}</DockTarget.Provider>
  </SetDockTarget.Provider>;
}

export function useDockBlurTarget() {
  return useContext(DockTarget);
}

export function useScrollChrome(docked = false) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [measuredHeader, setMeasuredHeader] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const target = useRef<ComponentRef<typeof View> | null>(null);
  const focused = useIsFocused();
  const setDockTarget = useContext(SetDockTarget);
  useEffect(() => {
    if (!nativeAndroidBlur || !docked || !focused || !setDockTarget) return;
    setDockTarget(target);
    return () => setDockTarget(current => current === target ? undefined : current);
  }, [docked, focused, setDockTarget, target]);
  const stacked = shouldStackDock(Math.min(560, width - insets.left - insets.right - 2 * Spacing.sm), fontScale, DOCK_TAB_COUNT);
  const dockHeight = DOCK_HEIGHT + Spacing.xs + Math.max(insets.bottom, Spacing.sm) + (stacked ? ADD_BUTTON_SIZE + DOCK_GAP : 0);
  return {
    top: insets.top,
    headerHeight: measuredHeader || insets.top + 72,
    bottomPadding: (docked ? dockHeight : insets.bottom) + Spacing.lg,
    scrolled,
    focused,
    target,
    setMeasuredHeader,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => setScrolled(event.nativeEvent.contentOffset.y > 2),
  };
}

export function ChromeContent({ chrome: { target }, children }: { chrome: ReturnType<typeof useScrollChrome>; children: ReactNode }) {
  return nativeAndroidBlur
    ? <BlurTargetView ref={target} style={styles.content}>{children}</BlurTargetView>
    : <View style={styles.content}>{children}</View>;
}

export function ChromeBlur({ target }: { target?: BlurTarget }) {
  const { scheme } = useBudgettTheme();
  if (Platform.OS === "web") return <View pointerEvents="none" style={[StyleSheet.absoluteFill, webBlur]} />;
  if (Platform.OS !== "ios" && (!nativeAndroidBlur || !target)) return null;
  return <BlurView pointerEvents="none" style={StyleSheet.absoluteFill}
    intensity={24} tint={scheme === "light" ? "systemUltraThinMaterialLight" : "systemUltraThinMaterialDark"}
    blurMethod="dimezisBlurViewSdk31Plus" blurTarget={target} />;
}

export function ScrollHeader({ chrome, children }: { chrome: ReturnType<typeof useScrollChrome>; children: ReactNode }) {
  return <View pointerEvents="box-none" style={[styles.header, { paddingTop: chrome.top }]}
    onLayout={event => chrome.setMeasuredHeader(event.nativeEvent.layout.height)}>
    {chrome.scrolled && <ChromeBlur target={chrome.target} />}
    {children}
  </View>;
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  header: { position: "absolute", zIndex: 2, top: 0, left: 0, right: 0 },
});
