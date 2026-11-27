import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

export type VideoState = "loading" | "ready" | "error";
const assetIdentity = (source: string) => source.includes("/storage/v1/object/sign/") ? source.split("?")[0] : source;

export function useViewportVideo(
  video: RefObject<HTMLVideoElement | null>, source: string,
  respectReducedMotion = false, fallback = source, enabled = true,
) {
  const [state, setState] = useState<VideoState>("loading");
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const playIfVisible = useRef<() => Promise<void>>(async () => {});
  const latestSource = useRef(source);
  const changeSource = useRef<() => void>(() => {});
  const retryRequest = useRef<() => void>(() => {});
  const togglePlayback = useRef<() => Promise<void>>(async () => {});
  const retry = useCallback(() => retryRequest.current(), []);

  useEffect(() => {
    latestSource.current = source;
    changeSource.current();
  }, [source]);

  useEffect(() => {
    const media = video.current;
    if (!media || !enabled) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let loadVersion = 0;
    let inView = false;
    let attached = false;
    let manuallyPaused = false;
    let observerPausePending = false;
    let resumeAt: number | undefined;
    let lastPlaybackTime = 0;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const attempted = new Set<string>();
    const panel = media.closest(".workflow-showreel");
    const visible = () => inView && !document.hidden;
    const canPlay = () => visible() && !panel?.hasAttribute("inert") && !(respectReducedMotion && motion.matches);
    const updateState = (next: VideoState) => {
      if (disposed) return;
      setState(next);
      media.dataset.playbackState = next;
      media.toggleAttribute("data-unavailable", next === "error");
      if (next === "error") media.dataset.unavailable = "true";
    };
    const pauseForVisibility = () => {
      if (media.paused) return;
      observerPausePending = true;
      media.pause();
    };
    const requestPlay = async () => {
      if (!canPlay() || manuallyPaused || disposed) return;
      const version = loadVersion;
      try {
        await media.play();
        if (disposed || version !== loadVersion) return;
        if (media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) updateState("ready");
      } catch (error) {
        // A rejected play() from an expired URL must not mark its replacement as failed.
        if (disposed || version !== loadVersion) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        // Network/decoding errors are recovered by the media error listener.
        if (error instanceof DOMException && error.name === "NotAllowedError") setAutoplayBlocked(true);
        else if (!media.error && canPlay()) updateState("error");
        throw error;
      }
    };
    playIfVisible.current = requestPlay;
    const attach = (next: string, preservePosition = true) => {
      loadVersion++;
      clearTimeout(timeout);
      resumeAt = preservePosition ? media.currentTime || lastPlaybackTime : undefined;
      if (!preservePosition) lastPlaybackTime = 0;
      // Preserve an explicit user pause while signed URLs are renewed.
      // A source replacement must not be mistaken for a user's pause.
      observerPausePending = true;
      attempted.add(next);
      attached = true;
      updateState("loading");
      delete media.dataset.ready;
      media.src = next;
      media.load();
      armTimeout();
      if (canPlay()) void requestPlay().catch(() => {});
    };
    const armTimeout = () => {
      clearTimeout(timeout);
      timeout = undefined;
      if (!visible() || media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
      timeout = setTimeout(() => {
        timeout = undefined;
        if (visible() && media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) onError();
      }, 15000);
    };
    const onError = (event?: Event) => {
      if (disposed || event && !media.error) return;
      clearTimeout(timeout);
      timeout = undefined;
      const next = [latestSource.current, fallback].find(candidate => !attempted.has(candidate));
      if (next) attach(next);
      else updateState("error");
    };
    const onMetadata = () => {
      observerPausePending = false;
      if (resumeAt !== undefined && Number.isFinite(media.duration)) {
        media.currentTime = resumeAt < media.duration ? resumeAt : 0;
      }
      resumeAt = undefined;
      if (canPlay()) void requestPlay().catch(() => {});
    };
    const onReady = () => {
      if (media.error || media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      clearTimeout(timeout);
      timeout = undefined;
      media.dataset.ready = "true";
      updateState("ready");
    };
    const syncPlayback = () => {
      if (visible() && !attached) {
        attach(latestSource.current, false);
        return;
      }
      if (visible() && media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !timeout) armTimeout();
      if (!visible()) { clearTimeout(timeout); timeout = undefined; }
      if (!canPlay()) pauseForVisibility();
      else if (media.paused && media.dataset.playbackState !== "error") void requestPlay().catch(() => {});
    };
    changeSource.current = () => {
      if (!attached || media.getAttribute("src") === latestSource.current) return;
      const previous = media.getAttribute("src") ?? "";
      const preserve = previous === fallback || latestSource.current === fallback
        || assetIdentity(previous) === assetIdentity(latestSource.current);
      attempted.clear();
      attach(latestSource.current, preserve);
    };
    togglePlayback.current = async () => {
      if (media.paused) {
        manuallyPaused = false;
        await requestPlay();
      } else {
        manuallyPaused = true;
        media.pause();
      }
    };
    retryRequest.current = () => {
      attempted.clear();
      attach(latestSource.current);
    };
    const onPause = () => {
      if (!observerPausePending && canPlay() && !media.error && !media.ended) manuallyPaused = true;
      observerPausePending = false;
    };
    const onPlay = () => {
      setAutoplayBlocked(false);
      if (canPlay()) manuallyPaused = false;
      else pauseForVisibility();
    };
    const recordTime = () => {
      if (!media.error && media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) lastPlaybackTime = media.currentTime;
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .2;
      syncPlayback();
    }, { threshold: .2 });
    const panelObserver = panel && new MutationObserver(syncPlayback);
    if (panel && panelObserver) panelObserver.observe(panel, { attributeFilter: ["inert"] });
    media.addEventListener("pause", onPause);
    media.addEventListener("play", onPlay);
    media.addEventListener("error", onError);
    media.addEventListener("loadedmetadata", onMetadata);
    media.addEventListener("loadeddata", onReady);
    media.addEventListener("timeupdate", recordTime);
    document.addEventListener("visibilitychange", syncPlayback);
    if (respectReducedMotion) motion.addEventListener("change", syncPlayback);
    observer.observe(media);
    return () => {
      disposed = true;
      loadVersion++;
      observer.disconnect();
      panelObserver?.disconnect();
      clearTimeout(timeout);
      media.removeEventListener("pause", onPause);
      media.removeEventListener("play", onPlay);
      media.removeEventListener("error", onError);
      media.removeEventListener("loadedmetadata", onMetadata);
      media.removeEventListener("loadeddata", onReady);
      media.removeEventListener("timeupdate", recordTime);
      document.removeEventListener("visibilitychange", syncPlayback);
      if (respectReducedMotion) motion.removeEventListener("change", syncPlayback);
      playIfVisible.current = async () => {};
      changeSource.current = () => {};
      togglePlayback.current = async () => {};
      retryRequest.current = () => {};
      media.pause();
    };
  }, [video, fallback, respectReducedMotion, enabled]);
  return { playIfVisible, state, retry, togglePlayback, autoplayBlocked };
}
