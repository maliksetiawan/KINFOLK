/**
 * Skill Tree bercabang per kelas + Skill Points (SP) + loadout bebas (mix & match) [E] [R] [Q] & Pasif.
 *
 * - SP: +1 tiap kelipatan 5 level (Lv 5, 10, …, 60) → 12 SP di Lv 60.
 * - Biaya buka: Active 1 SP, Passive 2 SP, Ultimate 3 SP (satu cabang penuh = 6 SP, dua cabang = 12 SP).
 * - Tiap cabang berurutan: Active (Lv 10) → Passive (Lv 25) → Ultimate (Lv 45).
 * - SP dihitung per kelas: ganti kelas = pohon kelas itu sendiri.
 *
 * Aturan yang sama divalidasi server di game_set_skills() (supabase/rpg-dunia.sql) — jaga tetap sinkron.
 */
import { clampLevel, type RoleId } from "./config";

export type SkillKind = "basic" | "active" | "passive" | "ult";
export type Branch = "root" | "A" | "B";
export type LoadoutSlot = "E" | "R" | "Q" | "P";

export interface SkillNode {
  id: string;
  role: RoleId;
  branch: Branch;
  kind: SkillKind;
  name: string;
  desc: string;
  /** Level minimal untuk membuka. */
  req: number;
  /** Biaya SP (0 untuk root). */
  cost: number;
  /** Node yang harus terbuka dulu (null = root / langsung dari root). */
  parent: string | null;
  /** Cooldown dasar (detik) & biaya mana — hanya active/ult. */
  cd: number;
  mana: number;
  color: string;
}

export const SKILL_COST: Record<SkillKind, number> = { basic: 0, active: 1, passive: 2, ult: 3 };
const MANA: Record<SkillKind, number> = { basic: 0, active: 25, passive: 0, ult: 60 };

const node = (role: RoleId, branch: Branch, kind: SkillKind, key: string, name: string, desc: string, parent: string | null, cd: number, color: string): SkillNode => ({
  id: `${role}.${key}`,
  role,
  branch,
  kind,
  name,
  desc,
  req: kind === "basic" ? 1 : kind === "active" ? 10 : kind === "passive" ? 25 : 45,
  cost: SKILL_COST[kind],
  parent: parent ? `${role}.${parent}` : null,
  cd,
  mana: MANA[kind],
  color,
});

export const BRANCHES: Record<RoleId, Record<"A" | "B", { name: string; desc: string; color: string }>> = {
  melee: {
    A: { name: "Berserker", desc: "Damage & lifesteal", color: "#ef4444" },
    B: { name: "Guardian", desc: "Tank & crowd control", color: "#60a5fa" },
  },
  ranged: {
    A: { name: "Sniper", desc: "Single-target & crit", color: "#38bdf8" },
    B: { name: "Acrobat", desc: "Mobilitas & area", color: "#fb923c" },
  },
  mage: {
    A: { name: "Void Calamity", desc: "Ledakan area & burst", color: "#a855f7" },
    B: { name: "Hex Enchanter", desc: "Kontrol & DoT", color: "#c084fc" },
  },
};

export const SKILL_TREES: Record<RoleId, readonly SkillNode[]> = {
  melee: [
    node("melee", "root", "basic", "iron_slash", "Iron Slash", "Serangan dasar: 3 tebasan pedang beruntun dengan lengkungan cahaya putih-emas.", null, 0, "#fde68a"),
    node("melee", "A", "active", "crimson_dash", "Crimson Dash", "Melesat menembus musuh sambil menebas (2× ATK), meninggalkan bleed 0,35× ATK tiap 0,5 detik selama 3 detik.", null, 6, "#ef4444"),
    node("melee", "A", "passive", "bloodlust", "Bloodlust", "Setiap serangan yang mengenai musuh memulihkan 3% Max HP.", "crimson_dash", 0, "#f87171"),
    node("melee", "A", "ult", "ragnarok", "Ragnarok Cleave", "Gelombang sabit energi merah raksasa meluncur 14 m ke depan, 5× ATK ke semua musuh yang dilewati.", "bloodlust", 18, "#dc2626"),
    node("melee", "B", "active", "aegis_bash", "Aegis Bash", "Hantaman perisai ke depan (1,6× ATK) yang membuat musuh pingsan 1,5 detik.", null, 7, "#60a5fa"),
    node("melee", "B", "passive", "stone_skin", "Stone Skin", "Mengurangi semua damage yang diterima sebesar 20%.", "aegis_bash", 0, "#94a3b8"),
    node("melee", "B", "ult", "earthshatter", "Earthshatter", "Lompat tinggi lalu menghantam tanah: gelombang kejut 6 m (4,2× ATK) yang mendorong & melumpuhkan musuh.", "stone_skin", 16, "#f59e0b"),
  ],
  ranged: [
    node("ranged", "root", "basic", "rapid_shot", "Rapid Shot", "Serangan dasar: panah cahaya cyan-hijau cepat. Tahan klik kiri untuk ngeker (panah lebih kuat).", null, 0, "#5eead4"),
    node("ranged", "A", "active", "piercing_rail", "Piercing Rail", "Sinar laser lurus 30 m yang menembus semua musuh (2,4× ATK). Selalu kritikal pada jarak > 10 m.", null, 6, "#38bdf8"),
    node("ranged", "A", "passive", "eagle_eye", "Eagle Eye", "Damage naik hingga +25% makin jauh jarakmu dari musuh (penuh di 15 m).", "piercing_rail", 0, "#7dd3fc"),
    node("ranged", "A", "ult", "orbital_snipe", "Orbital Snipe", "Lingkaran rune muncul di titik bidikan, lalu pilar cahaya jatuh dari langit (6× ATK).", "eagle_eye", 16, "#0ea5e9"),
    node("ranged", "B", "active", "backflip_trap", "Backflip Trap", "Salto ke belakang sambil menjatuhkan ranjau kristal yang meledak saat musuh mendekat (2,6× ATK).", null, 6, "#fb923c"),
    node("ranged", "B", "passive", "quickstep", "Quickstep", "Setelah dodge, kecepatan serangan naik 30% selama 3 detik.", "backflip_trap", 0, "#fdba74"),
    node("ranged", "B", "ult", "starfall", "Starfall Barrage", "Hujan panah cahaya di area radius 5 m selama 3 detik (0,55× ATK tiap 0,25 detik).", "quickstep", 18, "#fde68a"),
  ],
  mage: [
    node("mage", "root", "basic", "arcane_bolt", "Arcane Bolt", "Serangan dasar: bola energi ungu yang mengejar musuh.", null, 0, "#c084fc"),
    node("mage", "A", "active", "void_nova", "Void Nova", "Ledakan energi ungu-biru gelap di sekitar diri (1,8× ATK) yang mendorong musuh.", null, 7, "#818cf8"),
    node("mage", "A", "passive", "arcane_overload", "Arcane Overload", "Tiap 3 serangan dasar, skill berikutnya memicu ledakan kedua (+40% Magic Damage).", "void_nova", 0, "#a78bfa"),
    node("mage", "A", "ult", "eclipse", "Eclipse Cataclysm", "Pusaran energi gelap menyedot musuh lalu meledak besar (6× ATK).", "arcane_overload", 18, "#7c3aed"),
    node("mage", "B", "active", "shadow_chains", "Shadow Chains", "Rantai bayangan mengikat hingga 4 musuh di titik bidikan selama 2 detik sambil menguras HP.", null, 8, "#9333ea"),
    node("mage", "B", "passive", "soul_siphon", "Soul Siphon", "Setiap skill yang mengenai musuh mengurangi cooldown semua skill 1 detik.", "shadow_chains", 0, "#e879f9"),
    node("mage", "B", "ult", "astral_meteor", "Astral Meteor", "Meteor kristal ungu jatuh di titik bidikan (3,5× ATK) dan meninggalkan api rune selama 5 detik.", "soul_siphon", 18, "#d946ef"),
  ],
};

const ALL_NODES = new Map<string, SkillNode>(Object.values(SKILL_TREES).flatMap((list) => list.map((n) => [n.id, n] as const)));
export const skillById = (id: string | null | undefined): SkillNode | null => (id ? ALL_NODES.get(id) ?? null : null);

// ------------------------------------------------------------------ SP
/** SP sampai level ini: 1 tiap kelipatan 5 (12 di Lv 60). HARUS sama dengan server. */
export const totalSP = (level: number) => Math.floor(clampLevel(level) / 5);

// ------------------------------------------------------------------ Build (pohon + loadout)
export type Loadout = Record<LoadoutSlot, string | null>;
export interface SkillBuild {
  unlocked: string[];
  equip: Loadout;
}
export const LOADOUT_SLOTS: readonly LoadoutSlot[] = ["E", "R", "Q", "P"];
export const SLOT_LABEL: Record<LoadoutSlot, string> = { E: "Skill [E]", R: "Skill [R]", Q: "Ultimate [Q]", P: "Pasif" };
/** Jenis skill yang boleh di tiap slot. */
export const SLOT_KIND: Record<LoadoutSlot, SkillKind> = { E: "active", R: "active", Q: "ult", P: "passive" };

export const emptyBuild = (): SkillBuild => ({ unlocked: [], equip: { E: null, R: null, Q: null, P: null } });

/** Build dari database / JSON; id tak dikenal dibuang. */
export function parseBuild(value: unknown): SkillBuild {
  const out = emptyBuild();
  if (!value || typeof value !== "object") return out;
  const v = value as { unlocked?: unknown; equip?: unknown };
  if (Array.isArray(v.unlocked)) out.unlocked = [...new Set(v.unlocked.filter((x): x is string => typeof x === "string" && ALL_NODES.has(x) && ALL_NODES.get(x)!.kind !== "basic"))];
  if (v.equip && typeof v.equip === "object") {
    const e = v.equip as Record<string, unknown>;
    for (const slot of LOADOUT_SLOTS) {
      const id = e[slot];
      if (typeof id === "string" && out.unlocked.includes(id) && skillById(id)?.kind === SLOT_KIND[slot]) out.equip[slot] = id;
    }
  }
  return out;
}

export const spentSP = (build: SkillBuild, role: RoleId) => build.unlocked.reduce((sum, id) => sum + (id.startsWith(`${role}.`) ? skillById(id)?.cost ?? 0 : 0), 0);
export const freeSP = (build: SkillBuild, role: RoleId, level: number) => Math.max(0, totalSP(level) - spentSP(build, role));

export type NodeState = "unlocked" | "ready" | "locked";
/** Status node: terbuka / siap dibuka (level, induk & SP cukup) / terkunci + alasannya. */
export function nodeState(build: SkillBuild, n: SkillNode, level: number): { state: NodeState; reason: string } {
  if (n.kind === "basic" || build.unlocked.includes(n.id)) return { state: "unlocked", reason: "" };
  if (clampLevel(level) < n.req) return { state: "locked", reason: `Butuh Lv. ${n.req}` };
  if (n.parent && !build.unlocked.includes(n.parent)) return { state: "locked", reason: `Buka ${skillById(n.parent)?.name ?? "skill sebelumnya"} dulu` };
  if (freeSP(build, n.role, level) < n.cost) return { state: "locked", reason: `Butuh ${n.cost} SP` };
  return { state: "ready", reason: "" };
}

/** Buka node (dan langsung pasang ke slot kosong yang cocok). */
export function unlockSkill(build: SkillBuild, id: string, level: number): SkillBuild {
  const n = skillById(id);
  if (!n || nodeState(build, n, level).state !== "ready") return build;
  const next: SkillBuild = { unlocked: [...build.unlocked, id], equip: { ...build.equip } };
  const role = n.role;
  const slots = LOADOUT_SLOTS.filter((s) => SLOT_KIND[s] === n.kind);
  const empty = slots.find((s) => !skillById(next.equip[s]) || !next.equip[s]!.startsWith(`${role}.`));
  if (empty) next.equip[empty] = id;
  return next;
}

/** Pasang skill ke slot; bila sudah di slot lain, keduanya ditukar. */
export function equipSkill(build: SkillBuild, slot: LoadoutSlot, id: string): SkillBuild {
  const n = skillById(id);
  if (!n || n.kind !== SLOT_KIND[slot] || !build.unlocked.includes(id)) return build;
  const equip = { ...build.equip };
  const other = LOADOUT_SLOTS.find((s) => s !== slot && equip[s] === id);
  if (other) equip[other] = equip[slot] && SLOT_KIND[other] === skillById(equip[slot])?.kind ? equip[slot] : null;
  equip[slot] = id;
  return { ...build, equip };
}

export function unequipSlot(build: SkillBuild, slot: LoadoutSlot): SkillBuild {
  return { ...build, equip: { ...build.equip, [slot]: null } };
}

/** Kembalikan semua SP kelas ini (pohon kelas lain tidak tersentuh). */
export function resetTree(build: SkillBuild, role: RoleId): SkillBuild {
  const keep = build.unlocked.filter((id) => !id.startsWith(`${role}.`));
  const equip = { ...build.equip };
  for (const s of LOADOUT_SLOTS) if (equip[s]?.startsWith(`${role}.`)) equip[s] = null;
  return { unlocked: keep, equip };
}

/** Loadout yang berlaku untuk kelas ini (slot berisi skill kelas lain dianggap kosong). */
export function loadoutFor(build: SkillBuild, role: RoleId): Loadout {
  const out: Loadout = { E: null, R: null, Q: null, P: null };
  for (const s of LOADOUT_SLOTS) {
    const id = build.equip[s];
    if (id && id.startsWith(`${role}.`) && build.unlocked.includes(id)) out[s] = id;
  }
  return out;
}

export const rootSkill = (role: RoleId) => SKILL_TREES[role][0];
