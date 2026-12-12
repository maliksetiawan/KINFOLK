/**
 * Main Story Campaign — 5 Bab: Sanctuary Plaza → Whispering Woods → Shattered Ruins → Frostpeak Glacier → Ignis Caldera →
 * Abyssal Demon Realm (Demon Overlord). Langkah & hadiah SAMA dengan game_story_steps() / game_story_claim() di server
 * (supabase/rpg-dunia.sql). Progres kill dihitung server dari laporan kill (game_field_loot) & klaim World Boss.
 */
import type { MapId } from "./realmMaps";

export type StoryNpc = "guard" | "forge";

export interface StoryObjective {
  /** Id monster yang dihitung (lihat FOES di arena.ts). */
  ids: string[];
  need: number;
  label: string;
}

export interface StoryStep {
  /** Nomor langkah (urutan global). */
  step: number;
  chapter: number;
  /** "talk" = bicara dengan NPC; "kill" = kalahkan monster. */
  kind: "talk" | "kill";
  npc?: StoryNpc;
  objectives: StoryObjective[];
  /** Judul misi singkat (tracker). */
  title: string;
  /** Petunjuk zona tujuan. */
  hint: string;
  /** Peta tujuan (navigasi tracker). */
  map: MapId;
  /** Titik tujuan di peta itu (panah penunjuk jalan). */
  target: { x: number; z: number };
}

export interface StoryChapter {
  chapter: number;
  title: string;
  range: string;
  map: MapId;
  /** Potret NPC/Boss di dialog. */
  speaker: { name: string; role: string; color: string; glyph: string };
  intro: string[];
  outro: string[];
  /** Teks hadiah bab (SAMA dengan server). */
  rewards: string[];
}

export const MAIN_STORY_QUESTS: StoryStep[] = [
  {
    step: 0,
    chapter: 1,
    kind: "talk",
    npc: "guard",
    objectives: [],
    title: "Bicara dengan Penjaga Sanctuary",
    hint: "Temui Penjaga Sanctuary di dekat titik muncul Sanctuary Plaza (tekan E).",
    map: "plaza",
    target: { x: -3.7, z: 7.7 },
  },
  {
    step: 1,
    chapter: 1,
    kind: "kill",
    objectives: [
      { ids: ["forest_slime", "dire_wolf", "goblin_scout"], need: 12, label: "Kalahkan monster Whispering Woods" },
      { ids: ["goblin_scout"], need: 3, label: "Kalahkan Goblin Scout" },
    ],
    title: "Fragmen Segel Alam",
    hint: "Masuk gerbang utara Plaza ke Whispering Woods. Goblin Scout bersarang jauh di dalam hutan.",
    map: "woods",
    target: { x: 83, z: -150 },
  },
  {
    step: 2,
    chapter: 2,
    kind: "kill",
    objectives: [
      { ids: ["stone_golem"], need: 1, label: "Kalahkan Ancient Stone Golem" },
      { ids: ["fallen_paladin"], need: 1, label: "Kalahkan Fallen Paladin" },
    ],
    title: "Fragmen Segel Batu",
    hint: "Shattered Ruins (gerbang barat Plaza). Fallen Paladin menjaga benteng kerangka.",
    map: "ruins",
    target: { x: -162, z: 23 },
  },
  {
    step: 3,
    chapter: 3,
    kind: "kill",
    objectives: [{ ids: ["glacier_valkyrie"], need: 1, label: "Kalahkan Glacier Valkyrie" }],
    title: "Fragmen Segel Es",
    hint: "Frostpeak Glacier — Glacier Valkyrie bertahta di lingkaran pilar es di tengah gletser.",
    map: "frost",
    target: { x: 330, z: -330 },
  },
  {
    step: 4,
    chapter: 4,
    kind: "kill",
    objectives: [{ ids: ["inferno_drake"], need: 1, label: "Kalahkan Inferno Drake" }],
    title: "Taklukkan Inferno Drake",
    hint: "Ignis Caldera — sarang Inferno Drake di tengah kaldera, dekat sungai lava.",
    map: "ignis",
    target: { x: 330, z: 270 },
  },
  {
    step: 5,
    chapter: 4,
    kind: "talk",
    npc: "forge",
    objectives: [],
    title: "Tempa Eclipse Key di Blacksmith",
    hint: "Kembali ke Sanctuary Plaza, bicara dengan Blacksmith di Toko Senjata (tekan E).",
    map: "plaza",
    target: { x: 13.4, z: 13.9 },
  },
  {
    step: 6,
    chapter: 5,
    kind: "kill",
    objectives: [{ ids: ["demon_overlord"], need: 1, label: "Kalahkan Demon Overlord" }],
    title: "Akhiri Gerhana Bulan Merah",
    hint: "Abyssal Demon Realm — Demon Overlord di dasar kawah (atau saat event World Boss 12.00 & 20.00 WIB).",
    map: "crater",
    target: { x: 20, z: 157 },
  },
];

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    chapter: 1,
    title: "Kebangkitan di Sanctuary",
    range: "Lv. 1–15",
    map: "woods",
    speaker: { name: "Penjaga Sanctuary", role: "Pelindung Plaza", color: "#fbbf24", glyph: "🛡️" },
    intro: [
      "Kau akhirnya terbangun, Pengembara. Sejak Gerhana Bulan Merah muncul, lima Segel yang menjaga Kinfolk mulai retak satu per satu.",
      "Hanya mereka yang terbangun — Awakened Traveler — yang bisa memulihkannya. Mandat itu kini milikmu.",
      "Mulailah dari Whispering Woods di utara. Para goblin mencuri Fragmen Segel Alam. Rebut kembali!",
    ],
    outro: [
      "Fragmen Segel Alam berdenyut hijau di tanganmu. Hutan kembali berbisik tenang.",
      "Tapi gema dari reruntuhan barat semakin kuat… Segel Batu memanggilmu.",
    ],
    rewards: ["+1.500 EXP", "+2.000 Koin", "Gear R"],
  },
  {
    chapter: 2,
    title: "Gema Reruntuhan Kuno",
    range: "Lv. 16–30",
    map: "ruins",
    speaker: { name: "Roh Paladin", role: "Penjaga Kuil Runtuh", color: "#fb923c", glyph: "⚔️" },
    intro: [
      "Dulu aku bersumpah melindungi kuil ini. Kini sumpah itu dibelokkan Gerhana — tubuhku berjalan sebagai Fallen Paladin.",
      "Hancurkan Golem Kuno dan bebaskan aku. Hanya dengan begitu Fragmen Segel Batu bisa pulih.",
    ],
    outro: ["Terima kasih, Pengembara… Akhirnya aku bisa beristirahat.", "Segel Batu pulih. Angin dingin dari utara-timur membawa tangisan gletser."],
    rewards: ["+6.000 EXP", "+30 Enhancement Shards", "+3 Skill Scroll", "Gear SR"],
  },
  {
    chapter: 3,
    title: "Tangisan Gletser Beku",
    range: "Lv. 31–45",
    map: "frost",
    speaker: { name: "Glacier Valkyrie", role: "Ratu Gletser yang Tersesat", color: "#67e8f9", glyph: "❄️" },
    intro: [
      "Siapa yang berani melangkah ke bawah Aurora? Gletser ini milikku… Gerhana berjanji aku akan abadi di sini.",
      "Jika kau menginginkan Fragmen Segel Es, rebutlah dari genggamanku yang membeku!",
    ],
    outro: ["Es di mata sang Valkyrie mencair. Fragmen Segel Es kini murni kembali.", "Jauh di tenggara, langit memerah — kaldera api mulai bergolak."],
    rewards: ["+15.000 EXP", "+10 Astral Diamonds", "Gear SSR"],
  },
  {
    chapter: 4,
    title: "Amarah Kawah Magma",
    range: "Lv. 46–55",
    map: "ignis",
    speaker: { name: "Blacksmith Sanctuary", role: "Penempa Kunci Kuno", color: "#f97316", glyph: "🔨" },
    intro: [
      "Empat fragmen sudah terkumpul, tapi gerbang Dunia Iblis hanya terbuka dengan Eclipse Key.",
      "Untuk menempanya aku butuh jantung api Inferno Drake. Kalahkan naga itu di Ignis Caldera, lalu bawa kembali padaku!",
    ],
    outro: ["Dentang palu menggema… Eclipse Key tertempa dari jantung naga dan empat fragmen segel.", "Gerbang Abyssal Demon Realm kini menunggumu. Bersiaplah untuk pertempuran terakhir."],
    rewards: ["+25.000 EXP", "+15 Astral Diamonds", "+3 Abyssal Core (bahan MYTHIC)"],
  },
  {
    chapter: 5,
    title: "Gerhana Raja Iblis",
    range: "Lv. 56–60+",
    map: "crater",
    speaker: { name: "Demon Overlord", role: "Raja Gerhana Merah", color: "#e11d48", glyph: "👹" },
    intro: [
      "Jadi kaulah serangga yang mengumpulkan segel-segel itu. Bulan Merah adalah mahkotaku, dan Kinfolk adalah singgasanaku!",
      "Datanglah ke kawah, Awakened Traveler. Akan kutunjukkan apa arti keputusasaan.",
    ],
    outro: [
      "Raungan terakhir sang Overlord memecah langit. Gerhana Bulan Merah perlahan memudar…",
      "Cahaya kembali ke Kinfolk. Namamu akan dikenang selamanya — Savior of Kinfolk.",
    ],
    rewards: ["Gelar eksklusif: Savior of Kinfolk", "+50.000 Koin", "+25 Astral Diamonds", "Mythic Material Chest (10 Abyssal Core + 60 Enhancement Shards)"],
  },
];

/** Status cerita per karakter (SAMA dengan kolom game_characters.story). */
export interface StoryState {
  /** Langkah aktif (indeks MAIN_STORY_QUESTS). */
  step: number;
  /** Progres objektif langkah aktif. */
  a: number;
  b: number;
  /** Bab yang hadiahnya siap diklaim (semua langkah bab selesai). */
  claim: number | null;
  /** Seluruh cerita tamat. */
  done: boolean;
  /** Gelar eksklusif (tamat). */
  title?: string | null;
}

export const emptyStory = (): StoryState => ({ step: 0, a: 0, b: 0, claim: null, done: false, title: null });

export function parseStory(raw: unknown): StoryState {
  const s = emptyStory();
  if (!raw || typeof raw !== "object") return s;
  const r = raw as Partial<StoryState>;
  if (typeof r.step === "number") s.step = Math.max(0, Math.min(MAIN_STORY_QUESTS.length, Math.floor(r.step)));
  if (typeof r.a === "number") s.a = r.a;
  if (typeof r.b === "number") s.b = r.b;
  if (typeof r.claim === "number") s.claim = r.claim;
  if (r.done === true) s.done = true;
  if (typeof r.title === "string") s.title = r.title;
  return s;
}

export const storyStep = (s: StoryState) => (s.done ? null : (MAIN_STORY_QUESTS[s.step] ?? null));
export const storyChapter = (n: number) => STORY_CHAPTERS.find((c) => c.chapter === n) ?? null;
/** Progres objektif ke-i langkah aktif. */
export const objectiveProgress = (s: StoryState, i: number) => (i === 0 ? s.a : s.b);
