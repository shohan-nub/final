"use client";

// CTA adaptation of EventCard from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import * as React from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { motion } from "motion/react";
import { Phone } from "lucide-react";

gsap.registerPlugin(useGSAP);
const GLIDE = [0.22, 1, 0.36, 1] as const;
function SweepClock({
  time,
  play,
  still,
}: {
  time: Date;
  play: boolean;
  still: boolean;
}) {
  const ref = React.useRef<SVGSVGElement>(null);
  const h = time.getHours();
  const m = time.getMinutes();
  useGSAP(
    () => {
      const hour = ((h % 12) + m / 60) * 30;
      const minute = m * 6;
      const o = {
        svgOrigin: "12 12",
        ease: "power3.out",
        duration: still ? 0 : 1.3,
      };
      if (!play && !still) {
        gsap.set("[data-hour], [data-minute]", {
          rotation: 0,
          svgOrigin: "12 12",
        });
        return;
      }
      gsap.to("[data-hour]", { rotation: hour, ...o });
      gsap.to("[data-minute]", { rotation: minute + (still ? 0 : 360), ...o });
    },
    { scope: ref, dependencies: [play, h, m, still], revertOnUpdate: true },
  );
  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      className="size-12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <line data-hour x1="12" y1="12" x2="12" y2="7.5" />
      <line data-minute x1="12" y1="12" x2="12" y2="5.5" />
    </svg>
  );
}

const ROWS = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};
const ROW = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  shown: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.45, ease: GLIDE },
  },
};

export function EventCard({ still }: { still: boolean }) {
  const [time] = React.useState(() => new Date());
  return (
    <motion.div variants={ROWS} initial={still ? false : "hidden"} animate="shown" className="flex items-center gap-3">
      <motion.span variants={ROW} className="text-[#ff781e]"><SweepClock time={time} play still={still}/></motion.span>
      <motion.div variants={ROW}>
        <Phone size={16}/><div className="mt-2 font-medium">Follow-up call</div>
      </motion.div>
    </motion.div>
  );
}
