"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { repositorySettings } from "@/lib/portfolio/local-content";
import { colorKeys, defaultThemeColors, isDarkBackground, parseThemeColors, themeVariables, type ThemeDesign } from "@/lib/portfolio/theme";
import { parseProcessCardColors } from "@/lib/portfolio/process-colors";
import type { SiteSettings } from "@/lib/portfolio/types";

function readTheme(settings: SiteSettings & { design?: ThemeDesign; processColors?: unknown }) {
  return {
    colors: parseThemeColors(settings) ?? defaultThemeColors,
    design: settings.design === "modern" ? "modern" as const : "og" as const,
    processColors: parseProcessCardColors(settings.processColors),
    publicEmail: settings.publicEmail,
    source: "default" as const,
    loading: false,
    readFailed: false,
  };
}

const PublicSettings = createContext<{ theme: ReturnType<typeof readTheme> } | null>(null);

export function useSharedSiteTheme() {
  const context = useContext(PublicSettings);
  if (!context) throw new Error("The site theme provider is missing.");
  return context;
}

export function usePublicEmail() {
  return useSharedSiteTheme().theme.publicEmail;
}

export function usePublicSiteSettings() {
  const { colors, publicEmail } = useSharedSiteTheme().theme;
  return { ...colors, publicEmail };
}

export default function PublicSiteSettings({ children, initialSettings }: {
  children: ReactNode;
  initialSettings: (SiteSettings & { design?: ThemeDesign; processColors?: unknown }) | null;
}) {
  const theme = useMemo(() => readTheme(initialSettings ?? repositorySettings), [initialSettings]);

  useEffect(() => {
    const root = document.documentElement;
    const { colors, design } = theme;
    root.toggleAttribute("data-og-theme", design === "og");
    for (const key of colorKeys) root.style.setProperty(themeVariables[key], colors[key]);
    root.toggleAttribute("data-custom-site-theme", colorKeys.some(key => colors[key] !== defaultThemeColors[key]));
    root.toggleAttribute("data-dark-site-theme", isDarkBackground(colors.backgroundColor));
    root.style.setProperty("--theme-on-secondary", isDarkBackground(colors.secondaryColor) ? "#fff" : "#000");
  }, [theme]);

  return <PublicSettings.Provider value={{ theme }}>{children}</PublicSettings.Provider>;
}
