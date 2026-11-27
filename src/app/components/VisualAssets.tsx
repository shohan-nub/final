"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { readPublicApi } from "@/lib/portfolio/public-client";
import { visualChangeEvent, visualExpirySeconds, type VisualOverrides } from "@/lib/portfolio/visual-slots";

const noOverrides: VisualOverrides = {};
const VisualAssets = createContext<VisualOverrides>(noOverrides);
const VisualAssetsReady = createContext(false);
const lifetime = visualExpirySeconds * 1000;

export function useVisualAssets() {
  return useContext(VisualAssets);
}

export function useVisualAssetsReady() {
  return useContext(VisualAssetsReady);
}

export function notifyVisualChange() {
  window.dispatchEvent(new Event(visualChangeEvent));
  try {
    const channel = new BroadcastChannel(visualChangeEvent);
    channel.postMessage("saved");
    channel.close();
  } catch { /* Other tabs recheck on focus. */ }
}

export default function VisualAssetsProvider({ children }: { children: ReactNode }) {
  const [overrides, setOverrides] = useState<VisualOverrides>(noOverrides);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let request: AbortController | undefined;
    let channel: BroadcastChannel | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;

    function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const started = Date.now();
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
      void readPublicApi<VisualOverrides>("/api/site-visuals", signal).then(data => {
        if (signal.aborted) return;
        setOverrides(data);
        clearTimeout(expiry);
        expiry = setTimeout(() => {
          setOverrides(entries => Object.fromEntries(Object.entries(entries).map(([id, value]) => [
            id, { ...value, bucketChoice: undefined, url: value.url?.includes("/storage/v1/object/sign/") ? undefined : value.url },
          ])));
        }, Math.max(0, started + lifetime - Date.now()));
      }).catch(() => { /* The original artwork remains available. */ }).finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    }

    function refreshVisible() { if (!document.hidden) refresh(); }
    refresh();
    try {
      channel = new BroadcastChannel(visualChangeEvent);
      channel.addEventListener("message", refreshVisible);
    } catch { /* The visibility refresh covers browsers without BroadcastChannel. */ }
    window.addEventListener(visualChangeEvent, refresh);
    window.addEventListener("focus", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    const interval = setInterval(refreshVisible, lifetime - 60_000);
    return () => {
      request?.abort();
      clearTimeout(expiry);
      clearInterval(interval);
      channel?.close();
      window.removeEventListener(visualChangeEvent, refresh);
      window.removeEventListener("focus", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, []);

  return <VisualAssetsReady.Provider value={ready}><VisualAssets.Provider value={overrides}>{children}</VisualAssets.Provider></VisualAssetsReady.Provider>;
}
