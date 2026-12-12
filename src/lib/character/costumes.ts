// Costume / Vanity Layer (Transmog): tampilan saja — stat, Power & efek pasif tetap 100% dari gear.
// Kepemilikan per akun (game_costumes), pilihan pakai per karakter (game_characters.costume).
// Katalog HARUS sama dengan game_costume_catalog() di supabase/rpg-dunia.sql.

import type { CharacterConfig } from "./config";

export const COSTUME_SLOTS = ["outfit", "headwear", "wings", "weaponSkin"] as const;
export type CostumeSlot = (typeof COSTUME_SLOTS)[number];

export const COSTUME_SLOT_NAME: Record<CostumeSlot, string> = {
  outfit: "Outfit",
  headwear: "Headwear",
  wings: "Wings",
  weaponSkin: "Weapon Skin",
};

export type CostumeRarity = "A" | "S" | "Mythic";
export const RARITY_LABEL: Record<CostumeRarity, string> = { A: "A-Rank", S: "S-Rank", Mythic: "Mythic" };

export interface CostumeDef {
  id: string;
  slot: CostumeSlot;
  name: string;
  rarity: CostumeRarity;
  /** Nama set (beberapa kostum bisa satu set). */
  set: string;
  desc: string;
  /** Harga koin di Costume Boutique. */
  price: number;
  /** Warna aksen kartu. */
  accent: string;
  /** Eksklusif: tidak dijual di Boutique, hanya diberikan admin lewat Supabase (lihat supabase/admin-exclusive-umbral.sql). */
  exclusive?: boolean;
}

/** 22 item: 9 Outfit, 5 Headwear, 4 Wings, 4 Weapon Skin (termasuk set MYTHIC Umbral Sovereign). HARUS sama dengan game_costume_catalog() di SQL. */
export const COSTUME_CATALOG: readonly CostumeDef[] = [
  // ---- Outfit
  { id: "noble_tuxedo", slot: "outfit", rarity: "S", name: "Grand Noble Tuxedo", set: "Grand Noble", price: 7000, accent: "#e2e8f0", desc: "Jas berekor hitam satin, kerah V tajam, kemeja putih, dasi kupu-kupu, kancing emas, lencana & rantai saku, pantofel mengilap." },
  { id: "seraphim_commander", slot: "outfit", rarity: "Mythic", name: "Seraphim Commander Coat", set: "Seraphim", price: 11000, accent: "#fde68a", desc: "Mantel militer putih-emas dengan epaulet emas, kerah tinggi berlist emas, jubah panjang terbelah yang berkibar & bot putih-emas." },
  { id: "cyber_phantom", slot: "outfit", rarity: "S", name: "Cyber Phantom Streetwear", set: "Cyber Phantom", price: 6500, accent: "#22d3ee", desc: "Hoodie taktis hitam bertudung tebal, trim neon cyan menyala, chest harness menyilang, celana cargo & sneakers bersol cyan." },
  { id: "crimson_aristocrat", slot: "outfit", rarity: "Mythic", name: "Crimson Blood Aristocrat", set: "Crimson Blood", price: 10000, accent: "#f87171", desc: "Mantel vampir merah marun-hitam berkerah tinggi, kancing emas, renda putih di pergelangan & ekor jubah merah berpinggiran emas." },
  { id: "astral_robe", slot: "outfit", rarity: "S", name: "Astral Celestial Robe", set: "Astral Celestial", price: 7500, accent: "#a78bfa", desc: "Jubah penyihir malam biru-ungu berlapis dengan trim emas & kilau bintang kosmik." },
  { id: "shadow_ronin", slot: "outfit", rarity: "S", name: "Shadow Ronin Hakama", set: "Shadow Ronin", price: 7500, accent: "#c084fc", desc: "Pakaian samurai hitam-ungu dengan syal merah berkibar, hakama berlipat & pelindung bahu ringan." },
  { id: "frost_valkyrie", slot: "outfit", rarity: "Mythic", name: "Frost Valkyrie Armor", set: "Frost Valkyrie", price: 11000, accent: "#7dd3fc", desc: "Zirah ringan kristal es biru-perak dengan jubah putih salju di punggung." },
  { id: "umbral_coat", slot: "outfit", rarity: "Mythic", name: "Umbral Sovereign Trench Coat", set: "Umbral Sovereign", price: 0, exclusive: true, accent: "#a855f7", desc: "Mantel hitam panjang terbuka berkerah tinggi, turtleneck hitam, ujung koyak yang berkibar, dibalut aura asap bayangan hitam-ungu, petir mikro & cincin rune di lantai." },
  { id: "sun_emperor", slot: "outfit", rarity: "Mythic", name: "Golden Sun Emperor", set: "Golden Sun", price: 12000, accent: "#fbbf24", desc: "Jubah kekaisaran hitam-emas dengan ornamen bahu matahari berkilau & cakram surya di punggung." },
  // ---- Headwear / Hair
  { id: "noble_anime_hair", slot: "headwear", rarity: "A", name: "Rambut Anime Hitam Berponi", set: "Grand Noble", price: 3000, accent: "#94a3b8", desc: "Rambut hitam berlapis dengan poni — helm & brewok disembunyikan, wajah bersih." },
  { id: "silver_wolf_hair", slot: "headwear", rarity: "S", name: "Silver Wolf Spiky Hair", set: "Silver Wolf", price: 5000, accent: "#e0f2fe", desc: "Rambut anime runcing berlapis perak-putih dingin dengan kilau biru muda." },
  { id: "cyber_visor", slot: "headwear", rarity: "S", name: "Cyber Hologram Visor", set: "Cyber Phantom", price: 4500, accent: "#67e8f9", desc: "Rambut hitam rapi dengan visor hologram neon cyan di mata." },
  { id: "monarch_hair", slot: "headwear", rarity: "S", name: "Monarch Messy Spiky Hair", set: "Sculpted Hair", price: 4000, accent: "#a1a1aa", desc: "Rambut berlapis dari puluhan helai pita melengkung: poni menyapu miring, jambang runcing, jambul mencuat ke belakang. 2 pilihan warna: warna rambutmu / hitam. Bisa dipakai karakter cowok maupun cewek." },
  { id: "empress_hair", slot: "headwear", rarity: "S", name: "Empress Long Layered Hair", set: "Sculpted Hair", price: 4000, accent: "#a1a1aa", desc: "Rambut panjang berlapis: belahan tengah, poni berbulu, helai hime di pipi & helai punggung yang berayun saat berlari. 2 pilihan warna: warna rambutmu / hitam. Bisa dipakai karakter cowok maupun cewek." },
  { id: "umbral_hair", slot: "headwear", rarity: "Mythic", name: "Umbral Spiky Hair & Glowing Eyes", set: "Umbral Sovereign", price: 0, exclusive: true, accent: "#c084fc", desc: "Rambut hitam spiky berlapis dari puluhan helai lancip + mata ungu elektrik menyala dengan jejak cahaya." },
  { id: "celestial_halo", slot: "headwear", rarity: "Mythic", name: "Celestial Halo Crown", set: "Astral Celestial", price: 9000, accent: "#fcd34d", desc: "Rambut gelap dengan mahkota cincin cahaya emas yang melayang & berputar pelan." },
  // ---- Wings
  { id: "seraphim_white_wings", slot: "wings", rarity: "Mythic", name: "Seraphim Pure White Wings", set: "Seraphim", price: 6000, accent: "#bae6fd", desc: "Sayap malaikat bulu putih mutiara berlapis, pancaran biru-emas lembut & bulu yang jatuh pelan." },
  { id: "abyssal_demon_wings", slot: "wings", rarity: "Mythic", name: "Abyssal Demon Wings", set: "Crimson Blood", price: 10000, accent: "#ef4444", desc: "Sayap iblis bermembran merah gelap menyala dengan tulang sayap hitam tajam." },
  { id: "mecha_thruster_wings", slot: "wings", rarity: "S", name: "Mecha Cyber Thruster Wings", set: "Cyber Phantom", price: 7500, accent: "#22d3ee", desc: "Sayap mekanik dengan bilah energi hologram cyan yang berpendar & mengembang." },
  { id: "astral_butterfly_wings", slot: "wings", rarity: "S", name: "Astral Butterfly Wings", set: "Astral Celestial", price: 7500, accent: "#c4b5fd", desc: "Sayap kupu-kupu kristal ungu-biru tembus pandang yang berkilau." },
  // ---- Weapon Skin (semua kelas senjata)
  { id: "crystal_rapier", slot: "weaponSkin", rarity: "S", name: "Crystal Rapier Skin", set: "Frost Valkyrie", price: 6000, accent: "#bae6fd", desc: "Senjata berlapis kristal perak berkilau biru muda." },
  { id: "excalibur_solar", slot: "weaponSkin", rarity: "Mythic", name: "Excalibur Solar Blade", set: "Golden Sun", price: 10000, accent: "#fbbf24", desc: "Senjata suci emas yang bersinar terang dengan aura surya." },
  { id: "neon_katana", slot: "weaponSkin", rarity: "S", name: "Neon Katana Edge", set: "Cyber Phantom", price: 6500, accent: "#06b6d4", desc: "Senjata hitam futuristik dengan bilah laser neon cyan." },
  { id: "crimson_reaver", slot: "weaponSkin", rarity: "Mythic", name: "Crimson Soul Reaver", set: "Crimson Blood", price: 10000, accent: "#dc2626", desc: "Senjata obsidian hitam berbalut aura merah darah menyala." },
];

/**
 * Pewarna Rambut Kostum: dibeli per karakter di Costume Boutique (id "dye_*", tersimpan di daftar kostum milik),
 * khusus rambut kostum HAIR_TWO_TONE (Monarch & Empress) — dipilih di Profil → Costume di sebelah Asli / Hitam. SAMA dengan game_costume_catalog() (slot 'dye').
 */
export const HAIR_DYES = [
  { id: "dye_white", color: "platinum", name: "Putih Salju", swatch: "#ece6da", price: 1500 },
  { id: "dye_black", color: "black", name: "Hitam Legam", swatch: "#1d1a19", price: 1500 },
  { id: "dye_red", color: "red", name: "Merah Darah", swatch: "#c4242c", price: 1500 },
  { id: "dye_pink", color: "pink", name: "Pink Sakura", swatch: "#f07ab0", price: 1500 },
  { id: "dye_blue", color: "blue", name: "Biru Safir", swatch: "#3a64d8", price: 1500 },
  { id: "dye_violet", color: "violet", name: "Ungu Astral", swatch: "#7a4ad0", price: 1500 },
  { id: "dye_green", color: "green", name: "Hijau Zamrud", swatch: "#2f9a62", price: 1500 },
  { id: "dye_blonde", color: "blonde", name: "Pirang Emas", swatch: "#d9b46a", price: 1500 },
  { id: "dye_silver", color: "silver", name: "Perak", swatch: "#a9adb5", price: 1500 },
] as const;
export type HairDyeId = (typeof HAIR_DYES)[number]["id"];
export const hairDye = (id: string | null | undefined) => HAIR_DYES.find((d) => d.id === id) ?? null;

export const costumeDef = (id: string | null | undefined) => (id ? (COSTUME_CATALOG.find((c) => c.id === id) ?? null) : null);

/** Kostum yang sedang terlihat per slot (id katalog). */
export type CostumeLook = Partial<Record<CostumeSlot, string>> & {
  /** Rambut kostum dua warna (`HAIR_TWO_TONE`): true = hitam, kosong = ikut warna rambut karakter. */
  hairBlack?: boolean;
  /** Pewarna rambut kostum (id HAIR_DYES) — mengganti warna rambut headwear. */
  hairDye?: string;
};

/** Headwear yang punya pilihan warna: ikut warna rambut karakter / hitam. */
export const HAIR_TWO_TONE: readonly string[] = ["monarch_hair", "empress_hair"];

export interface CostumeState {
  /** Toggle "Tampilkan Costume". */
  show: boolean;
  equip: CostumeLook;
  /** Warna rambut kostum dua warna: true = hitam. */
  hairBlack?: boolean;
  /** Pewarna rambut kostum yang dipakai (id HAIR_DYES). */
  hairDye?: string;
}

export const emptyCostume = (): CostumeState => ({ show: true, equip: {} });

export function parseCostume(raw: unknown): CostumeState {
  const out = emptyCostume();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as { show?: unknown; equip?: unknown; hairBlack?: unknown; hairDye?: unknown };
  if (typeof r.show === "boolean") out.show = r.show;
  if (r.hairBlack === true) out.hairBlack = true;
  if (typeof r.hairDye === "string" && hairDye(r.hairDye)) out.hairDye = r.hairDye;
  if (r.equip && typeof r.equip === "object") {
    for (const slot of COSTUME_SLOTS) {
      const id = (r.equip as Record<string, unknown>)[slot];
      const def = typeof id === "string" ? costumeDef(id) : null;
      if (def && def.slot === slot) out.equip[slot] = def.id;
    }
  }
  return out;
}

/** Tampilan kostum yang dirender (null = pakai tampilan gear). Hanya kostum yang dimiliki. */
export function costumeLook(state: CostumeState, owned: readonly string[]): CostumeLook | null {
  if (!state.show) return null;
  const out: CostumeLook = {};
  for (const slot of COSTUME_SLOTS) {
    const id = state.equip[slot];
    if (id && owned.includes(id)) out[slot] = id;
  }
  if (state.hairBlack && out.headwear && HAIR_TWO_TONE.includes(out.headwear)) out.hairBlack = true;
  if (state.hairDye && out.headwear && HAIR_TWO_TONE.includes(out.headwear) && owned.includes(state.hairDye)) out.hairDye = state.hairDye;
  return Object.keys(out).length ? out : null;
}

/** Collection Bonus (tampilan): +1% All Stats per kostum dimiliki — tidak mengubah perhitungan stat. */
export const collectionBonus = (owned: readonly string[]) => owned.filter((id) => costumeDef(id)).length;

/** Baju dasar modular per outfit (siluet & detail khasnya dibangun procedural di gearVisuals.ts). */
const OUTFIT_BASE: Record<string, Partial<CharacterConfig>> = {
  noble_tuxedo: { top: "plain", topColor: "hitam", bottom: "peasant", bottomColor: "hitam", shoes: "peasant", shoeColor: "hitam" },
  seraphim_commander: { top: "plain", topColor: "putih", bottom: "peasant", bottomColor: "putih", shoes: "ranger", shoeColor: "putih" },
  cyber_phantom: { top: "ranger", topColor: "hitam", bottom: "ranger", bottomColor: "hitam", shoes: "peasant", shoeColor: "hitam" },
  crimson_aristocrat: { top: "tunic", topColor: "merah", bottom: "peasant", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam" },
  astral_robe: { top: "belted", topColor: "ungu", bottom: "peasant", bottomColor: "ungu", shoes: "peasant", shoeColor: "ungu" },
  shadow_ronin: { top: "tunic", topColor: "hitam", bottom: "peasant", bottomColor: "ungu", shoes: "peasant", shoeColor: "hitam" },
  frost_valkyrie: { top: "plain", topColor: "biru", bottom: "peasant", bottomColor: "putih", shoes: "ranger", shoeColor: "putih" },
  sun_emperor: { top: "tunic", topColor: "hitam", bottom: "peasant", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam" },
  umbral_coat: { top: "plain", topColor: "hitam", bottom: "peasant", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam" },
};
/** Headwear: rambut diganti & brewok dihilangkan (wajah bersih), penutup kepala lemari dilepas. */
const HEADWEAR_BASE: Record<string, Partial<CharacterConfig>> = {
  noble_anime_hair: { hair: "bangs", hairColor: "black", beard: "none", extra: "none" },
  silver_wolf_hair: { hair: "spiky", hairColor: "silver", beard: "none", extra: "none" },
  cyber_visor: { hair: "short", hairColor: "black", beard: "none", extra: "none" },
  celestial_halo: { hair: "short", hairColor: "darkbrown", beard: "none", extra: "none" },
  umbral_hair: { hair: "short", hairColor: "black", beard: "none", extra: "none" },
  monarch_hair: { hair: "monarch", beard: "none", extra: "none" },
  empress_hair: { hair: "empress", beard: "none", extra: "none" },
};

/** Versi perempuan: rambut kostum memakai gaya rambut cewek (aksen pakaian dibedakan di gearVisuals.ts). */
const HEADWEAR_BASE_F: Record<string, Partial<CharacterConfig>> = {
  noble_anime_hair: { hair: "bangs", hairColor: "black", extra: "none" },
  silver_wolf_hair: { hair: "ponytail", hairColor: "silver", extra: "none" },
  cyber_visor: { hair: "bob", hairColor: "black", extra: "none" },
  celestial_halo: { hair: "long", hairColor: "darkbrown", extra: "none" },
  umbral_hair: { hair: "bangs", hairColor: "black", extra: "none" },
  monarch_hair: { hair: "monarch", extra: "none" },
  empress_hair: { hair: "empress", extra: "none" },
};

/** Config tampilan dengan kostum (baju/rambut diganti). Tanpa kostum → config asli (objek sama). */
export function costumeConfig(cfg: CharacterConfig, look: CostumeLook | null | undefined): CharacterConfig {
  if (!look || (!look.outfit && !look.headwear)) return cfg;
  const out: CharacterConfig = { ...cfg };
  if (look.outfit && OUTFIT_BASE[look.outfit]) {
    Object.assign(out, OUTFIT_BASE[look.outfit]);
    if (out.extra === "pauldron") out.extra = "none";
  }
  const hw = look.headwear ? (cfg.gender === "f" ? HEADWEAR_BASE_F : HEADWEAR_BASE)[look.headwear] : undefined;
  if (hw) Object.assign(out, hw);
  if (look.hairBlack && look.headwear && HAIR_TWO_TONE.includes(look.headwear)) out.hairColor = "black";
  // Pewarna rambut menang atas warna bawaan kostum.
  const dye = look.headwear && HAIR_TWO_TONE.includes(look.headwear) ? hairDye(look.hairDye) : null;
  if (dye) out.hairColor = dye.color;
  return out;
}
