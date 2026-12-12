// Logo resmi game: "KINFOLK: REALMS OF THE ABYSS". PNG transparan (sudah di-crop dari public/images/logo.png).

import Image from "next/image";
import { cn } from "@/lib/format";

/** Judul resmi game. */
export const GAME_TITLE = "KINFOLK: REALMS OF THE ABYSS";

export function GameLogo({ className, priority = false, sizes = "320px" }: { className?: string; priority?: boolean; sizes?: string }) {
  return (
    <Image
      src="/images/realms-logo.png"
      alt={GAME_TITLE}
      width={1200}
      height={956}
      priority={priority}
      sizes={sizes}
      className={cn("h-auto select-none drop-shadow-[0_0_24px_rgba(168,85,247,0.35)]", className)}
      draggable={false}
    />
  );
}
