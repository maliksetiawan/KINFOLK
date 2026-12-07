/**
 * Data "Create Your Character": daftar karakter 3D + pilihan kustomisasi + helper.
 * Sengaja tanpa three.js supaya ringan & bisa dipakai di server (mis. galeri).
 *
 * Model 3D: Grab3D (https://grab3d.com) — lisensi CC0 1.0 (domain publik), versi "rigged"
 * (punya tulang, jadi pose & kepala bisa digerakkan). File ada di public/characters/.
 */

export interface Option<T extends string = string> {
  id: T;
  label: string;
  /** Warna contoh untuk tombol pilihan (opsional). */
  swatch?: string;
}

export interface CharacterModel extends Option {
  file: string;
  /** Sumber model (untuk kredit, meski CC0 tidak mewajibkan). */
  source: string;
}

export const characters = [
  { id: "samurai", label: "Samurai", file: "/characters/samurai.glb", source: "https://grab3d.com/models/characters/samurai/" },
  { id: "android", label: "Porcelain Android", file: "/characters/android.glb", source: "https://grab3d.com/models/characters/android/" },
  { id: "cyborg", label: "Cyborg", file: "/characters/cyborg.glb", source: "https://grab3d.com/models/characters/cyborg/" },
  { id: "kunoichi", label: "Kunoichi", file: "/characters/kunoichi.glb", source: "https://grab3d.com/models/characters/kunoichi/" },
  { id: "knight", label: "Female Knight", file: "/characters/female-knight.glb", source: "https://grab3d.com/models/characters/female-knight/" },
  { id: "rogue", label: "Hooded Rogue", file: "/characters/hooded-rogue.glb", source: "https://grab3d.com/models/characters/hooded-rogue/" },
  { id: "runner", label: "Cyberpunk", file: "/characters/cyberpunk-character.glb", source: "https://grab3d.com/models/characters/cyberpunk-character/" },
  { id: "paladin", label: "Armored Knight", file: "/characters/armored-knight.glb", source: "https://grab3d.com/models/characters/armored-knight/" },
  { id: "marine", label: "Space Marine", file: "/characters/space-marine.glb", source: "https://grab3d.com/models/characters/space-marine/" },
  { id: "trooper", label: "Sci-Fi Soldier", file: "/characters/sci-fi-soldier.glb", source: "https://grab3d.com/models/characters/sci-fi-soldier/" },
  { id: "ninja", label: "Ninja", file: "/characters/ninja.glb", source: "https://grab3d.com/models/characters/ninja/" },
  { id: "viking", label: "Viking", file: "/characters/viking.glb", source: "https://grab3d.com/models/characters/viking/" },
  { id: "vampire", label: "Vampire", file: "/characters/vampire.glb", source: "https://grab3d.com/models/characters/vampire/" },
  { id: "king", label: "Winter King", file: "/characters/king.glb", source: "https://grab3d.com/models/characters/king/" },
  { id: "queen", label: "Desert Queen", file: "/characters/queen.glb", source: "https://grab3d.com/models/characters/queen/" },
  { id: "pirate", label: "Pirate Captain", file: "/characters/pirate.glb", source: "https://grab3d.com/models/characters/pirate/" },
  { id: "plague", label: "Plague Doctor", file: "/characters/plague-doctor.glb", source: "https://grab3d.com/models/characters/plague-doctor/" },
  { id: "witch", label: "Witch", file: "/characters/witch.glb", source: "https://grab3d.com/models/characters/witch/" },
  { id: "wizard", label: "Wizard", file: "/characters/wizard.glb", source: "https://grab3d.com/models/characters/wizard/" },
  { id: "barbarian", label: "Barbarian", file: "/characters/barbarian.glb", source: "https://grab3d.com/models/characters/barbarian/" },
  { id: "dragonkin", label: "Dragonkin", file: "/characters/dragonkin.glb", source: "https://grab3d.com/models/characters/dragonkin/" },
  { id: "elf", label: "Elf", file: "/characters/elf.glb", source: "https://grab3d.com/models/characters/elf/" },
  { id: "soldier", label: "Female Soldier", file: "/characters/female-soldier.glb", source: "https://grab3d.com/models/characters/female-soldier/" },
  { id: "steampunk", label: "Steampunk Inventor", file: "/characters/steampunk-inventor.glb", source: "https://grab3d.com/models/characters/steampunk-inventor/" },
  { id: "skeleton", label: "Skeleton Warrior", file: "/characters/skeleton-warrior.glb", source: "https://grab3d.com/models/characters/skeleton-warrior/" },
  { id: "astronaut", label: "Astronaut", file: "/characters/astronaut-in-spacesuit.glb", source: "https://grab3d.com/models/characters/astronaut-in-spacesuit/" },
  { id: "boxer", label: "Boxer", file: "/characters/boxer.glb", source: "https://grab3d.com/models/characters/boxer/" },
  { id: "guitarist", label: "Guitarist", file: "/characters/guitarist.glb", source: "https://grab3d.com/models/characters/guitarist/" },
  { id: "executive", label: "Business Woman", file: "/characters/business-woman.glb", source: "https://grab3d.com/models/characters/business-woman/" },
  { id: "werewolf", label: "Werewolf", file: "/characters/werewolf.glb", source: "https://grab3d.com/models/creatures/werewolf/" },
  { id: "hunter", label: "Hunter", file: "/characters/leather-armor-warrior.glb", source: "https://grab3d.com/models/characters/leather-armor-warrior/" },
  { id: "hoodie", label: "Hoodie Teen", file: "/characters/hoodie-teen.glb", source: "https://grab3d.com/models/characters/hoodie-teen/" },
  { id: "teen", label: "Teen", file: "/characters/teen-character.glb", source: "https://grab3d.com/models/characters/teen-character/" },
  { id: "athlete", label: "Athlete", file: "/characters/female-athlete.glb", source: "https://grab3d.com/models/characters/female-athlete/" },
  { id: "robot", label: "Robot", file: "/characters/robot.glb", source: "https://grab3d.com/models/sci-fi/robot/" },
  { id: "orc", label: "Orc", file: "/characters/orc.glb", source: "https://grab3d.com/models/characters/orc/" },
] as const satisfies readonly CharacterModel[];

export const finishes = [
  { id: "original", label: "Asli", swatch: "linear-gradient(135deg,#8a6a4a,#2c3442)" },
  { id: "lacquer", label: "Lak hitam", swatch: "#14161c" },
  { id: "chrome", label: "Krom", swatch: "#c9ced8" },
  { id: "gold", label: "Emas", swatch: "#d4a84a" },
  { id: "rosegold", label: "Rose gold", swatch: "#e3a28e" },
  { id: "bronze", label: "Perunggu", swatch: "#9a6a3c" },
  { id: "porcelain", label: "Porselen", swatch: "#eef0f4" },
  { id: "pearl", label: "Mutiara", swatch: "linear-gradient(135deg,#f6f1ff,#cfe9f2,#f4d9ec)" },
  { id: "jade", label: "Giok", swatch: "#4f9e7e" },
  { id: "obsidian", label: "Obsidian", swatch: "linear-gradient(135deg,#2a2440,#07060b)" },
  { id: "glass", label: "Kaca", swatch: "linear-gradient(135deg,rgba(220,235,255,.9),rgba(140,170,220,.5))" },
  { id: "hologram", label: "Hologram", swatch: "linear-gradient(135deg,#3fe0ff,#a77bff)" },
  { id: "crimson", label: "Merah metalik", swatch: "linear-gradient(135deg,#e2343f,#6d0a14)" },
  { id: "anime", label: "Anime", swatch: "conic-gradient(#111 0 25%,#fff 0 50%,#111 0 75%,#fff 0)" },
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

export type CharacterId = Ids<typeof characters>;

export interface CharacterConfig {
  character: CharacterId;
  finish: Ids<typeof finishes>;
  glow: Ids<typeof glows>;
  scene: Ids<typeof scenes>;
  group: Ids<typeof groups>;
  pose: Ids<typeof poses>;
  name: string;
}

/** Bagian yang bisa dipilih (untuk acak, encode, dan validasi). Urutan = urutan kode link. */
export const partOptions = {
  character: characters,
  finish: finishes,
  glow: glows,
  scene: scenes,
  group: groups,
  pose: poses,
} as const;

export type PartKey = keyof typeof partOptions;

export const defaultConfig: CharacterConfig = {
  character: "samurai",
  finish: "original",
  glow: "red",
  scene: "rain",
  group: "kin",
  pose: "stand",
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

/** Acak: karakter + finishing. Aura, suasana, gaya, nama & grup tetap. */
export function randomConfig(prev: CharacterConfig): CharacterConfig {
  return {
    ...prev,
    character: pick(characters).id,
    finish: Math.random() < 0.35 ? "original" : pick(finishes).id,
  };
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
  return { ...(out as Omit<CharacterConfig, "name">), name };
}

/** Konfigurasi → string pendek untuk link (?c=…): satu karakter base-36 per bagian. */
export function encodeConfig(config: CharacterConfig): string {
  const parts = (Object.keys(partOptions) as PartKey[]).map((key) =>
    (partOptions[key] as readonly Option[]).findIndex((o) => o.id === config[key]).toString(36),
  );
  return `${parts.join("")}.${encodeURIComponent(config.name.trim())}`;
}

export function decodeConfig(code: string): CharacterConfig | null {
  const [digits, rawName = ""] = code.split(".");
  const keys = Object.keys(partOptions) as PartKey[];
  // Link lama bisa punya digit tambahan (bagian yang sudah dihapus) — diabaikan.
  if (!digits || digits.length < keys.length) return null;
  const obj: Record<string, string> = {};
  for (const [i, key] of keys.entries()) {
    const option = (partOptions[key] as readonly Option[])[parseInt(digits[i], 36)];
    if (!option) return null;
    obj[key] = option.id;
  }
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

export function modelOf(id: CharacterId): CharacterModel {
  return characters.find((c) => c.id === id) ?? characters[0];
}
