"use client";

// Peta Realm (semua peta): kartu tiap peta + jalur sambungan. Peta yang levelnya belum cukup terkunci
// (tidak bisa dituju); yang sudah terbuka bisa langsung dituju (layar loading, muncul di waypoint peta itu).

import { useEffect } from "react";
import { Lock, MapPin, Navigation, X } from "lucide-react";
import { canEnterMap, MAPS, MAP_ORDER, type MapId } from "@/lib/character/realmMaps";
import { cn } from "@/lib/format";

const TONE: Record<MapId, string> = {
  plaza: "from-amber-500/25 via-amber-900/20 to-transparent ring-amber-300/40",
  woods: "from-emerald-500/25 via-emerald-900/20 to-transparent ring-emerald-300/40",
  ruins: "from-orange-400/25 via-purple-950/25 to-transparent ring-orange-300/40",
  frost: "from-cyan-300/30 via-sky-950/30 to-transparent ring-cyan-200/50",
  ignis: "from-orange-600/35 via-red-950/35 to-transparent ring-orange-400/50",
  crater: "from-rose-600/35 via-purple-950/40 to-transparent ring-rose-400/50",
};

export function RealmMap({ current, level, bypass = false, onTravel, onClose }: { current: MapId; level: number; bypass?: boolean; onTravel: (id: MapId) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[93] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Peta Realm">
      <div className="arise-panel relative w-[min(860px,96vw)] p-4 text-white sm:p-5" onClick={(e) => e.stopPropagation()}>
        <header className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-[0.3em] text-sky-100">Realms of the Abyss — 6 Dunia</h2>
            <p className="mt-0.5 text-[11px] text-white/60">Dunia tersambung lewat gerbang portal. Dunia terkunci terbuka saat levelmu cukup{bypass ? " (akun DEVELOPER: semua terbuka)" : ""}.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-8 place-items-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="grid max-h-[72vh] gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {MAP_ORDER.map((id) => {
            const m = MAPS[id];
            const locked = !canEnterMap(id, level, bypass);
            const here = id === current;
            return (
              <button
                key={id}
                type="button"
                disabled={locked || here}
                onClick={() => onTravel(id)}
                className={cn(
                  "group relative overflow-hidden rounded-xl bg-linear-to-br p-4 text-left ring-1 transition",
                  TONE[id],
                  locked ? "cursor-not-allowed opacity-55 grayscale" : here ? "cursor-default" : "hover:brightness-125",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 font-display text-lg font-semibold tracking-wide">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: m.color, boxShadow: `0 0 10px ${m.color}` }} aria-hidden />
                      {m.name}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.25em]" style={{ color: m.color }}>
                      {m.range}
                    </p>
                  </div>
                  {locked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold text-red-200 ring-1 ring-red-400/50">
                      <Lock className="size-3" aria-hidden /> Butuh Lv. {m.lv}
                    </span>
                  ) : here ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/80 px-2 py-1 text-[10px] font-bold">
                      <MapPin className="size-3" aria-hidden /> Kamu di sini
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[10px] font-bold group-hover:bg-white/25">
                      <Navigation className="size-3" aria-hidden /> Pergi
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-white/75">{m.tagline}</p>
                <p className="mt-2 text-[10px] text-white/50">Gerbang ke: {m.links.map((l) => MAPS[l].name).join(" · ")}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
