"use client";

// CTA adaptation of MessageComposer from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { motion } from "motion/react";

export function MessageComposer({ still }: { still: boolean }) {
  return (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="relative overflow-hidden py-2">
        <div className="text-xs opacity-60">Message</div>
        <div className="text-lg font-medium">AI reply</div>
        {!still && (
                  <motion.span
                    className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/90 to-transparent"
                    initial={{ x: "-100%" }}
                    animate={{ x: "250%" }}
                    transition={{
                      duration: 1.1,
                      ease: "easeInOut",
                      repeat: 0,
                    }}
                  />
        )}
      </div>
      <span className="text-[#ff781e]">
<svg
          className="overflow-visible"
          fill="none"
          height={42}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.6}
          viewBox="0 0 24 24"
          width={42}
          xmlns="http://www.w3.org/2000/svg"
        >
          <motion.g
            animate={still ? "normal" : "animate"}
            transition={{ duration: 0.5 }}
            variants={{
              normal: { x: 0, y: 0, scale: 1 },
              animate: {
                x: 3,
                y: -3,
                scale: 0.8,
              },
            }}
          >
            <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
            <path d="m21.854 2.147-10.94 10.939" />
          </motion.g>
          <motion.path
            animate={still ? "normal" : "animate"}
            d="M -3 28 C -0.5 26.8 1.6 24.6 3.3 22 C 4.8 19.7 5.2 17.6 4.2 16.1 C 3.2 14.7 1.4 14.5 0.3 15.8 C -0.9 17.2 -0.6 19.4 1.2 20.4 C 3.4 21.5 6.4 19.4 9 15.8"
            fill="none"
            initial={{ opacity: 0, pathLength: 0 }}
            stroke="currentColor"
            strokeDasharray="2 2"
            strokeWidth="1"
            transition={{ duration: 0.55, delay: 0.1 }}
            variants={{
              normal: {
                pathLength: 0,
                opacity: 0,
                translateX: -3,
                translateY: 3,
                transition: { duration: 0.3 },
              },
              animate: {
                pathLength: 1,
                opacity: 1,
                translateX: 0,
                translateY: 0,
              },
            }}
          />
        </svg>
      </span>
    </div>
  );
}
