/**
 * Akun game KINFOLK (khusus menu Karakter) — Supabase Auth + tabel profiles & saved_characters
 * (lihat supabase/karakter-akun.sql). Hanya dimuat di halaman /karakter.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decodeConfig } from "@/lib/character/config";

export interface AccountConfig {
  url: string;
  key: string;
}

export interface SavedCharacter {
  id: number;
  code: string;
  label: string;
  updated_at: string;
}

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const MAX_SAVED = 12;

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
  if (m.includes("maksimal 12")) return `Maksimal ${MAX_SAVED} karakter per akun. Hapus salah satu dulu.`;
  if (m.includes("sending confirmation") || m.includes("sending email") || m.includes("smtp")) return "Email aktivasi gagal dikirim. Coba lagi beberapa saat lagi atau hubungi admin KINFOLK.";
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

export async function listSaved(cfg: AccountConfig): Promise<SavedCharacter[]> {
  const { data, error } = await accountClient(cfg)
    .from("saved_characters")
    .select("id,code,label,updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(friendlyError(error.message));
  return (data ?? []) as SavedCharacter[];
}

export async function saveCharacter(cfg: AccountConfig, code: string, label: string, id?: number) {
  const sb = accountClient(cfg).from("saved_characters");
  const name = decodeConfig(code)?.name.trim() ?? "";
  const write = (row: Record<string, string>) =>
    id ? sb.update({ ...row, updated_at: new Date().toISOString() }).eq("id", id) : sb.insert(row);
  let { error } = await write({ code, label, name });
  // Kolom "name" belum ada (SQL karakter-nama-unik belum dijalankan) → simpan tanpa cek nama.
  if (error && /column.*name|name.*column/i.test(error.message)) ({ error } = await write({ code, label }));
  if (error) throw new Error(friendlyError(error.message));
}

export async function deleteSaved(cfg: AccountConfig, id: number) {
  const { error } = await accountClient(cfg).from("saved_characters").delete().eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

/** Nama karakter belum dipakai pemain lain? (nama kosong selalu boleh) */
export async function characterNameAvailable(cfg: AccountConfig, name: string): Promise<boolean> {
  if (!name.trim()) return true;
  const { data, error } = await accountClient(cfg).rpc("character_name_available", { p_name: name.trim() });
  if (error) return true; // fitur cek belum dipasang / jaringan → jangan menghalangi pemain
  return data !== false;
}
