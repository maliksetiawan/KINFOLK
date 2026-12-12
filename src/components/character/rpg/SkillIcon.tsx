"use client";

// Ikon dari sprite sheet public/images/skills-sprite.jpeg (sheet 1) & skills-sprite-2.jpeg (sheet 2):
// masing-masing grid 4×4 di tengah gambar berlatar gelap. Posisi kotak dideteksi otomatis sekali per sheet
// (profil terang per kolom/baris di kanvas kecil) → potongan presisi di resolusi berapa pun.
// Selama gambar belum dimuat / tidak ada → `fallback`.

import { createElement, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { skillIcon } from "./skillIcons";
import { cn } from "@/lib/format";

export type SpriteSheet = 1 | 2;
export const SPRITE_URLS: Record<SpriteSheet, string> = {
  1: "/images/skills-sprite.jpeg",
  2: "/images/skills-sprite-2.jpeg",
};

/** Urutan kotak per sheet (baris demi baris, kiri → kanan). */
export const SPRITE_SHEETS = {
  1: [
    "hp_potion",
    "mp_potion",
    "elixir",
    "swift_boots",
    "crimson_blades",
    "shadow_dagger",
    "lion_aegis",
    "blade_wheel",
    "piercing_arrow",
    "drone",
    "orbital_beam",
    "rocket",
    "void_vortex",
    "time_dome",
    "supernova",
    "meteor",
  ],
  2: [
    "bloodlust",
    "ragnarok",
    "lethal_tempo",
    "stone_skin",
    "earthshatter",
    "eagle_eye",
    "overcharged_rounds",
    "backflip_trap",
    "quickstep",
    "arcane_overload",
    "shadow_chains",
    "soul_siphon",
    "temporal_echo",
    "eclipse",
    "starfall",
    "passive_emblem",
  ],
} as const;
export type SpriteIcon = (typeof SPRITE_SHEETS)[SpriteSheet][number];
/** Semua ikon (sheet 1 lalu sheet 2). */
export const SPRITE_ICONS: readonly SpriteIcon[] = [...SPRITE_SHEETS[1], ...SPRITE_SHEETS[2]];

/** Letak ikon: sheet & indeks kotak (0–15). */
export function spriteRef(icon: SpriteIcon): { sheet: SpriteSheet; index: number } {
  const i1 = (SPRITE_SHEETS[1] as readonly string[]).indexOf(icon);
  return i1 >= 0 ? { sheet: 1, index: i1 } : { sheet: 2, index: (SPRITE_SHEETS[2] as readonly string[]).indexOf(icon) };
}

/** Skill tree → ikon sprite (id skill tanpa awalan kelas). 27 skill, semuanya unik. */
const SKILL_SPRITE: Record<string, SpriteIcon> = {
  // Vanguard
  crimson_dash: "crimson_blades",
  bloodlust: "bloodlust",
  ragnarok: "ragnarok",
  aegis_bash: "lion_aegis",
  stone_skin: "stone_skin",
  earthshatter: "earthshatter",
  phantom_blink: "shadow_dagger",
  lethal_tempo: "lethal_tempo",
  monarch_domain: "blade_wheel",
  // Ranger
  piercing_rail: "piercing_arrow",
  eagle_eye: "eagle_eye",
  orbital_snipe: "orbital_beam",
  backflip_trap: "backflip_trap",
  quickstep: "quickstep",
  starfall: "starfall",
  auto_turret: "drone",
  overcharged_rounds: "overcharged_rounds",
  hyperion_cannon: "rocket",
  // Arcanist
  void_nova: "void_vortex",
  arcane_overload: "arcane_overload",
  eclipse: "eclipse",
  shadow_chains: "shadow_chains",
  soul_siphon: "soul_siphon",
  astral_meteor: "meteor",
  time_dilation: "time_dome",
  temporal_echo: "temporal_echo",
  supernova_genesis: "supernova",
};
export const skillSprite = (id: string | null | undefined): SpriteIcon | null => (id ? (SKILL_SPRITE[id.split(".").pop() ?? ""] ?? null) : null);

// ------------------------------------------------------------------ Deteksi grid (sekali per sheet, dibagikan semua ikon)
interface Grid {
  w: number;
  h: number;
  /** Batas kiri-kanan tiap kolom & atas-bawah tiap baris (piksel gambar asli). */
  cols: [number, number][];
  rows: [number, number][];
}
type GridState = Grid | "missing" | null;

const states: Record<SpriteSheet, GridState> = { 1: null, 2: null };
const started: Record<SpriteSheet, boolean> = { 1: false, 2: false };
const listeners = new Set<() => void>();
const emit = (sheet: SpriteSheet, s: GridState) => {
  states[sheet] = s;
  for (const l of listeners) l();
};

/** Ambil 4 rentang terpanjang yang lebih terang dari latar pada profil 1D. */
function runs(profile: Float32Array, scale: number): [number, number][] | null {
  const sorted = Float32Array.from(profile).sort();
  const bg = sorted[Math.floor(sorted.length * 0.1)];
  const hi = sorted[Math.floor(sorted.length * 0.95)];
  if (hi - bg < 4) return null;
  const thr = bg + (hi - bg) * 0.18;
  const found: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= profile.length; i++) {
    const on = i < profile.length && profile[i] > thr;
    if (on && start < 0) start = i;
    else if (!on && start >= 0) {
      found.push([start, i]);
      start = -1;
    }
  }
  const best = found.sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, 4);
  if (best.length < 4) return null;
  return best.sort((a, b) => a[0] - b[0]).map(([a, b]) => [a * scale, b * scale]);
}

function detect(sheet: SpriteSheet) {
  if (started[sheet] || typeof window === "undefined") return;
  started[sheet] = true;
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    const s = Math.min(1, 640 / W);
    const cw = Math.max(1, Math.round(W * s));
    const ch = Math.max(1, Math.round(H * s));
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true });
    let grid: Grid | null = null;
    if (g) {
      g.drawImage(img, 0, 0, cw, ch);
      const d = g.getImageData(0, 0, cw, ch).data;
      const colP = new Float32Array(cw);
      const rowP = new Float32Array(ch);
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const i = (y * cw + x) * 4;
          const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          colP[x] += lum / ch;
          rowP[y] += lum / cw;
        }
      }
      const cols = runs(colP, W / cw);
      const rows = runs(rowP, H / ch);
      if (cols && rows) grid = { w: W, h: H, cols, rows };
    }
    // Deteksi gagal → perkiraan susunan sprite (kotak 280 px, jarak 336 px pada gambar 2576×1449).
    emit(
      sheet,
      grid ?? {
        w: W,
        h: H,
        cols: [0, 1, 2, 3].map((i) => [((644 + i * 336) / 2576) * W, ((924 + i * 336) / 2576) * W] as [number, number]),
        rows: [0, 1, 2, 3].map((i) => [((80 + i * 336) / 1449) * H, ((360 + i * 336) / 1449) * H] as [number, number]),
      },
    );
  };
  img.onerror = () => emit(sheet, "missing");
  img.src = SPRITE_URLS[sheet];
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const useGrid = (sheet: SpriteSheet) => {
  detect(sheet);
  return useSyncExternalStore(
    subscribe,
    () => states[sheet],
    () => null,
  );
};

/**
 * Satu ikon dari sprite. `inset` = potong ke dalam (fraksi sisi) untuk membuang bingkai emas,
 * mis. 0.1 di tombol bundar. `fallback` tampil selama sprite belum siap / tidak ada.
 */
export function SkillIcon({ icon, size, inset = 0, round = false, className, style, fallback = null }: { icon: SpriteIcon; size: number | string; inset?: number; round?: boolean; className?: string; style?: CSSProperties; fallback?: ReactNode }) {
  const { sheet, index: idx } = spriteRef(icon);
  const grid = useGrid(sheet);
  if (!grid || grid === "missing") return <>{fallback}</>;
  let [l, r] = grid.cols[idx % 4];
  let [t, b] = grid.rows[Math.floor(idx / 4)];
  const ix = (r - l) * inset;
  const iy = (b - t) * inset;
  l += ix;
  r -= ix;
  t += iy;
  b -= iy;
  const bw = r - l;
  const bh = b - t;
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 bg-no-repeat", round ? "rounded-full" : "rounded-[3px]", className)}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${SPRITE_URLS[sheet]})`,
        backgroundSize: `${(grid.w / bw) * 100}% ${(grid.h / bh) * 100}%`,
        backgroundPosition: `${(l / Math.max(1, grid.w - bw)) * 100}% ${(t / Math.max(1, grid.h - bh)) * 100}%`,
        ...style,
      }}
    />
  );
}

/** Ikon skill tree: sprite bila ada, selain itu ikon lucide lama berwarna. */
export function SkillArt({ id, size, color, iconClass = "size-5", inset = 0, round = false, className }: { id: string; size: number | string; color?: string; iconClass?: string; inset?: number; round?: boolean; className?: string }) {
  const fb = createElement(skillIcon(id), { className: iconClass, style: color ? { color } : undefined, "aria-hidden": true });
  const sp = skillSprite(id);
  return sp ? <SkillIcon icon={sp} size={size} inset={inset} round={round} className={className} fallback={fb} /> : fb;
}
