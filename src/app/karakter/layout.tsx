import type { ReactNode } from "react";
import { GauntletCursor } from "@/components/character/rpg/GauntletCursor";

export default function KarakterLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <GauntletCursor />
      {children}
    </>
  );
}
