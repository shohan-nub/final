"use client";

// CTA adaptation of ToastStack from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { motion, type Transition } from "motion/react";
import { Bell } from "lucide-react";
const SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};
const PEEK = 12;

export function ToastStack({ still }: { still: boolean }) {
  return (
    <ol className="relative h-20 w-full">
      {["Order notification", "Order update", "Order received"].map((title, index) => {
        const y = -PEEK * index;
        return (
          <motion.li key={title} className="absolute inset-x-0 bottom-0 flex h-12 items-center gap-2 rounded-xl bg-[#faf8f5] px-3 text-xs ring-1 ring-[#101b36]/15"
            initial={still ? false : { opacity: 0, y: y + 48, scale: 0.9, filter: "blur(6px)" }}
            animate={{ opacity: 1, y, scale: 1 - index * 0.05, filter: "blur(0px)" }}
            transition={still ? { duration: 0 } : SPRING}
            style={{ zIndex: 3 - index, transformOrigin: "50% 0%" }}>
            <Bell size={16} color="#ff781e"/>{title}
          </motion.li>
        );
      })}
    </ol>
  );
}
