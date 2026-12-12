/**
 * Equipment / Gear & Artifacts: 6 slot (weapon, subWeapon, helmet, armor, gloves, accessory), rarity Common/R/SR/SSR,
 * enhance Lv 1–20 (+15% stat per level). Inventory per karakter disimpan di tabel game_gear.
 *
 * Katalog (id, slot, role, rarity, harga) & biaya enhance HARUS sama dengan
 * game_gear_catalog() / game_enhance_cost() di supabase/rpg-dunia.sql. Angka stat hanya di sini.
 */
import type { RoleId } from "./config";
import type { CostumeLook } from "./costumes";

export type GearSlot = "weapon" | "subWeapon" | "helmet" | "armor" | "gloves" | "accessory";
/** Urutan: Common < R < SR < SSR < MYTHIC. */
export type Rarity = "Common" | "R" | "SR" | "SSR" | "MYTHIC";
export type GearRole = "Vanguard" | "Arcanist" | "Ranger" | "All";
/** Stat datar (atk, hp, def, mp) ikut naik saat enhance; stat persen (pecahan 0..1) tetap. */
export type StatKey = "atk" | "hp" | "def" | "mp" | "critRate" | "critDmg" | "cdr" | "precision" | "atkPct" | "hpPct" | "defPct" | "skillDmg" | "lifesteal";

export const GEAR_SLOTS: readonly GearSlot[] = ["weapon", "subWeapon", "helmet", "armor", "gloves", "accessory"];
export const SLOT_NAME: Record<GearSlot, string> = { weapon: "Main Weapon", subWeapon: "Sub-Weapon", helmet: "Helmet", armor: "Armor", gloves: "Gloves / Boots", accessory: "Accessory" };
export const ROLE_GEAR: Record<RoleId, GearRole> = { melee: "Vanguard", mage: "Arcanist", ranged: "Ranger" };
/** Batas enhance umum; MYTHIC sampai Lv 30 (lihat maxGearLevel). */
export const MAX_GEAR_LEVEL = 20;
export const MYTHIC_MAX_LEVEL = 30;
export const maxGearLevel = (rarity: Rarity) => (rarity === "MYTHIC" ? MYTHIC_MAX_LEVEL : MAX_GEAR_LEVEL);

export const RARITY_STYLE: Record<Rarity, { color: string; glow: string; label: string }> = {
  Common: { color: "#9ca3af", glow: "rgba(156,163,175,0.25)", label: "Common" },
  R: { color: "#60a5fa", glow: "rgba(96,165,250,0.35)", label: "Rare" },
  SR: { color: "#c084fc", glow: "rgba(192,132,252,0.45)", label: "Super Rare" },
  SSR: { color: "#fbbf24", glow: "rgba(251,191,36,0.55)", label: "Super Super Rare" },
  MYTHIC: { color: "#f43f5e", glow: "rgba(244,63,94,0.6)", label: "Mythic" },
};
/** Gradien identitas MYTHIC (Crimson-Gold Celestial). */
export const MYTHIC_GRADIENT = "linear-gradient(90deg,#f43f5e,#fbbf24,#f43f5e)";

export const STAT_LABEL: Record<StatKey, string> = {
  atk: "Attack / Magic",
  hp: "Max HP",
  def: "Defense",
  mp: "Max MP",
  critRate: "Crit Rate",
  critDmg: "Crit Damage",
  cdr: "Cooldown Red.",
  precision: "Precision",
  atkPct: "Attack %",
  hpPct: "Max HP %",
  defPct: "Defense %",
  skillDmg: "Skill Damage",
  lifesteal: "Lifesteal",
};
const FLAT: ReadonlySet<StatKey> = new Set(["atk", "hp", "def", "mp"]);
export const isFlat = (k: StatKey) => FLAT.has(k);

export interface StatLine {
  stat: StatKey;
  value: number;
}
export interface GearDef {
  id: string;
  name: string;
  slot: GearSlot;
  role: GearRole;
  rarity: Rarity;
  /** Posisi ikon: sheet "weapons" = public/items/weapons-sheet.jpg (8×8), "gear" = public/items/gear-sheet.jpg (4×4), "dagger" = public/images/dagger.jpeg (gambar tunggal). */
  sprite: { sheet: "weapons" | "gear" | "dagger"; row: number; col: number };
  main: StatLine;
  subs: StatLine[];
  /** Efek pasif unik (khusus SSR) — aktif di pertempuran. */
  passive: { name: string; desc: string; bonus: StatLine } | null;
  /** Harga koin di Merchant Market (null = hanya dari drop / Astral Summon Chest). */
  price: number | null;
}

/** Pengali stat per rarity. */
export const RARITY_MULT: Record<Rarity, number> = { Common: 1, R: 1.6, SR: 2.6, SSR: 4.2, MYTHIC: 7 };

/** Stat utama dasar per slot (sebelum pengali rarity). */
const MAIN_BASE: Record<GearSlot, StatLine> = {
  weapon: { stat: "atk", value: 200 },
  subWeapon: { stat: "def", value: 60 },
  helmet: { stat: "hp", value: 700 },
  armor: { stat: "hp", value: 1400 },
  gloves: { stat: "atk", value: 70 },
  accessory: { stat: "atk", value: 90 },
};
/** Sub-stat dasar (variasi per kolom ikon). */
const SUB_BASE: Record<string, [StatKey, number][]> = {
  Vanguard: [["hp", 250], ["critDmg", 0.04], ["def", 40], ["critRate", 0.015]],
  Arcanist: [["mp", 12], ["cdr", 0.015], ["critRate", 0.015], ["critDmg", 0.04]],
  Ranger: [["critRate", 0.015], ["precision", 0.015], ["critDmg", 0.04], ["atkPct", 0.02]],
  subWeapon: [["hp", 300]],
  helmet: [["def", 30]],
  armor: [["def", 50]],
  gloves: [["critRate", 0.01]],
  accessory: [["critRate", 0.015], ["hp", 250], ["critDmg", 0.04], ["cdr", 0.015]],
};
/** Sub-stat tambahan untuk SR & SSR. */
const EXTRA_BASE: Record<GearSlot, [StatKey, number]> = {
  weapon: ["atkPct", 0.015],
  subWeapon: ["defPct", 0.015],
  helmet: ["hpPct", 0.01],
  armor: ["hpPct", 0.015],
  gloves: ["critDmg", 0.02],
  accessory: ["critDmg", 0.03],
};

/** Efek pasif eksklusif MYTHIC (stat datar di sini; efek tempur khusus ada di arena.ts). */
const MYTHIC_PASSIVE: Record<string, [string, string, StatKey, number]> = {
  crimson_sovereign_daggers: ["Sovereign's Bloodlust", "+25% Attack Speed, +20% Crit Damage, tiap hit ke-4 memicu ledakan Crimson Rift", "critDmg", 0.2],
};

/** Efek pasif unik item SSR. */
const SSR_PASSIVE: Record<string, [string, string, StatKey, number]> = {
  stormbringer_claymore: ["Badai Petir", "+20% Skill Damage", "skillDmg", 0.2],
  celestial_astral_blade: ["Bilah Surgawi", "+8% Lifesteal", "lifesteal", 0.08],
  demonic_shadow_blade: ["Bayangan Iblis", "+25% Crit Damage", "critDmg", 0.25],
  sovereign_eclipse_greatsword: ["Gerhana Penguasa", "−15% Cooldown skill", "cdr", 0.15],
  abyssal_shadow_scythe: ["Panen Jiwa", "+8% Lifesteal", "lifesteal", 0.08],
  nebula_astral_staff: ["Nebula", "+20% Skill Damage", "skillDmg", 0.2],
  soul_reaper_void_scythe: ["Penuai Jiwa", "+25% Crit Damage", "critDmg", 0.25],
  singularity_eclipse_sceptre: ["Singularitas", "−15% Cooldown skill", "cdr", 0.15],
  starfall_eclipse_bow: ["Hujan Bintang", "+25% Crit Damage", "critDmg", 0.25],
  celestial_orbit_longbow: ["Orbit Surgawi", "+20% Skill Damage", "skillDmg", 0.2],
  astral_singularity_railgun: ["Laras Singularitas", "−15% Cooldown skill", "cdr", 0.15],
  aurelia_cosmic_crossbow: ["Kosmik Aurelia", "+8% Lifesteal", "lifesteal", 0.08],
  sovereign_eclipse_plate: ["Zirah Gerhana", "+15% Max HP", "hpPct", 0.15],
  void_heart_core_ring: ["Inti Hampa", "+20% Skill Damage", "skillDmg", 0.2],
  crown_of_the_astral_king: ["Mahkota Astral", "−15% Cooldown skill", "cdr", 0.15],
  seraphim_shadow_wings: ["Sayap Seraphim", "+8% Lifesteal", "lifesteal", 0.08],
  shadow_monarch_helm: ["Mahkota Bayangan", "+20% Skill Damage", "skillDmg", 0.2],
  celestial_eclipse_plate: ["Zirah Surgawi", "+15% Max HP", "hpPct", 0.15],
  astral_sovereign_boots: ["Langkah Astral", "+8% Lifesteal", "lifesteal", 0.08],
  sovereign_galaxy_core_ring: ["Inti Galaksi", "+25% Crit Damage", "critDmg", 0.25],
};

/**
 * 80 item: [id, nama, slot, role, rarity, sheet, baris, kolom, harga]. Id, slot, role, rarity & harga
 * HARUS sama dengan game_gear_catalog() di supabase/rpg-dunia.sql.
 */
const RAW: [string, string, GearSlot, GearRole, Rarity, "weapons" | "gear" | "dagger", number, number, number | null][] = [
  ["crimson_sovereign_daggers", "Crimson Sovereign Dual Daggers", "weapon", "Vanguard", "MYTHIC", "dagger", 0, 0, null],
  ["rusty_dagger", "Rusty Dagger", "weapon", "Vanguard", "Common", "weapons", 0, 0, 400],
  ["notched_shortsword", "Notched Shortsword", "weapon", "Vanguard", "Common", "weapons", 0, 1, 400],
  ["iron_broadsword", "Iron Broadsword", "weapon", "Vanguard", "Common", "weapons", 0, 2, 400],
  ["recruit_saber", "Recruit Saber", "weapon", "Vanguard", "Common", "weapons", 0, 3, 400],
  ["runic_steel_longsword", "Runic Steel Longsword", "weapon", "Vanguard", "R", "weapons", 1, 0, 1400],
  ["aegis_warhammer", "Aegis Warhammer", "weapon", "Vanguard", "R", "weapons", 1, 1, 1400],
  ["serrated_cleaver", "Serrated Cleaver", "weapon", "Vanguard", "R", "weapons", 1, 2, 1400],
  ["frostbite_battleaxe", "Frostbite Battleaxe", "weapon", "Vanguard", "R", "weapons", 1, 3, 1400],
  ["crimson_greatsword", "Crimson Greatsword", "weapon", "Vanguard", "SR", "weapons", 2, 0, 5000],
  ["bloodreaver_twin_axe", "Bloodreaver Twin-Axe", "weapon", "Vanguard", "SR", "weapons", 2, 1, 5000],
  ["hellfire_halberd", "Hellfire Halberd", "weapon", "Vanguard", "SR", "weapons", 2, 2, 5000],
  ["obsidian_cleaver", "Obsidian Cleaver", "weapon", "Vanguard", "SR", "weapons", 2, 3, 5000],
  ["stormbringer_claymore", "Stormbringer Claymore", "weapon", "Vanguard", "SSR", "weapons", 3, 0, null],
  ["celestial_astral_blade", "Celestial Astral Blade", "weapon", "Vanguard", "SSR", "weapons", 3, 1, null],
  ["demonic_shadow_blade", "Demonic Shadow Blade", "weapon", "Vanguard", "SSR", "weapons", 3, 2, null],
  ["sovereign_eclipse_greatsword", "Sovereign Eclipse Greatsword", "weapon", "Vanguard", "SSR", "weapons", 3, 3, null],
  ["oak_apprentice_wand", "Oak Apprentice Wand", "weapon", "Arcanist", "Common", "weapons", 0, 4, 400],
  ["gnarled_wood_staff", "Gnarled Wood Staff", "weapon", "Arcanist", "Common", "weapons", 0, 5, 400],
  ["bone_totem_branch", "Bone Totem Branch", "weapon", "Arcanist", "Common", "weapons", 0, 6, 400],
  ["amber_root_rod", "Amber Root Rod", "weapon", "Arcanist", "Common", "weapons", 0, 7, 400],
  ["sapphire_channeling_wand", "Sapphire Channeling Wand", "weapon", "Arcanist", "R", "weapons", 1, 4, 1400],
  ["glacier_crystal_staff", "Glacier Crystal Staff", "weapon", "Arcanist", "R", "weapons", 1, 5, 1400],
  ["tome_of_mana", "Tome of Mana", "weapon", "Arcanist", "R", "weapons", 1, 6, 1400],
  ["frostspire_runestaff", "Frostspire Runestaff", "weapon", "Arcanist", "R", "weapons", 1, 7, 1400],
  ["void_crystal_orb", "Void Crystal Orb", "weapon", "Arcanist", "SR", "weapons", 2, 4, 5000],
  ["amethyst_trident_staff", "Amethyst Trident Staff", "weapon", "Arcanist", "SR", "weapons", 2, 5, 5000],
  ["shadow_vortex_sceptre", "Shadow Vortex Sceptre", "weapon", "Arcanist", "SR", "weapons", 2, 6, 5000],
  ["necronomicon_grimoire", "Necronomicon Grimoire", "weapon", "Arcanist", "SR", "weapons", 2, 7, 5000],
  ["abyssal_shadow_scythe", "Abyssal Shadow Scythe", "weapon", "Arcanist", "SSR", "weapons", 3, 4, null],
  ["nebula_astral_staff", "Nebula Astral Staff", "weapon", "Arcanist", "SSR", "weapons", 3, 5, null],
  ["soul_reaper_void_scythe", "Soul-Reaper Void Scythe", "weapon", "Arcanist", "SSR", "weapons", 3, 6, null],
  ["singularity_eclipse_sceptre", "Singularity Eclipse Sceptre", "weapon", "Arcanist", "SSR", "weapons", 3, 7, null],
  ["wooden_shortbow", "Wooden Shortbow", "weapon", "Ranger", "Common", "weapons", 4, 0, 400],
  ["reinforced_recurve_bow", "Reinforced Recurve Bow", "weapon", "Ranger", "Common", "weapons", 4, 1, 400],
  ["scout_hand_crossbow", "Scout Hand-Crossbow", "weapon", "Ranger", "Common", "weapons", 4, 2, 400],
  ["heavy_iron_crossbow", "Heavy Iron Crossbow", "weapon", "Ranger", "Common", "weapons", 4, 3, 400],
  ["hunter_cyan_longbow", "Hunter Cyan Longbow", "weapon", "Ranger", "R", "weapons", 5, 0, 1400],
  ["compound_energy_bow", "Compound Energy Bow", "weapon", "Ranger", "R", "weapons", 5, 1, 1400],
  ["tactical_pulse_rifle", "Tactical Pulse Rifle", "weapon", "Ranger", "R", "weapons", 5, 2, 1400],
  ["volt_bolt_crossbow", "Volt-Bolt Crossbow", "weapon", "Ranger", "R", "weapons", 5, 3, 1400],
  ["phantom_violet_bow", "Phantom Violet Bow", "weapon", "Ranger", "SR", "weapons", 6, 0, 5000],
  ["cyber_rail_repeater", "Cyber Rail-Repeater", "weapon", "Ranger", "SR", "weapons", 6, 1, 5000],
  ["plasma_twin_crossbow", "Plasma Twin-Crossbow", "weapon", "Ranger", "SR", "weapons", 6, 2, 5000],
  ["void_piercer_arbalest", "Void-Piercer Arbalest", "weapon", "Ranger", "SR", "weapons", 6, 3, 5000],
  ["starfall_eclipse_bow", "Starfall Eclipse Bow", "weapon", "Ranger", "SSR", "weapons", 7, 0, null],
  ["celestial_orbit_longbow", "Celestial Orbit Longbow", "weapon", "Ranger", "SSR", "weapons", 7, 1, null],
  ["astral_singularity_railgun", "Astral Singularity Railgun", "weapon", "Ranger", "SSR", "weapons", 7, 2, null],
  ["aurelia_cosmic_crossbow", "Aurelia Cosmic Crossbow", "weapon", "Ranger", "SSR", "weapons", 7, 3, null],
  ["leather_jerkin", "Leather Jerkin", "armor", "All", "Common", "weapons", 4, 4, 350],
  ["tattered_scout_cloak", "Tattered Scout Cloak", "subWeapon", "All", "Common", "weapons", 4, 5, 300],
  ["copper_band", "Copper Band", "accessory", "All", "Common", "weapons", 4, 6, 300],
  ["raw_earth_shard", "Raw Earth Shard", "accessory", "All", "Common", "weapons", 4, 7, 300],
  ["traveler_leather_coat", "Traveler Leather Coat", "armor", "All", "R", "weapons", 5, 4, 1200],
  ["sapphire_hooded_cloak", "Sapphire Hooded Cloak", "subWeapon", "All", "R", "weapons", 5, 5, 1000],
  ["azure_signet_ring", "Azure Signet Ring", "accessory", "All", "R", "weapons", 5, 6, 1100],
  ["astral_compass_amulet", "Astral Compass Amulet", "accessory", "All", "R", "weapons", 5, 7, 1100],
  ["royal_violet_tunic", "Royal Violet Tunic", "armor", "All", "SR", "weapons", 6, 4, 4500],
  ["monarch_astral_cloak", "Monarch Astral Cloak", "armor", "All", "SR", "weapons", 6, 5, 4500],
  ["runic_obsidian_gauntlet", "Runic Obsidian Gauntlet", "subWeapon", "All", "SR", "weapons", 6, 6, 4000],
  ["gyroscope_void_core", "Gyroscope Void Core", "accessory", "All", "SR", "weapons", 6, 7, 4500],
  ["sovereign_eclipse_plate", "Sovereign Eclipse Plate", "armor", "All", "SSR", "weapons", 7, 4, null],
  ["void_heart_core_ring", "Void Heart Core Ring", "accessory", "All", "SSR", "weapons", 7, 5, null],
  ["crown_of_the_astral_king", "Crown of the Astral King", "subWeapon", "All", "SSR", "weapons", 7, 6, null],
  ["seraphim_shadow_wings", "Seraphim Shadow Wings", "accessory", "All", "SSR", "weapons", 7, 7, null],
  ["scout_hood", "Scout Hood", "helmet", "All", "Common", "gear", 0, 0, 300],
  ["runic_knight_helm", "Runic Knight Helm", "helmet", "All", "R", "gear", 0, 1, 1000],
  ["amethyst_arcane_crown", "Amethyst Arcane Crown", "helmet", "All", "SR", "gear", 0, 2, 4000],
  ["shadow_monarch_helm", "Shadow Monarch Helm", "helmet", "All", "SSR", "gear", 0, 3, null],
  ["padded_tunic", "Padded Tunic", "armor", "All", "Common", "gear", 1, 0, 350],
  ["azure_steel_breastplate", "Azure Steel Breastplate", "armor", "All", "R", "gear", 1, 1, 1200],
  ["void_weaver_robe", "Void Weaver Robe", "armor", "All", "SR", "gear", 1, 2, 4500],
  ["celestial_eclipse_plate", "Celestial Eclipse Plate", "armor", "All", "SSR", "gear", 1, 3, null],
  ["leather_gloves", "Leather Gloves", "gloves", "All", "Common", "gear", 2, 0, 300],
  ["frost_rune_greaves", "Frost-Rune Greaves", "gloves", "All", "R", "gear", 2, 1, 1000],
  ["crimson_gauntlets", "Crimson Gauntlets", "gloves", "All", "SR", "gear", 2, 2, 4000],
  ["astral_sovereign_boots", "Astral Sovereign Boots", "gloves", "All", "SSR", "gear", 2, 3, null],
  ["runed_copper_band", "Copper Band", "accessory", "All", "Common", "gear", 3, 0, 300],
  ["sapphire_mana_pendant", "Sapphire Mana Pendant", "accessory", "All", "R", "gear", 3, 1, 1100],
  ["void_rift_shield", "Void Rift Shield", "subWeapon", "All", "SR", "gear", 3, 2, 4000],
  ["sovereign_galaxy_core_ring", "Sovereign Galaxy Core Ring", "accessory", "All", "SSR", "gear", 3, 3, null]
];

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const scaled = ([stat, value]: [StatKey, number], m: number): StatLine => ({ stat, value: isFlat(stat) ? Math.round(value * m) : round3(value * m) });

export const GEAR_CATALOG: readonly GearDef[] = RAW.map(([id, name, slot, role, rarity, sheet, row, col, price]) => {
  const m = RARITY_MULT[rarity];
  const mainBase = MAIN_BASE[slot];
  const pool = slot === "weapon" ? SUB_BASE[role] : SUB_BASE[slot];
  const subs = [scaled(pool[col % pool.length], m)];
  if (rarity === "SR" || rarity === "SSR" || rarity === "MYTHIC") subs.push(scaled(EXTRA_BASE[slot], m));
  const p = rarity === "SSR" ? SSR_PASSIVE[id] : rarity === "MYTHIC" ? MYTHIC_PASSIVE[id] : undefined;
  return {
    id,
    name,
    slot,
    role,
    rarity,
    sprite: { sheet, row, col },
    main: { stat: mainBase.stat, value: Math.round(mainBase.value * m) },
    subs,
    passive: p ? { name: p[0], desc: p[1], bonus: { stat: p[2], value: p[3] } } : null,
    price,
  };
});

const BY_ID = new Map(GEAR_CATALOG.map((d) => [d.id, d]));
export const gearDef = (id: string) => BY_ID.get(id) ?? null;

/** Gear boleh dipakai kelas ini? */
export const canEquip = (def: GearDef, role: RoleId) => def.role === "All" || def.role === ROLE_GEAR[role];

/** Pengali stat datar dari level enhance: +15% per level. */
export const gearScale = (level: number) => 1 + (Math.min(MYTHIC_MAX_LEVEL, Math.max(1, level)) - 1) * 0.15;

/** Biaya naik dari `level` ke `level + 1` — SAMA dengan game_enhance_cost() di server. */
const ENH_COINS: Record<Rarity, number> = { Common: 20, R: 30, SR: 60, SSR: 110, MYTHIC: 200 };
const ENH_SHARDS: Record<Rarity, number> = { Common: 1, R: 2, SR: 4, SSR: 7, MYTHIC: 12 };
export function enhanceCost(rarity: Rarity, level: number) {
  // MYTHIC +20 → +30: +1 Abyssal Core per langkah (drop Demon Overlord) — SAMA dengan game_enhance_gear().
  return { coins: ENH_COINS[rarity] * level, shards: ENH_SHARDS[rarity] * (1 + Math.floor(level / 5)), cores: rarity === "MYTHIC" && level >= 20 ? 1 : 0 };
}

/** Astral Summon Chest di Merchant Market — SAMA dengan game_open_chest(). */
export const CHEST = { name: "Astral Summon Chest", coins: 1500, rates: { SSR: 0.08, SR: 0.32, R: 0.6 } } as const;

/** Satu baris inventory (tabel game_gear). */
export interface GearItem {
  id: number;
  item: string;
  level: number;
  equipped: GearSlot | null;
}

export function parseGear(value: unknown): GearItem[] {
  if (!Array.isArray(value)) return [];
  const out: GearItem[] = [];
  for (const v of value) {
    if (!v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    if (typeof r.id !== "number" || typeof r.item !== "string" || !BY_ID.has(r.item)) continue;
    const eq = typeof r.equipped === "string" && (GEAR_SLOTS as readonly string[]).includes(r.equipped) ? (r.equipped as GearSlot) : null;
    out.push({ id: r.id, item: r.item, level: typeof r.level === "number" ? Math.max(1, Math.min(MYTHIC_MAX_LEVEL, r.level)) : 1, equipped: eq });
  }
  return out;
}

/** Nilai satu baris stat pada level enhance tertentu. */
export const lineValue = (line: StatLine, level: number) => (isFlat(line.stat) ? Math.floor(line.value * gearScale(level)) : line.value);

/** Semua baris stat item (utama + sub + pasif) pada level tertentu. */
export function itemLines(def: GearDef, level: number): StatLine[] {
  const lines = [def.main, ...def.subs].map((l) => ({ stat: l.stat, value: lineValue(l, level) }));
  if (def.passive) lines.push(def.passive.bonus);
  return lines;
}

export type GearTotals = Record<StatKey, number>;
export const emptyTotals = (): GearTotals => ({ atk: 0, hp: 0, def: 0, mp: 0, critRate: 0, critDmg: 0, cdr: 0, precision: 0, atkPct: 0, hpPct: 0, defPct: 0, skillDmg: 0, lifesteal: 0 });

/** Total bonus dari gear terpasang (yang tidak cocok kelasnya diabaikan). */
export function gearTotals(items: readonly GearItem[], role: RoleId): GearTotals {
  const t = emptyTotals();
  for (const it of items) {
    if (!it.equipped) continue;
    const def = gearDef(it.item);
    if (!def || def.slot !== it.equipped || !canEquip(def, role)) continue;
    for (const l of itemLines(def, it.level)) t[l.stat] += l.value;
  }
  return t;
}

/** Gear terpasang per slot. */
export function equippedBySlot(items: readonly GearItem[]): Record<GearSlot, GearItem | null> {
  const out: Record<GearSlot, GearItem | null> = { weapon: null, subWeapon: null, helmet: null, armor: null, gloves: null, accessory: null };
  for (const it of items) if (it.equipped) out[it.equipped] = it;
  return out;
}

/** "35,420" — pemisah ribuan untuk angka besar. */
export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Teks nilai stat ("+1,240" atau "+6%"). */
export const statText = (l: StatLine) => (isFlat(l.stat) ? `+${fmt(l.value)}` : `+${(l.value * 100).toFixed(1).replace(/\.0$/, "")}%`);

// ------------------------------------------------------------------ Tema VFX senjata
// Senjata utama yang terpasang menentukan warna & efek serangan dasar + skill, juga aura tubuh
// (arena & Campfire Plaza). Tema ditentukan oleh kelas senjata × rarity.

export type TrailType = "slash" | "orb" | "arrow";
export type ImpactType = "spark" | "frost" | "inferno" | "cosmic" | "ember" | "snow" | "vortex" | "blackhole" | "wind" | "plasma" | "shockwave" | "supernova";

export interface WeaponVfx {
  /** 0 = Common (tanpa aura) … 3 = SSR (aura kosmik penuh). */
  tier: 0 | 1 | 2 | 3;
  colorPrimary: string;
  colorSecondary: string;
  trailType: TrailType;
  impactType: ImpactType;
  /** 0..1 — kekuatan aura di tubuh. */
  auraIntensity: number;
  element: string;
  aura: string;
}

const TIER: Record<Rarity, WeaponVfx["tier"]> = { Common: 0, R: 1, SR: 2, SSR: 3, MYTHIC: 3 };
const AURA_INTENSITY = [0, 0.35, 0.7, 1];
const AURA_NAME = ["—", "Frost Shimmer", "Infernal Smoke", "Celestial Eclipse"];

const THEMES: Record<Exclude<GearRole, "All">, Omit<WeaponVfx, "tier" | "auraIntensity" | "aura">[]> = {
  Vanguard: [
    { colorPrimary: "#CBD5E1", colorSecondary: "#F8FAFC", trailType: "slash", impactType: "spark", element: "Steel" },
    { colorPrimary: "#38BDF8", colorSecondary: "#E0F2FE", trailType: "slash", impactType: "frost", element: "Frost" },
    { colorPrimary: "#EF4444", colorSecondary: "#F97316", trailType: "slash", impactType: "inferno", element: "Blood Inferno" },
    { colorPrimary: "#F59E0B", colorSecondary: "#9333EA", trailType: "slash", impactType: "cosmic", element: "Void Shadow" },
  ],
  Arcanist: [
    { colorPrimary: "#F59E0B", colorSecondary: "#FDE68A", trailType: "orb", impactType: "ember", element: "Ember" },
    { colorPrimary: "#7DD3FC", colorSecondary: "#E0F2FE", trailType: "orb", impactType: "snow", element: "Ice Crystal" },
    { colorPrimary: "#A855F7", colorSecondary: "#1E1B4B", trailType: "orb", impactType: "vortex", element: "Dark Arcane" },
    { colorPrimary: "#F59E0B", colorSecondary: "#9333EA", trailType: "orb", impactType: "blackhole", element: "Nebula Void" },
  ],
  Ranger: [
    { colorPrimary: "#A16207", colorSecondary: "#E5E7EB", trailType: "arrow", impactType: "wind", element: "Wind" },
    { colorPrimary: "#06B6D4", colorSecondary: "#3B82F6", trailType: "arrow", impactType: "plasma", element: "Cyan Plasma" },
    { colorPrimary: "#C084FC", colorSecondary: "#F5D0FE", trailType: "arrow", impactType: "shockwave", element: "Storm Plasma" },
    { colorPrimary: "#FBBF24", colorSecondary: "#9333EA", trailType: "arrow", impactType: "supernova", element: "Starfall" },
  ],
};

/** Tema VFX dari senjata utama (null bila bukan senjata utama). */
export function weaponVfx(def: GearDef | null | undefined): WeaponVfx | null {
  if (!def || def.slot !== "weapon" || def.role === "All") return null;
  const tier = TIER[def.rarity];
  // MYTHIC: tema Crimson-Gold Celestial (aura tier tertinggi).
  if (def.rarity === "MYTHIC") return { colorPrimary: "#f43f5e", colorSecondary: "#fbbf24", trailType: "slash", impactType: "inferno", element: "Crimson Sovereign", tier, auraIntensity: 1, aura: "Crimson Sovereign" };
  return { ...THEMES[def.role][tier], tier, auraIntensity: AURA_INTENSITY[tier], aura: AURA_NAME[tier] };
}

/** Tipe bentuk senjata (dari nama item) → model 3D & gaya serangan visual. */
export type WeaponKind = "sword" | "hammer" | "axe" | "scythe" | "bow" | "crossbow" | "staff" | "orb" | "double_dagger";
export function weaponKind(def: GearDef | null | undefined): WeaponKind | null {
  if (!def || def.slot !== "weapon") return null;
  const id = def.id;
  if (/scythe/.test(id)) return "scythe";
  if (def.role === "Vanguard") return /dual_dagger|daggers/.test(id) ? "double_dagger" : /hammer|maul|mace/.test(id) ? "hammer" : /axe|cleaver|halberd/.test(id) ? "axe" : "sword";
  if (def.role === "Ranger") return /crossbow|rifle|railgun|repeater|arbalest/.test(id) ? "crossbow" : "bow";
  if (def.role === "Arcanist") return /orb|grimoire|tome|necronomicon/.test(id) ? "orb" : "staff";
  return null;
}

/** Gear terpasang per slot (definisi) untuk tampilan 3D; gear lain kelas diabaikan. */
/** Tampilan gear per slot + lapisan kostum (vanity) opsional yang menimpa tampilan saja. */
export type GearLook = Partial<Record<GearSlot, GearDef | null>> & {
  costume?: CostumeLook | null;
  /** Pemakai kostum perempuan → potongan pakaian/rambut versi cewek. */
  costumeFem?: boolean;
};
export function gearLook(items: readonly GearItem[], role: RoleId): GearLook {
  const out: GearLook = {};
  for (const it of items) {
    if (!it.equipped) continue;
    const d = gearDef(it.item);
    if (d && d.slot === it.equipped && canEquip(d, role)) out[it.equipped] = d;
  }
  return out;
}
