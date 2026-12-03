"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Hand, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/format";

export interface Polaroid {
  id: string;
  src: string;
  caption: string;
  href?: string;
  /** object-position untuk crop foto. */
  position?: string;
}

const DESKTOP_QUERY = "(min-width: 768px) and (pointer: fine)";
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};

const COLUMNS = 5;
const CELL_W = 20; // % lebar papan per kolom
const CELL_H = 270; // px tinggi per baris

function rnd(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Posisi berserakan tapi tetap rapi: grid + jitter + rotasi acak (deterministik per "seed").
 * Nilai dibulatkan agar hasil server & browser identik (mencegah hydration mismatch).
 */
function layout(count: number, seed: number) {
  return Array.from({ length: count }, (_, i) => {
    const col = i % COLUMNS;
    const row = Math.floor(i / COLUMNS);
    return {
      left: round2(col * CELL_W + 1.5 + rnd(i, seed) * 3),
      top: Math.round(row * CELL_H + 20 + rnd(i, seed + 1) * 50),
      rotate: round2((rnd(i, seed + 2) - 0.5) * 16),
    };
  });
}

function PolaroidCard({ item, rotate }: { item: Polaroid; rotate: number }) {
  return (
    <figure
      className="w-full rounded-[4px] bg-[#f3efe6] p-2.5 pb-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)]"
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <div className="relative aspect-square overflow-hidden bg-ink-800">
        <Image
          src={item.src}
          alt={item.caption}
          fill
          draggable={false}
          sizes="(min-width: 768px) 220px, 45vw"
          className="pointer-events-none select-none object-cover"
          style={{ objectPosition: item.position ?? "50% 30%" }}
        />
      </div>
      <figcaption className="mt-2.5 truncate text-center font-display text-sm font-semibold text-[#2a2f3d]">
        {item.caption}
      </figcaption>
    </figure>
  );
}

/** Papan kenangan: polaroid yang bisa digeser (desktop) atau grid (layar sentuh). */
export default function MemoryWall({ items }: { items: Polaroid[] }) {
  const boardRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP_QUERY).matches, () => false);
  const reduceMotion = useReducedMotion();
  const [seed, setSeed] = useState(7);
  const [order, setOrder] = useState<string[]>([]);
  const positions = layout(items.length, seed);
  const rows = Math.ceil(items.length / COLUMNS);

  const bringToFront = (id: string) => setOrder((current) => [...current.filter((x) => x !== id), id]);

  if (!desktop) {
    return (
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
        {items.map((item, i) => (
          <li key={item.id}>
            {item.href ? (
              <Link href={item.href} aria-label={item.caption}>
                <PolaroidCard item={item} rotate={positions[i]?.rotate ?? 0} />
              </Link>
            ) : (
              <PolaroidCard item={item} rotate={positions[i]?.rotate ?? 0} />
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="flex items-center gap-2 text-sm text-silver-400">
          <Hand className="size-4 text-azure-300" aria-hidden />
          Geser polaroid sesukamu — klik dua kali untuk membuka profil.
        </p>
        <button
          type="button"
          onClick={() => {
            setSeed((value) => value + 11);
            setOrder([]);
          }}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
        >
          <Shuffle className="size-4" aria-hidden />
          Acak ulang
        </button>
      </div>

      <div
        ref={boardRef}
        className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_30%_20%,rgba(74,108,247,0.12),transparent_60%)]"
        style={{ height: rows * CELL_H + 140 }}
      >
        {items.map((item, i) => {
          const pos = positions[i];
          if (!pos) return null;
          const z = order.indexOf(item.id) + 1;
          return (
            <motion.div
              key={`${item.id}-${seed}`}
              className={cn("absolute w-[15%] min-w-[170px] cursor-grab active:cursor-grabbing")}
              style={{ left: `${pos.left}%`, top: pos.top, zIndex: z }}
              drag
              dragConstraints={boardRef}
              dragElastic={0.15}
              dragMomentum
              onPointerDown={() => bringToFront(item.id)}
              onDoubleClick={() => {
                if (item.href) router.push(item.href);
              }}
              initial={reduceMotion ? false : { opacity: 0, y: 60, scale: 0.8, rotate: pos.rotate * 2 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              transition={{ duration: 0.7, delay: reduceMotion ? 0 : Math.min(i, 20) * 0.04, ease: [0.34, 1.56, 0.64, 1] }}
              whileHover={{ scale: 1.05, transition: { duration: 0.2 } }}
              whileDrag={{ scale: 1.1, rotate: 0 }}
            >
              <PolaroidCard item={item} rotate={pos.rotate} />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
