"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./HomepageMotion.module.css";

export default function HomepageMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    node.dataset.homeMotionReady = "true";
    node.dataset.homeIntro = "true";

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.querySelectorAll<HTMLElement>("[data-home-reveal]").forEach((element) => {
        element.dataset.homeRevealed = "true";
      });
      return;
    }

    const targets = [...node.querySelectorAll<HTMLElement>("[data-home-reveal]")];
    if (!targets.length || !("IntersectionObserver" in window)) {
      targets.forEach((element) => { element.dataset.homeRevealed = "true"; });
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        (entry.target as HTMLElement).dataset.homeRevealed = "true";
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -7%" });

    targets.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return <div ref={root} className={styles.homeMotion}>{children}</div>;
}
