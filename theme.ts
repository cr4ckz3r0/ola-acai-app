import { Platform } from "react-native";

// Werte aus dem Bonlito App Design System (tokens.css / bonlito-app.css).
// Hier zentral, damit die native Hülle dieselben Farben und Abstände nutzt wie die Web-App.
export const farben = {
  orange: "#FF4925",
  orangeInk: "#2B0714",
  ink: "#2B102B",
  inkSoft: "#3B183B",
  inkDeep: "#190819",
  milk: "#FFFDF9",
  cream: "#FFF6EC",
  peach: "#FFAB87",
  muted: "#715863",
  edge: "#E2D5CF",
  borderStrong: "#CDBCB6",
  error: "#A3220C",
  errorBg: "#FDE7E0",
  onDark: "#FFFDF9",
  onDarkMuted: "rgba(255, 246, 236, 0.78)",
  onDarkFaint: "rgba(255, 253, 249, 0.16)",
  backdrop: "rgba(20, 6, 20, 0.56)",
} as const;

export const schrift = {
  // Auf iOS keine Inter/Roboto: Systemschrift für Text, Serife für Titel.
  titel: Platform.select({ ios: "Georgia", android: "serif", default: "Georgia" }),
} as const;

export const raum = {
  screenPad: 20,
  touch: 48,
  touchSm: 44,
  radius: 22,
  radiusSm: 16,
  gap: 12,
} as const;
