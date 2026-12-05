"use client";

// CTA adaptation of MonthCalendar from Motion Brew.
// MIT License, Copyright (c) 2026 Md Eftakher.
import { useState } from "react";
import { motion, LayoutGroup } from "motion/react";
const GLIDE = [0.22, 1, 0.36, 1] as const;
const DISC = { type: "spring", stiffness: 480, damping: 36 } as const;

const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
function weeksFor(month: Date, weekStartsOn: number) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(first, -lead);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
export function MonthCalendar({ still }: { still: boolean }) {
  const [selected] = useState(() => new Date());
  const label = selected.toLocaleDateString("en-US", {month:"long", year:"numeric"});
  return (
    <div className="w-full">
      <div className="mb-2 text-center text-sm font-medium">{label}</div>
      <motion.div initial={still ? false : { opacity: 0, x: 28, filter: "blur(4px)" }}
        animate={{opacity:1, x:0, filter:"blur(0px)"}} transition={{duration:0.35,ease:GLIDE}}
        className="grid grid-cols-7 text-center text-[11px] tabular-nums">
        <LayoutGroup>
          {weeksFor(selected, 1).map(day => (
            <span key={day.toISOString()} className="relative grid h-5 place-items-center">
              {sameDay(day, selected) && <motion.span layoutId="selected" className="absolute size-5 rounded-full bg-[#ff781e]" transition={still ? { duration: 0 } : DISC}/>}
              <span className={day.getMonth() === selected.getMonth() ? "relative" : "opacity-30"}>{day.getDate()}</span>
            </span>
          ))}
        </LayoutGroup>
      </motion.div>
    </div>
  );
}
