import ExpoMaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFonts } from "expo-font";
import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Platform, Text } from "react-native";

const IconFontReady = createContext(false);

export function IconFontProvider({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts(ExpoMaterialCommunityIcons.font);
  const [recovered, setRecovered] = useState(false);

  useEffect(() => {
    if (!error || Platform.OS === "web") return;
    let active = true;
    const retry = setTimeout(() => {
      void ExpoMaterialCommunityIcons.loadFont().then(() => {
        if (active) setRecovered(true);
      }).catch(() => {
        if (active && __DEV__) console.warn("Could not load Budgett icons. Check the connection to Metro and reload.");
      });
    }, 1000);
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [error]);

  return <IconFontReady.Provider value={loaded || recovered}>{children}</IconFontReady.Provider>;
}

function MaterialCommunityIcon({ name, size = 12, style, ...props }: ComponentProps<typeof ExpoMaterialCommunityIcons>) {
  const ready = useContext(IconFontReady);
  // Expo's icon component loads the font again on mount if the first download failed.
  // Keep it unmounted until the shared loader succeeds.
  if (!ready) return <Text {...props} style={[{ width: size, fontSize: size }, style]} />;
  return <ExpoMaterialCommunityIcons {...props} name={name} size={size} style={style} />;
}

export default Object.assign(MaterialCommunityIcon, { glyphMap: ExpoMaterialCommunityIcons.glyphMap });
