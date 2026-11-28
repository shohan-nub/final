import "server-only";

import { unstable_cache } from "next/cache.js";
import { createPublicDataClient } from "@/lib/supabase/server";
import { PublishedVisualRepository } from "./repositories/published-visuals";
import { createPortfolioServices } from "./services/index";

export const publicThemeTag = "public-theme";
export const publicProcessColorsTag = "public-process-colors";
export const publicEmailTag = "public-email";
export const publicVisualsTag = "public-visual-overrides";

// Only public, stable values are cached. Signed URLs and authenticated clients never enter these caches.
const readAppearance = () => createPortfolioServices().settings.getPublicAppearance();
export const getPublicTheme = unstable_cache(async () => {
  const appearance = await readAppearance();
  const { primaryColor, secondaryColor, backgroundColor, textColor, accentColor, mutedTextColor, surfaceColor } = appearance;
  return { design: "design" in appearance ? appearance.design : "og" as const, primaryColor, secondaryColor, backgroundColor, textColor, accentColor, mutedTextColor, surfaceColor };
}, ["published-theme-v1"], { tags: [publicThemeTag], revalidate: false });
export const getPublicProcessColors = unstable_cache(async () => {
  const appearance = await readAppearance();
  return "processColors" in appearance ? appearance.processColors : {};
}, ["published-process-colors-v1"], { tags: [publicProcessColorsTag], revalidate: false });
export const getPublicEmail = unstable_cache(async () => (await readAppearance()).publicEmail,
  ["published-email-v1"], { tags: [publicEmailTag], revalidate: false });
export const getPublicVisualManifest = unstable_cache(
  () => new PublishedVisualRepository(createPublicDataClient()).list(),
  ["published-visual-manifest-v2"] /* v2: keyed by public slot ids */, { tags: [publicVisualsTag], revalidate: false },
);
export async function getPublishedSettings() {
  const [theme, processColors, publicEmail] = await Promise.all([getPublicTheme(), getPublicProcessColors(), getPublicEmail()]);
  return { ...theme, processColors, publicEmail };
}
