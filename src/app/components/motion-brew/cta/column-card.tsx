"use client";

// CTA adaptation of ColumnCard from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { motion } from "motion/react";

const GROW = { type: "spring", stiffness: 120, damping: 16, mass: 1 } as const;
const STAGGER = 0.14;

export function ColumnCard({ still }: { still: boolean }) {
  // Illustrative column heights only. This decorative chart has no numeric scale.
  return (
    <div className="relative flex h-28 w-full items-end gap-3">
      {[0.25, 0.5, 0.75, 1].map(f => (
        <span key={f} className="absolute inset-x-0 border-t border-dashed border-[#101b36]/15" style={{bottom: `${f * 100}%`}} />
      ))}
      {[48, 78, 105].map((h, i) => (
        <motion.span key={h}
          className="relative block flex-1 overflow-hidden rounded-xl"
          style={{backgroundColor: ["#bcb6ac", "#101b36", "#ff781e"][i]}}
          initial={still ? false : { height: 0 }}
          animate={{ height: h }}
          transition={still ? { duration: 0 } : { ...GROW, delay: 0.15 + i * STAGGER }}
        >
          <span className="absolute inset-0 bg-gradient-to-b from-white/15 to-transparent" />
        </motion.span>
      ))}
    </div>
  );
}
