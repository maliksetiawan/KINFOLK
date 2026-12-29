import { cn } from "@/lib/format";
import TeamPhotos from "./TeamPhotos";
import type { TeamLite } from "./types";

export interface StandingRow {
  team: TeamLite;
  rank: number;
  move: number;
  played: number;
  won: number;
  lost: number;
  diff: number;
  points: number;
  weekly: (number | null)[];
}

const NUM = "font-[family-name:var(--font-oswald)] tabular-nums";

function Move({ move }: { move: number }) {
  if (move > 0) return <span className="text-[10px] text-emerald-400" title={`Naik ${move}`}>▲</span>;
  if (move < 0) return <span className="text-[10px] text-sky-400" title={`Turun ${-move}`}>▼</span>;
  return <span className="text-[10px] text-white/40">—</span>;
}

export function TeamTag({ team, className }: { team: TeamLite; className?: string }) {
  return (
    <span
      className={cn("grid size-8 shrink-0 place-items-center rounded-md text-[10px] font-bold tracking-wider text-white", NUM, className)}
      style={{ background: `linear-gradient(135deg, ${team.color}, #1a0b10)`, boxShadow: `inset 0 0 0 1px ${team.color}88` }}
    >
      {team.tag}
    </span>
  );
}

/** Klasemen ala papan "Total Points Ranking": kolom poin per minggu, menang/kalah, selisih game & total poin. */
export default function StandingsTable({ rows, weeks, playedWeeks, playoffSpots }: { rows: StandingRow[]; weeks: number; playedWeeks: number; playoffSpots: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-white/5 bg-black/60 [scrollbar-width:thin]">
      <table className="w-full min-w-[760px] border-separate border-spacing-y-1 px-2 pb-2 text-sm">
        <thead>
          <tr className={cn("bg-linear-to-r from-red-700 via-red-600 to-red-700 text-[12px] uppercase tracking-[0.12em] text-white", NUM)}>
            <th className="rounded-l-sm py-2 pl-4 text-left font-medium">Rank</th>
            <th className="py-2 pl-3 text-left font-medium">Tim</th>
            {Array.from({ length: weeks }, (_, i) => (
              <th key={i} className={cn("px-2 py-2 text-center font-medium", i >= playedWeeks && "text-white/60")}>
                M{i + 1}
              </th>
            ))}
            <th className="px-2 py-2 text-center font-medium">Main</th>
            <th className="px-2 py-2 text-center font-medium">Menang</th>
            <th className="px-2 py-2 text-center font-medium">Kalah</th>
            <th className="px-2 py-2 text-center font-medium">Selisih</th>
            <th className="rounded-r-sm py-2 pr-4 text-right font-medium">Total Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const top = r.rank === 1;
            const playoff = r.rank <= playoffSpots;
            return (
              <tr
                key={r.team.id}
                className={cn(
                  "text-white transition-colors",
                  top ? "bg-linear-to-r from-red-700/90 via-red-800/80 to-red-900/70" : r.rank % 2 ? "bg-white/[0.06] hover:bg-white/[0.1]" : "bg-white/[0.025] hover:bg-white/[0.08]",
                )}
              >
                <td className={cn("rounded-l-sm py-2.5 pl-4", playoff && !top && "shadow-[inset_3px_0_0_#ef4444]")}>
                  <span className="flex items-center gap-2">
                    <Move move={r.move} />
                    <span className={cn("text-lg", NUM)}>#{r.rank}</span>
                  </span>
                </td>
                <td className="py-2 pl-3">
                  <span className="flex items-center gap-3">
                    <TeamTag team={r.team} />
                    <span className="h-6 w-px bg-white/20" aria-hidden />
                    <TeamPhotos team={r.team} size="sm" />
                    <span className="min-w-0">
                      <span className={cn("block truncate text-base uppercase tracking-wide", NUM)}>{r.team.name}</span>
                      <span className="block truncate text-[11px] text-white/55">{r.team.players.map((p) => p.nickname).join(" · ")}</span>
                    </span>
                  </span>
                </td>
                {r.weekly.map((w, i) => (
                  <td key={i} className={cn("px-2 py-2 text-center text-lg", NUM, w === null && "text-white/35")}>
                    {w === null ? "-" : w}
                  </td>
                ))}
                <td className={cn("px-2 py-2 text-center text-lg", NUM)}>{r.played}</td>
                <td className={cn("px-2 py-2 text-center text-lg", NUM)}>{r.won}</td>
                <td className={cn("px-2 py-2 text-center text-lg", NUM)}>{r.lost}</td>
                <td className={cn("px-2 py-2 text-center text-lg", NUM, r.diff > 0 ? "text-emerald-300" : r.diff < 0 ? "text-rose-300" : "")}>
                  {r.diff > 0 ? `+${r.diff}` : r.diff}
                </td>
                <td className={cn("rounded-r-sm py-2 pr-4 text-right text-xl font-semibold", NUM)}>{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
