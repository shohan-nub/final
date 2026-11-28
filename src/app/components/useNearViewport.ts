"use client";

import { startTransition, useEffect, useState, type RefObject } from "react";

export function useNearViewport(ref: RefObject<Element | null>, rootMargin = "240px") {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      // A transition lets React render the newly mounted section in small slices,
      // so it never blocks scrolling with one long task.
      startTransition(() => setNear(true));
    }, { rootMargin });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return near;
}
