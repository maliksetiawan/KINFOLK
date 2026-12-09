"use client";

// Notifikasi reward saat monster/bos menjatuhkan peti gear.

import { useEffect, useRef } from "react";
import { gearDef, RARITY_STYLE, SLOT_NAME } from "@/lib/character/gear";
import { GearIcon } from "./GearIcon";

export function GearDropPopup({ items, onDone }: { items: string[]; onDone: () => void }) {
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const id = window.setTimeout(() => doneRef.current(), 5200);
    return () => clearTimeout(id);
  }, []);
  const defs = items.map((id) => gearDef(id)).filter((d) => d !== null);
  if (!defs.length) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-24 z-[85] flex -translate-x-1/2 flex-col items-center gap-2" role="status" aria-live="polite">
      <p className="gear-drop-title text-xs font-black uppercase tracking-[0.4em] text-amber-200 drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]">Peti Gear Didapat!</p>
      {defs.map((d, i) => {
        const r = RARITY_STYLE[d.rarity];
        return (
          <div
            key={`${d.id}-${i}`}
            className="gear-drop-card arise-panel flex min-w-[16rem] items-center gap-3 px-3 py-2 text-white"
            style={{ borderColor: r.color, boxShadow: `inset 0 0 22px ${r.glow}, 0 0 26px ${r.glow}`, animationDelay: `${i * 0.12}s` }}
          >
            <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-sm" style={{ background: `linear-gradient(135deg, ${r.color}66, rgba(0,0,0,0.4))` }}>
              {<GearIcon sprite={d.sprite} className="absolute inset-0 h-full w-full" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/55">{SLOT_NAME[d.slot]}</p>
              <p className="truncate text-sm font-bold">{d.name}</p>
            </div>
            <span className="text-sm font-black italic" style={{ color: r.color, textShadow: `0 0 8px ${r.glow}` }}>
              {d.rarity}
            </span>
          </div>
        );
      })}
      <p className="text-[10px] text-white/70 drop-shadow">Lihat di Profil [C] → kartu gear</p>
    </div>
  );
}
