/**
 * Progresi karakter: Attribute Points (AP), 5 atribut utama, kurva stat eksponensial,
 * Blessing Stones, dan rumus statistik tempur + Total Power. Skill tree ada di skills.ts.
 *
 * Server (supabase/rpg-dunia.sql) hanya menyimpan alokasi AP & memvalidasi totalnya
 * (game_total_ap + game_assign_stats). Semua angka turunan dihitung di sini.
 */
import { clampLevel, getLevelTitle, MAX_LEVEL, statsOf, type CharacterConfig, type RoleId } from "./config";
import { emptyTotals, fmt, type GearTotals } from "./gear";

// ------------------------------------------------------------------ Attribute Points
/** AP yang didapat saat MENCAPAI level ini: Lv 2–20 = 3, Lv 21–40 = 4, Lv 41–60 = 5. */
export const apGainAt = (level: number) => (level <= 1 || level > MAX_LEVEL ? 0 : level <= 20 ? 3 : level <= 40 ? 4 : 5);

/** Total AP sampai level ini — HARUS sama dengan game_total_ap() di server (237 di Lv 60). */
export function totalAP(level: number): number {
  const lv = clampLevel(level);
  return (Math.min(lv, 20) - 1) * 3 + Math.max(0, Math.min(lv, 40) - 20) * 4 + Math.max(0, Math.min(lv, 60) - 40) * 5;
}

/** AP yang didapat saat naik dari level `from` ke `to`. */
export const apBetween = (from: number, to: number) => Math.max(0, totalAP(to) - totalAP(from));

// ------------------------------------------------------------------ Atribut
export const ATTRS = [
  { id: "str", name: "Strength", short: "STR", affects: "Physical Attack" },
  { id: "vit", name: "Vitality", short: "VIT", affects: "Defense · Max HP" },
  { id: "agi", name: "Agility", short: "AGI", affects: "Ranged Attack · Crit Rate · Crit Damage" },
  { id: "int", name: "Intelligence", short: "INT", affects: "Magic Attack · Additional MP · Cooldown Reduction" },
  { id: "per", name: "Perception", short: "PER", affects: "Precision" },
] as const;
export type AttrId = (typeof ATTRS)[number]["id"];
export type Alloc = Record<AttrId, number>;
export const ATTR_IDS: readonly AttrId[] = ATTRS.map((a) => a.id);

export const emptyAlloc = (): Alloc => ({ str: 0, vit: 0, agi: 0, int: 0, per: 0 });

/** Alokasi dari database / JSON (nilai aneh → 0). */
export function parseAlloc(value: unknown): Alloc {
  const out = emptyAlloc();
  if (!value || typeof value !== "object") return out;
  const v = value as Record<string, unknown>;
  for (const id of ATTR_IDS) {
    const n = v[id];
    out[id] = typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  return out;
}

export const spentAP = (alloc: Alloc) => ATTR_IDS.reduce((sum, id) => sum + alloc[id], 0);

/** AP yang belum dipakai = totalExpectedAP − totalAllocatedAP (tidak pernah negatif). */
export const unspentAP = (level: number, alloc: Alloc) => Math.max(0, totalAP(level) - spentAP(alloc));

/** Nilai dasar atribut tiap kelas (sebelum AP). */
export const BASE_ATTRS: Record<RoleId, Alloc> = {
  melee: { str: 5, vit: 5, agi: 3, int: 2, per: 3 },
  ranged: { str: 2, vit: 3, agi: 5, int: 3, per: 5 },
  mage: { str: 2, vit: 3, agi: 3, int: 5, per: 5 },
};

/** Nilai atribut akhir = dasar kelas + AP yang dialokasikan. */
export function attrsOf(role: RoleId, alloc: Alloc): Alloc {
  const b = BASE_ATTRS[role];
  return { str: b.str + alloc.str, vit: b.vit + alloc.vit, agi: b.agi + alloc.agi, int: b.int + alloc.int, per: b.per + alloc.per };
}

// ------------------------------------------------------------------ Kelas & skill
/** Nama tampilan kelas di menu profil. */
export const ROLE_NAMES: Record<RoleId, { name: string; alt: string; attack: "phys" | "ranged" | "magic"; attackLabel: string }> = {
  melee: { name: "Vanguard", alt: "Pendekar Pedang", attack: "phys", attackLabel: "Physical Attack" },
  ranged: { name: "Ranger", alt: "Pemanah", attack: "ranged", attackLabel: "Ranged Attack" },
  mage: { name: "Arcanist", alt: "Witch", attack: "magic", attackLabel: "Magic Attack" },
};

// ------------------------------------------------------------------ Blessing Stones
export interface BlessingStone {
  unlock: number;
  name: string;
  effect: string;
  color: string;
}
/** 4 batu pasif, terbuka di Lv 15, 30, 45, 60. */
export const BLESSING_STONES: readonly BlessingStone[] = [
  { unlock: 15, name: "Batu Ketabahan", effect: "+5% Max HP", color: "#34d399" },
  { unlock: 30, name: "Batu Amarah", effect: "+5% Attack", color: "#f87171" },
  { unlock: 45, name: "Batu Mata Elang", effect: "+5% Crit Rate", color: "#38bdf8" },
  { unlock: 60, name: "Batu Mitos Kinfolk", effect: "+8% Cooldown Reduction", color: "#f472b6" },
];

// ------------------------------------------------------------------ Statistik tempur
export interface CombatProfile {
  level: number;
  attrs: Alloc;
  hp: number;
  def: number;
  physAtk: number;
  rangedAtk: number;
  magicAtk: number;
  /** Serangan utama kelas (yang dipakai saat bertarung). */
  atk: number;
  mp: number;
  /** 0..1 */
  critRate: number;
  /** Bonus damage kritikal (0.5 = 150%). */
  critDmg: number;
  /** Pengali damage kritikal akhir (sudah termasuk bonus gelar). */
  critMul: number;
  cdr: number;
  /** Damage minimum sebagai bagian dari maksimum (0.7 = 70%). */
  precision: number;
  spd: number;
  /** Bonus damage skill dari gear (0.2 = +20%). */
  skillDmg: number;
  /** Bagian damage yang kembali jadi HP (0.08 = 8%). */
  lifesteal: number;
  power: number;
}

const round1 = (v: number) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ Kurva eksponensial (Lv 1–60)
/** HP dasar: ≈ 33.000 di Lv 60 (sebelum AP, gelar & gear). */
export const baseHP = (level: number) => Math.floor(150 * Math.pow(clampLevel(level), 1.32));
/** Attack / Magic dasar: ≈ 5.100 di Lv 60. */
export const baseATK = (level: number) => Math.floor(18 * Math.pow(clampLevel(level), 1.38));
/** Defense dasar: ≈ 2.000 di Lv 60. */
export const baseDEF = (level: number) => Math.floor(10 * Math.pow(clampLevel(level), 1.3));
/** Nilai tiap poin AP ikut tumbuh dengan level. */
export const levelScale = (level: number) => 1 + clampLevel(level) * 0.08;
/** MP dasar per level: Lv 1 = 100, Lv 60 = 808. */
export const baseMP = (level: number) => Math.round(100 + (clampLevel(level) - 1) * 12);
/**
 * Biaya mana skill: biaya dasar (active 25 · ult 60 di Lv 1) ikut naik dengan level karakter (sebanding MP dasar)
 * dan level skill (+8% per level skill — skill kuat lebih boros).
 */
export const skillManaCost = (base: number, charLevel: number, skillLevel = 1) =>
  base <= 0 ? 0 : Math.round(base * (baseMP(charLevel) / 100) * (1 + (Math.max(1, skillLevel) - 1) * 0.08));
/** Pengali gelar (Novice 1.0× … Kinfolk Mythic 4.0×). */
export const titleMult = (level: number) => getLevelTitle(level).mult;

/**
 * Pengurang damage: dmg × K / (K + DEF), K = 5 × DEF dasar × pengali gelar di level itu,
 * jadi tanpa VIT/gear pemain menahan ±17% damage di level berapa pun.
 */
export const defenseK = (level: number) => 5 * baseDEF(level) * titleMult(level);

/** Pengali HP & ATK monster di level tertentu (kurva sama dengan pemain). */
export function foeScale(level: number) {
  const lv = clampLevel(level);
  return { hp: 2.5 * Math.pow(lv, 1.38) * titleMult(lv), atk: 3 * Math.pow(lv, 1.32) * titleMult(lv) };
}

/**
 * Rumus (levelScale = 1 + level × 0.08):
 * - Vitality: Max HP +⌊vit × 25 × ls⌋, Defense +⌊vit × 3 × ls⌋.
 * - Strength: Physical Attack +⌊str × 6 × ls⌋.
 * - Intelligence: Magic Attack +⌊int × 6.5 × ls⌋, MP +⌊int × 2 × ls⌋ (di atas MP dasar per level), Cooldown Reduction +0,15%/poin.
 * - Agility: Ranged Attack +⌊agi × 6 × ls⌋, Crit Rate +0,2%/poin, Crit Damage +0,5%/poin.
 * - Perception: Precision 70% +0,5%/poin (maks 95%).
 * HP, Attack/Magic & Defense lalu dikali pengali gelar, ditambah bonus gear terpasang, lalu Blessing Stones.
 */
export function combatProfile(config: CharacterConfig, level: number, alloc: Alloc, gear: GearTotals = emptyTotals()): CombatProfile {
  const lv = clampLevel(level);
  const a = attrsOf(config.role, alloc);
  const ls = levelScale(lv);
  const mult = titleMult(lv);
  const title = getLevelTitle(lv).bonus;
  const stone = (n: number) => lv >= BLESSING_STONES[n].unlock;

  const atkPct = (1 + gear.atkPct) * (stone(1) ? 1.05 : 1);
  const atkOf = (bonus: number) => Math.round(((baseATK(lv) + bonus) * mult + gear.atk) * atkPct);
  const physAtk = atkOf(Math.floor(a.str * 6 * ls));
  const rangedAtk = atkOf(Math.floor(a.agi * 6 * ls));
  const magicAtk = atkOf(Math.floor(a.int * 6.5 * ls));
  const hp = Math.round(((baseHP(lv) + Math.floor(a.vit * 25 * ls)) * mult + gear.hp) * (1 + gear.hpPct) * (stone(0) ? 1.05 : 1));
  const def = Math.round(((baseDEF(lv) + Math.floor(a.vit * 3 * ls)) * mult + gear.def) * (1 + gear.defPct));
  // MP: dasar per level + Intelligence (ikut levelScale) + gear.
  const mp = baseMP(lv) + Math.floor(a.int * 2 * ls) + gear.mp;
  const critRate = round1(Math.min(0.75, 0.12 + a.agi * 0.002 + gear.critRate) + (stone(2) ? 0.05 : 0));
  const critDmg = round1(0.5 + a.agi * 0.005 + gear.critDmg);
  const critMul = round1((1 + critDmg) * (1 + title.critDmg));
  const cdr = round1(Math.min(0.4, a.int * 0.0015 + gear.cdr) + (stone(3) ? 0.08 : 0));
  const precision = round1(Math.min(0.95, 0.7 + a.per * 0.005 + gear.precision));
  const base = statsOf(config);
  const spd = Math.round((base.spd + Math.floor((lv - 1) / 5)) * (1 + title.spd));
  const atk = ROLE_NAMES[config.role].attack === "phys" ? physAtk : ROLE_NAMES[config.role].attack === "ranged" ? rangedAtk : magicAtk;
  const skillDmg = round1(gear.skillDmg);
  const lifesteal = round1(gear.lifesteal);
  const power = Math.round(hp * 0.25 + atk * 2 + def * 2 + mp * 3 + critRate * 2000 + critDmg * 800 + cdr * 2500 + precision * 600 + skillDmg * 3000 + lifesteal * 4000);
  return { level: lv, attrs: a, hp, def, physAtk, rangedAtk, magicAtk, atk, mp, critRate, critDmg, critMul, cdr, precision, spd, skillDmg, lifesteal, power };
}

/** Teks sub-stat tiap atribut (untuk menu profil & modal alokasi). */
export function attrDetails(id: AttrId, p: CombatProfile): { label: string; value: string }[] {
  const pct = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, "")}%`;
  switch (id) {
    case "str":
      return [{ label: "Physical Attack", value: fmt(p.physAtk) }];
    case "vit":
      return [
        { label: "Max HP", value: fmt(p.hp) },
        { label: "Defense", value: fmt(p.def) },
      ];
    case "agi":
      return [
        { label: "Ranged Attack", value: fmt(p.rangedAtk) },
        { label: "Crit Rate", value: pct(p.critRate) },
        { label: "Crit Damage", value: pct(1 + p.critDmg) },
      ];
    case "int":
      return [
        { label: "Magic Attack", value: fmt(p.magicAtk) },
        { label: "MP", value: fmt(p.mp) },
        { label: "CDR", value: pct(p.cdr) },
      ];
    case "per":
      return [{ label: "Precision", value: pct(p.precision) }];
  }
}
