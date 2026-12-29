import Image from "next/image";
import { cn } from "@/lib/format";
import type { TeamLite } from "./types";

/**
 * Foto 2 anggota tim dijejer ala banner siaran esports: versi besar pakai foto potongan tanpa background
 * (badan atas, sedikit bertumpuk); versi kecil pakai potongan yang sama, di-zoom ke wajah di atas warna tim.
 */
export default function TeamPhotos({ team, size = "lg", className }: { team: TeamLite; size?: "sm" | "lg"; className?: string }) {
  const lg = size === "lg";
  return (
    <div className={cn("relative flex items-end", lg ? "h-32 sm:h-40" : "h-9", className)} aria-hidden>
      {team.players.map((p, i) =>
        lg ? (
          <div
            key={p.avatar + i}
            className={cn("relative h-full w-28 sm:w-36", i > 0 && "-ml-6 sm:-ml-9")}
            style={{ maskImage: "linear-gradient(to bottom, #000 78%, transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom, #000 78%, transparent 100%)" }}
          >
            <Image
              src={p.cutout}
              alt=""
              fill
              sizes="(min-width: 640px) 288px, 224px"
              className="object-cover object-top drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
            />
          </div>
        ) : (
          <div
            key={p.avatar + i}
            className={cn("relative size-9 overflow-hidden rounded-full ring-2 ring-[#120a0d]", i > 0 && "-ml-3")}
            style={{ background: `radial-gradient(circle at 50% 30%, ${team.color}, #1a0f14 85%)` }}
          >
            {/* Wajah ditaruh di tengah lingkaran: lebar foto diatur supaya wajah ±45% diameter, lalu digeser ke titik wajahnya. */}
            <Image
              src={p.cutout}
              alt=""
              width={160}
              height={320}
              sizes="96px"
              className="absolute top-[56%] left-1/2 h-auto max-w-none"
              style={{
                width: `${(45 / (p.face?.w ?? 25)) * 100}%`,
                transform: `translate(-${p.face?.x ?? 50}%, -${p.face?.y ?? 15}%)`,
              }}
            />
          </div>
        ),
      )}
    </div>
  );
}
