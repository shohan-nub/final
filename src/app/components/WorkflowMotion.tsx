"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, type ReactNode } from "react";
import type { ProcessCardId, ProcessColors } from "@/lib/portfolio/process-colors";
import { useNearViewport } from "./useNearViewport";
import styles from "./WorkflowVisuals.module.css";

const motionPreference = "(prefers-reduced-motion: no-preference)";
const WorkflowVisual = dynamic(() => import("./WorkflowVisuals").then(module => module.WorkflowVisual), { ssr: false });

export function DeferredWorkflowVisual({ stage, colors }: { stage: ProcessCardId; colors?: ProcessColors }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, "480px");
  useEffect(() => {
    const mount = ref.current;
    if (!mount) return;
    const card = mount.closest(".capability-card");
    const track = mount.closest(".workflow-track");
    const stack = card?.parentElement;
    let visible = false;
    const sync = () => {
      const active = stack?.querySelector("[data-workflow-active]");
      const eligible = !track?.hasAttribute("data-stack-ready") || card === active || card === active?.nextElementSibling;
      mount.toggleAttribute("data-visual-paused", !visible || document.hidden || !eligible);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const panels = new MutationObserver(sync);
    if (stack) panels.observe(stack, { subtree: true, attributes: true, attributeFilter: ["data-workflow-active"] });
    if (track) panels.observe(track, { attributes: true, attributeFilter: ["data-stack-ready"] });
    observer.observe(mount);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      panels.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return <div ref={ref} className={styles.visualMount}>{near && <WorkflowVisual stage={stage} colors={colors} />}</div>;
}

export function WorkflowMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, "1200px");

  useEffect(() => {
    if (!ref.current || !near) return;
    const track = ref.current;
    const sectionNode = track.querySelector<HTMLElement>(".experiences");
    if (!sectionNode) return;
    const section: HTMLElement = sectionNode;
    const stackNode = section.querySelector<HTMLElement>(".capability-stack");
    if (!stackNode) return;
    const stack: HTMLElement = stackNode;
    const cards = [...stack.querySelectorAll<HTMLElement>(".capability-card")];
    const heading = section.querySelector(".project-statement-track");
    const showreelNode = section.querySelector<HTMLElement>(".workflow-showreel");
    if (!showreelNode || !cards.length) return;
    const showreel: HTMLElement = showreelNode;
    const motion = window.matchMedia(motionPreference);
    let dispose: (() => void) | undefined;
    let revision = 0;

    async function sync() {
      const run = ++revision;
      dispose?.();
      dispose = undefined;
      delete track.dataset.stackFailed;
      if (!motion.matches) return;

      try {
        const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
        if (run !== revision || !motion.matches) return;
        gsap.registerPlugin(ScrollTrigger);

        // Apply the stacked geometry only after the animation dependencies exist.
        // Without JavaScript, or after an initialization error, every panel stays in flow.
        const context = gsap.context(() => {}, track);
        dispose = () => {
          context.revert();
          delete track.dataset.stackReady;
          [...cards, showreel].forEach(panel => {
            panel.inert = false;
            panel.removeAttribute("data-workflow-active");
          });
        };
        track.dataset.stackReady = "true";
        let viewHeight = 0;
        let cardOffset = 0;
        let cardScaleX = 1;
        let cardScaleY = 1;
        let showreelOffset = 0;
        function measure() {
          viewHeight = section.clientHeight;
          const sectionWidth = section.clientWidth;
          const cardHeight = stack.clientHeight;
          cardOffset = stack.offsetTop;
          cardScaleX = stack.clientWidth / Math.max(1, sectionWidth);
          cardScaleY = cardHeight / Math.max(1, viewHeight);
          showreelOffset = cardOffset + (cardHeight - viewHeight) / 2;
        }
        measure();

        context.add(() => {
          const timeline = gsap.timeline({ paused: true, defaults: { ease: "sine.inOut" } });
          const activation = [0];
          cards.slice(1).forEach((card, index) => {
            const start = .04 + index * .74;
            activation.push(start + .39);
            timeline.fromTo(card, { y: () => viewHeight - cardOffset }, { y: (index + 1) * 6, duration: .74 }, start);
          });
          const entry = .04 + (cards.length - 1) * .74;
          activation.push(entry + .43);
          timeline.fromTo(showreel, {
            y: () => viewHeight / 2 * (1 + cardScaleY),
            scaleX: () => cardScaleX,
            scaleY: () => cardScaleY,
          }, { y: () => showreelOffset + 24, duration: .55 }, entry);
          timeline.to(showreel, { y: 0, scaleX: 1, scaleY: 1, duration: .66 }, entry + .55);
          timeline.to({}, { duration: .14 });
          if (heading) timeline.to(heading, { xPercent: -50, duration: timeline.duration(), ease: "none" }, 0);

          const panels = [...cards, showreel];
          let active = -1;
          function syncActivePanel() {
            const time = timeline.time();
            let next = 0;
            while (next + 1 < activation.length && time >= activation[next + 1]) next++;
            if (next === active) return;
            if (active < 0) {
              panels.forEach((panel, index) => {
                panel.inert = index !== next;
                panel.toggleAttribute("data-workflow-active", index === next);
              });
            } else {
              panels[active].inert = true;
              panels[active].removeAttribute("data-workflow-active");
              panels[next].inert = false;
              panels[next].setAttribute("data-workflow-active", "");
            }
            active = next;
          }
          timeline.eventCallback("onUpdate", syncActivePanel);
          const trigger = ScrollTrigger.create({
            id: "home-workflow",
            trigger: track,
            start: "top top",
            end: "bottom bottom",
            animation: timeline,
            scrub: .08,
            invalidateOnRefresh: true,
            onRefreshInit: measure,
          });
          // Match the initial transforms to the current scroll position.
          timeline.progress(trigger.progress);
          syncActivePanel();
        });
      } catch {
        if (run === revision) {
          dispose?.();
          dispose = undefined;
          track.dataset.stackFailed = "true";
        }
      }
    }

    motion.addEventListener("change", sync);
    void sync();
    return () => {
      revision++;
      motion.removeEventListener("change", sync);
      dispose?.();
      delete track.dataset.stackFailed;
    };
  }, [near]);

  return (
    <div ref={ref} className="workflow-track" id="experiences">
      <section className="experiences section-pad" aria-label="SparkLab workflow and showreel">
        {children}
      </section>
    </div>
  );
}
