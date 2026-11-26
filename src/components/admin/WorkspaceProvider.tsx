"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { applyPreviewAction, loadPublicPreview, PreviewConflict, readPreview, refreshPreviewCovers, sample, savePreview, type Action, type Workspace } from "./workspace";

export type Notice = { message: string; error?: boolean };
const WorkspaceContext = createContext<{
  data: Workspace; ready: boolean; commit: (action: Action, reportError?: (message: string) => void) => boolean;
  notice: Notice | null; dismiss: () => void;
} | null>(null);

export default function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(sample);
  const [ready, setReady] = useState(false);
  const current = useRef(sample);
  const revision = useRef(0);
  const edited = useRef(false);
  const pending = useRef(Promise.resolve());
  const [notice, setNotice] = useState<Notice | null>(null);
  const version = useRef(0);

  useEffect(() => {
    const request = new AbortController();
    void (async () => {
      const saved = await readPreview().catch(() => undefined);
      if (request.signal.aborted || edited.current) return;
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(4500)]);
      const next = saved?.workspace ?? await loadPublicPreview(signal).catch(() => sample);
      if (!request.signal.aborted && !edited.current) {
        current.current = next;
        revision.current = saved?.revision ?? 0;
        setData(next);
        setReady(true);
      }
      if (!saved || request.signal.aborted || edited.current) return;
      const refreshed = await refreshPreviewCovers(saved.workspace, signal);
      if (refreshed !== saved.workspace && !request.signal.aborted && !edited.current) {
        current.current = refreshed;
        setData(refreshed);
      }
    })().catch(() => {});
    return () => request.abort();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function commit(action: Action, reportError?: (message: string) => void) {
    try {
      if (!ready) throw new Error("The browser preview is still loading.");
      const { data: next, message } = applyPreviewAction(current.current, action);
      const request = ++version.current;
      edited.current = true;
      current.current = next;
      setData(next);
      pending.current = pending.current.then(async () => {
        try {
          revision.current = await savePreview(next, revision.current);
          if (request === version.current) setNotice({ message: message + " in this browser preview." });
        } catch (error) {
          const message = error instanceof PreviewConflict
            ? "Another tab saved changes. Reload to restore its version. Your latest edit is only in this tab."
            : "Updated in this tab. Browser storage could not save it.";
          if (request === version.current) setNotice({ message, error: true });
        }
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The preview change could not be made.";
      if (reportError) reportError(message);
      else setNotice({ message, error: true });
      return false;
    }
  }

  return <WorkspaceContext.Provider value={{ data, ready, commit, notice, dismiss: () => setNotice(null) }}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("The admin preview requires a workspace.");
  return workspace;
}
