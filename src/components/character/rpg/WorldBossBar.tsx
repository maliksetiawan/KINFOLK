"use client";

// World Boss bersama: HP gabungan semua pemain (server), sisa waktu event, 5 penyumbang terbesar, damage-mu,
// tombol klaim hadiah (≥ 5% HP bos) dan tombol "Pergi" ke Abyssal Demon Realm.

import { useEffect, useState } from "react";
import { Gift, Loader2, Skull, Swords } from "lucide-react";
import type { BossEvent } from "@/lib/character/account";
import { MAPS, type MapId } from "@/lib/character/realmMaps";
import { cn } from "@/lib/format";

const fmt = (n: number) => n.toLocaleString("id-ID");

export function WorldBossBar({
  event,
  here,
  canEnter,
  busy,
  onClaim,
  onGo,
}: {
  event: BossEvent;
  /** Pemain sedang di peta bos. */
  here: boolean;
  canEnter: boolean;
  busy: boolean;
  onClaim: () => void;
  onGo: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, new Date(event.endsAt).getTime() - now);
  const k = Math.max(0, Math.min(1, event.hp / Math.max(1, event.max)));
  const needed = event.max * 0.05;
  const eligible = event.mine >= needed;
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);
  return (
    <div className="pointer-events-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-rose-400/40 bg-[linear-gradient(180deg,rgba(40,6,18,0.9),rgba(12,4,10,0.85))] px-3 py-2 text-white shadow-[0_0_28px_rgba(225,29,72,0.3)] backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-rose-200">
          <Skull className="size-3.5" aria-hidden /> World Boss · Demon Overlord
        </p>
        <span className="text-[10px] tabular-nums text-white/60">
          {event.killed ? "TUMBANG" : event.active ? `${mm}:${String(ss).padStart(2, "0")}` : "Selesai"}
        </span>
      </div>
      <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-[3px] bg-black/60 ring-1 ring-inset ring-white/10">
        <div className="absolute inset-y-0 left-0 bg-linear-to-r from-rose-700 via-rose-500 to-orange-400 transition-[width] duration-500" style={{ width: `${k * 100}%` }} />
      </div>
      <p className="mt-0.5 flex justify-between text-[10px] tabular-nums text-white/60">
        <span>
          {fmt(event.hp)} / {fmt(event.max)} HP
        </span>
        <span className={cn(eligible ? "text-emerald-300" : "text-white/60")}>
          Damage-mu {fmt(event.mine)} ({((event.mine / Math.max(1, event.max)) * 100).toFixed(1)}% · butuh 5%)
        </span>
      </p>
      {event.top.length > 0 && (
        <p className="mt-1 truncate text-[10px] text-white/55">
          Top: {event.top.map((t, i) => `${i + 1}. ${t.name} ${(t.damage / 1e6).toFixed(1)}jt`).join(" · ")}
        </p>
      )}
      <div className="mt-1.5 flex items-center justify-end gap-2">
        {event.killed && eligible && !event.claimed && (
          <button type="button" disabled={busy} onClick={onClaim} className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1 text-[11px] font-bold text-black hover:bg-amber-200 disabled:opacity-40">
            {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Gift className="size-3" aria-hidden />} Klaim Hadiah
          </button>
        )}
        {event.claimed && <span className="text-[11px] font-semibold text-emerald-300">Hadiah sudah diklaim ✓</span>}
        {event.active && !here && (
          <button
            type="button"
            disabled={!canEnter}
            onClick={onGo}
            title={canEnter ? undefined : "Butuh Lv. 56"}
            className="inline-flex items-center gap-1 rounded-full bg-rose-500/80 px-3 py-1 text-[11px] font-bold hover:bg-rose-400 disabled:opacity-40"
          >
            <Swords className="size-3" aria-hidden /> {canEnter ? `Pergi ke ${MAPS[event.map as MapId]?.name ?? "Abyss"}` : "Butuh Lv. 56"}
          </button>
        )}
      </div>
    </div>
  );
}
