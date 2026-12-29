"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { cn } from "@/lib/format";
import TeamPhotos from "./TeamPhotos";
import { TeamTag } from "./StandingsTable";
import type { MatchLite, TeamLite, WeekLite } from "./types";

const NUM = "font-[family-name:var(--font-oswald)] tabular-nums";

function Side({ team, won, align }: { team: TeamLite; won: boolean | null; align: "left" | "right" }) {
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-2.5", align === "right" && "flex-row-reverse text-right")}>
      <TeamTag team={team} />
      <TeamPhotos team={team} size="sm" className="hidden sm:flex" />
      <div className="min-w-0">
        <p className={cn("truncate text-sm uppercase tracking-wide", NUM, won === false ? "text-white/45" : "text-white")}>{team.name}</p>
        <p className="truncate text-[11px] text-white/45">{team.players.map((p) => p.nickname).join(" · ")}</p>
      </div>
    </div>
  );
}

function MatchRow({ m, highlight }: { m: MatchLite; highlight?: number | null }) {
  const done = !!m.score;
  const homeWon = done ? m.score![0] > m.score![1] : null;
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-md border px-3 py-2.5",
        highlight != null && (m.home.id === highlight || m.away.id === highlight) ? "border-red-500/50 bg-red-500/[0.07]" : "border-white/5 bg-white/[0.03]",
      )}
    >
      <Side team={m.home} won={homeWon} align="left" />
      <div className={cn("shrink-0 rounded-sm px-2.5 py-1 text-center text-lg", NUM, done ? "bg-black/60 text-white" : "bg-red-600/20 text-red-200")}>
        {done ? (
          <>
            <span className={homeWon ? "text-white" : "text-white/45"}>{m.score![0]}</span>
            <span className="mx-1.5 text-white/30">:</span>
            <span className={!homeWon ? "text-white" : "text-white/45"}>{m.score![1]}</span>
          </>
        ) : (
          <span className="text-sm tracking-[0.2em]">VS</span>
        )}
      </div>
      <Side team={m.away} won={homeWon === null ? null : !homeWon} align="right" />
    </li>
  );
}

/** Jadwal pertandingan per minggu (2 sesi per hari main) + filter "jadwal timku". */
export default function Schedule({ weeks, teams, current }: { weeks: WeekLite[]; teams: TeamLite[]; current: number }) {
  const [week, setWeek] = useState(current);
  const [team, setTeam] = useState<number | null>(null);
  const shown = useMemo(() => {
    if (team === null) return weeks.filter((w) => w.week === week);
    // Satu tim: semua minggu, hanya pertandingan tim itu.
    return weeks.map((w) => ({ ...w, sessions: w.sessions.map((s) => ({ ...s, matches: s.matches.filter((m) => m.home.id === team || m.away.id === team) })).filter((s) => s.matches.length) }));
  }, [weeks, week, team]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className={cn("flex flex-wrap gap-1.5", team !== null && "pointer-events-none opacity-40")} role="tablist" aria-label="Pilih minggu">
          {weeks.map((w) => (
            <button
              key={w.week}
              type="button"
              role="tab"
              aria-selected={w.week === week}
              onClick={() => setWeek(w.week)}
              className={cn(
                "rounded-sm px-3 py-1.5 text-sm uppercase tracking-wider transition",
                NUM,
                w.week === week ? "bg-red-600 text-white" : "bg-white/[0.06] text-white/70 hover:bg-white/[0.12] hover:text-white",
              )}
            >
              Minggu {w.week}
              {w.played ? <span className="ml-1.5 text-[10px] text-white/60">✓</span> : null}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-white/60">
          Jadwal tim
          <select
            value={team ?? ""}
            onChange={(e) => setTeam(e.target.value === "" ? null : Number(e.target.value))}
            className="rounded-sm border border-white/10 bg-black/70 px-2 py-1.5 text-sm text-white outline-none focus:border-red-500/60"
          >
            <option value="">Semua tim</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-5 space-y-6">
        {shown.map((w) => (
          <section key={w.week} aria-label={`Minggu ${w.week}`}>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 pb-2">
              <h3 className={cn("text-xl uppercase tracking-wide text-white", NUM)}>Minggu {w.week}</h3>
              <span className="inline-flex items-center gap-1.5 text-sm text-white/60">
                <CalendarDays className="size-3.5" aria-hidden /> {w.dateLabel}
              </span>
              <span className={cn("ml-auto rounded-sm px-2 py-0.5 text-[11px] uppercase tracking-[0.18em]", w.played ? "bg-white/10 text-white/70" : "bg-red-600/25 text-red-200")}>
                {w.played ? "Selesai" : "Akan datang"}
              </span>
            </header>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              {w.sessions.map((s) => (
                <div key={s.label}>
                  <p className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-white/50">
                    <Clock className="size-3.5" aria-hidden /> {s.label} · {s.time} WIB · Ronde {s.round}
                  </p>
                  <ul className="space-y-1.5">
                    {s.matches.map((m) => (
                      <MatchRow key={m.id} m={m} highlight={team} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
