/**
 * Data "Create Your Character": karakter modular (badan + kepala + rambut + baju) + helper.
 * Sengaja tanpa three.js supaya ringan & bisa dipakai di server.
 *
 * Model 3D: Quaternius "Universal Base Characters" & "Modular Character Outfits – Fantasy"
 * (https://quaternius.com) — lisensi CC0 1.0. File ada di public/characters/modular/.
 */

export interface Option<T extends string = string> {
  id: T;
  label: string;
  /** Warna contoh untuk tombol pilihan (opsional). */
  swatch?: string;
}

/** Warna sebagai hex (dipakai mesin 3D) + swatch untuk tombol. */
export interface ColorOption extends Option {
  hex: string;
}

export const genders = [
  { id: "m", label: "Cowok" },
  { id: "f", label: "Cewek" },
] as const satisfies readonly Option[];

export const skins = [
  { id: "fair", label: "Putih", hex: "#e6bf9f", swatch: "#e6bf9f" },
  { id: "light", label: "Kuning langsat", hex: "#d4a37a", swatch: "#d4a37a" },
  { id: "tan", label: "Sawo matang", hex: "#b37a4d", swatch: "#b37a4d" },
  { id: "brown", label: "Cokelat", hex: "#875434", swatch: "#875434" },
  { id: "deep", label: "Gelap", hex: "#563421", swatch: "#563421" },
] as const satisfies readonly ColorOption[];

export const eyeColors = [
  { id: "brown", label: "Cokelat", hex: "#6b3e1f", swatch: "#6b3e1f" },
  { id: "black", label: "Hitam", hex: "#1c1410", swatch: "#1c1410" },
  { id: "hazel", label: "Hazel", hex: "#8a6a2c", swatch: "#8a6a2c" },
  { id: "green", label: "Hijau", hex: "#3f8a4c", swatch: "#3f8a4c" },
  { id: "blue", label: "Biru", hex: "#3a74c4", swatch: "#3a74c4" },
  { id: "gray", label: "Abu", hex: "#8a96a3", swatch: "#8a96a3" },
  { id: "amber", label: "Amber", hex: "#d89a22", swatch: "#d89a22" },
  { id: "violet", label: "Ungu", hex: "#8a4fd0", swatch: "#8a4fd0" },
  { id: "red", label: "Merah", hex: "#c42a2a", swatch: "#c42a2a" },
] as const satisfies readonly ColorOption[];

export const hairs = [
  { id: "none", label: "Botak" },
  { id: "short", label: "Belah samping" },
  { id: "buzz", label: "Cepak" },
  { id: "buzzsoft", label: "Cepak halus" },
  { id: "long", label: "Panjang" },
  { id: "buns", label: "Cepol" },
  { id: "ponytail", label: "Kuncir kuda" },
  { id: "mohawk", label: "Mohawk" },
  { id: "afro", label: "Afro" },
  { id: "spiky", label: "Jabrik" },
  { id: "pigtails", label: "Kuncir dua" },
  { id: "bob", label: "Bob" },
  { id: "braid", label: "Kepang" },
  { id: "twinbuns", label: "Cepol dua" },
  { id: "sidepony", label: "Kuncir samping" },
  { id: "bangs", label: "Panjang berponi" },
  { id: "monarch", label: "Monarch berlapis" },
  { id: "empress", label: "Empress panjang" },
] as const satisfies readonly Option[];

/** Gaya rambut yang ditawarkan per gender (data tetap satu daftar supaya kode karakter tidak berubah). */
export const HAIR_BY_GENDER: Record<"m" | "f", readonly (typeof hairs)[number]["id"][]> = {
  m: ["monarch", "short", "buzz", "long", "buns", "mohawk", "spiky", "afro", "ponytail", "empress", "none"],
  f: ["empress", "long", "bangs", "bob", "ponytail", "pigtails", "braid", "buns", "twinbuns", "sidepony", "afro", "buzzsoft", "monarch"],
};
export const hairsFor = (gender: "m" | "f") => HAIR_BY_GENDER[gender].map((id) => hairs.find((h) => h.id === id)!);

export const hairColors = [
  { id: "black", label: "Hitam", hex: "#1d1a19", swatch: "#1d1a19" },
  { id: "darkbrown", label: "Cokelat tua", hex: "#3b2418", swatch: "#3b2418" },
  { id: "brown", label: "Cokelat", hex: "#6e4426", swatch: "#6e4426" },
  { id: "auburn", label: "Merah bata", hex: "#8e3a1e", swatch: "#8e3a1e" },
  { id: "blonde", label: "Pirang", hex: "#d9b46a", swatch: "#d9b46a" },
  { id: "platinum", label: "Platinum", hex: "#ece6da", swatch: "#ece6da" },
  { id: "silver", label: "Perak", hex: "#a9adb5", swatch: "#a9adb5" },
  { id: "red", label: "Merah", hex: "#c4242c", swatch: "#c4242c" },
  { id: "pink", label: "Pink", hex: "#f07ab0", swatch: "#f07ab0" },
  { id: "blue", label: "Biru", hex: "#3a64d8", swatch: "#3a64d8" },
  { id: "green", label: "Hijau", hex: "#2f9a62", swatch: "#2f9a62" },
  { id: "violet", label: "Ungu", hex: "#7a4ad0", swatch: "#7a4ad0" },
] as const satisfies readonly ColorOption[];

export const beards = [
  { id: "none", label: "Tanpa" },
  { id: "full", label: "Brewok" },
] as const satisfies readonly Option[];

/**
 * Atasan: 2 set asli Quaternius + gabungan potongan antar-set (badan/lengan/sabuk) & tanpa lengan.
 * Urutan = digit di kode karakter → tambah di BELAKANG saja.
 */
export const topStyles = [
  { id: "peasant", label: "Petualang" },
  { id: "ranger", label: "Ranger" },
  { id: "vest", label: "Rompi pemburu" },
  { id: "tunic", label: "Tunik ranger" },
  { id: "belted", label: "Petualang bersabuk" },
  { id: "plain", label: "Ranger polos" },
  { id: "sleeveless", label: "Tanpa lengan" },
  { id: "rangersl", label: "Ranger tanpa lengan" },
] as const satisfies readonly Option[];

export const bottomStyles = [
  { id: "peasant", label: "Petualang" },
  { id: "ranger", label: "Ranger" },
  { id: "shorts", label: "Celana pendek" },
  { id: "rshorts", label: "Pendek ranger" },
] as const satisfies readonly Option[];

export const shoeStyles = [
  { id: "peasant", label: "Sepatu kain" },
  { id: "ranger", label: "Bot ranger" },
  { id: "barefoot", label: "Nyeker" },
] as const satisfies readonly Option[];

/** Warna kain: "asli" & "varian" = tekstur bawaan, sisanya = tekstur asli diberi warna. */
export const fabricColors = [
  { id: "asli", label: "Asli", hex: "#ffffff", swatch: "linear-gradient(135deg,#a98a64,#5b4a3a)" },
  { id: "varian", label: "Varian", hex: "#ffffff", swatch: "linear-gradient(135deg,#6f7f5a,#3c4658)" },
  { id: "merah", label: "Merah", hex: "#d0504a", swatch: "#c0403a" },
  { id: "biru", label: "Biru", hex: "#5a7fd8", swatch: "#4a6fc8" },
  { id: "hijau", label: "Hijau", hex: "#6aa85a", swatch: "#5a984a" },
  { id: "ungu", label: "Ungu", hex: "#9a6ad0", swatch: "#8a5ac0" },
  { id: "kuning", label: "Kuning", hex: "#e8c45a", swatch: "#d8b44a" },
  { id: "hitam", label: "Hitam", hex: "#4a4a52", swatch: "#26262c" },
  { id: "putih", label: "Krem", hex: "#fff4e0", swatch: "#efe4d0" },
] as const satisfies readonly ColorOption[];

export const extras = [
  { id: "none", label: "Tanpa" },
  { id: "hood", label: "Tudung" },
  { id: "pauldron", label: "Pelindung bahu" },
  { id: "beanie", label: "Kupluk" },
  { id: "wizard", label: "Topi penyihir" },
  { id: "headband", label: "Ikat kepala" },
  { id: "crown", label: "Mahkota" },
] as const satisfies readonly Option[];

export const glows = [
  { id: "red", label: "Merah", swatch: "#ff3b3b" },
  { id: "azure", label: "Biru", swatch: "#6f8fff" },
  { id: "violet", label: "Ungu", swatch: "#a77bff" },
  { id: "amber", label: "Kuning", swatch: "#ffc35a" },
  { id: "mint", label: "Mint", swatch: "#4dffc3" },
  { id: "white", label: "Putih", swatch: "#f4f6ff" },
  { id: "pink", label: "Pink", swatch: "#ff5fb8" },
  { id: "cyan", label: "Cyan", swatch: "#3fe0ff" },
  { id: "orange", label: "Oranye", swatch: "#ff7a2f" },
  { id: "lime", label: "Lime", swatch: "#b6ff3b" },
  { id: "magenta", label: "Magenta", swatch: "#ff2fe0" },
  { id: "ice", label: "Es", swatch: "#bfe8ff" },
] as const satisfies readonly Option[];

export const scenes = [
  { id: "rain", label: "Hujan" },
  { id: "night", label: "Malam" },
  { id: "mist", label: "Kabut" },
  { id: "studio", label: "Studio" },
  { id: "snow", label: "Salju" },
  { id: "sunset", label: "Senja" },
  { id: "neon", label: "Neon City" },
  { id: "desert", label: "Gurun" },
  { id: "ember", label: "Bara api" },
  { id: "sakura", label: "Sakura" },
  { id: "aurora", label: "Aurora" },
  { id: "void", label: "Hampa" },
] as const satisfies readonly Option[];

export const groups = [
  { id: "ministers", label: "Ministers" },
  { id: "boys", label: "Boys" },
  { id: "girls", label: "Girls" },
  { id: "kin", label: "Sahabat Kin" },
] as const satisfies readonly Option[];

/** Gaya: pose diam, emote bergerak, dan animasi jalan/lari asli bawaan model. */
export const poses = [
  { id: "stand", label: "Berdiri" },
  { id: "relaxed", label: "Santai" },
  { id: "hips", label: "Tangan di pinggang" },
  { id: "hero", label: "Pahlawan" },
  { id: "wave", label: "Melambai" },
  { id: "victory", label: "Kemenangan" },
  { id: "dance", label: "Joget" },
  { id: "clap", label: "Tepuk tangan" },
  { id: "flex", label: "Pamer otot" },
  { id: "jump", label: "Lompat" },
  { id: "robot", label: "Robot" },
  { id: "spin", label: "Berputar" },
  { id: "hype", label: "Hype" },
  { id: "walk", label: "Jalan" },
  { id: "run", label: "Lari" },
  { id: "talk", label: "Ngobrol" },
  { id: "fold", label: "Lipat tangan" },
  { id: "yes", label: "Angguk" },
  { id: "no", label: "Geleng" },
  { id: "phone", label: "Telepon" },
  { id: "spell", label: "Sihir" },
  { id: "guard", label: "Kuda-kuda" },
  { id: "combo", label: "Jurus pedang" },
  { id: "punch", label: "Tinju" },
  { id: "hook", label: "Hook" },
  { id: "crouch", label: "Jongkok" },
  { id: "zombie", label: "Zombi" },
  { id: "strut", label: "Jalan gaya" },
] as const satisfies readonly Option[];

/** Latar (gradasi atas → bawah) tiap suasana: di belakang kanvas 3D & di kartu download. */
export const sceneBackgrounds: Record<(typeof scenes)[number]["id"], { from: string; to: string; light: boolean }> = {
  rain: { from: "#e4e8ef", to: "#9aa3b1", light: true },
  night: { from: "#1a2b5c", to: "#050b1a", light: false },
  mist: { from: "#4a4166", to: "#120f1d", light: false },
  studio: { from: "#262b38", to: "#07080c", light: false },
  snow: { from: "#f2f6fa", to: "#a9b8c9", light: true },
  sunset: { from: "#ff9e6b", to: "#3a1430", light: false },
  neon: { from: "#3d0f63", to: "#05030f", light: false },
  desert: { from: "#f0d3a0", to: "#a0683a", light: true },
  ember: { from: "#5a1608", to: "#0a0303", light: false },
  sakura: { from: "#ffe6ee", to: "#d9a0b6", light: true },
  aurora: { from: "#0f5a52", to: "#030b14", light: false },
  void: { from: "#141414", to: "#000000", light: false },
};

type Ids<T extends readonly Option[]> = T[number]["id"];

export interface CharacterConfig {
  gender: Ids<typeof genders>;
  skin: Ids<typeof skins>;
  eyes: Ids<typeof eyeColors>;
  hair: Ids<typeof hairs>;
  hairColor: Ids<typeof hairColors>;
  beard: Ids<typeof beards>;
  top: Ids<typeof topStyles>;
  topColor: Ids<typeof fabricColors>;
  bottom: Ids<typeof bottomStyles>;
  bottomColor: Ids<typeof fabricColors>;
  shoes: Ids<typeof shoeStyles>;
  shoeColor: Ids<typeof fabricColors>;
  extra: Ids<typeof extras>;
  glow: Ids<typeof glows>;
  scene: Ids<typeof scenes>;
  group: Ids<typeof groups>;
  pose: Ids<typeof poses>;
  /** Kelas bertarung (dipilih pemain). */
  role: RoleId;
  /** Bentuk wajah & badan: bilangan bulat −3..3 (0 = bawaan). */
  eyeSize: number;
  eyeGap: number;
  faceWidth: number;
  headSize: number;
  height: number;
  name: string;
}

// ------------------------------------------------------------------ Kelas
export const roles = [
  { id: "melee", label: "Vanguard", tag: "Pedang", icon: "⚔️", desc: "Petarung jarak dekat. Tahan pukul, combo tebasan & hantaman bumi.", bonus: "+30 HP", color: "#93c5fd" },
  { id: "ranged", label: "Ranger", tag: "Busur", icon: "🏹", desc: "Penembak jitu. Gesit, tembak dari jauh & hujan panah.", bonus: "+2 ATK · +2 SPD", color: "#67e8f9" },
  { id: "mage", label: "Arcanist", tag: "Sihir", icon: "✨", desc: "Penyihir. Bola sihir homing, Dark Nova & pilar energi.", bonus: "+4 ATK", color: "#c084fc" },
] as const;
export type RoleId = (typeof roles)[number]["id"];
const ROLE_BONUS: Record<RoleId, Partial<Stats>> = { melee: { hp: 30 }, ranged: { atk: 2, spd: 2 }, mage: { atk: 4 } };
const MAGE_GLOW = new Set(["violet", "magenta", "ice", "azure", "cyan"]);
/** Kelas untuk kode lama (sebelum ada pilihan kelas): ditebak dari tampilan, persis aturan lama. */
export function roleFromLook(c: Pick<CharacterConfig, "extra" | "top" | "glow">): RoleId {
  if (c.extra === "pauldron") return "melee";
  if (c.top === "ranger" || c.extra === "hood") return "ranged";
  if (MAGE_GLOW.has(c.glow)) return "mage";
  return "melee";
}
const isRole = (v: unknown): v is RoleId => roles.some((r) => r.id === v);

/** Slider bentuk wajah & badan (tab "Wajah"). Nilai −3..3, disimpan sebagai 1 digit di kode. */
export const SHAPE_KEYS = ["eyeSize", "eyeGap", "faceWidth", "headSize", "height"] as const;
export type ShapeKey = (typeof SHAPE_KEYS)[number];
export const SHAPE_MIN = -3;
export const SHAPE_MAX = 3;
export const shapeSliders: { key: ShapeKey; label: string; low: string; high: string }[] = [
  { key: "eyeSize", label: "Ukuran mata", low: "Sipit", high: "Besar" },
  { key: "eyeGap", label: "Jarak mata", low: "Rapat", high: "Renggang" },
  { key: "faceWidth", label: "Lebar wajah", low: "Tirus", high: "Lebar" },
  { key: "headSize", label: "Ukuran kepala", low: "Kecil", high: "Besar" },
  { key: "height", label: "Tinggi badan", low: "Pendek", high: "Tinggi" },
];
const clampShape = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(SHAPE_MIN, Math.min(SHAPE_MAX, Math.round(v))) : 0);

/** Bagian yang bisa dipilih (untuk acak, encode, dan validasi). Urutan = urutan kode link. */
export const partOptions = {
  gender: genders,
  skin: skins,
  eyes: eyeColors,
  hair: hairs,
  hairColor: hairColors,
  beard: beards,
  top: topStyles,
  topColor: fabricColors,
  bottom: bottomStyles,
  bottomColor: fabricColors,
  shoes: shoeStyles,
  shoeColor: fabricColors,
  extra: extras,
  glow: glows,
  scene: scenes,
  group: groups,
  pose: poses,
} as const;

export type PartKey = keyof typeof partOptions;

export const defaultConfig: CharacterConfig = {
  gender: "m",
  skin: "light",
  eyes: "brown",
  hair: "short",
  hairColor: "black",
  beard: "none",
  top: "peasant",
  topColor: "asli",
  bottom: "peasant",
  bottomColor: "asli",
  shoes: "peasant",
  shoeColor: "asli",
  extra: "none",
  glow: "red",
  scene: "rain",
  group: "kin",
  pose: "stand",
  role: "melee",
  eyeSize: 0,
  eyeGap: 0,
  faceWidth: 0,
  headSize: 0,
  height: 0,
  name: "",
};

export const NAME_MAX = 24;

export function cleanName(name: string): string {
  // Nama karakter tanpa angka (juga angka non-Latin).
  return name.replace(/\p{N}/gu, "").replace(/\s+/g, " ").trimStart().slice(0, NAME_MAX);
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** Acak tampilan (gender, kulit, rambut, baju). Aura, suasana, gaya, nama & grup tetap. */
export function randomConfig(prev: CharacterConfig): CharacterConfig {
  const gender = pick(genders).id;
  return {
    ...prev,
    gender,
    skin: pick(skins).id,
    eyes: Math.random() < 0.6 ? pick(eyeColors.slice(0, 3)).id : pick(eyeColors).id,
    hair: pick(HAIR_BY_GENDER[gender]),
    hairColor: Math.random() < 0.6 ? pick(hairColors.slice(0, 5)).id : pick(hairColors).id,
    beard: gender === "m" && Math.random() < 0.3 ? "full" : "none",
    top: pick(topStyles).id,
    topColor: pick(fabricColors).id,
    bottom: pick(bottomStyles).id,
    bottomColor: pick(fabricColors).id,
    shoes: pick(shoeStyles).id,
    shoeColor: pick(fabricColors).id,
    extra: Math.random() < 0.5 ? "none" : pick(extras).id,
    // Bentuk wajah diacak tipis saja supaya tetap wajar.
    ...(Object.fromEntries(SHAPE_KEYS.map((k) => [k, Math.random() < 0.5 ? 0 : Math.round((Math.random() - 0.5) * 4)])) as Record<ShapeKey, number>),
  };
}

// ------------------------------------------------------------------ Stat
export interface Stats {
  hp: number;
  atk: number;
  spd: number;
}

/** Bonus stat tiap pilihan. Dasar: HP 100, ATK 10, SPD 10. */
const STAT_BONUS: Partial<Record<PartKey, Record<string, Partial<Stats>>>> = {
  top: {
    peasant: { hp: 20 },
    ranger: { atk: 3, spd: 1 },
    vest: { hp: 10, atk: 2 },
    tunic: { hp: 12, atk: 1, spd: 1 },
    belted: { hp: 15, atk: 1 },
    plain: { atk: 2, spd: 2 },
    sleeveless: { atk: 2, spd: 1 },
    rangersl: { atk: 3 },
  },
  bottom: { peasant: { hp: 10, spd: 1 }, ranger: { atk: 1, spd: 2 }, shorts: { spd: 3 }, rshorts: { atk: 1, spd: 2 } },
  shoes: { peasant: { spd: 2 }, ranger: { hp: 10, spd: 1 }, barefoot: { spd: 1 } },
  extra: { hood: { spd: 2, atk: 1 }, pauldron: { hp: 25 }, beanie: { hp: 8, spd: 1 }, wizard: { atk: 3 }, headband: { atk: 1, spd: 1 }, crown: { hp: 15 } },
};

export function statsOf(config: CharacterConfig): Stats {
  const s: Stats = { hp: 100, atk: 10, spd: 10 };
  for (const [key, table] of Object.entries(STAT_BONUS) as [PartKey, Record<string, Partial<Stats>>][]) {
    const b = table[config[key]];
    if (!b) continue;
    s.hp += b.hp ?? 0;
    s.atk += b.atk ?? 0;
    s.spd += b.spd ?? 0;
  }
  const r = ROLE_BONUS[config.role] ?? {};
  s.hp += r.hp ?? 0;
  s.atk += r.atk ?? 0;
  s.spd += r.spd ?? 0;
  return s;
}

/** Pastikan objek (mis. dari database / URL) adalah konfigurasi yang sah. */
export function parseConfig(value: unknown): CharacterConfig | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of Object.keys(partOptions) as PartKey[]) {
    const id = v[key];
    const list = partOptions[key] as readonly Option[];
    if (typeof id !== "string" || !list.some((o) => o.id === id)) return null;
    out[key] = id;
  }
  const name = typeof v.name === "string" ? cleanName(v.name).trim() : "";
  const shape = Object.fromEntries(SHAPE_KEYS.map((k) => [k, clampShape(v[k])])) as Record<ShapeKey, number>;
  const looks = out as Omit<CharacterConfig, "name" | "role" | ShapeKey>;
  const role = isRole(v.role) ? v.role : roleFromLook(looks);
  return { ...looks, role, ...shape, name };
}

/** Konfigurasi → string pendek untuk link (?c=…): satu karakter base-36 per bagian (prefiks "m" = modular). */
export function encodeConfig(config: CharacterConfig): string {
  const parts = (Object.keys(partOptions) as PartKey[]).map((key) =>
    (partOptions[key] as readonly Option[]).findIndex((o) => o.id === config[key]).toString(36),
  );
  // Bentuk wajah: 1 digit per slider (nilai + 3), ditambahkan di belakang — kode lama tanpa digit ini = semua 0.
  const shape = SHAPE_KEYS.map((k) => (clampShape(config[k]) - SHAPE_MIN).toString(36)).join("");
  // Kelas: 1 digit setelah bentuk wajah (kode lama tanpa digit ini → kelas ditebak dari tampilan).
  const role = Math.max(0, roles.findIndex((r) => r.id === config.role)).toString(36);
  return `${CODE_PREFIX}${parts.join("")}${shape}${role}.${encodeURIComponent(config.name.trim())}`;
}

/** Kode karakter modular diawali "m" — kode lama (model Grab3D) otomatis ditolak. */
const CODE_PREFIX = "m";

export function decodeConfig(code: string): CharacterConfig | null {
  if (!code.startsWith(CODE_PREFIX)) return null;
  const [digits, rawName = ""] = code.slice(CODE_PREFIX.length).split(".");
  const keys = Object.keys(partOptions) as PartKey[];
  if (!digits || digits.length < keys.length) return null;
  const obj: Record<string, string | number> = {};
  for (const [i, key] of keys.entries()) {
    const option = (partOptions[key] as readonly Option[])[parseInt(digits[i], 36)];
    if (!option) return null;
    obj[key] = option.id;
  }
  for (const [i, key] of SHAPE_KEYS.entries()) {
    const d = digits[keys.length + i];
    if (d !== undefined) obj[key] = parseInt(d, 36) + SHAPE_MIN;
  }
  const r = digits[keys.length + SHAPE_KEYS.length];
  if (r !== undefined && roles[parseInt(r, 36)]) obj.role = roles[parseInt(r, 36)].id;
  let name = "";
  try {
    name = decodeURIComponent(rawName);
  } catch {
    name = "";
  }
  return parseConfig({ ...obj, name });
}

export function labelOf(key: PartKey, id: string): string {
  return (partOptions[key] as readonly Option[]).find((o) => o.id === id)?.label ?? id;
}

/** Warna (hex) dari pilihan berwarna. */
export function hexOf(list: readonly ColorOption[], id: string): string {
  return (list.find((o) => o.id === id) ?? list[0]).hex;
}

/** Ringkasan singkat tampilan, mis. "Cowok · Ranger". */
export function looksLabel(config: CharacterConfig): string {
  const role = roles.find((r) => r.id === config.role);
  return `${role ? `${role.label} · ` : ""}${labelOf("gender", config.gender)} · ${labelOf("top", config.top)}`;
}

/** Kunci tampilan 3D (bagian yang mengubah model) — untuk cache & deteksi perubahan. */
export const LOOK_KEYS = ["gender", "skin", "eyes", "hair", "hairColor", "beard", "top", "topColor", "bottom", "bottomColor", "shoes", "shoeColor", "extra"] as const satisfies readonly PartKey[];
export type LookKey = (typeof LOOK_KEYS)[number];

export function lookKey(config: CharacterConfig): string {
  return [...LOOK_KEYS.map((k) => config[k]), ...SHAPE_KEYS.map((k) => clampShape(config[k]))].join("|");
}

// ------------------------------------------------------------------ Toko & lemari (account-wide)
/**
 * Item toko: id = "bagian:pilihan" (mis. "top:ranger"). Yang tidak ada di daftar ini GRATIS.
 * Harga HARUS sama dengan fungsi game_item_price() di supabase/rpg-dunia.sql (server yang memotong koin).
 */
export const SHOP_PRICES: Record<string, number> = {
  "top:ranger": 120,
  "bottom:ranger": 90,
  "shoes:ranger": 80,
  "extra:hood": 60,
  "extra:pauldron": 100,
  "hair:buns": 50,
  "hair:buzzsoft": 50,
  "hairColor:platinum": 40,
  "hairColor:silver": 40,
  "hairColor:red": 40,
  "hairColor:pink": 40,
  "hairColor:blue": 40,
  "hairColor:green": 40,
  "hairColor:violet": 40,
  "topColor:varian": 35,
  "topColor:ungu": 30,
  "topColor:kuning": 30,
  "topColor:hitam": 30,
  "topColor:putih": 30,
  "bottomColor:varian": 35,
  "bottomColor:ungu": 30,
  "bottomColor:kuning": 30,
  "bottomColor:hitam": 30,
  "bottomColor:putih": 30,
  "shoeColor:varian": 35,
  "shoeColor:hitam": 30,
  "shoeColor:putih": 30,
};

export const itemId = (key: PartKey, id: string) => `${key}:${id}`;

/** Harga item (0 = gratis). */
export function priceOf(key: PartKey, id: string): number {
  return SHOP_PRICES[itemId(key, id)] ?? 0;
}

/** Bisa dipakai? Gratis, sudah dibeli, atau sedang dipakai karakter ini (dari sebelum toko ada). */
export function canWear(key: PartKey, id: string, owned: ReadonlySet<string> | null, current?: CharacterConfig): boolean {
  if (!owned) return true; // tanpa akun (mode lokal) semuanya terbuka
  return priceOf(key, id) === 0 || owned.has(itemId(key, id)) || current?.[key] === id;
}

export const SHOP_SECTIONS: { title: string; key: PartKey }[] = [
  { title: "Atasan", key: "top" },
  { title: "Bawahan", key: "bottom" },
  { title: "Sepatu", key: "shoes" },
  { title: "Aksesori", key: "extra" },
  { title: "Gaya rambut", key: "hair" },
  { title: "Warna rambut", key: "hairColor" },
  { title: "Warna atasan", key: "topColor" },
  { title: "Warna bawahan", key: "bottomColor" },
  { title: "Warna sepatu", key: "shoeColor" },
];

// ------------------------------------------------------------------ Level
/** Level tertinggi. Di level ini EXP berhenti (HUD menampilkan "MAX LEVEL"). */
export const MAX_LEVEL = 60;

export const clampLevel = (level: number) => Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));

/**
 * EXP yang dibutuhkan dari level n ke n+1 — HARUS sama dengan game_exp_to_next() di
 * supabase/rpg-dunia.sql (server yang menghitung naik level). 0 di level maksimal.
 */
export const expToNext = (level: number) => (level >= MAX_LEVEL ? 0 : Math.floor(100 * Math.pow(Math.max(1, level), 1.35)));

/** Progres EXP 0..1 (1 di level maksimal). */
export const expProgress = (level: number, exp: number) => (level >= MAX_LEVEL ? 1 : Math.max(0, Math.min(1, exp / expToNext(level))));

/** Bonus pasif gelar dalam persen (0.05 = +5%). */
export interface TitleBonus {
  hp: number;
  atk: number;
  spd: number;
  critDmg: number;
}

export interface LevelTitle {
  /** 1..6 */
  tier: number;
  min: number;
  max: number;
  name: string;
  /** Nama warna (untuk keterangan). */
  colorName: string;
  color: string;
  /** Glow gaya CSS (text-shadow / box-shadow), "none" bila tanpa glow. */
  glow: string;
  /** Warna & radius glow untuk canvas (nameplate 3D, kartu). */
  glowColor: string | null;
  glowBlur: number;
  /** Gradien teks (tier tertinggi). */
  gradient: readonly string[] | null;
  /** Ikon mahkota kecil di samping nama. */
  crown: boolean;
  /** Gelar yang perlu menonjol (teks gradien + glow di nameplate). */
  showcase: boolean;
  bonus: TitleBonus;
  /** Pengali stat akhir (HP, Attack/Magic, Defense) — lihat combatProfile() di progression.ts. */
  mult: number;
  bonusLabel: string;
}

const NO_BONUS: TitleBonus = { hp: 0, atk: 0, spd: 0, critDmg: 0 };

export const LEVEL_TITLES: readonly LevelTitle[] = [
  { tier: 1, min: 1, max: 10, name: "Novice Wanderer", colorName: "Ash Silver", color: "#9CA3AF", glow: "none", glowColor: null, glowBlur: 0, gradient: null, crown: false, showcase: false, bonus: NO_BONUS, mult: 1.0, bonusLabel: "Stat ×1.0 (HP · Attack · Defense)" },
  { tier: 2, min: 11, max: 20, name: "Realm Scout", colorName: "Emerald Leaf", color: "#10B981", glow: "0 0 8px rgba(16, 185, 129, 0.4)", glowColor: "rgba(16, 185, 129, 0.4)", glowBlur: 8, gradient: null, crown: false, showcase: false, bonus: { ...NO_BONUS, hp: 0.05 }, mult: 1.2, bonusLabel: "Stat ×1.2 (HP · Attack · Defense)" },
  { tier: 3, min: 21, max: 30, name: "Rift Vanguard", colorName: "Cobalt Pulse", color: "#3B82F6", glow: "0 0 10px rgba(59, 130, 246, 0.5)", glowColor: "rgba(59, 130, 246, 0.5)", glowBlur: 10, gradient: null, crown: false, showcase: false, bonus: { ...NO_BONUS, atk: 0.05 }, mult: 1.5, bonusLabel: "Stat ×1.5 (HP · Attack · Defense)" },
  { tier: 4, min: 31, max: 40, name: "Void Breaker", colorName: "Arcane Violet", color: "#A855F7", glow: "0 0 12px rgba(168, 85, 247, 0.6)", glowColor: "rgba(168, 85, 247, 0.6)", glowBlur: 12, gradient: null, crown: false, showcase: false, bonus: { ...NO_BONUS, critDmg: 0.05, spd: 0.05 }, mult: 2.0, bonusLabel: "Stat ×2.0 (HP · Attack · Defense)" },
  { tier: 5, min: 41, max: 50, name: "Astral Sovereign", colorName: "Solar Gold", color: "#F59E0B", glow: "0 0 14px rgba(245, 158, 11, 0.7)", glowColor: "rgba(245, 158, 11, 0.7)", glowBlur: 14, gradient: null, crown: false, showcase: true, bonus: { hp: 0.08, atk: 0.08, spd: 0.08, critDmg: 0 }, mult: 2.8, bonusLabel: "Stat ×2.8 (HP · Attack · Defense)" },
  { tier: 6, min: 51, max: 60, name: "Kinfolk Mythic", colorName: "Mythic Rose", color: "#F43F5E", glow: "0 0 18px rgba(244, 63, 94, 0.8)", glowColor: "rgba(244, 63, 94, 0.8)", glowBlur: 18, gradient: ["#F43F5E", "#A855F7", "#38BDF8"], crown: true, showcase: true, bonus: { hp: 0.12, atk: 0.12, spd: 0.12, critDmg: 0 }, mult: 4.0, bonusLabel: "Stat ×4.0 (HP · Attack · Defense)" },
];

/** Gelar untuk level tertentu (level di luar 1..60 dijepit). */
export function getLevelTitle(level: number): LevelTitle {
  const lv = clampLevel(level);
  return LEVEL_TITLES.find((t) => lv >= t.min && lv <= t.max) ?? LEVEL_TITLES[0];
}

/** Pengali damage kritikal: dasar 1.5× + bonus gelar. */
export const critMultiplierAt = (level: number) => 1.5 * (1 + getLevelTitle(level).bonus.critDmg);

/**
 * Stat di level tertentu: tiap level +8 HP, +1 ATK, +1 SPD tiap 5 level; lalu bonus pasif gelar
 * (persen, dibulatkan) dari tier saat ini.
 */
export function statsAtLevel(config: CharacterConfig, level: number): Stats {
  const s = statsOf(config);
  const lv = clampLevel(level);
  const up = lv - 1;
  const base = { hp: s.hp + up * 8, atk: s.atk + up, spd: s.spd + Math.floor(up / 5) };
  const b = getLevelTitle(lv).bonus;
  return { hp: Math.round(base.hp * (1 + b.hp)), atk: Math.round(base.atk * (1 + b.atk)), spd: Math.round(base.spd * (1 + b.spd)) };
}
