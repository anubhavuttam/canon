import { useColorScheme } from "react-native";

/**
 * Design tokens, after DESIGN.md at the repo root (the Airbnb system from getdesign.md), with the same
 * values as the web app's globals.css so both apps read as one product. Screens use these, never raw
 * colours, so light and dark come from this one place.
 */
const light = {
  /** Rausch: the one brand colour, as a fill. Primary buttons, the search orb. Used sparingly. */
  accent: "#ff385c",
  /** The press step of Rausch. */
  accentPressed: "#e00b41",
  onAccent: "#ffffff",
  /** Brand red for text on the page (errors): Rausch's deeper step, readable on white. */
  accentText: "#e00b41",
  ink: "#222222",
  muted: "#6a6a6a",
  line: "#ebebeb",
  lineStrong: "#dddddd",
  /** Outlines that must read as controls. */
  edge: "#b0b0b0",
  soft: "#f7f7f7",
  /** Circular icon-button fill. */
  strong: "#f2f2f2",
  /** Screen background. */
  paper: "#ffffff",
  /** Raised cards and the search pill. */
  surface: "#ffffff",
  /** The single shadow tier. Needs the New Architecture (on in app.json). */
  shadow: "0 0 0 1px rgba(0, 0, 0, 0.02), 0 2px 6px rgba(0, 0, 0, 0.04), 0 4px 8px rgba(0, 0, 0, 0.1)",
};

export type Palette = typeof light;

/** Soft dark, not black: neutral greys, the same Rausch for actions, a lighter red for text. */
const dark: Palette = {
  accent: "#ff385c",
  accentPressed: "#ff5a75",
  onAccent: "#ffffff",
  accentText: "#ff6b85",
  ink: "#ececec",
  muted: "#a3a3a3",
  line: "#282828",
  lineStrong: "#363636",
  edge: "#555555",
  soft: "#232323",
  strong: "#2a2a2a",
  paper: "#141414",
  surface: "#1c1c1c",
  shadow: "0 0 0 1px rgba(255, 255, 255, 0.04), 0 2px 6px rgba(0, 0, 0, 0.4), 0 4px 8px rgba(0, 0, 0, 0.4)",
};

/** Soft corners everywhere: 8 for buttons and small covers, 14 for cards, 20 for sheets, full for pills. */
export const radius = { sm: 8, md: 14, lg: 20, full: 9999 } as const;

/** 4px base with a 2px micro-step. */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, base: 16, lg: 24, xl: 32, xxl: 48 } as const;

/**
 * Inter, bundled with the app (loaded in App.tsx before the first screen), so the app matches the website.
 * One family per weight: with a custom font, React Native picks the weight by family name, not fontWeight.
 */
export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
} as const;

/** Type scale at modest weights. */
export const type = {
  displayXl: { fontFamily: font.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  displayMd: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  displaySm: { fontFamily: font.semibold, fontSize: 20, lineHeight: 24, letterSpacing: -0.2 },
  titleMd: { fontFamily: font.semibold, fontSize: 16, lineHeight: 20 },
  bodyMd: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodySm: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: font.medium, fontSize: 14, lineHeight: 18 },
  badge: { fontFamily: font.semibold, fontSize: 11, lineHeight: 13 },
  button: { fontFamily: font.semibold, fontSize: 16, lineHeight: 20 },
} as const;

/** The palette for the phone's light or dark setting (app.json sets userInterfaceStyle to automatic). */
export function useTheme(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}
