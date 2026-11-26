"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { readPublicApi } from "@/lib/portfolio/public-client";
import type { WebsiteColors } from "@/lib/portfolio/management-types";
import { colorKeys, defaultThemeColors, isDarkBackground, isThemeLoopback, localThemeStorageKey, parseThemeColors, parseThemePreference, themeChangeChannel, themeVariables, type ThemeDesign } from "@/lib/portfolio/theme";
import { parseProcessCardColors, type ProcessCardColors } from "@/lib/portfolio/process-colors";
import type { SiteSettings } from "@/lib/portfolio/types";

type ThemeSource = "default" | "browser" | "server";
type ThemeState = { colors: WebsiteColors; design: ThemeDesign; processColors?: ProcessCardColors; source: ThemeSource; publicEmail: string | null; loading: boolean; readFailed: boolean };
const defaultEmail = "heysparklab@gmail.com";
const initial: ThemeState = { colors: defaultThemeColors, design: "og", source: "default", publicEmail: defaultEmail, loading: true, readFailed: false };
const PublicSettings = createContext<{
  theme: ThemeState; canSaveLocally: boolean; refresh: () => void;
  applyProcessColors: (processColors: ProcessCardColors) => void;
  applySaved: (colors: WebsiteColors, source: "browser" | "server", design: ThemeDesign) => void;
} | null>(null);

const noopSubscribe = () => () => {};
const serverSnapshot = () => false;
const browserSnapshot = () => process.env.NODE_ENV === "development" && isThemeLoopback(window.location.hostname);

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

function readBrowserTheme(allowed: boolean) {
  if (!allowed) return null;
  try { return parseThemePreference(JSON.parse(localStorage.getItem(localThemeStorageKey) ?? "null")); }
  catch { return null; }
}

export default function PublicSiteSettings({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(initial);
  const [preview, setPreview] = useState<ReturnType<typeof parseThemePreference>>(null);
  const request = useRef<AbortController | undefined>(undefined);
  const canSaveLocally = useSyncExternalStore(noopSubscribe, browserSnapshot, serverSnapshot);

  const refresh = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const local = browserSnapshot();
    const saved = readBrowserTheme(local);
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      if (saved) setTheme(current => ({ ...current, ...saved, source: "browser", loading: false }));
    });

    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void readPublicApi<SiteSettings & { design?: ThemeDesign; processColors?: unknown }>("/api/settings", signal).then(data => {
      if (controller.signal.aborted) return;
      const serverTheme = parseThemeColors(data);
      if (!serverTheme) throw new Error("The settings service returned an incomplete palette.");
      const localTheme = data.design === undefined ? readBrowserTheme(local) : null;
      const email = data.publicEmail;
      setTheme({
        colors: localTheme?.colors ?? serverTheme,
        design: localTheme?.design ?? (data.design === "modern" ? "modern" : "og"),
        processColors: data.processColors !== undefined ? parseProcessCardColors(data.processColors) : undefined,
        source: localTheme ? "browser" : "server",
        publicEmail: email === null || (typeof email === "string"
          && /^[^\s@\u0000-\u001f]+@[^\s@\u0000-\u001f]+\.[^\s@\u0000-\u001f]+$/.test(email)) ? email : defaultEmail,
        loading: false,
        readFailed: false,
      });
    }).catch(() => {
      if (controller.signal.aborted) return;
      const localTheme = readBrowserTheme(local);
      setTheme(current => ({
        ...current, colors: localTheme?.colors ?? current.colors, design: localTheme?.design ?? current.design, source: localTheme ? "browser" : current.source,
        loading: false, readFailed: true,
      }));
    });
  }, []);

  function applySaved(colors: WebsiteColors, source: "browser" | "server", design: ThemeDesign) {
    request.current?.abort();
    setTheme(current => ({ ...current, colors, design, source, loading: false, readFailed: false }));
    notifyThemeSaved();
  }

  function applyProcessColors(processColors: ProcessCardColors) {
    request.current?.abort();
    setTheme(current => ({ ...current, processColors }));
    notifyThemeSaved();
  }

  function notifyThemeSaved() {
    try {
      const channel = new BroadcastChannel(themeChangeChannel);
      channel.postMessage("saved");
      channel.close();
    } catch { /* Browser saves also synchronize through the storage event. */ }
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
    function storageChanged(event: StorageEvent) {
      if (event.key === localThemeStorageKey || event.key === null) refresh();
    }
    refresh();
    try {
      channel = new BroadcastChannel(themeChangeChannel);
      channel.addEventListener("message", refresh);
    } catch { /* Focus changes and storage events also refresh the theme. */ }
    window.addEventListener("storage", storageChanged);
    window.addEventListener(themeChangeChannel, refresh);
    window.addEventListener("pageshow", refreshVisible);
    window.addEventListener("online", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    const interval = setInterval(refreshVisible, 30_000);
    return () => {
      request.current?.abort();
      channel?.close();
      window.removeEventListener("storage", storageChanged);
      window.removeEventListener(themeChangeChannel, refresh);
      window.removeEventListener("pageshow", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
      clearInterval(interval);
    };
  }, [refresh]);

  return <PublicSettings.Provider value={{ theme: activeTheme, canSaveLocally, refresh, applySaved, applyProcessColors }}>{children}</PublicSettings.Provider>;
}
