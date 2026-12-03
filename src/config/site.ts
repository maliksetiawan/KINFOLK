/**
 * Konfigurasi publik situs. Semua nilai di sini AMAN untuk publik, dan bisa
 * ditimpa lewat Environment Variables di Vercel bila perlu.
 */

const PRODUCTION_URL = "https://www.kinfolk.my.id";

/**
 * Alamat situs untuk metadata & gambar preview link. Urutan:
 * NEXT_PUBLIC_SITE_URL → domain production Vercel (otomatis) → domain KINFOLK
 * saat build di Vercel → localhost saat pengembangan.
 */
export function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  if (process.env.VERCEL_ENV === "production") return PRODUCTION_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

/**
 * Supabase untuk Buku Tamu — diisi lewat Environment Variables (lihat .env.example):
 * SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY. JANGAN pernah memakai secret key (sb_secret_…).
 */
export const supabaseConfig = {
  url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
  publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
};
