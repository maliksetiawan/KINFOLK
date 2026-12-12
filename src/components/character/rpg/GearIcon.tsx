// Ikon gear dari dua sprite sheet:
// - public/items/weapons-sheet.jpg (grid 8×8): baris 0–3 kolom 0–3 Vanguard, kolom 4–7 Arcanist; baris 4–7 kolom 0–3 Ranger, kolom 4–7 Armor & Artifacts.
// - public/items/gear-sheet.jpg (grid 4×4): baris = Helmet/Armor/Gloves/Aksesori, kolom = Common/R/SR/SSR.

import type { GearDef } from "@/lib/character/gear";
import { cn } from "@/lib/format";

const SHEETS = {
  weapons: { url: "/items/weapons-sheet.jpg", grid: 8 },
  gear: { url: "/items/gear-sheet.jpg", grid: 4 },
  dagger: { url: "/images/dagger.jpeg", grid: 1 },
} as const;

export function GearIcon({ sprite, className, title }: { sprite: GearDef["sprite"]; className?: string; title?: string }) {
  const { url, grid } = SHEETS[sprite.sheet];
  return (
    <span
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("block shrink-0 rounded-[3px] bg-no-repeat", className)}
      style={{
        backgroundImage: `url('${url}')`,
        // Gambar tunggal (MYTHIC): dipotong rapat ke tengah (sepasang belati).
        backgroundSize: grid === 1 ? "auto 175%" : `${grid * 100}% ${grid * 100}%`,
        backgroundPosition: grid === 1 ? "52% 42%" : `${(sprite.col / (grid - 1)) * 100}% ${(sprite.row / (grid - 1)) * 100}%`,
      }}
    />
  );
}
