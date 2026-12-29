import type { Metadata } from "next";
import { Oswald } from "next/font/google";
import { notFound } from "next/navigation";
import { CalendarRange, Swords, Trophy, Users } from "lucide-react";
import Registration from "@/components/liga/Registration";
import Schedule from "@/components/liga/Schedule";
import StandingsTable, { TeamTag, type StandingRow } from "@/components/liga/StandingsTable";
import TeamPhotos from "@/components/liga/TeamPhotos";
import type { TeamLite, WeekLite } from "@/components/liga/types";
import { features } from "@/config/features";
import { supabaseConfig } from "@/config/site";
import { cn } from "@/lib/format";
import { LIGA_FACES } from "@/lib/liga-faces";
import {
  LIGA,
  ligaMatches,
  ligaPlayerCount,
  ligaPlayoffs,
  ligaRoundCount,
  ligaStandings,
  ligaTeams,
  ligaTotalWeeks,
  ligaWeekCount,
  weekDate,
  type LigaTeam,
  type PlayoffMatch,
} from "@/lib/liga";

/** Foto potongan (tanpa background) hasil olahan: /liga/cutout/<nama-file>.webp */
const cutoutKey = (avatar: string) => (avatar.split("/").pop() ?? "").replace(/\.[^.]+$/, "").toLowerCase().replace(/ /g, "-");

const oswald = Oswald({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-oswald", display: "swap" });
const NUM = "font-[family-name:var(--font-oswald)]";

const description = "Liga KINFOLK — turnamen 2vs2: klasemen, jadwal pertandingan tiap minggu, playoff, dan pendaftaran peserta.";
export const metadata: Metadata = {
  title: "Liga KINFOLK",
  description,
  openGraph: { title: "Liga KINFOLK", description },
  twitter: { card: "summary_large_image", title: "Liga KINFOLK", description },
};

const lite = (t: LigaTeam): TeamLite => ({
  id: t.id,
  name: t.name,
  tag: t.tag,
  color: t.color,
  players: t.players.map((p) => ({ name: p.name, nickname: p.nickname, avatar: p.member.avatar, cutout: `/liga/cutout/${cutoutKey(p.member.avatar)}.webp`, face: LIGA_FACES[cutoutKey(p.member.avatar)], focus: p.member.avatarFocus })),
});

const dateLabel = (d: Date) => d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

function PlayoffCard({ m }: { m: PlayoffMatch }) {
  const side = (t: LigaTeam | null, seed: string) =>
    t ? (
      <span className="flex items-center gap-2.5">
        <TeamTag team={lite(t)} />
        <span className={cn("uppercase tracking-wide text-white", NUM)}>{t.name}</span>
      </span>
    ) : (
      <span className="flex items-center gap-2.5 text-white/45">
        <span className="grid size-8 place-items-center rounded-md border border-dashed border-white/20 text-xs">?</span>
        {seed}
      </span>
    );
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
      <p className={cn("text-xs uppercase tracking-[0.22em] text-red-300", NUM)}>{m.label}</p>
      <p className="mt-0.5 text-xs text-white/45">{dateLabel(m.date)}</p>
      <div className="mt-3 space-y-2 text-sm">
        {side(m.home, m.homeSeed)}
        <p className={cn("pl-10 text-xs tracking-[0.3em] text-white/30", NUM)}>VS</p>
        {side(m.away, m.awaySeed)}
      </div>
    </div>
  );
}

export default function LigaPage() {
  if (!features.league) notFound();

  const standings = ligaStandings();
  const rows: StandingRow[] = standings.map((r) => ({
    team: lite(r.team),
    rank: r.rank,
    move: r.move,
    played: r.played,
    won: r.won,
    lost: r.lost,
    diff: r.gamesFor - r.gamesAgainst,
    points: r.points,
    weekly: r.weekly,
  }));
  const leader = rows[0];
  const teams = ligaTeams.map(lite);
  const byId = new Map(teams.map((t) => [t.id, t]));
  const weeks: WeekLite[] = Array.from({ length: ligaWeekCount }, (_, i) => {
    const week = i + 1;
    const list = ligaMatches.filter((m) => m.week === week);
    return {
      week,
      dateLabel: dateLabel(weekDate(week)),
      played: week <= LIGA.playedWeeks,
      sessions: ([1, 2] as const)
        .map((s) => {
          const ms = list.filter((m) => m.session === s);
          return {
            label: s === 1 ? "Main ke-1" : "Main ke-2",
            time: LIGA.sessions[s - 1],
            round: ms[0]?.round ?? 0,
            matches: ms.map((m) => ({ id: m.id, round: m.round, home: byId.get(m.home)!, away: byId.get(m.away)!, score: m.score })),
          };
        })
        .filter((s) => s.matches.length),
    };
  });
  const current = Math.min(LIGA.playedWeeks + 1, ligaWeekCount);
  const playedRounds = ligaMatches.filter((m) => m.score).reduce((a, m) => Math.max(a, m.round), 0);
  const po = ligaPlayoffs();
  const account = supabaseConfig.url && supabaseConfig.publishableKey ? { url: supabaseConfig.url, key: supabaseConfig.publishableKey } : null;

  return (
    <div className={cn(oswald.variable, "relative overflow-hidden px-4 pb-24 pt-28 sm:px-6 sm:pt-36")}>
      {/* Latar ala panggung siaran: kilau merah & biru di tepi. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[42rem] bg-[radial-gradient(60%_50%_at_15%_10%,rgba(220,38,38,0.28),transparent_70%),radial-gradient(50%_45%_at_90%_5%,rgba(59,130,246,0.22),transparent_70%)]" aria-hidden />

      <div className="relative mx-auto max-w-6xl">
        {/* ---------------------------------------------------------------- Judul */}
        <header className="text-center">
          <p className={cn("text-sm uppercase tracking-[0.45em] text-white/60", NUM)}>Liga KINFOLK · {LIGA.season}</p>
          <h1 className={cn("mt-2 text-5xl font-bold uppercase leading-none tracking-tight text-white sm:text-7xl", NUM)}>
            Total Points <span className="text-red-500">Ranking</span>
          </h1>
          <div className={cn("mt-4 inline-flex flex-wrap items-stretch justify-center overflow-hidden rounded-sm text-sm uppercase tracking-wider", NUM)}>
            <span className="bg-red-600 px-3 py-1.5 text-white">Liga Minggu {Math.min(LIGA.playedWeeks, ligaWeekCount)}</span>
            <span className="bg-white px-3 py-1.5 font-semibold text-black">
              Ronde {playedRounds} / {ligaRoundCount}
            </span>
            <span className="bg-black/60 px-3 py-1.5 text-white/80">2vs2 · Best of {LIGA.bestOf}</span>
          </div>
          <p className="mx-auto mt-3 max-w-xl text-xs text-white/45">Data contoh — peserta & skor masih dummy sampai pendaftaran ditutup.</p>
        </header>

        {/* ---------------------------------------------------------------- Pemimpin klasemen */}
        {leader ? (
          <section aria-label="Pemimpin klasemen" className="relative mt-8 overflow-hidden rounded-lg bg-linear-to-r from-red-800 via-red-700 to-[#2a0a10] shadow-[0_20px_60px_-20px_rgba(220,38,38,0.6)]">
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(115deg,transparent_0_22px,rgba(255,255,255,0.035)_22px_44px)]" aria-hidden />
            <div className="relative flex flex-col items-center gap-4 px-5 pt-5 sm:flex-row sm:items-end sm:gap-6 sm:px-8 sm:pt-4">
              <span className={cn("self-center text-6xl font-bold text-white sm:text-7xl", NUM)}>#1</span>
              <TeamPhotos team={leader.team} />
              <div className="flex flex-1 flex-wrap items-center justify-center gap-4 pb-5 sm:justify-between sm:pb-6">
                <div className="flex items-center gap-3">
                  <TeamTag team={leader.team} className="size-12 text-sm" />
                  <span className="h-10 w-px bg-white/30" aria-hidden />
                  <div>
                    <p className={cn("text-3xl font-semibold uppercase leading-none text-white sm:text-4xl", NUM)}>{leader.team.name}</p>
                    <p className="mt-1 text-sm text-white/75">{leader.team.players.map((p) => p.nickname).join(" & ")}</p>
                  </div>
                </div>
                <p className={cn("text-3xl uppercase text-white sm:text-5xl", NUM)}>
                  Total Pts <span className="font-bold">{leader.points}</span>
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {/* ---------------------------------------------------------------- Klasemen */}
        <section aria-label="Klasemen" className="mt-4">
          <StandingsTable rows={rows} weeks={ligaWeekCount} playedWeeks={LIGA.playedWeeks} playoffSpots={LIGA.playoffTeams} />
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/45">
            <span>M1–M{ligaWeekCount} = poin tiap minggu</span>
            <span>Menang = {LIGA.pointsWin} poin · Kalah = 0</span>
            <span>Selisih = game menang − game kalah</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-[3px] bg-red-500" /> {LIGA.playoffTeams} besar lolos playoff
            </span>
          </p>
        </section>

        {/* ---------------------------------------------------------------- Jadwal */}
        <section aria-labelledby="jadwal-title" className="mt-16">
          <h2 id="jadwal-title" className={cn("text-3xl font-semibold uppercase tracking-wide text-white sm:text-4xl", NUM)}>
            Jadwal <span className="text-red-500">Pertandingan</span>
          </h2>
          <p className="mt-1 mb-5 text-sm text-white/55">
            Tiap minggu 1 hari main, setiap tim bertanding 2× melawan tim berbeda ({LIGA.sessions.join(" & ")} WIB).
          </p>
          <Schedule weeks={weeks} teams={teams} current={current} />
        </section>

        {/* ---------------------------------------------------------------- Playoff */}
        <section aria-labelledby="playoff-title" className="mt-16">
          <h2 id="playoff-title" className={cn("text-3xl font-semibold uppercase tracking-wide text-white sm:text-4xl", NUM)}>
            Playoff <span className="text-red-500">{LIGA.playoffTeams} Besar</span>
          </h2>
          <p className="mt-1 mb-5 text-sm text-white/55">Lawan ditentukan setelah liga selesai (minggu {ligaWeekCount}).</p>
          <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
            <div className="space-y-3">
              {po.semis.map((m) => (
                <PlayoffCard key={m.id} m={m} />
              ))}
            </div>
            <Trophy className="mx-auto hidden size-10 text-amber-300/80 md:block" aria-hidden />
            <div className="space-y-3">
              {po.finals.map((m) => (
                <PlayoffCard key={m.id} m={m} />
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- Format & pendaftaran */}
        <section aria-labelledby="daftar-title" className="mt-16 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h2 id="daftar-title" className={cn("text-3xl font-semibold uppercase tracking-wide text-white sm:text-4xl", NUM)}>
              Format <span className="text-red-500">Liga</span>
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                { icon: Users, title: `${ligaPlayerCount} peserta → ${ligaTeams.length} tim`, text: "Daftar perorangan, lalu dipasangkan jadi tim 2vs2." },
                { icon: Swords, title: `Liga 1 putaran · ${ligaRoundCount} ronde`, text: `Tiap tim bertemu semua tim lain sekali — ${ligaMatches.length} pertandingan, best of ${LIGA.bestOf}.` },
                { icon: CalendarRange, title: `${ligaWeekCount} minggu liga`, text: "1 hari main per minggu, tiap tim main 2× di hari itu." },
                { icon: Trophy, title: `Playoff · total ±${ligaTotalWeeks} minggu`, text: `${LIGA.playoffTeams} besar: semifinal, lalu Grand Final & perebutan juara 3.` },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                  <Icon className="size-5 text-red-400" aria-hidden />
                  <p className={cn("mt-2 text-lg uppercase tracking-wide text-white", NUM)}>{title}</p>
                  <p className="mt-1 text-sm text-white/55">{text}</p>
                </li>
              ))}
            </ul>
          </div>
          <Registration config={account} signupHref={features.characters ? "/karakter" : null} />
        </section>
      </div>
    </div>
  );
}
