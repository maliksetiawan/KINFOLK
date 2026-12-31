import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { features } from "@/config/features";
import { GauntletCursor } from "@/components/character/rpg/GauntletCursor";
import { LobbyMusic } from "@/components/character/rpg/LobbyMusic";

export default function KarakterLayout({ children }: { children: ReactNode }) {
  // Dicek di layout (di atas loading.tsx) supaya status HTTP benar-benar 404, bukan 200 + halaman 404.
  if (!features.characters) notFound();
  // .theme-classic: game tetap memakai palet navy & font Cinzel aslinya (situs utama sudah pakai desain baru).
  return (
    <div className="theme-classic contents">
      <GauntletCursor />
      <LobbyMusic />
      {children}
    </div>
  );
}
