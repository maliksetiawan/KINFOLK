export interface NavItem {
  href: "/" | "/sejarah" | "/anggota" | "/kegiatan";
  label: string;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Beranda" },
  { href: "/sejarah", label: "Sejarah" },
  { href: "/anggota", label: "Anggota" },
  { href: "/kegiatan", label: "Kegiatan" },
];

/** Tautan ke situs luar — dibuka di tab baru. */
export const gameLink = {
  href: "https://scarlettgathering.vercel.app/",
  label: "Game Gathering Memories",
} as const;
