import { contact } from "@/lib/site-config";
import { defaultThemeColors, type ThemeDesign } from "./theme";
import type { ProcessCardColors } from "./process-colors";
import type { SiteSettings } from "./types";
import type { VisualOverrides } from "./visual-slots";

// The repository layout/provider defaults are the approved baseline. These are
// not recovered database settings. Keep the existing CSS and palette unchanged.
export const repositorySettings: SiteSettings & { design: ThemeDesign; processColors: ProcessCardColors } = {
  ...defaultThemeColors,
  design: "og",
  processColors: {},
  publicEmail: contact.email,
};

// No published replacement was verified. Existing components retain their
// bundled media and generic labels; unknown uploads and links are not invented.
export const repositoryVisuals: VisualOverrides = {};
