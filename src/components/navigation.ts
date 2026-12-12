import { features } from "@/config/features";

export interface NavItem {
  href: "/" | "/sejarah" | "/anggota" | "/kegiatan" | "/galeri" | "/karakter" | "/buku-tamu";
  label: string;
  /** true = halaman masih "Coming Soon" (lihat src/config/features.ts). */
  soon?: boolean;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Beranda" },
  { href: "/sejarah", label: "Sejarah", soon: !features.history },
  { href: "/anggota", label: "Anggota" },
  { href: "/kegiatan", label: "Kegiatan", soon: !features.activities },
  // Galeri sedang diturunkan (features.gallery) — tidak tampil di menu.
  ...(features.gallery ? [{ href: "/galeri" as const, label: "Galeri" }] : []),
  // Buku Tamu sedang dimatikan (features.guestbook) — tidak tampil di menu.
  ...(features.guestbook ? [{ href: "/buku-tamu" as const, label: "Buku Tamu" }] : []),
];

/**
 * Tombol unggulan di navbar: game KINFOLK: Realms of the Abyss (studio & dunia karakter, /karakter).
 * Bila fitur karakter dimatikan (features.characters), tombol unggulan kembali ke Game Gathering Memories.
 */
export const realmsLink = features.characters ? ({ href: "/karakter", label: "Realms of the Abyss", short: "Abyss" } as const) : null;

/** Tautan ke situs luar — dibuka di tab baru. */
export const gameLink = {
  href: "https://scarlettgathering.vercel.app/",
  label: "Game Gathering Memories",
} as const;
