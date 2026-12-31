"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Smooth scroll ber-inersia (Lenis) untuk mouse/trackpad. Di HP tetap scroll bawaan (lebih natural).
 * Mati otomatis bila pengguna memilih "reduce motion", saat body dikunci (menu/lightbox),
 * dan di dalam elemen ber-`data-lenis-prevent` / dialog.
 */
export default function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      lerp: 0.09,
      wheelMultiplier: 1,
      prevent: (node) =>
        document.body.style.overflow === "hidden" || Boolean(node.closest?.('[role="dialog"], [data-lenis-prevent]')),
    });

    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    };
    frame = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, []);

  return null;
}
