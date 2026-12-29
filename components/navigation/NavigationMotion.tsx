import { Easing } from "react-native";

export const detailTabMotion = {
  animation: "fade",
  transitionSpec: { animation: "timing", config: { duration: 150, easing: Easing.out(Easing.cubic) } },
} as const;
