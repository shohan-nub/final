"use client";

import { useEffect } from "react";

export default function MapMotion() {
  useEffect(() => {
    const svg = document.querySelector<SVGSVGElement>("#hero-world-map");
    const map = svg?.parentElement;
    if (!svg || !map) return;
    const hero = map.closest(".hero");
    // Decorative loops elsewhere on the page that need no other script: they pause
    // while off screen instead of animating where nobody can see them.
    const loops = [...document.querySelectorAll<HTMLElement>(".text-marquee")];
    const loopObserver = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.toggleAttribute("data-offscreen", !entry.isIntersecting);
    });
    loops.forEach(loop => loopObserver.observe(loop));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const sync = () => {
      const playing = visible && !document.hidden && !reduced.matches;
      map.toggleAttribute("data-map-playing", playing);
      hero?.toggleAttribute("data-offscreen", !visible);
      if (playing) svg.unpauseAnimations();
      else svg.pauseAnimations();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(map);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    sync();
    return () => {
      observer.disconnect();
      loopObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  return null;
}
