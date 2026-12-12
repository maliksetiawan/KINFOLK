"use client";

// HUD kanan atas gaya MMORPG: header channel/zona (di atas minimap) & quest tracker transparan (di bawahnya).

import { useEffect, useRef, useState } from "react";
import { Globe2, Map as MapIcon, Settings2, Users, Music2 } from "lucide-react";
import type { MapState } from "@/lib/character/world";
import { expProgress, MAX_LEVEL } from "@/lib/character/config";
import { cn } from "@/lib/format";

const OBSIDIAN = "bg-[linear-gradient(180deg,rgba(24,20,34,0.88),rgba(9,8,14,0.86))] ring-1 ring-inset ring-[#c9a24a]/55 shadow-[0_8px_24px_rgba(0,0,0,0.45)]";

export function ZoneHeader({
  zone,
  online,
  onMap,
  onRealm,
  onSettings,
  settingsOpen,
  onMusic,
  musicOpen = false,
}: {
  zone: string;
  /** Jumlah pemain online (null = mode tamu). */
  online: number | null;
  onMap: () => void;
  onRealm: (() => void) | null;
  onSettings: () => void;
  settingsOpen: boolean;
  /** Buka/tutup pemutar musik & suara. */
  onMusic?: () => void;
  musicOpen?: boolean;
}) {
  const btn = "pointer-events-auto grid size-6 shrink-0 place-items-center rounded-full text-amber-100/90 ring-1 ring-[#c9a24a]/45 transition hover:bg-white/10 hover:text-white";
  return (
    <div className={cn("flex h-8 w-[min(16rem,calc(100vw-1.5rem))] items-center gap-1.5 rounded-full pl-1.5 pr-1 text-[11px]", OBSIDIAN)}>
      <span className="shrink-0 rounded-full bg-amber-300 px-1.5 py-px text-[9px] font-bold tracking-wider text-black">CH.1</span>
      <span className="min-w-0 flex-1 truncate font-semibold text-amber-50" title={zone}>
        {zone}
      </span>
      {online !== null && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] tabular-nums text-white/70" title="Pemain online">
          <Users className="size-3" aria-hidden /> {online}
        </span>
      )}
      {onRealm && (
        <button type="button" onClick={onRealm} className={btn} title="Peta Realm" aria-label="Peta Realm">
          <Globe2 className="size-3.5" aria-hidden />
        </button>
      )}
      <button type="button" onClick={onMap} className={cn(btn, "relative")} title="Peta dunia (M)" aria-label="Peta dunia (M)">
        <MapIcon className="size-3.5" aria-hidden />
        <span className="absolute -bottom-1 -right-1 rounded-sm bg-black/85 px-0.5 text-[7px] font-bold leading-tight text-amber-200">M</span>
      </button>
      {onMusic && (
        <button type="button" onClick={onMusic} className={cn(btn, musicOpen && "bg-amber-300 text-black hover:bg-amber-200 hover:text-black")} title="Musik & suara" aria-label="Musik & suara" aria-expanded={musicOpen}>
          <Music2 className="size-3.5" aria-hidden />
        </button>
      )}
      <button type="button" onClick={onSettings} className={btn} title="Pengaturan (Esc)" aria-label="Pengaturan" aria-expanded={settingsOpen}>
        <Settings2 className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

export interface DailyQuestInfo {
  /** null = belum diambil hari ini. */
  title: string | null;
  progress: number;
  target: number;
  claimed: boolean;
}

interface Entry {
  key: string;
  main: boolean;
  title: string;
  note: string;
  count: string | null;
  /** Titik tujuan (koordinat dunia) untuk jarak; null = tanpa jarak. */
  goal: { x: number; z: number } | null;
}

/** Quest tracker: misi utama (ikon seru kuning) & harian (biru), progres [x/y] & jarak ke tujuan. */
export function QuestTracker({
  getState,
  unlocked,
  daily,
  level,
  exp,
}: {
  getState: () => MapState | null;
  /** Waypoint yang sudah diaktifkan. */
  unlocked: string[];
  daily: DailyQuestInfo | null;
  level: number;
  exp: number;
}) {
  const getRef = useRef(getState);
  useEffect(() => {
    getRef.current = getState;
  }, [getState]);
  const [st, setSt] = useState<{ x: number; z: number; waypoints: MapState["waypoints"]; map: string; board: { x: number; z: number } | null } | null>(null);
  useEffect(() => {
    const tick = () => {
      const s = getRef.current();
      const board = s?.landmarks.find((l) => l.id === "quest") ?? null;
      setSt(s ? { x: s.player.x, z: s.player.z, waypoints: s.waypoints, map: s.map, board: board ? { x: board.x, z: board.z } : null } : null);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => clearInterval(id);
  }, []);

  const entries: Entry[] = [];
  // Misi utama: aktifkan semua Waypoint Crystal di peta ini.
  if (st && st.waypoints.length) {
    const done = st.waypoints.filter((w) => unlocked.includes(w.id)).length;
    const next = st.waypoints
      .filter((w) => !unlocked.includes(w.id))
      .sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
    entries.push({
      key: "wp",
      main: true,
      title: "Aktifkan Waypoint Crystal",
      note: next ? `Sentuh ${next.name}` : "Semua waypoint di peta ini aktif",
      count: `${done}/${st.waypoints.length}`,
      goal: next ? { x: next.x, z: next.z } : null,
    });
  }
  // Misi harian dari Papan Misi.
  if (daily) {
    const board = st?.board ?? null;
    if (!daily.title) {
      entries.push({ key: "daily", main: false, title: "Misi Harian", note: board ? "Ambil misi di Papan Misi" : "Ambil misi di Papan Misi (Sanctuary Plaza)", count: null, goal: board });
    } else if (daily.claimed) {
      entries.push({ key: "daily", main: false, title: daily.title, note: "Selesai · kembali besok", count: `${daily.target}/${daily.target}`, goal: null });
    } else {
      const ready = daily.progress >= daily.target;
      entries.push({
        key: "daily",
        main: false,
        title: daily.title,
        note: ready ? "Lapor ke Papan Misi" : "Kalahkan monster di luar plaza",
        count: `${Math.min(daily.progress, daily.target)}/${daily.target}`,
        goal: ready ? board : null,
      });
    }
  }
  // Misi utama: naik level.
  if (level < MAX_LEVEL) {
    entries.push({ key: "lv", main: true, title: `Capai Lv. ${level + 1}`, note: "Kumpulkan EXP dari monster & misi", count: `${(expProgress(level, exp) * 100).toFixed(0)}%`, goal: null });
  }

  if (!entries.length) return null;
  return (
    <div className="pointer-events-none w-[min(15rem,calc(100vw-1.5rem))] space-y-2 text-right [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]" aria-label="Quest tracker">
      <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-amber-200/80">Misi Aktif</p>
      {entries.slice(0, 3).map((e) => {
        const dist = e.goal && st ? Math.round(Math.hypot(e.goal.x - st.x, e.goal.z - st.z)) : null;
        return (
          <div key={e.key} className="flex items-start justify-end gap-1.5">
            <div className="min-w-0">
              <p className="truncate text-[11.5px] font-semibold text-white">
                {e.title}
                {e.count && <span className={cn("ml-1 tabular-nums", e.main ? "text-amber-200" : "text-sky-200")}>[{e.count}]</span>}
              </p>
              <p className="truncate text-[10px] text-white/70">
                {e.note}
                {dist !== null && <span className="ml-1 font-semibold tabular-nums text-emerald-200">{dist}m</span>}
              </p>
            </div>
            <span
              className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-black text-black", e.main ? "bg-amber-300" : "bg-sky-300")}
              title={e.main ? "Misi Utama" : "Misi Harian"}
              aria-hidden
            >
              !
            </span>
          </div>
        );
      })}
    </div>
  );
}
