"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

/** Aktif hanya untuk mouse/trackpad dan bila pengguna tidak memilih "reduce motion". */
const QUERY = "(pointer: fine) and (prefers-reduced-motion: no-preference)";

function subscribe(callback: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

const INTERACTIVE = "a, button, [role='tab'], [role='button'], label, summary, select";
const TEXT_INPUT = "input, textarea, [contenteditable='true'], iframe";

const MAX_SPARKLES = 40;
const TRAIL_DISTANCE = 16;

/**
 * Kursor kustom KINFOLK: titik silver + cincin yang menyusul (spring),
 * membesar di atas elemen interaktif, meninggalkan jejak kilau, dan
 * memercikkan kilau saat diklik.
 */
export default function CustomCursor() {
  const pathname = usePathname();
  const fine = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  // Halaman game (/karakter…) memakai kursor sarung tangan sendiri (GauntletCursor).
  const enabled = fine && !pathname?.startsWith("/karakter");

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const ringX = useSpring(x, { stiffness: 380, damping: 30, mass: 0.5 });
  const ringY = useSpring(y, { stiffness: 380, damping: 30, mass: 0.5 });
  const ringScale = useSpring(1, { stiffness: 300, damping: 22 });
  const ringFill = useSpring(0, { stiffness: 300, damping: 30 });
  const dotScale = useSpring(1, { stiffness: 400, damping: 25 });
  const visibility = useSpring(0, { stiffness: 300, damping: 30 });

  const sparkleLayerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;

    const root = document.documentElement;
    root.classList.add("has-custom-cursor");

    let lastX = 0;
    let lastY = 0;
    let hovering = false;
    let pressed = false;

    const spawnSparkle = (px: number, py: number, spread: number, big = false) => {
      const layer = sparkleLayerRef.current;
      if (!layer || layer.childElementCount >= MAX_SPARKLES) return;
      const sparkle = document.createElement("span");
      const angle = Math.random() * Math.PI * 2;
      const distance = spread * (0.4 + Math.random() * 0.6);
      const size = (big ? 3 : 2) + Math.random() * (big ? 4 : 3);
      sparkle.className = Math.random() < 0.35 ? "cursor-sparkle cursor-sparkle-star" : "cursor-sparkle";
      sparkle.style.left = `${px}px`;
      sparkle.style.top = `${py}px`;
      sparkle.style.width = `${size * (sparkle.className.includes("star") ? 2.2 : 1)}px`;
      sparkle.style.height = sparkle.style.width;
      sparkle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
      sparkle.style.setProperty("--dy", `${Math.sin(angle) * distance + (big ? 0 : 10)}px`);
      sparkle.addEventListener("animationend", () => sparkle.remove(), { once: true });
      layer.appendChild(sparkle);
    };

    const updateRing = () => {
      ringScale.set(pressed ? 0.75 : hovering ? 1.9 : 1);
      ringFill.set(hovering ? 1 : 0);
      dotScale.set(pressed ? 0.6 : hovering ? 0 : 1);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x.set(event.clientX);
      y.set(event.clientY);
      visibility.set(1);

      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (dx * dx + dy * dy > TRAIL_DISTANCE * TRAIL_DISTANCE) {
        spawnSparkle(event.clientX, event.clientY, 14);
        lastX = event.clientX;
        lastY = event.clientY;
      }
    };

    const onPointerOver = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      // Di kolom teks: sembunyikan kursor kustom, pakai kursor teks bawaan.
      if (target.closest(TEXT_INPUT)) {
        visibility.set(0);
        return;
      }
      visibility.set(1);
      hovering = target.closest(INTERACTIVE) !== null;
      updateRing();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pressed = true;
      updateRing();
      for (let i = 0; i < 10; i += 1) spawnSparkle(event.clientX, event.clientY, 46, true);
    };

    const onPointerUp = () => {
      pressed = false;
      updateRing();
    };

    const onLeaveWindow = () => visibility.set(0);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerover", onPointerOver, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeaveWindow);

    return () => {
      root.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerover", onPointerOver);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", onLeaveWindow);
    };
  }, [enabled, x, y, ringScale, ringFill, dotScale, visibility]);

  if (!enabled) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[200]">
      <div ref={sparkleLayerRef} className="absolute inset-0 overflow-hidden" />

      {/* Cincin yang menyusul */}
      <motion.div
        className="absolute left-0 top-0 size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/70 shadow-[0_0_14px_rgba(157,180,255,0.55)]"
        style={{ x: ringX, y: ringY, scale: ringScale, opacity: visibility }}
      >
        <motion.span
          className="absolute inset-0 rounded-full bg-white/10"
          style={{ opacity: ringFill }}
        />
      </motion.div>

      {/* Titik utama */}
      <motion.div
        className="absolute left-0 top-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_2px_rgba(255,255,255,0.8)]"
        style={{ x, y, scale: dotScale, opacity: visibility }}
      />
    </div>
  );
}
