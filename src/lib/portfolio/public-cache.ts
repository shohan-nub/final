import "server-only";

import { cacheLife, cacheTag } from "next/cache.js";
import { repositorySettings, repositoryVisuals } from "./local-content";

import { publicThemeTag, publicProcessColorsTag, publicEmailTag, publicVisualsTag } from "./cache-tags";
export { publicThemeTag, publicProcessColorsTag, publicEmailTag, publicVisualsTag } from "./cache-tags";

// Preserve the existing public reader interface using repository-owned values.
const readAppearance = async () => repositorySettings;

export async function getPublishedSettings() {
  "use cache";
  cacheLife({ stale: Infinity, revalidate: Infinity, expire: Infinity });
  cacheTag(publicThemeTag, publicProcessColorsTag, publicEmailTag);

  const appearance = await readAppearance();
  const { primaryColor, secondaryColor, backgroundColor, textColor, accentColor, mutedTextColor, surfaceColor } = appearance;
  return {
    design: "design" in appearance ? appearance.design : "og" as const,
    primaryColor,
    secondaryColor,
    backgroundColor,
    textColor,
    accentColor,
    mutedTextColor,
    surfaceColor,
    processColors: "processColors" in appearance ? appearance.processColors : {},
    publicEmail: appearance.publicEmail,
  };
}

export async function getPublicTheme() {
  const settings = await getPublishedSettings();
  return {
    design: settings.design,
    primaryColor: settings.primaryColor,
    secondaryColor: settings.secondaryColor,
    backgroundColor: settings.backgroundColor,
    textColor: settings.textColor,
    accentColor: settings.accentColor,
    mutedTextColor: settings.mutedTextColor,
    surfaceColor: settings.surfaceColor,
  };
}

export async function getPublicProcessColors() {
  return (await getPublishedSettings()).processColors;
}

export async function getPublicEmail() {
  return (await getPublishedSettings()).publicEmail;
}

export async function getPublicVisualManifest() {
  "use cache";
  cacheLife({ stale: Infinity, revalidate: Infinity, expire: Infinity });
  cacheTag(publicVisualsTag);
  return repositoryVisuals;
}
