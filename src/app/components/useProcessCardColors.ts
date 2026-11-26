"use client";

import { useMemo, useSyncExternalStore } from "react";
import { localProcessCardsKey, parseProcessCardColors } from "@/lib/portfolio/process-colors";
import { isThemeLoopback } from "@/lib/portfolio/theme";
import { useSharedSiteTheme } from "./PublicSiteSettings";

const serverSnapshot = () => null;

function canUseLocalPreview() {
  return process.env.NODE_ENV === "development" && isThemeLoopback(window.location.hostname);
}

function snapshot() {
  if (!canUseLocalPreview()) return null;
  try { return localStorage.getItem(localProcessCardsKey); }
  catch { return null; }
}

function subscribe(refresh: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === localProcessCardsKey || event.key === null) refresh();
  };
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener("storage", storage);
  };
}

export function useProcessCardColors() {
  const { theme } = useSharedSiteTheme();
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const browser = useMemo(() => {
    try { return parseProcessCardColors(JSON.parse(raw ?? "null")); }
    catch { return {}; }
  }, [raw]);
  return theme.processColors ?? browser;
}

