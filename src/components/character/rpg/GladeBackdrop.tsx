"use client";
// Latar hutan 3D (layar pilih & buat karakter). Dimuat malas; berhenti menggambar saat tab tersembunyi.
// Dengan `roster`, karakter akun berdiri di lapangan: disorot kursor → kuda-kuda siap tempur, diklik → onPick.
import { useEffect, useRef } from "react";
import type { Glade, RosterEntry } from "@/lib/character/glade";
import { cn } from "@/lib/format";

export function GladeBackdrop({
  className,
  roster,
  onHover,
  onPick,
  selected = null,
}: {
  /** Slot karakter yang sedang dipilih (sorotan, cincin rune, flourish). */
  selected?: number | null;
  className?: string;
  roster?: RosterEntry[];
  onHover?: (slot: number | null) => void;
  onPick?: (slot: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const glade = useRef<Glade | null>(null);
  const rosterRef = useRef(roster);
  const cb = useRef({ onHover, onPick });
  const selectedRef = useRef(selected);
  useEffect(() => {
    cb.current = { onHover, onPick };
    rosterRef.current = roster;
    if (roster) glade.current?.setRoster(roster);
    glade.current?.setSelected(selectedRef.current);
  });
  useEffect(() => {
    selectedRef.current = selected;
    glade.current?.setSelected(selected);
  }, [selected]);
  const interactive = !!onPick;

  useEffect(() => {
    let off = false;
    const low = window.matchMedia("(max-width: 640px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    import("@/lib/character/glade").then(({ createGlade }) => {
      if (off || !ref.current) return;
      try {
        glade.current = createGlade(ref.current, {
          low,
          ...(interactive ? { onHover: (s: number | null) => cb.current.onHover?.(s), onPick: (s: number) => cb.current.onPick?.(s) } : {}),
        });
        if (rosterRef.current) glade.current.setRoster(rosterRef.current);
        glade.current.setSelected(selectedRef.current);
      } catch {
        /* WebGL tidak tersedia — biarkan gradien CSS */
      }
    });
    const sync = () => glade.current?.setActive(!document.hidden);
    document.addEventListener("visibilitychange", sync);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", sync);
      glade.current?.dispose();
      glade.current = null;
    };
  }, [interactive]);

  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,#e9f0c8,#7fa86a_60%,#2f4526)]", !interactive && "pointer-events-none", className)} aria-hidden={!interactive}>
      <canvas ref={ref} className="h-full w-full" />
      {/* Vinyet lembut supaya panel UI tetap terbaca. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_70%_at_55%_45%,transparent_40%,rgba(8,14,8,0.55))]" />
    </div>
  );
}
