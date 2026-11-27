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

export type ThemeCollection = "classic" | "colorful";
export type ThemePreset = { name: string; colors: WebsiteColors; design?: ThemeDesign; collection?: ThemeCollection; mood?: string };

// The seven colors are the whole public theme: buttons, hover states, links, cards,
// CTAs, gradients and process cards are all derived from them in the site CSS.
// Every colorful preset keeps body and muted text at 4.5:1 or better on the
// background and surface, button text at 4.5:1 on the secondary color, and the
// primary accent at 3:1 or better on the background (see tests/theme-presets.test.mjs).
export const colorfulThemes: ThemePreset[] = [
  { name: "Aurora Violet", mood: "Violet, lavender and turquoise", colors: palette("#7b4fe0", "#0e7f7c", "#fbf9ff", "#211a3a", "#dcf5f2", "#5f5780", "#eeeafb") },
  { name: "Oceanic Teal", mood: "Deep teal, aqua and warm gold", colors: palette("#0d8a86", "#0b5459", "#f4faf9", "#0f2c2e", "#f7e7bd", "#486767", "#e2efed") },
  { name: "Sunset Coral", mood: "Coral, peach and golden yellow", colors: palette("#e85a45", "#b23a2a", "#fff7f1", "#3a1e19", "#ffe6a3", "#80524a", "#fbe6dc") },
  { name: "Emerald Luxe", mood: "Emerald, soft green and champagne", colors: palette("#2fbf87", "#d8b66d", "#0b1d17", "#f4efe1", "#1d4134", "#b3c2b5", "#13302a") },
  { name: "Midnight Sapphire", mood: "Sapphire, royal blue and cyan", colors: palette("#3d7ff2", "#26c5e6", "#0a1431", "#eef3ff", "#1b2f66", "#a7b5db", "#13214b") },
  { name: "Rose Quartz", mood: "Rose, soft blush and purple", colors: palette("#d4467a", "#8b3fa3", "#fff8fa", "#33182a", "#fbdfea", "#7a5167", "#f8e7ee") },
  { name: "Amber Atelier", mood: "Amber, warm orange and deep teal", colors: palette("#c47212", "#1d5a5c", "#fffaf0", "#1f2a2a", "#fde4bf", "#5b625c", "#f4ead6") },
  { name: "Arctic Cyan", mood: "Cyan, ice blue and cool violet", colors: palette("#0895b2", "#6450c8", "#f6fbff", "#0f2333", "#dcf2fa", "#4a6376", "#e5f0f7") },
  { name: "Forest & Clay", mood: "Forest green, sage and terracotta", colors: palette("#bf5c36", "#2e5a3b", "#f8f6ee", "#1c2a1e", "#e1ead4", "#5a6556", "#ebebdd") },
  { name: "Electric Indigo", mood: "Electric indigo, purple and pink", colors: palette("#ff4f9f", "#6a55ff", "#100b2a", "#f6f2ff", "#181140", "#b8aee0", "#1d1648") },
].map(theme => ({ ...theme, collection: "colorful" as const }));

export const themes: ThemePreset[] = [
  { name: "Ocean Blue", colors: defaultColors },
  { name: "Midnight Dark", colors: palette("#8ca3ff", "#bccaff", "#131726", "#f4f5ff", "#263248", "#a6b1cb", "#202638") },
  { name: "Minimal Light", colors: palette("#383d47", "#292d34", "#ffffff", "#1c2027", "#e9edf2", "#626b78", "#f3f5f7") },
  { name: "Modern Purple", colors: palette("#793bd5", "#6130a9", "#fdfaff", "#241734", "#ede2fa", "#6d5e7e", "#f4edf9") },
  { name: "Emerald Green", colors: palette("#16835f", "#126a50", "#f7fcf9", "#153026", "#dff4e8", "#536c60", "#edf6f0") },
  { name: "OG Theme", colors: ogThemeColors, design: "og" },
  { name: "Sunset Orange", colors: palette("#da5630", "#a63827", "#fff8f3", "#382219", "#ffe0ca", "#805c4d", "#f9eae0") },
  ...colorfulThemes,
];
