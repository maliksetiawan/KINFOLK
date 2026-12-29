/**
 * Saklar konten per branch.
 *
 * - Branch `main`        → semua `true`  (versi lengkap, termasuk data dummy).
 * - Branch `production`  → fitur yang belum siap di-set `false`,
 *                          sehingga disembunyikan dari menu & halamannya 404.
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
  /** Halaman Anggota (+ profil) & section anggota/ulang tahun/Kin of the Day di Beranda. `false` = disembunyikan & 404. */
  members: boolean;
  /** Halaman "Cara Bergabung" (/gabung) + tombolnya. `false` = disembunyikan & 404. */
  join: boolean;
  /** Pemutar musik melayang & section Soundtrack di Beranda. */
  music: boolean;
  /** Tab/tautan "Game Gathering Memories" (situs luar). */
  gathering: boolean;
  /** Beranda (/). `false` = Beranda juga 404 → seluruh situs tertutup. */
  home: boolean;
  /** Menu "Liga KINFOLK" (/liga): klasemen, jadwal, playoff & pendaftaran turnamen 2vs2. */
  league: boolean;
}

export const features: FeatureFlags = {
  history: true,
  activities: true,
  communityFacts: true,
  gallery: false,
  characters: false,
  guestbook: false,
  members: true,
  join: true,
  music: true,
  gathering: false,
  home: true,
  league: false,
};
