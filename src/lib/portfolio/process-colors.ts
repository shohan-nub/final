import { hasReadableText, validHex, type ThemeDesign } from "./theme";
import type { WebsiteColors } from "./management-types";

export const processCardIds = ["research", "strategy", "design", "launch"] as const;
export type ProcessCardId = (typeof processCardIds)[number];

export const processColorFields = [
  ["background", "Card Background Color"],
  ["text", "Heading and Text Color"],
  ["panel", "Visual Panel Background Color"],
  ["start", "Visual Panel Gradient Start Color"],
  ["end", "Visual Panel Gradient End Color"],
  ["accent", "Accent Color"],
] as const;

export type ProcessColorKey = (typeof processColorFields)[number][0];
export type ProcessColors = Partial<Record<ProcessColorKey, string>>;
export type ProcessCardColors = Partial<Record<ProcessCardId, ProcessColors>>;

export const localProcessCardsKey = "sparklab-local-process-cards-v1";

export const designPalette = {
  young: ["#a83758", "#de625c", "#f3a15f", "#63314d"],
  even: ["#b53b36", "#f28a4d", "#de6e64", "#79332c"],
  old: ["#992d4a", "#d85a43", "#eca166", "#5e293e"],
} satisfies Record<string, [string, string, string, string]>;

export const processVisualDefaults = {
  research: { panel: "#fff1e3", start: "#ffe8cf", end: "#f2b3a3", accent: "#b6583a" },
  design: { panel: designPalette.even[3], start: designPalette.even[0], end: designPalette.even[1], accent: designPalette.even[2] },
  launch: { panel: "#fff1e3", start: "#f9d2b9", end: "#f3ae9a", accent: "#b6583b" },
} as const;

export function processCardDefaults(id: ProcessCardId, theme: WebsiteColors, design: ThemeDesign = "modern") {
  // The picker needs six-digit hex. Reset removes overrides so CSS keeps its original precision.
  const background = design === "og" ? "#fffdf8" : "#" + [1, 3, 5].map(offset => Math.round(
    parseInt(theme.surfaceColor.slice(offset, offset + 2), 16) * .64 +
    parseInt(theme.backgroundColor.slice(offset, offset + 2), 16) * .36,
  ).toString(16).padStart(2, "0")).join("");
  const bridge = design === "og" ? "#fffaf3" : background;
  const visual = id === "strategy"
    ? { panel: bridge, start: bridge, end: bridge, accent: "#b9562d" }
    : processVisualDefaults[id];
  return { background, text: theme.textColor, ...visual };
}

export function parseProcessCardColors(input: unknown): ProcessCardColors {
  const result: ProcessCardColors = {};
  if (!input || typeof input !== "object") return result;
  for (const id of processCardIds) {
    const item = (input as Record<string, unknown>)[id];
    if (!item || typeof item !== "object") continue;
    const colors: ProcessColors = {};
    for (const [key] of processColorFields) {
      const value = (item as Record<string, unknown>)[key];
      if (validHex(value)) colors[key] = value.toLowerCase();
    }
    if (Object.keys(colors).length > 0) result[id] = colors;
  }
  return result;
}

export function processTextColor(text: string, background: string) {
  if (hasReadableText(text, background)) return text;
  return hasReadableText("#000000", background) ? "#000000" : "#ffffff";
}
