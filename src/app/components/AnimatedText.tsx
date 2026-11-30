"use client";

import * as React from "react";
import { animate, type AnimationPlaybackControls, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import styles from "./AnimatedText.module.css";

type AnimatedTextProps = {
  as?: "h2" | "h3" | "p" | "div";
  children: React.ReactNode;
  className?: string;
  id?: string;
  label: string;
};

const WAVE_IN = [0.33, 1, 0.68, 1] as const;
const WAVE_OUT = [0.22, 1, 0.36, 1] as const;

function WaveWord({ word, reduced }: { word: string; reduced: boolean }) {
  const id = `heading-wave-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const turbulence = React.useRef<SVGFETurbulenceElement>(null);
  const displacement = React.useRef<SVGFEDisplacementMapElement>(null);
  const scale = useMotionValue(0);
  const phase = useMotionValue(0);
  const drift = React.useRef<AnimationPlaybackControls | null>(null);
  const ramp = React.useRef<AnimationPlaybackControls | null>(null);
  const [live, setLive] = React.useState(false);

  useMotionValueEvent(scale, "change", value => displacement.current?.setAttribute("scale", value.toFixed(2)));
  useMotionValueEvent(phase, "change", value => {
    const x = 0.006 + 0.004 * Math.sin(value);
    const y = 0.05 + 0.025 * Math.cos(value * .7);
    turbulence.current?.setAttribute("baseFrequency", `${x.toFixed(4)} ${y.toFixed(4)}`);
  });

  React.useEffect(() => () => { drift.current?.stop(); ramp.current?.stop(); }, []);

  const enter = () => {
    if (reduced) return;
    setLive(true);
    ramp.current?.stop();
    ramp.current = animate(scale, 5, { duration: .45, ease: WAVE_IN });
    if (!drift.current) drift.current = animate(phase, phase.get() + Math.PI * 2, { duration: 2.2, ease: "linear", repeat: Infinity });
  };
  const leave = () => {
    if (reduced) return;
    ramp.current?.stop();
    ramp.current = animate(scale, 0, { duration: .7, ease: WAVE_OUT, onComplete: () => { drift.current?.stop(); drift.current = null; setLive(false); } });
  };

  return <span
    className={styles.waveWord}
    style={live ? { filter: `url(#${id})` } : undefined}
    onPointerEnter={event => { if (event.pointerType === "mouse") enter(); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") leave(); }}
    onPointerDown={event => { if (event.pointerType !== "mouse") { enter(); window.setTimeout(leave, 650); } }}
  >
    <svg aria-hidden="true"><filter id={id} x="-15%" y="-40%" width="130%" height="180%" colorInterpolationFilters="sRGB">
      <feTurbulence ref={turbulence} type="fractalNoise" baseFrequency="0.006 0.05" numOctaves={1} seed={3} result="noise" />
      <feDisplacementMap ref={displacement} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" />
    </filter></svg>
    {word}
  </span>;
}

function AnimatedNodes(node: React.ReactNode, index: { value: number }, reduced: boolean): React.ReactNode {
  if (typeof node === "string") {
    return node.split(/(\s+)/).map((piece, pieceIndex) => {
      if (/\s+/.test(piece)) return piece;
      const wordIndex = index.value++;
      return <span key={`${wordIndex}-${pieceIndex}`} className={styles.word} style={{ "--animated-text-delay": `${wordIndex * .06}s` } as React.CSSProperties}><WaveWord word={piece} reduced={reduced} /></span>;
    });
  }
  if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return node;
  if (node.type === React.Fragment) return React.Children.map(node.props.children, child => AnimatedNodes(child, index, reduced));
  return React.cloneElement(node, { children: React.Children.map(node.props.children, child => AnimatedNodes(child, index, reduced)) });
}

export default function AnimatedText({ as: Tag = "h2", children, className, id, label }: AnimatedTextProps) {
  const rootRef = React.useRef<HTMLElement>(null);
  const [revealed, setRevealed] = React.useState(false);
  const reduced = !!useReducedMotion();

  React.useEffect(() => {
    if (reduced) return;
    const target = rootRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setRevealed(true); observer.disconnect(); }
    }, { threshold: .2 });
    observer.observe(target);
    return () => observer.disconnect();
  }, [reduced]);

  const index = { value: 0 };
  return <Tag id={id} ref={rootRef as React.Ref<never>} aria-label={label} className={`${styles.root} ${reduced || revealed ? styles.revealed : ""}${className ? ` ${className}` : ""}`}>
    <span aria-hidden="true">{React.Children.map(children, child => AnimatedNodes(child, index, reduced))}</span>
  </Tag>;
}
