"use client";

import { useEffect, useRef } from "react";

type Particle = { baseX: number; baseY: number; x: number; y: number; vx: number; vy: number; alpha: number };

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 500;
const DOT_STEP = 5.6;
const DOT_RADIUS = 1.25;

export default function MapParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let disposed = false;
    let frame = 0;
    let particles: Particle[] = [];
    const pointer = { x: 0, y: 0, active: false };
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width * ratio);
      const height = Math.round(rect.height * ratio);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      context.setTransform(width / MAP_WIDTH, 0, 0, height / MAP_HEIGHT, 0, 0);
      context.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      context.fillStyle = "#101B36";
      for (const particle of particles) {
        context.globalAlpha = particle.alpha;
        context.beginPath();
        context.arc(particle.x, particle.y, DOT_RADIUS, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    };
    const step = (time: number) => {
      frame = 0;
      let moving = pointer.active;
      const rippleTime = time * 0.012;
      for (const particle of particles) {
        let targetX = particle.baseX;
        let targetY = particle.baseY;
        if (!reducedMotion && pointer.active) {
          const dx = particle.baseX - pointer.x;
          const dy = particle.baseY - pointer.y;
          const distance = Math.hypot(dx, dy);
          const radius = 92;
          if (distance < radius) {
            const falloff = (1 - distance / radius) ** 2;
            const inverseDistance = distance > 0.001 ? 1 / distance : 0;
            const ripple = Math.sin(distance * 0.23 - rippleTime) * falloff * 2.4;
            const push = falloff * 18 + ripple;
            targetX += dx * inverseDistance * push;
            targetY += dy * inverseDistance * push;
            moving = true;
          }
        }
        particle.vx += (targetX - particle.x) * 0.085;
        particle.vy += (targetY - particle.y) * 0.085;
        particle.vx *= 0.82;
        particle.vy *= 0.82;
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (Math.abs(particle.x - particle.baseX) > 0.04 || Math.abs(particle.y - particle.baseY) > 0.04) moving = true;
      }
      draw();
      if (moving && !disposed) frame = requestAnimationFrame(step);
    };
    const schedule = () => { if (!frame && !disposed) frame = requestAnimationFrame(step); };
    const loadGeometry = async () => {
      const response = await fetch("/hero-world-land.svg");
      const source = await response.text();
      if (disposed) return;
      const document = new DOMParser().parseFromString(source, "image/svg+xml");
      const pathData = document.querySelector("path")?.getAttribute("d");
      if (!pathData || typeof Path2D === "undefined") return;
      const land = new Path2D(pathData);
      context.setTransform(1, 0, 0, 1, 0, 0);
      const generated: Particle[] = [];
      for (let y = 2; y < MAP_HEIGHT; y += DOT_STEP) for (let x = 2; x < MAP_WIDTH; x += DOT_STEP) {
        if (context.isPointInPath(land, x, y, "evenodd")) {
          const variation = ((x * 17 + y * 31) % 11) / 100;
          generated.push({ baseX: x, baseY: y, x, y, vx: 0, vy: 0, alpha: 0.66 + variation });
        }
      }
      particles = generated;
      draw();
    };
    const updatePointer = (event: PointerEvent) => {
      if (reducedMotion || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * MAP_WIDTH;
      pointer.y = ((event.clientY - rect.top) / rect.height) * MAP_HEIGHT;
      pointer.active = true;
      schedule();
    };
    const clearPointer = () => { pointer.active = false; schedule(); };
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = (event: MediaQueryListEvent) => { reducedMotion = event.matches; pointer.active = false; schedule(); };
    canvas.addEventListener("pointermove", updatePointer, { passive: true });
    canvas.addEventListener("pointerenter", updatePointer, { passive: true });
    canvas.addEventListener("pointerleave", clearPointer, { passive: true });
    mediaQuery.addEventListener("change", updateMotionPreference);
    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(canvas);
    void loadGeometry();
    return () => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mediaQuery.removeEventListener("change", updateMotionPreference);
      canvas.removeEventListener("pointermove", updatePointer);
      canvas.removeEventListener("pointerenter", updatePointer);
      canvas.removeEventListener("pointerleave", clearPointer);
    };
  }, []);

  return <canvas ref={canvasRef} className="map-particles" width={MAP_WIDTH} height={MAP_HEIGHT} aria-hidden="true" />;
}
