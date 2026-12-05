"use client";

// CTA adaptation of MetricSplit from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { motion } from "motion/react";
const GLIDE = [0.22, 1, 0.36, 1] as const;
function barStyle(index: number, color: string): React.CSSProperties {
  if (index === 0) return { background: color };
  if (index === 1) return { background: color, opacity: 0.45 };
  return {
    backgroundImage: `repeating-linear-gradient(120deg, ${color} 0 2px, transparent 2px 5px)`,
    opacity: 0.6,
  };
}

/** Legend dot matching the column's bar. */
function dotStyle(index: number, color: string): React.CSSProperties {
  if (index === 0) return { background: color };
  if (index === 1) return { background: color, opacity: 0.45 };
  return { boxShadow: `inset 0 0 0 1.5px ${color}`, opacity: 0.7 };
}

export function MetricSplit({ still }: { still: boolean }) {
  return (
    <div className="flex w-full gap-1.5">
      {["Capture", "Review", "Qualify"].map((label, index) => {
        const color = index === 2 ? "#ff781e" : "#101b36";
        return (
          <div key={label} className="min-w-0 flex-1">
            <span className="relative block h-3 overflow-hidden rounded-full bg-stone-100">
              <motion.span className="absolute inset-0 rounded-full"
                style={barStyle(index, color)} initial={still ? false : { x: "-101%" }}
                animate={{x: "0%"}} transition={still ? {duration: 0} : {duration: 0.8, ease: GLIDE, delay: 0.1 + index * 0.12}}/>
            </span>
            <span className="mt-3 flex items-center gap-1 text-[11px]">
              <span className="size-1.5 rounded-full" style={dotStyle(index, color)}/>{label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
