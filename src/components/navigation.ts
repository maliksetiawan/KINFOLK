import { features } from "@/config/features";

export interface NavItem {
  href: "/" | "/sejarah" | "/anggota" | "/kegiatan" | "/galeri" | "/buku-tamu";
  label: string;
  /** true = halaman masih "Coming Soon" (lihat src/config/features.ts). */
  soon?: boolean;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Beranda" },
  { href: "/sejarah", label: "Sejarah", soon: !features.history },
  { href: "/anggota", label: "Anggota" },
  { href: "/kegiatan", label: "Kegiatan", soon: !features.activities },
  { href: "/galeri", label: "Galeri" },
  { href: "/buku-tamu", label: "Buku Tamu" },
];

/** Tautan ke situs luar — dibuka di tab baru. */
export const gameLink = {
  href: "https://scarlettgathering.vercel.app/",
  label: "Game Gathering Memories",
} as const;
