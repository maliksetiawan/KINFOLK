"use client";

import { useEffect, useRef } from "react";

/**
 * Pola titik halus di seluruh layar + "senter" yang menerangi titik di sekitar
 * kursor/jari. Tanpa kursor (HP yang belum disentuh) senternya melayang pelan
 * sendiri supaya tetap terasa hidup.
 */
export default function BgDotSpotlight() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tx = window.innerWidth * 0.5;
    let ty = window.innerHeight * 0.3;
    let x = tx;
    let y = ty;
    let lastInput = -Infinity;
    let raf = 0;
    let last = 0;

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      lastInput = performance.now();
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // ~30 fps sudah cukup halus untuk cahaya yang bergerak pelan, dan hemat baterai.
      if (now - last < 32) return;
      last = now;
      // Melayang sendiri bila 3 detik tidak ada gerakan kursor/jari.
      if (now - lastInput > 3000) {
        const t = now / 1000;
        tx = window.innerWidth * (0.5 + 0.32 * Math.sin(t * 0.21));
        ty = window.innerHeight * (0.38 + 0.22 * Math.sin(t * 0.33 + 1.3));
      }
      x += (tx - x) * 0.14;
      y += (ty - y) * 0.14;
      el.style.setProperty("--mx", `${x.toFixed(1)}px`);
      el.style.setProperty("--my", `${y.toFixed(1)}px`);
    };

    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(tick);
    };

    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);
    if (reduce) return;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
    };
  }, []);

  return (
    <div ref={ref} className="absolute inset-0">
      <div className="bg-dots" />
      <div className="bg-dots-lit" />
      <div className="bg-dots-glow" />
    </div>
  );
}
