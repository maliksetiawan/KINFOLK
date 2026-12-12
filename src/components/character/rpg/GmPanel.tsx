"use client";

// Panel Game Master (khusus akun DEVELOPER): terbang on/off, teleport ke pemain lain di peta ini,
// dan pengingat teleport klik-peta [M]. Hanya mengubah posisi di layar sendiri — hadiah tetap divalidasi server.

import { useEffect, useState } from "react";
import { MapPin, Shield, Wind } from "lucide-react";
import type { PlazaPlayer } from "./usePlaza";
import { cn } from "@/lib/format";

export function GmPanel({
  flying,
  canFly,
  onToggleFly,
  players,
  onTeleport,
  altitude,
}: {
  /** Ketinggian di atas tanah (m). */
  altitude: () => number;
  flying: boolean;
  canFly: boolean;
  onToggleFly: () => void;
  players: () => PlazaPlayer[];
  onTeleport: (p: PlazaPlayer) => void;
}) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<PlazaPlayer[]>([]);
  const [alt, setAlt] = useState(0);
  useEffect(() => {
    if (!flying) return;
    const id = window.setInterval(() => setAlt(altitude()), 250);
    return () => clearInterval(id);
  }, [flying, altitude]);
  return (
    <div className="pointer-events-auto w-56 rounded-xl border border-amber-300/40 bg-black/60 p-2 text-white backdrop-blur-md">
      <button
        type="button"
        onClick={() => {
          setList(players());
          setOpen((v) => !v);
        }}
        className="flex w-full items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-[0.25em] text-amber-200"
      >
        <span className="flex items-center gap-1.5">
          <Shield className="size-3.5" aria-hidden /> Game Master
        </span>
        <span className="text-white/50">
          {flying && <span className="mr-1.5 normal-case tracking-normal text-sky-200">↑ {Math.round(alt)} m</span>}
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {canFly && (
            <button
              type="button"
              onClick={onToggleFly}
              className={cn("flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold transition", flying ? "bg-sky-300 text-black" : "bg-white/10 hover:bg-white/20")}
            >
              <Wind className="size-3.5" aria-hidden /> {flying ? "Berhenti Terbang" : "Terbang"}
            </button>
          )}
          <p className="text-[10px] leading-snug text-white/55">
            Space 2× di udara = terbang (otomatis naik ±5 m) · tahan Space naik · Ctrl / Z turun · Shift = naik/maju ×2 · maks 160 m · klik peta [M] = teleport
          </p>
          <p className="pt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/60">Teleport ke pemain</p>
          {list.length === 0 ? (
            <p className="text-[10px] text-white/45">Tidak ada pemain lain di peta ini.</p>
          ) : (
            <ul className="max-h-36 space-y-0.5 overflow-y-auto">
              {list.map((p) => (
                <li key={p.id} className="flex items-center gap-1.5 text-[11px]">
                  {p.level !== undefined && <span className="rounded-sm bg-white/15 px-1 text-[9px] font-bold tabular-nums">{p.level}</span>}
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <button type="button" onClick={() => onTeleport(p)} className="inline-flex items-center gap-0.5 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-black hover:bg-amber-200">
                    <MapPin className="size-3" aria-hidden /> Ke sini
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
