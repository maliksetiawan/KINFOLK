/**
 * Liga KINFOLK — format & data contoh (dummy).
 *
 * Format: peserta daftar perorangan → dipasangkan jadi tim 2vs2 → liga 1 putaran (tiap tim bertemu semua tim
 * lain sekali) → 4 besar lanjut ke playoff (semifinal 1v4 & 2v3, lalu final + perebutan juara 3).
 * Jadwal: 1 hari main per minggu, tiap tim main 2× di hari itu (= 2 ronde per minggu).
 * Tiap pertandingan best-of-3; menang = 3 poin, kalah = 0. Urutan klasemen: poin → selisih game → game menang.
 *
 * Semua data di file ini masih CONTOH (20 anggota KINFOLK dipasangkan acak, skor fiktif) sampai pendaftaran asli ditutup.
 */
import { allMembers, type Member } from "@/data/kinfolk-data";

export interface LigaPlayer {
  name: string;
  nickname: string;
  /** Anggota KINFOLK (foto & profil) — data contoh memakai anggota asli. */
  member: Member;
}

export interface LigaTeam {
  id: number;
  name: string;
  tag: string;
  color: string;
  players: [LigaPlayer, LigaPlayer];
}

export interface LigaMatch {
  id: string;
  round: number;
  week: number;
  /** Sesi di hari main: 1 = main pertama, 2 = main kedua. */
  session: 1 | 2;
  home: number;
  away: number;
  /** Skor game (best-of-3); null = belum dimainkan. */
  score: [number, number] | null;
}

export interface LigaRow {
  team: LigaTeam;
  rank: number;
  /** Perubahan peringkat dibanding minggu sebelumnya (positif = naik). */
  move: number;
  played: number;
  won: number;
  lost: number;
  gamesFor: number;
  gamesAgainst: number;
  points: number;
  /** Poin per minggu liga (null = minggu belum dimainkan). */
  weekly: (number | null)[];
}

export interface PlayoffMatch {
  id: string;
  label: string;
  /** Teks seed bila tim belum pasti, mis. "Peringkat 1". */
  homeSeed: string;
  awaySeed: string;
  home: LigaTeam | null;
  away: LigaTeam | null;
  date: Date;
  score: [number, number] | null;
}

// ------------------------------------------------------------------ Pengaturan musim (contoh)
export const LIGA = {
  season: "Musim 1",
  /** Hari main pertama (Sabtu). */
  start: new Date("2026-11-21T19:00:00+07:00"),
  /** Jam dua sesi di hari main (WIB). */
  sessions: ["19.00", "20.30"] as const,
  pointsWin: 3,
  bestOf: 3,
  playoffTeams: 4,
  /** Minggu liga yang sudah selesai dimainkan (data contoh). */
  playedWeeks: 4,
} as const;

// ------------------------------------------------------------------ Peserta & tim contoh
/** Angka acak deterministik (data contoh selalu sama di server & browser). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 20 anggota KINFOLK (urutan diacak tetap) sebagai peserta contoh. */
const DUMMY_PLAYERS: LigaPlayer[] = (() => {
  const r = seeded(1207);
  const pool = [...allMembers];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 20).map((member) => ({ name: member.name, nickname: member.nickname ?? member.name.split(" ")[0], member }));
})();

const TEAM_NAMES: [string, string, string][] = [
  ["Silver Phoenix", "SPX", "#f43f5e"],
  ["Azure Wolves", "AZW", "#38bdf8"],
  ["Crimson Kin", "CKN", "#ef4444"],
  ["Night Owls", "NOW", "#a78bfa"],
  ["Golden Hour", "GDH", "#f59e0b"],
  ["Storm Riders", "STR", "#22d3ee"],
  ["Jade Serpent", "JDS", "#34d399"],
  ["Iron Lotus", "IRL", "#f472b6"],
  ["Ember Duo", "EMB", "#fb923c"],
  ["Frost Bite", "FRB", "#93c5fd"],
];

/** Peserta diacak lalu dipasangkan berurutan → tim 2vs2. */
function makeTeams(players: LigaPlayer[]): LigaTeam[] {
  const r = seeded(2026);
  const pool = [...players];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const teams: LigaTeam[] = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    const [name, tag, color] = TEAM_NAMES[teams.length % TEAM_NAMES.length];
    teams.push({ id: teams.length, name, tag, color, players: [pool[i], pool[i + 1]] });
  }
  return teams;
}

/**
 * Jadwal round-robin (metode lingkaran): n tim → n−1 ronde, tiap ronde semua tim main sekali.
 * Jumlah tim ganjil → ditambah "libur" (bye) supaya tiap ronde 1 tim istirahat.
 */
function roundRobin(teamCount: number): [number, number][][] {
  const ids: number[] = Array.from({ length: teamCount }, (_, i) => i);
  if (ids.length % 2) ids.push(-1);
  const n = ids.length;
  const rounds: [number, number][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = ids[i];
      const b = ids[n - 1 - i];
      if (a < 0 || b < 0) continue;
      pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    ids.splice(1, 0, ids.pop()!);
  }
  return rounds;
}

/** Skor best-of-3 contoh: tim yang lebih kuat lebih sering menang. */
function fakeScore(r: () => number, strengthA: number, strengthB: number): [number, number] {
  const pA = strengthA / (strengthA + strengthB);
  let a = 0;
  let b = 0;
  while (a < 2 && b < 2) {
    if (r() < pA) a++;
    else b++;
  }
  return [a, b];
}

export const ligaTeams = makeTeams(DUMMY_PLAYERS);
export const ligaPlayerCount = DUMMY_PLAYERS.length;

const rounds = roundRobin(ligaTeams.length);
export const ligaRoundCount = rounds.length;
/** Minggu liga (2 ronde per minggu). */
export const ligaWeekCount = Math.ceil(rounds.length / 2);

export const ligaMatches: LigaMatch[] = (() => {
  const r = seeded(77);
  const strength = ligaTeams.map(() => 0.6 + r() * 0.8);
  return rounds.flatMap((pairs, ri) => {
    const week = Math.floor(ri / 2) + 1;
    return pairs.map(([home, away], mi) => ({
      id: `R${ri + 1}-${mi + 1}`,
      round: ri + 1,
      week,
      session: (ri % 2 === 0 ? 1 : 2) as 1 | 2,
      home,
      away,
      score: week <= LIGA.playedWeeks ? fakeScore(r, strength[home], strength[away]) : null,
    }));
  });
})();

/** Tanggal hari main minggu ke-w (1 = minggu pertama). */
export function weekDate(week: number): Date {
  return new Date(LIGA.start.getTime() + (week - 1) * 7 * 24 * 3600 * 1000);
}

/** Klasemen sampai (dan termasuk) minggu tertentu. */
function standingsAt(uptoWeek: number): LigaRow[] {
  const rows = new Map<number, LigaRow>(
    ligaTeams.map((team) => [
      team.id,
      { team, rank: 0, move: 0, played: 0, won: 0, lost: 0, gamesFor: 0, gamesAgainst: 0, points: 0, weekly: Array.from({ length: ligaWeekCount }, () => null) },
    ]),
  );
  for (const m of ligaMatches) {
    if (!m.score || m.week > uptoWeek) continue;
    const [a, b] = m.score;
    for (const [id, gf, ga] of [
      [m.home, a, b],
      [m.away, b, a],
    ] as const) {
      const row = rows.get(id)!;
      const win = gf > ga;
      row.played++;
      row.won += win ? 1 : 0;
      row.lost += win ? 0 : 1;
      row.gamesFor += gf;
      row.gamesAgainst += ga;
      const pts = win ? LIGA.pointsWin : 0;
      row.points += pts;
      row.weekly[m.week - 1] = (row.weekly[m.week - 1] ?? 0) + pts;
    }
  }
  const list = [...rows.values()].sort(
    (x, y) =>
      y.points - x.points ||
      y.gamesFor - y.gamesAgainst - (x.gamesFor - x.gamesAgainst) ||
      y.gamesFor - x.gamesFor ||
      x.team.name.localeCompare(y.team.name),
  );
  list.forEach((row, i) => (row.rank = i + 1));
  return list;
}

/** Klasemen terkini + panah naik/turun dibanding minggu sebelumnya. */
export function ligaStandings(): LigaRow[] {
  const now = standingsAt(LIGA.playedWeeks);
  if (LIGA.playedWeeks > 1) {
    const prev = new Map(standingsAt(LIGA.playedWeeks - 1).map((r) => [r.team.id, r.rank]));
    for (const row of now) row.move = (prev.get(row.team.id) ?? row.rank) - row.rank;
  }
  return now;
}

/** Playoff: minggu setelah liga selesai → semifinal; minggu berikutnya → final & perebutan juara 3. */
export function ligaPlayoffs(): { semis: PlayoffMatch[]; finals: PlayoffMatch[]; semiWeek: number; finalWeek: number } {
  const leagueDone = LIGA.playedWeeks >= ligaWeekCount;
  const top = leagueDone ? ligaStandings().slice(0, LIGA.playoffTeams).map((r) => r.team) : [];
  const semiWeek = ligaWeekCount + 1;
  const finalWeek = ligaWeekCount + 2;
  const seed = (i: number) => top[i] ?? null;
  return {
    semiWeek,
    finalWeek,
    semis: [
      { id: "SF1", label: "Semifinal 1", homeSeed: "Peringkat 1", awaySeed: "Peringkat 4", home: seed(0), away: seed(3), date: weekDate(semiWeek), score: null },
      { id: "SF2", label: "Semifinal 2", homeSeed: "Peringkat 2", awaySeed: "Peringkat 3", home: seed(1), away: seed(2), date: weekDate(semiWeek), score: null },
    ],
    finals: [
      { id: "F", label: "Grand Final", homeSeed: "Pemenang SF1", awaySeed: "Pemenang SF2", home: null, away: null, date: weekDate(finalWeek), score: null },
      { id: "3RD", label: "Perebutan Juara 3", homeSeed: "Kalah SF1", awaySeed: "Kalah SF2", home: null, away: null, date: weekDate(finalWeek), score: null },
    ],
  };
}

export const ligaTotalWeeks = ligaWeekCount + 2;
