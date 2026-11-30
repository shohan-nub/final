"use client";

import * as React from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

export interface MagneticFlowProps {
  cards?: React.ReactNode[];
  cardSize?: number;
  follow?: number;
  spacing?: number;
  burstRadius?: number;
  burstHold?: number | null;
  autoplay?: boolean;
  onBurst?: () => void;
  className?: string;
}

/** Motion Brew's magnetic card chain, adapted as a quiet background layer. */
export const MagneticFlow = React.forwardRef<HTMLDivElement, MagneticFlowProps>(function MagneticFlow(
  { cards = [], cardSize = 140, follow = .16, spacing = 7, burstRadius = 150, burstHold = 2400, autoplay = true, onBurst, className },
  forwardedRef,
) {
  const root = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(forwardedRef, () => root.current as HTMLDivElement);
  const mode = React.useRef<"flow" | "burst" | "busy">("flow");
  const pointer = React.useRef<{ x: number; y: number } | null>(null);
  const pos = React.useRef<{ x: number; y: number; r: number }[]>([]);
  const hold = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [burst, setBurst] = React.useState(false);
  const chain = () => gsap.utils.toArray<HTMLElement>("[data-card]", root.current).reverse();
  const center = () => ({ x: root.current!.clientWidth / 2, y: root.current!.clientHeight / 2 });

  const { contextSafe } = useGSAP(() => {
    const elements = chain();
    const point = center();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pos.current = elements.map((_, index) => ({ x: point.x - index * spacing, y: point.y - index * spacing, r: 0 }));
    gsap.set(elements, { xPercent: -50, yPercent: -50, x: index => pos.current[index]!.x, y: index => pos.current[index]!.y });
    if (reduced) return;
    const setX = elements.map(element => gsap.quickSetter(element, "x", "px"));
    const setY = elements.map(element => gsap.quickSetter(element, "y", "px"));
    const setRotation = elements.map(element => gsap.quickSetter(element, "rotation", "deg"));
    const tick = (time: number, delta: number) => {
      if (mode.current !== "flow" || !root.current) return;
      const target = pointer.current ?? (autoplay
        ? { x: root.current.clientWidth / 2 + 14 * Math.sin(time * .9), y: root.current.clientHeight / 2 + 10 * Math.sin(time * 1.4 + 1) }
        : center());
      const factor = 1 - Math.pow(1 - follow, delta / 16.67);
      pos.current.forEach((item, index) => {
        const ahead = index === 0 ? target : { x: pos.current[index - 1]!.x - spacing, y: pos.current[index - 1]!.y - spacing };
        const ease = index === 0 ? Math.min(1, factor * 1.5) : factor;
        const velocity = (ahead.x - item.x) * ease;
        item.x += velocity;
        item.y += (ahead.y - item.y) * ease;
        item.r += (gsap.utils.clamp(-16, 16, velocity * 1.6) - item.r) * .12;
        setX[index]!(item.x); setY[index]!(item.y); setRotation[index]!(item.r);
      });
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, { scope: root, dependencies: [cards.length, follow, spacing, autoplay] });

  React.useEffect(() => () => { if (hold.current) clearTimeout(hold.current); }, []);
  const fold = contextSafe(() => {
    if (mode.current !== "burst") return;
    if (hold.current) clearTimeout(hold.current);
    mode.current = "busy"; setBurst(false);
    const elements = chain(); const point = center();
    gsap.to(elements, { x: index => point.x - index * spacing, y: index => point.y - index * spacing, rotation: 0, scale: 1, duration: .7, ease: "power3.inOut", stagger: { each: .03, from: "end" }, onComplete: () => { pos.current = elements.map(element => ({ x: gsap.getProperty(element, "x") as number, y: gsap.getProperty(element, "y") as number, r: 0 })); mode.current = "flow"; } });
  });
  const open = contextSafe(() => {
    if (mode.current !== "flow") return;
    mode.current = "busy"; setBurst(true); onBurst?.();
    const elements = chain(); const point = center(); const scale = .82;
    const radius = Math.max(cardSize * .4, Math.min(burstRadius, (Math.min(root.current!.clientWidth, root.current!.clientHeight) - cardSize * scale * 1.2) / 2));
    const step = 360 / elements.length;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.timeline({ onComplete: () => { mode.current = "burst"; if (burstHold !== null) hold.current = setTimeout(fold, burstHold); } })
      .to(elements, { x: point.x, y: point.y, rotation: 0, scale: .9, duration: reduced ? 0 : .35, ease: "power2.in", stagger: { each: .015, from: "end" } })
      .to(elements, { x: index => point.x + Math.cos((index * step - 90) * Math.PI / 180) * radius, y: index => point.y + Math.sin((index * step - 90) * Math.PI / 180) * radius, rotation: index => index * step, scale, duration: reduced ? 0 : 1.1, ease: "elastic.out(1, .65)", stagger: .035 });
  });
  const toggle = () => {
    if (mode.current === "burst") fold();
    else open();
  };

  return <div ref={root} role="button" tabIndex={0} aria-pressed={burst} aria-label={burst ? "Fold the magnetic flow" : "Open the magnetic flow"}
    onPointerMove={event => { if (event.pointerType === "mouse") { const rect = event.currentTarget.getBoundingClientRect(); pointer.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }; } }}
    onPointerLeave={() => { pointer.current = null; }} onClick={toggle}
    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(); } }}
    className={className}>
    {cards.map((card, index) => <div key={index} data-card aria-hidden="true" className="magnetic-flow-card" style={{ width: cardSize, height: cardSize }}>{card}</div>)}
  </div>;
});
