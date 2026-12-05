"use client";

import { type TransitionEvent, useEffect, useRef, useState } from "react";
import serviceStyles from "./ServiceOverview.module.css";
import ConsultationVisual from "./ConsultationVisual";
import consultationStyles from "./ConsultationVisual.module.css";
import soundStyles from "./ShowreelSound.module.css";
import { useViewportVideo, type VideoState } from "./useViewportVideo";
import { showreelSlot, overviewVideoSlot, aiBackgroundSlot } from "@/lib/portfolio/visual-slots";
import { useVisualAssets, useVisualAssetsReady } from "./VisualAssets";

const serviceDevelopmentBackgroundUrl = "/media/uploads/102fb2bc-2b0a-47eb-a4b8-bc10a9739f4b/83d6c58e-0b91-4c59-953b-f0aa4eb710d3.mp4";

export function AiBackgroundVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const source = useVisualAssets()[aiBackgroundSlot]?.url;
  useEffect(() => {
    const media = video.current;
    if (!media || !source) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const sync = () => {
      if (motion.matches || !visible || document.hidden) { media.pause(); if (motion.matches) { media.removeAttribute("src"); media.load(); } return; }
      if (media.getAttribute("src") !== source) { media.src = source; media.load(); }
      void media.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: .1 });
    observer.observe(media); sync(); motion.addEventListener("change", sync); document.addEventListener("visibilitychange", sync);
    return () => { observer.disconnect(); motion.removeEventListener("change", sync); document.removeEventListener("visibilitychange", sync); media.pause(); };
  }, [source]);
  return source ? <video ref={video} className={serviceStyles.aiBackgroundVideo} muted loop playsInline preload="none" aria-hidden="true" /> : null;
}

export function ServiceDevelopmentBackgroundVideo() {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const media = video.current;
    if (!media) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const sync = () => {
      if (motion.matches || !visible || document.hidden) { media.pause(); if (motion.matches) { media.removeAttribute("src"); media.load(); } return; }
      if (media.getAttribute("src") !== serviceDevelopmentBackgroundUrl) { media.src = serviceDevelopmentBackgroundUrl; media.load(); }
      void media.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: .1 });
    observer.observe(media); sync(); motion.addEventListener("change", sync); document.addEventListener("visibilitychange", sync);
    return () => { observer.disconnect(); motion.removeEventListener("change", sync); document.removeEventListener("visibilitychange", sync); media.pause(); };
  }, []);
  return <video ref={video} className={serviceStyles.developmentBackgroundVideo} muted loop playsInline preload="none" aria-hidden="true" />;
}

function VideoStatus({ state, retry, autoplayBlocked, play }: { state: VideoState; retry: () => void; autoplayBlocked?: boolean; play?: () => void }) {
  if (state === "ready" && !autoplayBlocked) return null;
  return <span className="video-status" data-state={state === "ready" ? "blocked" : state} role="status">
    {state !== "ready" && <span>{state === "loading" ? "Loading video..." : "Video unavailable"}</span>}
    {state === "ready" && autoplayBlocked && <button type="button" onClick={event => { event.stopPropagation(); play?.(); }}>Play video</button>}
    {state === "error" && <button type="button" onClick={event => { event.stopPropagation(); retry(); }}>Retry video</button>}
  </span>;
}

export function ProjectShowreel() {
  const video = useRef<HTMLVideoElement>(null);
  const source = useVisualAssets()[showreelSlot]?.url;
  const assetsReady = useVisualAssetsReady();
  const { playIfVisible, state, retry, togglePlayback } = useViewportVideo(video, source ?? "/card5.mp4", false, "/card5.mp4", assetsReady);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [feedback, setFeedback] = useState("");
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundRequest = useRef(0);

  const announce = (message: string) => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback(message);
    feedbackTimer.current = setTimeout(() => setFeedback(""), 2800);
  };

  const toggleSound = async () => {
    const media = video.current;
    if (!media) return;
    const request = ++soundRequest.current;
    const enable = media.muted || media.volume === 0;
    try {
      if (enable) media.volume = .65;
      media.muted = !enable;
      setMuted(media.muted || media.volume === 0);
      announce(enable ? "Sound On" : "Sound Off");
      // play() preserves currentTime and also recovers a policy-paused video.
      if (enable || media.paused) await playIfVisible.current();
    } catch (error) {
      if (request !== soundRequest.current) return;
      // A viewport pause can interrupt a pending play() request.
      if (error instanceof DOMException && error.name === "AbortError") return;
      media.muted = true;
      setMuted(true);
      announce("Sound unavailable. Try again.");
      void playIfVisible.current().catch(() => { /* Leave the control available for another user gesture. */ });
    }
  };

  useEffect(() => {
    const media = video.current;
    if (!media) return;
    const reveal = () => { media.dataset.ready = "true"; };
    const syncPlayback = () => setPaused(media.paused);
    const hide = () => { delete media.dataset.ready; };
    const syncSound = () => {
      const silent = media.muted || media.volume === 0;
      setMuted(silent);
      if (silent) setFeedback(message => message === "Sound On" ? "" : message);
    };
    media.muted = true;
    media.defaultMuted = true;
    media.addEventListener("play", syncPlayback);
    media.addEventListener("pause", syncPlayback);
    media.addEventListener("loadeddata", reveal);
    media.addEventListener("emptied", hide);
    media.addEventListener("error", hide);
    media.addEventListener("volumechange", syncSound);
    if (media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) reveal();
    return () => {
      media.removeEventListener("play", syncPlayback);
      media.removeEventListener("pause", syncPlayback);
      media.removeEventListener("loadeddata", reveal);
      media.removeEventListener("emptied", hide);
      media.removeEventListener("error", hide);
      media.removeEventListener("volumechange", syncSound);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      soundRequest.current += 1;
    };
  }, []);

  return <div className={soundStyles.root} onDoubleClick={event => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    void toggleSound();
  }}>
    <video ref={video} className="project-showreel" muted={muted} loop playsInline preload="metadata" aria-label="SparkLab creative showreel" />
    <VideoStatus state={state} retry={retry} />
    <button className={soundStyles.playControl} type="button" aria-label={paused ? "Play showreel" : "Pause showreel"} onClick={event => {
      event.stopPropagation();
      void togglePlayback.current().catch(() => announce("Playback unavailable. Try again."));
    }}>{paused ? "Play" : "Pause"}</button>
    <button className={soundStyles.control} type="button" aria-label={muted ? "Enable showreel sound" : "Mute showreel sound"} aria-pressed={!muted} onClick={event => {
      event.stopPropagation();
      const touch = window.matchMedia("(pointer: coarse)").matches || ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "touch");
      // Every touch tap is intentional; a desktop button double-click toggles once.
      if (touch || event.detail < 2) void toggleSound();
    }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4 6 8H3v8h3l5 4V4Z" />{muted ? <path d="m16 9 6 6m0-6-6 6" /> : <><path d="M15 8a6 6 0 0 1 0 8" /><path d="M18 5a10 10 0 0 1 0 14" /></>}</svg>
      <span className={soundStyles.label} data-visible={muted || !!feedback} aria-hidden="true">{feedback || (muted ? <><span className={soundStyles.desktopHint}>Double-click for sound</span><span className={soundStyles.touchHint}>Tap for sound</span></> : "Sound On")}</span>
    </button>
    <span className={soundStyles.status} role="status">{feedback}</span>
  </div>;
}

export function OverviewVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const source = useVisualAssets()[overviewVideoSlot]?.url ?? "/creative-loop.mp4";
  const { state, retry, togglePlayback, autoplayBlocked } = useViewportVideo(video, source, true, "/creative-loop.mp4");

  return <><video ref={video} muted loop playsInline preload="metadata" aria-hidden="true" />
    <VideoStatus state={state} retry={retry} autoplayBlocked={autoplayBlocked} play={() => { void togglePlayback.current().catch(() => {}); }} /></>;
}

const consultationPhrases = ["Automate Customer Replies", "Generate Reports Automatically", "Handle Follow-up Calls", "Capture & Qualify Leads", "Schedule Appointments", "Manage Customer Inquiries", "Send Order Notifications", "Sync Business Data"];

export function ConsultationPhrases() {
  const viewport = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(consultationPhrases.length);
  const [animate, setAnimate] = useState(true);
  const [presentation, setPresentation] = useState({ visible: false, still: true });

  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setInterval> | undefined;
    let visible = true;
    const syncMotion = () => {
      setPresentation({ visible: visible && !document.hidden, still: media.matches });
      if (timer) clearInterval(timer);
      if (visible && !document.hidden && !media.matches) timer = setInterval(() => setActive((value) => value + 1), 3000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    });
    observer.observe(node);
    media.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncMotion);
    return () => {
      observer.disconnect();
      if (timer) clearInterval(timer);
      media.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncMotion);
    };
  }, []);

  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "transform" || active < consultationPhrases.length * 2) return;
    setAnimate(false);
    setActive(consultationPhrases.length);
    requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
  };

  return <><ConsultationVisual active={active} {...presentation} /><div ref={viewport} className={`consultation-phrases ${consultationStyles.phrases}`}>
    <span className="sr-only">{consultationPhrases.join(", ")}</span>
    <div className="consultation-phrases-track" aria-hidden="true" onTransitionEnd={handleTransitionEnd} style={{ transform: `translateY(${(2 - active) / (consultationPhrases.length * 3) * 100}%)`, transition: animate ? undefined : "none" }}>
      {[0, 1, 2].flatMap((copy) => consultationPhrases.map((phrase, index) => <div key={`${copy}-${phrase}`} className={`consultation-phrase${copy * consultationPhrases.length + index === active ? " is-active" : ""}`}>{phrase}</div>))}
    </div>
  </div></>;
}
