import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, Appearance, type ViewStyle, type TextStyle, type ImageStyle } from "react-native";
import * as SecureStore from "expo-secure-store";

type Mode = "light" | "dark";
const KEY = "kinledger.appearance";
const ThemeContext = createContext<{ mode: Mode; setMode: (mode: Mode) => void }>({ mode: "light", setMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, updateMode] = useState<Mode>("light");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((saved) => {
      if (saved === "dark" || saved === "light") updateMode(saved);
    }).catch(() => {}).finally(() => setReady(true));
  }, []);
  useEffect(() => { Appearance.setColorScheme(mode); }, [mode]);
  function setMode(next: Mode) {
    updateMode(next);
    void SecureStore.setItemAsync(KEY, next).catch(() => {
      Alert.alert("Appearance", "Your choice applies now, but could not be saved. Please try again.");
    });
  }
  return <ThemeContext.Provider value={{ mode, setMode }}>{ready ? children : null}</ThemeContext.Provider>;
}

// Keep the existing light palette and give its surfaces and text consistent dark equivalents.
function darkColor(value: string, property: string) {
  const color = value.toLowerCase();
  if (["white", "#fff", "#ffffff"].includes(color)) return property === "color" ? "#ffffff" : "#1d2925";
  if (!/^#[0-9a-f]{6}$/.test(color)) return value;
  if (property.includes("border") || property.includes("Border")) return "#405249";
  if (property === "backgroundColor") {
    if (["#f6f8f7", "#f6f7f3"].includes(color)) return "#121b17";
    if (["#eaf5ff"].includes(color)) return "#193348";
    if (["#fff0f0"].includes(color)) return "#40272a";
    const brightness = parseInt(color.slice(1, 3), 16) + parseInt(color.slice(3, 5), 16) + parseInt(color.slice(5, 7), 16);
    return brightness > 590 ? "#283b30" : value;
  }
  if (["#215c43", "#317f37"].includes(color)) return "#8dd49b";
  if (["#a33030", "#9d2424", "#a33f36"].includes(color)) return "#ffaaa5";
  const brightness = parseInt(color.slice(1, 3), 16) + parseInt(color.slice(3, 5), 16) + parseInt(color.slice(5, 7), 16);
  return brightness < 230 ? "#edf3ef" : "#b6c6bd";
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  return { ...theme, color: (value: string) => theme.mode === "dark" ? darkColor(value, "color") : value };
}

export function useThemedStyles<T extends { [K in keyof T]: ViewStyle | TextStyle | ImageStyle }>(light: T): T {
  const { mode } = useContext(ThemeContext);
  return useMemo(() => {
    if (mode === "light") return light;
    return Object.fromEntries(Object.entries(light).map(([name, style]) => [name,
      Object.fromEntries(Object.entries(style as object).map(([property, value]) => [property,
        typeof value === "string" && (property === "color" || property.endsWith("Color")) ? darkColor(value, property) : value,
      ])),
    ])) as T;
  }, [light, mode]);
}
