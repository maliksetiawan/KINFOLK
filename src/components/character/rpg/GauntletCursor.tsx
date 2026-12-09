"use client";
// Kursor sarung tangan besi (khusus halaman game). Saat klik, jari "menekan" (varian press) minimal sebentar.
import { useEffect } from "react";

export function GauntletCursor() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("gauntlet-cursor");
    let release = 0;
    let downAt = 0;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(release);
      downAt = performance.now();
      root.classList.add("is-pressing");
    };
    const up = () => {
      // Klik cepat tetap kelihatan menekan (±140 ms).
      const left = Math.max(0, 140 - (performance.now() - downAt));
      release = window.setTimeout(() => root.classList.remove("is-pressing"), left);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.clearTimeout(release);
      root.classList.remove("gauntlet-cursor", "is-pressing");
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);
  return null;
}
