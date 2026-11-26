import type { WebsiteColors } from "@/lib/portfolio/management-types";
import { defaultThemeColors, ogThemeColors, type ThemeDesign } from "@/lib/portfolio/theme";
export { validHex } from "@/lib/portfolio/theme";

export const colorFields = [
  ["primaryColor", "Primary"], ["secondaryColor", "Secondary"], ["backgroundColor", "Background"],
  ["textColor", "Text"], ["accentColor", "Accent"], ["mutedTextColor", "Muted text"], ["surfaceColor", "Surface"],
] as const satisfies readonly [keyof WebsiteColors, string][];

const palette = (primaryColor: string, secondaryColor: string, backgroundColor: string, textColor: string, accentColor: string, mutedTextColor: string, surfaceColor: string): WebsiteColors =>
  ({ primaryColor, secondaryColor, backgroundColor, textColor, accentColor, mutedTextColor, surfaceColor });

export const defaultColors = defaultThemeColors;

export const themes: { name: string; colors: WebsiteColors; design?: ThemeDesign }[] = [
  { name: "Ocean Blue", colors: defaultColors },
  { name: "Midnight Dark", colors: palette("#8ca3ff", "#bccaff", "#131726", "#f4f5ff", "#263248", "#a6b1cb", "#202638") },
  { name: "Minimal Light", colors: palette("#383d47", "#292d34", "#ffffff", "#1c2027", "#e9edf2", "#626b78", "#f3f5f7") },
  { name: "Modern Purple", colors: palette("#793bd5", "#6130a9", "#fdfaff", "#241734", "#ede2fa", "#6d5e7e", "#f4edf9") },
  { name: "Emerald Green", colors: palette("#16835f", "#126a50", "#f7fcf9", "#153026", "#dff4e8", "#536c60", "#edf6f0") },
  { name: "OG Theme", colors: ogThemeColors, design: "og" },
  { name: "Sunset Orange", colors: palette("#da5630", "#a63827", "#fff8f3", "#382219", "#ffe0ca", "#805c4d", "#f9eae0") },
];

