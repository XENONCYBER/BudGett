import { DropdownLayer } from "@/components/ui/DropdownLayer";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Group, Motion, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const openMotion = { duration: Motion.surfaceOpenDuration, easing: Easing.bezier(...Motion.surfaceEasing), reduceMotion: ReduceMotion.System };
const closeMotion = { duration: Motion.surfaceCloseDuration, easing: Easing.bezier(...Motion.effectEasing), reduceMotion: ReduceMotion.System };

type SheetProps = {
  visible: boolean;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  tonal?: boolean;
  animateDismissal?: boolean;
  scrollView?: Pick<ScrollViewProps, "scrollEnabled" | "onScroll" | "onContentSizeChange"> & {
    ref: RefObject<ScrollViewInstance | null>;
  };
};

export function OptionSheet({ visible, animateDismissal = false, ...props }: SheetProps) {
  const reduceMotion = useReducedMotion();
  const retainForExit = animateDismissal && !reduceMotion;
  const [presented, setPresented] = useState(false);
  const unmount = useCallback(() => setPresented(false), []);
  if (visible && retainForExit && !presented) setPresented(true);

  return visible || (retainForExit && presented)
    ? <OpenSheet {...props} open={visible} onExit={unmount} reduceMotion={reduceMotion} />
    : null;
}

function OpenSheet({ title, children, footer, onClose, closeLabel = "Close", tonal, open, onExit, reduceMotion, scrollView }:
  Omit<SheetProps, "visible" | "animateDismissal"> & { open: boolean; onExit: () => void; reduceMotion: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [windowShown, setWindowShown] = useState(false);
  const openRef = useRef(open);
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useLayoutEffect(() => { openRef.current = open; }, [open]);
  const finishExit = useCallback(() => {
    if (!openRef.current) onExit();
  }, [onExit]);
  useEffect(() => {
    if (open) {
      if (windowShown) progress.set(withTiming(1, openMotion));
    } else if (!windowShown) {
      finishExit();
    } else {
      progress.set(withTiming(0, closeMotion, finished => {
        if (finished) scheduleOnRN(finishExit);
      }));
    }
  }, [open, windowShown, progress, finishExit]);
  const scrimMotion = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const surfaceMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.get() * 1.35),
    transform: [{ translateY: (1 - progress.get()) * 24 }],
  }));
  const [viewport, setViewport] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number>();
  const [headerHeight, setHeaderHeight] = useState(68);
  const [footerHeight, setFooterHeight] = useState(0);
  const internalScroll = useRef<ScrollViewInstance>(null);
  const scroll = scrollView?.ref ?? internalScroll;
  const offset = useRef(0);

  const revealFrame = useRef<number | undefined>(undefined);
  const revealFocusedField = () => {
    if (Platform.OS === "web" || revealFrame.current !== undefined) return;
    revealFrame.current = requestAnimationFrame(() => {
      revealFrame.current = undefined;
      const input = TextInput.State.currentlyFocusedInput();
      if (!input) return;
      scroll.current?.getNativeScrollRef()?.measureInWindow((_left, top, _width, height) => {
        input.measureInWindow((_x, y, _w, fieldHeight) => {
          if (TextInput.State.currentlyFocusedInput() !== input || fieldHeight <= 0) return;
          const gap = Spacing.sm;
          const delta = fieldHeight >= height ? y - top : y < top + gap
            ? y - top - gap : Math.max(0, y + fieldHeight + gap - top - height);
          if (delta) scroll.current?.scrollTo({ y: Math.max(0, offset.current + delta), animated: false });
        });
      });
    });
  };

  useEffect(() => () => {
    if (revealFrame.current !== undefined) cancelAnimationFrame(revealFrame.current);
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", event => setKeyboardTop(event.endCoordinates.screenY));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardTop(undefined));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const height = viewport || windowHeight;
  // A resized modal has already made room for the IME. Edge-to-edge
  // windows can instead keep their full layout and report the keyboard top.
  const keyboardOverlap = keyboardTop === undefined ? 0 : Math.max(0, height - keyboardTop);
  const available = height - keyboardOverlap;
  const floor = keyboardTop !== undefined || available < windowHeight * 0.75 ? Spacing.sm : Math.max(Spacing.lg, bottom);
  const topClearance = Math.min(top + Spacing.xs, available * 0.08);
  const contentSpace = available - topClearance - headerHeight - floor - Spacing.sm;
  const pinFooter = !footer || contentSpace - footerHeight >= 88;
  const bodyLimit = Math.max(1, contentSpace - (pinFooter ? footerHeight : 0));
  const action = footer && <View style={styles.footer} onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}>
    {footer}
  </View>;
  const dismissMenu = useRef<(() => boolean) | null>(null);
  const close = () => { if (open) { Keyboard.dismiss(); onClose(); } };

  return <Modal visible transparent hardwareAccelerated animationType="none" onShow={() => setWindowShown(true)} onRequestClose={() => { if (!dismissMenu.current?.()) close(); }}>
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <DropdownLayer dismissRef={dismissMenu}>
      <View style={styles.viewport} pointerEvents={open ? "auto" : "none"} aria-hidden={!open} onLayout={event => setViewport(event.nativeEvent.layout.height)}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, scrimMotion]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={[styles.sheet, tonal && styles.tonal, surfaceMotion,
          { paddingBottom: floor, marginBottom: keyboardOverlap }]}>
          <View onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={close}
                style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
                <MaterialCommunityIcons name="close" size={22} color={colors.text.primary} />
              </Pressable>
            </View>
          </View>
          <ScrollView ref={scroll} style={{ flexGrow: 0, maxHeight: bodyLimit }} keyboardShouldPersistTaps="handled"
            scrollEnabled={scrollView?.scrollEnabled} onContentSizeChange={scrollView?.onContentSizeChange}
            onLayout={revealFocusedField} scrollEventThrottle={16}
            onScroll={event => {
              offset.current = event.nativeEvent.contentOffset.y;
              scrollView?.onScroll?.(event);
            }}
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
            removeClippedSubviews={false} contentContainerStyle={styles.optionsContent}>
            {children}
            {!pinFooter && action}
          </ScrollView>
          {pinFooter && action}
        </Animated.View>
      </View>
      </DropdownLayer>
    </KeyboardAvoidingView>
  </Modal>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { backgroundColor: "#000A" },
  viewport: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: Shape.xxl, borderTopRightRadius: Shape.xxl,
    backgroundColor: colors.surface.container, paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  tonal: { backgroundColor: colors.surface.containerHigh, paddingHorizontal: Spacing.xl },
  handle: { width: 32, height: 4, borderRadius: Shape.full, backgroundColor: colors.outlineInteractive,
    alignSelf: "center", marginBottom: Spacing.xs },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.md, marginBottom: Spacing.sm },
  title: { ...Typography.headlineMedium, flex: 1, color: colors.text.primary },
  close: { width: 48, height: 48, borderRadius: Shape.full, backgroundColor: colors.surface.containerHighest,
    alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
  optionsContent: { paddingBottom: Spacing.xs, gap: Group.gap },
  footer: { paddingTop: Spacing.sm },
}));
