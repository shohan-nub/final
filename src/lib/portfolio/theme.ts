import type { WebsiteColors } from "./management-types";

export const colorColumns = {
  primaryColor: "primary_color",
  secondaryColor: "secondary_color",
  backgroundColor: "background_color",
  textColor: "text_color",
  accentColor: "accent_color",
  mutedTextColor: "muted_text_color",
  surfaceColor: "surface_color",
} as const;

export const themeVariables = {
  primaryColor: "--theme-orange",
  secondaryColor: "--theme-deep",
  backgroundColor: "--theme-bg",
  textColor: "--theme-ink",
  accentColor: "--theme-tint",
  mutedTextColor: "--theme-muted",
  surfaceColor: "--theme-ash",
} as const satisfies Record<keyof WebsiteColors, string>;

export const colorKeys = Object.keys(colorColumns) as (keyof WebsiteColors)[];
export const defaultThemeColors: WebsiteColors = {
  primaryColor: "#d96b32",
  secondaryColor: "#b9562d",
  backgroundColor: "#fffcf8",
  textColor: "#242321",
  accentColor: "#fff0e5",
  mutedTextColor: "#77716b",
  surfaceColor: "#f0ede8",
};
export const validHex = (value: unknown): value is string =>
  typeof value === "string" && value.length === 7 && /^#[0-9a-f]{6}$/i.test(value);
export type ThemeDesign = "modern" | "og";
// Original global palette from SparkLab main at 943c35b.
export const ogThemeColors: WebsiteColors = {
  primaryColor: "#d96b32",
  secondaryColor: "#b9562d",
  backgroundColor: "#fffcf8",
  textColor: "#242321",
  accentColor: "#fff0e5",
  mutedTextColor: "#77716b",
  surfaceColor: "#f0ede8",
};

export function parseThemePreference(input: unknown) {
  const colors = parseThemeColors(input);
  if (!colors) return null;
  const design: ThemeDesign = (input as { design?: unknown }).design === "og" ? "og" : "modern";
  return { colors, design };
}

export const themeChangeChannel = "sparklab-site-theme";
export const localThemeStorageKey = "sparklab-local-theme-v1";

export function parseThemeColors(input: unknown): WebsiteColors | null {
  if (!input || typeof input !== "object") return null;
  const values = input as Record<string, unknown>;
  if (!colorKeys.every(key => validHex(values[key]))) return null;
  return readThemeColors(values as WebsiteColors);
}

export function isThemeLoopback(hostname: string) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}

export function readThemeColors(settings: WebsiteColors): WebsiteColors {
  const colors = { ...defaultThemeColors };
  for (const key of colorKeys) {
    if (validHex(settings[key])) colors[key] = settings[key].toLowerCase();
  }
  return colors;
}

function luminance(hex: string) {
  const values = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
}

export function isDarkBackground(hex: string) {
  return luminance(hex) < .18;
}

export function hasReadableThemeText(colors: WebsiteColors) {
  return [colors.textColor, colors.mutedTextColor].every(text =>
    [colors.backgroundColor, colors.surfaceColor].every(surface => hasReadableText(text, surface)));
}

export function hasReadableText(text: string, background: string) {
  const a = luminance(text);
  const b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5;
}
