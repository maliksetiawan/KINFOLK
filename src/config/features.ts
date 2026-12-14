/**
 * Saklar konten per branch.
 *
 * - Branch `main`        → semua `true`  (versi lengkap, termasuk data dummy).
 * - Branch `production`  → konten yang datanya masih dummy di-set `false`,
 *                          sehingga tampil sebagai "Coming Soon".
 *
 * Saat data asli sudah siap, ubah saklarnya menjadi `true` di branch production.
 */
export interface FeatureFlags {
  /** Halaman Sejarah + section "Jejak Perjalanan" di Beranda. */
  history: boolean;
  /** Halaman Kegiatan + section "Momen yang Kami Rayakan" di Beranda. */
  activities: boolean;
  /** Statistik komunitas & cerita asal-usul di section "Tentang Kami". */
  communityFacts: boolean;
  /** Halaman Galeri (papan polaroid). `false` = disembunyikan dari menu & /galeri jadi 404. */
  gallery: boolean;
  /** Menu "Create Your Character" (studio karakter 3D). `false` = disembunyikan & /karakter jadi 404. */
  characters: boolean;
  /** Halaman Buku Tamu. `false` = disembunyikan dari menu & /buku-tamu jadi 404. */
  guestbook: boolean;
}

export const features: FeatureFlags = {
  history: false,
  activities: false,
  communityFacts: false,
  gallery: false,
  characters: false,
  guestbook: false,
};
