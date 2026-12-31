"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Label kursor kontekstual: saat kursor berada di atas elemen ber-`data-cursor="Lihat"`,
 * muncul bulatan oranye bertuliskan teks itu yang mengikuti kursor (hanya perangkat mouse).
 * Kursor bawaan tetap ada — ini cuma penanda, bukan pengganti.
 */
export default function CursorLabel() {
  const ref = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const element = ref.current;
    if (!element) return;

    let x = -100;
    let y = -100;
    let currentX = x;
    let currentY = y;
    let frame = 0;
    let lastLabel = "";

    const loop = () => {
      currentX += (x - currentX) * 0.22;
      currentY += (y - currentY) * 0.22;
      element.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      const target = (event.target as Element | null)?.closest<HTMLElement>("[data-cursor]");
      const next = target?.dataset.cursor ?? "";
      if (next !== lastLabel) {
        lastLabel = next;
        setLabel(next);
      }
    };
    const onLeave = () => {
      lastLabel = "";
      setLabel("");
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[80] hidden [@media(pointer:fine)]:block">
      <div
        className={`-translate-x-1/2 -translate-y-1/2 transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${label ? "scale-100 opacity-100" : "scale-0 opacity-0"}`}
      >
        <span className="flex size-20 items-center justify-center rounded-full bg-brick-bright text-[11px] font-semibold uppercase tracking-[0.18em] text-coal">
          {label || "\u00a0"}
        </span>
      </div>
    </div>
  );
}
