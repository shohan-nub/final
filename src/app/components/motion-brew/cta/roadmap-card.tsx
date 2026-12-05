"use client";

// CTA adaptation of RoadmapCard from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { motion } from "motion/react";
const GLIDE = [0.22, 1, 0.36, 1] as const;
// Number rolls, the same as GoalGauge and SpendingMeter: one 0 to 9 column per digit.
const ROLL = {
  type: "spring",
  stiffness: 280,
  damping: 26,
  mass: 0.8,
} as const;
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function Digit({ digit, still }: { digit: number; still: boolean }) {
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden">
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={{ y: "0%" }}
        animate={{ y: `${-digit * 10}%` }}
        transition={still ? { duration: 0 } : ROLL}
      >
        {DIGITS.map((d) => (
          <span key={d} className="flex h-[1em] items-center justify-center">
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export function RoadmapCard({ still }: { still: boolean }) {
  return (
    <div className="w-full">
      <div className="flex gap-1.5">
        {["Receive", "Review", "Respond"].map((phase, index) => (
          <span key={phase} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#101b36]/10">
            <motion.span className="absolute inset-0 origin-left rounded-full bg-[#101b36]"
              initial={still ? false : { scaleX: 0 }} animate={{ scaleX: [1, 0.5, 0][index] }}
              transition={{duration: still ? 0 : 0.3, ease: GLIDE}}/>
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-end gap-3">
        <span className="inline-flex text-4xl leading-none text-[#101b36]/40"><Digit digit={0} still={still}/><Digit digit={2} still={still}/></span>
        <motion.span initial={still ? false : { x: 24, opacity: 0, filter: "blur(4px)" }}
          animate={{ x: 0, opacity: 1, filter: "blur(0px)" }}
          transition={{ duration: 0.4, ease: GLIDE }}>Review inquiry</motion.span>
      </div>
    </div>
  );
}
