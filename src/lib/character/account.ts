/**
 * Akun game KINFOLK (khusus menu Karakter) — Supabase Auth + tabel profiles & game_characters
 * (lihat supabase/karakter-akun.sql & supabase/rpg-karakter.sql). Hanya dimuat di halaman /karakter.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CostumeState } from "./costumes";

export interface AccountConfig {
  url: string;
  key: string;
}

/** Karakter RPG di salah satu dari 3 slot akun. */
export interface GameCharacter {
  id: number;
  slot: number;
  name: string;
  code: string;
  updated_at: string;
  /** Ada setelah SQL rpg-dunia dijalankan. */
  level?: number;
  exp?: number;
  /** Alokasi Attribute Points (ada setelah SQL rpg-dunia terbaru dijalankan). */
  stat_alloc?: Record<string, number> | null;
  /** Skill tree & loadout (ada setelah SQL rpg-dunia terbaru dijalankan). */
  skill_build?: unknown;
}

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const MAX_SLOTS = 3;

let client: SupabaseClient | null = null;

export function accountClient(cfg: AccountConfig): SupabaseClient {
  client ??= createClient(cfg.url, cfg.key, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      // Link aktivasi kembali ke /karakter?code=… — tidak dipakai untuk login otomatis:
      // sesuai alur, pemain login sendiri setelah akun aktif.
      detectSessionInUrl: false,
      storageKey: "kinfolk-karakter-auth",
    },
  });
  return client;
}

/** Pesan error Supabase → bahasa Indonesia yang ramah. */
export function friendlyError(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("email not confirmed")) return "Akun belum diaktifkan. Cek email kamu dan klik link aktivasi dulu.";
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "ID/email atau password salah.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Email ini sudah terdaftar. Silakan login.";
  if (m.includes("password should be") || m.includes("weak password")) return "Password terlalu lemah — minimal 8 karakter.";
  if (m.includes("rate limit") || m.includes("too many")) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (m.includes("database error saving new user")) return "ID sudah dipakai orang lain. Coba ID lain.";
  if (m.includes("unable to validate email") || m.includes("invalid email")) return "Format email tidak valid.";
  if (m.includes("sudah dipakai pemain lain")) return "Nama karakter sudah dipakai pemain lain. Coba nama lain.";
  if (m.includes("tidak boleh mengandung angka")) return "Nama karakter tidak boleh mengandung angka.";
  if (m.includes("game_characters_name_unique") || (m.includes("duplicate key") && m.includes("name"))) return "Nama karakter sudah dipakai pemain lain. Coba nama lain.";
  if (m.includes("game_characters_user_id_slot_key")) return "Slot ini sudah terisi. Muat ulang halaman.";
  if (m.includes("game_characters_name_check") || (m.includes("violates check constraint") && m.includes("name"))) return "Nama karakter 2–24 huruf, tanpa angka.";
  if (m.includes("sending confirmation") || m.includes("sending email") || m.includes("smtp")) return "Email aktivasi gagal dikirim. Coba lagi beberapa saat lagi atau hubungi admin KINFOLK.";
  // Update ditolak RLS (0 baris) atau izin kolom belum diberikan → SQL terbaru belum dijalankan.
  if (m.includes("coerce the result") || m.includes("0 rows") || (m.includes("permission denied") && m.includes("game_characters")))
    return "Server belum mengizinkan edit karakter. Admin: jalankan ulang supabase/rpg-karakter.sql lalu rpg-dunia.sql di Supabase.";
  if (m.includes("game_characters") && (m.includes("schema cache") || m.includes("does not exist"))) return "Server game belum disiapkan (SQL rpg-karakter belum dijalankan di Supabase).";
  if (m.includes("game_") && m.includes("function") && (m.includes("schema cache") || m.includes("does not exist") || m.includes("could not find"))) return "Fitur ini belum disiapkan di server (SQL rpg-dunia belum dijalankan di Supabase).";
  if (m.includes("schema cache") || m.includes("does not exist")) return "Server akun belum disiapkan (SQL karakter-akun belum dijalankan di Supabase).";
  if (m.includes("fetch")) return "Tidak bisa terhubung ke server. Cek koneksi internet.";
  return message || "Terjadi kesalahan. Coba lagi.";
}

/** Login ditolak karena akun belum diaktifkan — bawa email-nya supaya bisa kirim ulang. */
export class NotConfirmedError extends Error {
  constructor(public email: string) {
    super("Akun belum diaktifkan. Cek email kamu dan klik link aktivasi dulu.");
  }
}

const activationRedirect = () => `${window.location.origin}/karakter?aktif=1`;

/** Kirim ulang email aktivasi (Supabase membatasi ±1x per 60 detik per email). */
export async function resendActivation(cfg: AccountConfig, email: string) {
  const { error } = await accountClient(cfg).auth.resend({
    type: "signup",
    email: email.trim(),
    options: { emailRedirectTo: activationRedirect() },
  });
  if (error) {
    const m = error.message.toLowerCase();
    if (m.includes("seconds") || m.includes("security purposes")) throw new Error("Tunggu sebentar sebelum kirim ulang (maks. 1x per menit).");
    throw new Error(friendlyError(error.message));
  }
}

export async function signUp(cfg: AccountConfig, input: { username: string; email: string; password: string }) {
  const sb = accountClient(cfg);
  const username = input.username.trim().toLowerCase();
  const { data: available, error: checkError } = await sb.rpc("username_available", { p_username: username });
  if (checkError) throw new Error(friendlyError(checkError.message));
  if (!available) throw new Error("ID sudah dipakai orang lain. Coba ID lain.");
  const { data, error } = await sb.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: { username }, emailRedirectTo: activationRedirect() },
  });
  if (error) throw new Error(friendlyError(error.message));
  // Supabase menyamarkan email yang sudah terdaftar (identities kosong) — beri tahu dengan jujur.
  if (data.user && data.user.identities?.length === 0) throw new Error("Email ini sudah terdaftar. Silakan login.");
}

/** Login pakai ID atau email. */
export async function signIn(cfg: AccountConfig, idOrEmail: string, password: string) {
  const sb = accountClient(cfg);
  let email = idOrEmail.trim();
  if (!email.includes("@")) {
    const { data, error } = await sb.rpc("email_for_login", { p_username: email.toLowerCase(), p_password: password });
    if (error) throw new Error(friendlyError(error.message));
    if (!data) throw new Error("ID/email atau password salah.");
    email = data as string;
  }
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message.toLowerCase().includes("email not confirmed")) throw new NotConfirmedError(email);
    throw new Error(friendlyError(error.message));
  }
}

export async function signOut(cfg: AccountConfig) {
  await accountClient(cfg).auth.signOut();
}

export async function getUsername(cfg: AccountConfig, userId: string): Promise<string | null> {
  const { data } = await accountClient(cfg).from("profiles").select("username").eq("id", userId).maybeSingle();
  return (data?.username as string | undefined) ?? null;
}

// ------------------------------------------------------------------ RPG: 3 slot karakter
export async function listSlots(cfg: AccountConfig): Promise<GameCharacter[]> {
  const { data, error } = await accountClient(cfg).from("game_characters").select("*").order("slot");
  if (error) throw new Error(friendlyError(error.message));
  return (data ?? []) as GameCharacter[];
}

/** Simpan karakter ke slot: buat baru (tanpa id) atau timpa (dengan id). */
export async function saveSlot(cfg: AccountConfig, input: { slot: number; code: string; name: string; id?: number }): Promise<GameCharacter> {
  const table = accountClient(cfg).from("game_characters");
  const row = { slot: input.slot, code: input.code, name: input.name.trim() };
  const { data, error } = await (input.id ? table.update(row).eq("id", input.id) : table.insert(row)).select("*").single();
  if (error) throw new Error(friendlyError(error.message));
  return data as GameCharacter;
}

export async function deleteSlot(cfg: AccountConfig, id: number) {
  const { error } = await accountClient(cfg).from("game_characters").delete().eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

/** Nama karakter RPG belum dipakai siapa pun? `except` = id karakter sendiri yang sedang diedit. */
export async function gameNameAvailable(cfg: AccountConfig, name: string, except?: number): Promise<boolean> {
  if (!name.trim()) return true;
  const { data, error } = await accountClient(cfg).rpc("game_name_available", { p_name: name.trim(), p_except: except ?? null });
  if (error) return true; // belum dipasang / jaringan → jangan menghalangi; server tetap menolak nama ganda
  return data !== false;
}

// ------------------------------------------------------------------ RPG: dunia (koin, quest, arena, toko)
export interface Quest {
  quest: "menang1" | "menang3" | "battle2";
  progress: number;
  target: number;
  reward: number;
  claimed: boolean;
}

export interface Potions {
  hp: number;
  mp: number;
}

export interface GameState {
  coins: number;
  /** Mata uang langka; undefined bila SQL terbaru belum dijalankan. */
  shards?: number;
  /** Alokasi Attribute Points karakter ini. */
  alloc?: Record<string, number> | null;
  /** Skill tree & loadout karakter ini. */
  build?: unknown;
  /** Enhancement Shards (bahan enhance gear). */
  enh?: number;
  /** Skill Scrolls (bahan upgrade level skill). */
  scrolls?: number;
  /** Abyssal Core (material enhance MYTHIC +20 → +30). */
  cores?: number;
  /** Stok potion HP/MP (undefined bila SQL terbaru belum dijalankan). */
  potions?: Potions;
  /** Kostum milik KARAKTER ini (id katalog). undefined = SQL kostum belum dijalankan. */
  costumes?: string[];
  /** Kostum yang dipakai karakter ini (lihat parseCostume di costumes.ts). */
  costume?: unknown;
  /** Inventory gear karakter ini (lihat parseGear di gear.ts). */
  gear?: unknown;
  /** Main Story (lihat parseStory di story.ts). */
  story?: unknown;
  items: string[];
  level: number;
  exp: number;
  quest: Quest | null;
}

export interface BattleResult {
  coins: number;
  exp: number;
  level: number;
  levelExp: number;
  leveledUp: boolean;
  wallet: number;
  shards?: number;
  walletShards?: number;
  /** Enhancement Shards didapat & saldo. */
  enh?: number;
  walletEnh?: number;
  scrolls?: number;
  walletScrolls?: number;
  /** Abyssal Core didapat & saldo. */
  cores?: number;
  walletCores?: number;
  /** Id katalog gear yang jatuh (peti drop). */
  drops?: string[];
  /** Jumlah anggota party yang ikut berbagi EXP & koin kill ini (1 = sendiri). */
  party?: number;
  /** Status Main Story terbaru (lihat parseStory). */
  story?: unknown;
}

// ---- Party & World Boss bersama
export interface PartyMember {
  id: number;
  name: string;
  level: number;
  map: string | null;
  alive: boolean;
  online: boolean;
}
export interface PartyView {
  party: { id: number; leader: number; members: PartyMember[] } | null;
  invites: { id: number; from: string; fromId: number; size: number }[];
}
export interface BossEvent {
  id: number;
  boss: string;
  map: string;
  hp: number;
  max: number;
  endsAt: string;
  startsAt: string;
  active: boolean;
  killed: boolean;
  mine: number;
  claimed: boolean;
  top: { name: string; damage: number }[];
}
export interface BossState {
  next: string | null;
  event: BossEvent | null;
}

async function rpc<T>(cfg: AccountConfig, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await accountClient(cfg).rpc(fn, args);
  if (error) throw new Error(friendlyError(error.message));
  return data as T;
}

export const gameState = (cfg: AccountConfig, characterId: number) => rpc<GameState>(cfg, "game_state", { p_character: characterId });
export const takeQuest = (cfg: AccountConfig) => rpc<Quest>(cfg, "game_take_quest");
/** Fog of War: progres eksplorasi peta (base64 per peta) + zona yang hadiahnya sudah diklaim. */
export const exploreGet = (cfg: AccountConfig, characterId: number) => rpc<{ maps: Record<string, string>; claimed: string[] }>(cfg, "game_explore_get", { p_character: characterId });
export const exploreSave = (cfg: AccountConfig, characterId: number, maps: Record<string, string>) => rpc<{ ok: boolean }>(cfg, "game_explore_save", { p_character: characterId, p_maps: maps });
export const exploreClaim = (cfg: AccountConfig, characterId: number, map: string, maps: Record<string, string>) =>
  rpc<{ coins: number; shards: number; wallet: number; walletShards: number }>(cfg, "game_explore_claim", { p_character: characterId, p_map: map, p_maps: maps });
export const claimQuest = (cfg: AccountConfig) => rpc<{ reward: number; wallet: number }>(cfg, "game_claim_quest");
export const buyItem = (cfg: AccountConfig, item: string) => rpc<{ wallet: number; item: string }>(cfg, "game_buy_item", { p_item: item });
export const finishBattle = (cfg: AccountConfig, characterId: number, enemy: string, won: boolean) =>
  rpc<BattleResult>(cfg, "game_finish_battle", { p_character: characterId, p_enemy: enemy, p_won: won });
/** Hadiah monster lapangan (kill dikumpulkan klien, dikirim per ±10 detik). */
export const fieldLoot = (cfg: AccountConfig, characterId: number, kills: Record<string, number>, role: string) =>
  rpc<BattleResult>(cfg, "game_field_loot", { p_character: characterId, p_kills: kills, p_role: role });

// ---- Main Story Campaign
export const storyGet = (cfg: AccountConfig, characterId: number) => rpc<unknown>(cfg, "game_story_get", { p_character: characterId });
export const storyTalk = (cfg: AccountConfig, characterId: number, npc: "guard" | "forge") => rpc<unknown>(cfg, "game_story_talk", { p_character: characterId, p_npc: npc });
export const storyClaim = (cfg: AccountConfig, characterId: number, role: string) =>
  rpc<BattleResult & { chapter: number; drop?: string | null }>(cfg, "game_story_claim", { p_character: characterId, p_role: role });

/** Detak party (peta, posisi, hidup) + status party & undangan masuk. */
export const partyBeat = (cfg: AccountConfig, characterId: number, map: string, x: number, z: number, alive: boolean) =>
  rpc<PartyView>(cfg, "game_party_beat", { p_character: characterId, p_map: map, p_x: x, p_z: z, p_alive: alive });
export const partyInvite = (cfg: AccountConfig, characterId: number, target: number) => rpc<PartyView>(cfg, "game_party_invite", { p_character: characterId, p_target: target });
export const partyRespond = (cfg: AccountConfig, characterId: number, invite: number, accept: boolean) =>
  rpc<PartyView>(cfg, "game_party_respond", { p_character: characterId, p_invite: invite, p_accept: accept });
/** Keluar party (target null) atau keluarkan anggota (ketua). */
export const partyLeave = (cfg: AccountConfig, characterId: number, target: number | null = null) => rpc<PartyView>(cfg, "game_party_leave", { p_character: characterId, p_target: target });
export const bossState = (cfg: AccountConfig, characterId: number) => rpc<BossState>(cfg, "game_boss_state", { p_character: characterId });
export const bossHit = (cfg: AccountConfig, characterId: number, event: number, damage: number) =>
  rpc<{ hp: number; max: number; killed: boolean }>(cfg, "game_boss_hit", { p_character: characterId, p_event: event, p_damage: Math.round(damage) });
export const bossClaim = (cfg: AccountConfig, characterId: number, event: number, role: string) =>
  rpc<BattleResult & { drop?: string | null }>(cfg, "game_boss_claim", { p_character: characterId, p_event: event, p_role: role });
export const bossSummon = (cfg: AccountConfig, characterId: number) => rpc<BossState>(cfg, "game_boss_summon", { p_character: characterId });

// ---- Gear / Equipment (server memvalidasi koin, shards, slot & kepemilikan)
export const buyGear = (cfg: AccountConfig, characterId: number, item: string) =>
  rpc<{ wallet: number; item: string; gear: unknown }>(cfg, "game_buy_gear", { p_character: characterId, p_item: item });
export const openChest = (cfg: AccountConfig, characterId: number, role: string) =>
  rpc<{ wallet: number; item: string; gear: unknown }>(cfg, "game_open_chest", { p_character: characterId, p_role: role });
/** Naikkan level skill (Lv 1 → 5) dengan koin + Skill Scroll. */
export const upgradeSkill = (cfg: AccountConfig, characterId: number, skill: string) =>
  rpc<{ build: unknown; wallet: number; scrolls: number }>(cfg, "game_upgrade_skill", { p_character: characterId, p_skill: skill });
/** Beli Skill Scroll di Merchant (maks 10 sekali beli). */
export const buyScrolls = (cfg: AccountConfig, qty: number) => rpc<{ wallet: number; scrolls: number }>(cfg, "game_buy_scrolls", { p_qty: qty });
export const buyPotions = (cfg: AccountConfig, kind: keyof Potions, qty: number) => rpc<{ wallet: number; potions: Potions }>(cfg, "game_buy_potions", { p_kind: kind, p_qty: qty });
export const drinkPotion = (cfg: AccountConfig, kind: keyof Potions) => rpc<Potions>(cfg, "game_use_potion", { p_kind: kind });
/** Kostum dimiliki per karakter. */
export const buyCostume = (cfg: AccountConfig, characterId: number, costume: string) =>
  rpc<{ wallet: number; costumes: string[] }>(cfg, "game_buy_costume", { p_character: characterId, p_costume: costume });
export const saveCostume = (cfg: AccountConfig, characterId: number, costume: CostumeState) =>
  rpc<unknown>(cfg, "game_set_costume", { p_character: characterId, p_costume: costume });
export const enhanceGear = (cfg: AccountConfig, gearId: number) => rpc<{ wallet: number; enh: number; cores?: number; gear: unknown }>(cfg, "game_enhance_gear", { p_gear: gearId });
/** Pasang gear ke slot; gearId null = kosongkan slot. */
export const equipGear = (cfg: AccountConfig, characterId: number, gearId: number | null, slot: string) =>
  rpc<{ gear: unknown }>(cfg, "game_equip_gear", { p_character: characterId, p_gear: gearId, p_slot: slot });

/** Simpan alokasi Attribute Points (lengkap, bukan selisih). Server memvalidasi total ≤ AP level. */
export const assignStats = (cfg: AccountConfig, characterId: number, alloc: Record<string, number>) =>
  rpc<{ alloc: Record<string, number>; unspent: number }>(cfg, "game_assign_stats", { p_character: characterId, p_alloc: alloc });

/** Simpan skill tree & loadout. Server memvalidasi level, urutan cabang, SP & jenis slot. */
export const setSkills = (cfg: AccountConfig, characterId: number, build: { unlocked: string[]; equip: Record<string, string | null> }) =>
  rpc<unknown>(cfg, "game_set_skills", { p_character: characterId, p_build: build });

/** Satu karakter milik akun ini (untuk masuk dunia lewat ?slot=id). */
export async function getCharacter(cfg: AccountConfig, id: number): Promise<GameCharacter | null> {
  const { data, error } = await accountClient(cfg).from("game_characters").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(friendlyError(error.message));
  return (data as GameCharacter | null) ?? null;
}

/** Simpan tampilan baru (dari lemari) ke karakter yang sedang dipakai. */
export async function updateLook(cfg: AccountConfig, id: number, code: string) {
  const { error } = await accountClient(cfg).from("game_characters").update({ code }).eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

export const QUEST_TEXT: Record<Quest["quest"], string> = {
  menang1: "Kalahkan 5 monster di luar Zona Aman",
  menang3: "Kalahkan 15 monster di luar Zona Aman",
  battle2: "Kalahkan 10 monster di luar Zona Aman",
};

/** Item toko yang sudah dimiliki akun ini (lemari bersama semua karakter). */
export async function listItems(cfg: AccountConfig): Promise<string[]> {
  const { data, error } = await accountClient(cfg).from("game_items").select("item");
  if (error) return []; // SQL rpg-dunia belum dijalankan → anggap belum punya apa-apa
  return (data ?? []).map((r) => (r as { item: string }).item);
}
