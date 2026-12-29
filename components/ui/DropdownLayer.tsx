import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, Keyframe, useReducedMotion } from "react-native-reanimated";
import { Motion, Shape, Spacing } from "@/constants/theme";

const menuEasing = Easing.bezier(...Motion.effectEasing);
const revealMenu = (translateY: number) => new Keyframe({
  0: { opacity: 0, transform: [{ translateY }, { scale: 0.97 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: menuEasing },
}).duration(Motion.surfaceCloseDuration);
const menuBelow = revealMenu(-6);
const menuAbove = revealMenu(6);

type Menu = {
  owner: object;
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
  content: ReactNode;
  onClose: () => void;
};

type Anchor = ComponentRef<typeof View>;

type DropdownHost = {
  show: (owner: object, anchor: Anchor, content: ReactNode, onClose: () => void, onOpen: () => void) => void;
  hide: (owner: object) => void;
};

const Context = createContext<DropdownHost | null>(null);
export const useDropdownHost = () => useContext(Context);

export function DropdownLayer({ children, dismissRef }: {
  children: ReactNode;
  dismissRef?: RefObject<(() => boolean) | null>;
}) {
  const root = useRef<Anchor>(null);
  const current = useRef<Menu | null>(null);
  const request = useRef<object | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const dismiss = useCallback((owner?: object) => {
    if (!owner || request.current === owner) request.current = null;
    const previous = current.current;
    if (!previous || (owner && previous.owner !== owner)) return false;
    current.current = null;
    setMenu(null);
    previous.onClose();
    return true;
  }, []);

  useEffect(() => {
    if (dismissRef) dismissRef.current = dismiss;
    const back = BackHandler.addEventListener("hardwareBackPress", () => dismiss());
    return () => {
      if (dismissRef) dismissRef.current = null;
      back.remove();
    };
  }, [dismiss, dismissRef]);

  useEffect(() => { dismiss(); }, [width, height, dismiss]);

  const host = useMemo<DropdownHost>(() => ({
    hide: owner => { dismiss(owner); },
    show(owner, anchor, content, onClose, onOpen) {
      const container = root.current;
      if (!container) return;
      dismiss();
      request.current = owner;
      container.measureInWindow((x, y, hostWidth, hostHeight) => {
        anchor.measureInWindow((left, top, fieldWidth, fieldHeight) => {
          if (request.current !== owner || !fieldWidth || !hostWidth) return;
          const gap = Spacing.xs;
          const below = hostHeight - (top - y + fieldHeight) - gap;
          const above = top - y - gap;
          const opensBelow = below >= 248 || below >= above;
          const next: Menu = {
            owner, left: Math.max(0, left - x), width: Math.min(fieldWidth, hostWidth - Math.max(0, left - x)),
            ...(opensBelow ? { top: top - y + fieldHeight + gap } : { bottom: hostHeight - above }),
            maxHeight: Math.min(320, Math.max(0, (opensBelow ? below : above) - gap)),
            content, onClose,
          };
          if (next.maxHeight < 48) return;
          current.current = next;
          setMenu(next);
          onOpen();
        });
      });
    },
  }), [dismiss]);

  return <Context.Provider value={host}>
    <View ref={root} collapsable={false} style={styles.root}>
      {children}
      {menu && <View style={styles.overlay} accessibilityViewIsModal>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => dismiss()} accessibilityLabel="Dismiss account menu" />
        <Animated.View key={menu.top === undefined ? "above" : "below"}
          entering={reduceMotion ? undefined : menu.top === undefined ? menuAbove : menuBelow}
          style={[styles.menu, { left: menu.left, top: menu.top, bottom: menu.bottom, width: menu.width,
            transformOrigin: menu.top === undefined ? "bottom center" : "top center" }]}>
          <ScrollView style={{ maxHeight: menu.maxHeight }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {menu.content}
          </ScrollView>
        </Animated.View>
      </View>}
    </View>
  </Context.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 10, elevation: 12 },
  menu: { position: "absolute", borderRadius: Shape.lg, overflow: "hidden", boxShadow: "0 4px 18px #0005" },
});
