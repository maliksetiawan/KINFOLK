"use client";

// Party (maks 4): bingkai anggota (nama, level, dunia, online/jauh), undang pemain di peta yang sama, keluar/keluarkan,
// dan undangan masuk (Terima/Tolak). EXP & koin kill dibagi rata + bonus 10%/anggota ke anggota yang dekat (server).

import { useState } from "react";
import { Crown, Loader2, LogOut, UserPlus, Users, X } from "lucide-react";
import type { PartyView } from "@/lib/character/account";
import { MAPS, type MapId } from "@/lib/character/realmMaps";
import type { PlazaPlayer } from "./usePlaza";
import { cn } from "@/lib/format";

/** Jarak bagi hasil party (SAMA dengan game_field_loot). */
export const PARTY_SHARE_RANGE = 40;

export function PartyPanel({
  view,
  myId,
  myMap,
  myPos,
  players,
  busy,
  error,
  onInvite,
  onLeave,
  onKick,
}: {
  view: PartyView | null;
  myId: number;
  myMap: MapId;
  myPos: () => { x: number; z: number } | null;
  /** Pemain lain di peta ini (presence). */
  players: () => PlazaPlayer[];
  busy: boolean;
  error: string | null;
  onInvite: (charId: number) => void;
  onLeave: () => void;
  onKick: (charId: number) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [list, setList] = useState<PlazaPlayer[]>([]);
  const party = view?.party ?? null;
  const members = party?.members ?? [];
  const leader = party?.leader === myId;
  const full = members.length >= 4;
  const inParty = new Set(members.map((m) => m.id));

  const openPicker = () => {
    const me = myPos();
    setList(
      players()
        .filter((p) => p.charId && !inParty.has(p.charId))
        .sort((a, b) => (me ? Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z) : 0)),
    );
    setPicking((v) => !v);
  };

  return (
    <div className="pointer-events-auto w-56 rounded-xl border border-sky-300/20 bg-black/55 p-2 text-white backdrop-blur-md">
      <div className="flex items-center justify-between gap-1">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-sky-100">
          <Users className="size-3.5" aria-hidden /> Party {party ? `${members.length}/4` : ""}
        </p>
        <div className="flex items-center gap-1">
          {busy && <Loader2 className="size-3.5 animate-spin text-white/60" aria-hidden />}
          {(!party || (leader && !full)) && (
            <button type="button" onClick={openPicker} title="Undang pemain di peta ini" className="grid size-6 place-items-center rounded-md bg-sky-400/20 text-sky-100 ring-1 ring-sky-300/40 hover:bg-sky-400/35">
              <UserPlus className="size-3.5" aria-hidden />
            </button>
          )}
          {party && (
            <button type="button" onClick={onLeave} title="Keluar party" className="grid size-6 place-items-center rounded-md bg-white/10 text-white/80 hover:bg-rose-500/40">
              <LogOut className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {party ? (
        <ul className="mt-1.5 space-y-1">
          {members.map((m) => {
            const here = m.map === myMap;
            return (
              <li key={m.id} className={cn("flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px]", m.id === myId ? "bg-sky-400/15" : "bg-white/[0.04]")}>
                <span className={cn("size-1.5 shrink-0 rounded-full", m.online ? (m.alive ? "bg-emerald-400" : "bg-rose-400") : "bg-white/25")} aria-hidden />
                <span className="shrink-0 rounded-sm bg-white/15 px-1 text-[9px] font-bold tabular-nums">{m.level}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {m.name}
                  {party.leader === m.id && <Crown className="ml-1 inline size-3 text-amber-300" aria-label="Ketua" />}
                </span>
                <span className="shrink-0 text-[9px] text-white/55" title={m.map ? MAPS[m.map as MapId]?.name : "Offline"}>
                  {!m.online ? "offline" : !m.alive ? "pingsan" : here ? "di sini" : (MAPS[m.map as MapId]?.name.split(" ")[0] ?? "?")}
                </span>
                {leader && m.id !== myId && (
                  <button type="button" onClick={() => onKick(m.id)} title={`Keluarkan ${m.name}`} className="shrink-0 text-white/40 hover:text-rose-300">
                    <X className="size-3" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-[10px] leading-snug text-white/55">Main bareng: undang pemain di peta ini. EXP & koin dibagi rata (+10%/anggota) ke anggota dalam {PARTY_SHARE_RANGE} m.</p>
      )}

      {picking && (
        <div className="mt-1.5 rounded-md border border-white/10 bg-black/50 p-1">
          {list.length === 0 ? (
            <p className="px-1 py-1.5 text-[10px] text-white/55">Belum ada pemain lain di peta ini.</p>
          ) : (
            <ul className="max-h-40 space-y-0.5 overflow-y-auto">
              {list.map((p) => (
                <li key={p.id} className="flex items-center gap-1.5 px-1 py-0.5 text-[11px]">
                  {p.level !== undefined && <span className="rounded-sm bg-white/15 px-1 text-[9px] font-bold tabular-nums">{p.level}</span>}
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onInvite(p.charId!);
                      setPicking(false);
                    }}
                    className="rounded-full bg-sky-300 px-2 py-0.5 text-[10px] font-bold text-black hover:bg-sky-200 disabled:opacity-40"
                  >
                    Undang
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && <p className="mt-1 text-[10px] text-rose-300">{error}</p>}
    </div>
  );
}

/** Undangan party masuk (tengah atas). */
export function PartyInvites({ view, busy, onRespond }: { view: PartyView | null; busy: boolean; onRespond: (invite: number, accept: boolean) => void }) {
  const inv = view?.invites?.[0];
  if (!inv || view?.party) return null;
  return (
    <div className="pointer-events-auto fixed left-1/2 top-[18%] z-[60] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-sky-300/40 bg-[#0b1020]/90 p-3 text-white shadow-[0_0_30px_rgba(56,189,248,0.25)] backdrop-blur-md">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Users className="size-4 text-sky-300" aria-hidden /> {inv.from} mengajakmu party ({inv.size}/4)
      </p>
      <p className="mt-0.5 text-[11px] text-white/60">EXP & koin dibagi rata + bonus 10% per anggota. World Boss: tiap penyumbang dapat hadiah penuh.</p>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => onRespond(inv.id, false)} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-40">
          Tolak
        </button>
        <button type="button" disabled={busy} onClick={() => onRespond(inv.id, true)} className="rounded-full bg-sky-300 px-3 py-1.5 text-xs font-bold text-black hover:bg-sky-200 disabled:opacity-40">
          Terima
        </button>
      </div>
    </div>
  );
}
