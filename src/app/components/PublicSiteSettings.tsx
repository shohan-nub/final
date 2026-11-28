"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readPublicApi } from "@/lib/portfolio/public-client";
import type { WebsiteColors } from "@/lib/portfolio/management-types";
import { colorKeys, defaultThemeColors, isDarkBackground, parseThemeColors, parseThemePreference, themeChangeChannel, themeVariables, type ThemeDesign } from "@/lib/portfolio/theme";
import { parseProcessCardColors, type ProcessCardColors } from "@/lib/portfolio/process-colors";
import type { SiteSettings } from "@/lib/portfolio/types";
import { contact } from "@/lib/site-config";

type ThemeSource = "default" | "server";
type ThemeState = { colors: WebsiteColors; design: ThemeDesign; processColors?: ProcessCardColors; source: ThemeSource; publicEmail: string | null; loading: boolean; readFailed: boolean };
const defaultEmail = contact.email;
const initial: ThemeState = { colors: defaultThemeColors, design: "og", source: "default", publicEmail: defaultEmail, loading: true, readFailed: false };
const PublicSettings = createContext<{
  theme: ThemeState; refresh: () => void;
  applyProcessColors: (processColors: ProcessCardColors) => void;
  applySaved: (colors: WebsiteColors, source: "server", design: ThemeDesign) => void;
} | null>(null);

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

export default function PublicSiteSettings({ children, initialSettings }: { children: ReactNode; initialSettings: (SiteSettings & { design?: ThemeDesign; processColors?: unknown }) | null }) {
  const [theme, setTheme] = useState<ThemeState>(() => {
    const colors = parseThemeColors(initialSettings);
    return colors && initialSettings ? { colors, design: initialSettings.design === "modern" ? "modern" : "og",
      processColors: parseProcessCardColors(initialSettings.processColors), source: "server", publicEmail: initialSettings.publicEmail,
      loading: false, readFailed: false } : initial;
  });
  const [preview, setPreview] = useState<ReturnType<typeof parseThemePreference>>(null);
  const request = useRef<AbortController | undefined>(undefined);

  const refresh = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void readPublicApi<SiteSettings & { design?: ThemeDesign; processColors?: unknown }>("/api/settings", signal).then(data => {
      if (controller.signal.aborted) return;
      const serverTheme = parseThemeColors(data);
      if (!serverTheme) throw new Error("The settings service returned an incomplete palette.");
      const email = data.publicEmail;
      setTheme({
        colors: serverTheme,
        design: data.design === "modern" ? "modern" : "og",
        processColors: data.processColors !== undefined ? parseProcessCardColors(data.processColors) : undefined,
        source: "server",
        publicEmail: email === null || (typeof email === "string"
          && /^[^\s@\u0000-\u001f]+@[^\s@\u0000-\u001f]+\.[^\s@\u0000-\u001f]+$/.test(email)) ? email : defaultEmail,
        loading: false,
        readFailed: false,
      });
    }).catch(() => {
      if (controller.signal.aborted) return;
      setTheme(current => ({
        ...current,
        loading: false, readFailed: true,
      }));
    });
  }, []);

  function applySaved(colors: WebsiteColors, source: "server", design: ThemeDesign) {
    request.current?.abort();
    setTheme(current => ({ ...current, colors, design, source, loading: false, readFailed: false }));
    notifyThemeSaved();
    refresh();
  }

  function applyProcessColors(processColors: ProcessCardColors) {
    request.current?.abort();
    setTheme(current => ({ ...current, processColors }));
    notifyThemeSaved();
    refresh();
  }

  function notifyThemeSaved() {
    try {
      const channel = new BroadcastChannel(themeChangeChannel);
      channel.postMessage("saved");
      channel.close();
    } catch { /* Other tabs refresh when they become visible. */ }
  }

  useEffect(() => {
    function previewMessage(event: MessageEvent) {
      if (window.parent === window || event.source !== window.parent || event.origin !== location.origin ||
          location.hash !== "#appearance-preview" || event.data?.type !== "sparklab-appearance-preview") return;
      const preference = parseThemePreference(event.data.preference);
      if (preference) setPreview(preference);
    }
    window.addEventListener("message", previewMessage);
    if (window.parent !== window && location.hash === "#appearance-preview") {
      window.parent.postMessage("sparklab-appearance-ready", location.origin);
    }
    return () => window.removeEventListener("message", previewMessage);
  }, []);

  const activeTheme = useMemo(() => preview ? { ...theme, ...preview, loading: false } : theme, [preview, theme]);

  useEffect(() => {
    if (activeTheme.loading) return;
    const root = document.documentElement;
    const { colors, design } = activeTheme;
    root.toggleAttribute("data-og-theme", design === "og");
    for (const key of colorKeys) root.style.setProperty(themeVariables[key], colors[key]);
    root.toggleAttribute("data-custom-site-theme", colorKeys.some(key => colors[key] !== defaultThemeColors[key]));
    root.toggleAttribute("data-dark-site-theme", isDarkBackground(colors.backgroundColor));
    root.style.setProperty("--theme-on-secondary", isDarkBackground(colors.secondaryColor) ? "#fff" : "#000");
  }, [activeTheme]);

  useEffect(() => {
    let channel: BroadcastChannel | undefined;
    function refreshVisible() { if (!document.hidden) refresh(); }
    if (!initialSettings) refresh();
    try {
      channel = new BroadcastChannel(themeChangeChannel);
      channel.addEventListener("message", refresh);
    } catch { /* Visibility changes also refresh the theme. */ }
    window.addEventListener(themeChangeChannel, refresh);
    window.addEventListener("pageshow", refreshVisible);
    window.addEventListener("online", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      request.current?.abort();
      channel?.close();
      window.removeEventListener(themeChangeChannel, refresh);
      window.removeEventListener("pageshow", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [refresh, initialSettings]);

  return <PublicSettings.Provider value={{ theme: activeTheme, refresh, applySaved, applyProcessColors }}>{children}</PublicSettings.Provider>;
}
