import type { ReactNode } from "react";
import { GauntletCursor } from "@/components/character/rpg/GauntletCursor";
import { LobbyMusic } from "@/components/character/rpg/LobbyMusic";

export default function KarakterLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <GauntletCursor />
      <LobbyMusic />
      {children}
    </>
  );
}
