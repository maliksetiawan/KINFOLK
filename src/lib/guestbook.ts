import { cacheLife, cacheTag } from "next/cache";

export interface GuestbookEntry {
  id: number;
  name: string;
  message: string;
  created_at: string;
}

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
/** Publishable key (sb_publishable_…) — atau anon key lama (JWT) untuk proyek lama. */
const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;

/** true bila kunci Supabase sudah diisi (lihat .env.example). */
export const guestbookEnabled = Boolean(url && apiKey);

function headers(): Record<string, string> {
  const result: Record<string, string> = { apikey: apiKey ?? "", "Content-Type": "application/json" };
  // Anon key lama berupa JWT dan perlu header Authorization; publishable key baru tidak.
  if (apiKey && !apiKey.startsWith("sb_")) result.Authorization = `Bearer ${apiKey}`;
  return result;
}

/** Pesan yang sudah disetujui Ministers (di-cache beberapa menit). */
export async function getApprovedMessages(): Promise<GuestbookEntry[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("guestbook");
  if (!guestbookEnabled) return [];
  try {
    const response = await fetch(
      `${url}/rest/v1/guestbook?select=id,name,message,created_at&approved=eq.true&order=created_at.desc&limit=60`,
      { headers: headers() },
    );
    if (!response.ok) return [];
    return (await response.json()) as GuestbookEntry[];
  } catch {
    return [];
  }
}

/** Simpan pesan baru (status menunggu moderasi). */
export async function insertMessage(name: string, message: string): Promise<boolean> {
  if (!guestbookEnabled) return false;
  try {
    const response = await fetch(`${url}/rest/v1/guestbook`, {
      method: "POST",
      headers: { ...headers(), Prefer: "return=minimal" },
      body: JSON.stringify({ name, message }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
