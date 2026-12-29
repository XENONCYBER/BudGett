import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Group, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type SheetProps = {
  visible: boolean;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  tonal?: boolean;
};

export function OptionSheet({ visible, ...props }: SheetProps) {
  return visible ? <OpenSheet {...props} /> : null;
}

function OpenSheet({ title, children, footer, onClose, closeLabel = "Close", tonal }: Omit<SheetProps, "visible">) {
  const colors = useColors();
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [viewport, setViewport] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number>();
  const [headerHeight, setHeaderHeight] = useState(68);
  const [footerHeight, setFooterHeight] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);

  const revealFocusedField = () => {
    if (Platform.OS === "web") return;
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
  };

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
  const close = () => { Keyboard.dismiss(); onClose(); };

  return <Modal visible transparent hardwareAccelerated animationType={reduceMotion ? "none" : tonal ? "slide" : "fade"} onRequestClose={close}>
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.viewport} onLayout={event => setViewport(event.nativeEvent.layout.height)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
        <View accessibilityViewIsModal style={[styles.sheet, tonal && styles.tonal,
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
            onLayout={revealFocusedField} scrollEventThrottle={16}
            onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
            removeClippedSubviews={false} contentContainerStyle={styles.optionsContent}>
            {children}
            {!pinFooter && action}
          </ScrollView>
          {pinFooter && action}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#000A" },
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
