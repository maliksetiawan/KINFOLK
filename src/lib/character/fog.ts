/**
 * Fog of War (kabut eksplorasi) per karakter, per peta.
 *
 * Tiap peta punya grid 64×64 yang menutupi persis kotak gambar peta (pusat peta ± (jari-jari jelajah + 44 m),
 * sama dengan MapState.radius). Satu bit per sel = sudah terlihat. Persentase eksplorasi dihitung dari sel
 * yang pusatnya ada di dalam batas jelajah (tepi organik edgeRadius, bukan lingkaran) saja.
 *
 * Disimpan di localStorage (`kinfolk:fog:<id karakter>`) dan, bila login, disinkronkan ke Supabase
 * (kolom game_characters.explore lewat RPC game_explore_save/get — digabung OR, jadi tidak pernah mundur).
 */
import { edgeRadius, MAPS, MAP_ORDER, type MapId } from "./realmMaps";

export const FOG_GRID = 64;
const CELLS = FOG_GRID * FOG_GRID;
const BYTES = CELLS / 8;
/** Jari-jari pandang yang membuka kabut di sekitar karakter (m). */
export const FOG_REVEAL_RADIUS = 28;
/** Area awal yang terbuka di sekitar titik spawn Sanctuary Plaza (m). */
export const FOG_START_RADIUS = 35;
/** Ambang "zona selesai" (%): ≥ 95% dianggap 100%. */
export const FOG_COMPLETE_PCT = 95;
/** Kotak gambar peta = jari-jari jelajah + 44 m (lihat setMapFrame & mapState di world.ts). */
const IMAGE_PAD = 44;
/** Warna kabut gelap atmosferik. */
export const FOG_COLOR = "rgba(9, 11, 18, 0.94)";

export interface FogFrame {
  cx: number;
  cz: number;
  /** Setengah lebar kotak grid (m). */
  half: number;
  /** Lebar satu sel (m). */
  cell: number;
}

export function fogFrame(map: MapId): FogFrame {
  const m = MAPS[map];
  const half = m.r + IMAGE_PAD;
  return { cx: m.x, cz: m.z, half, cell: (2 * half) / FOG_GRID };
}

/** Sel yang dihitung untuk persentase (pusatnya di dalam batas jelajah). Dibuat sekali per peta. */
const countMasks = new Map<MapId, { mask: Uint8Array; total: number }>();
function countMask(map: MapId) {
  let v = countMasks.get(map);
  if (v) return v;
  const f = fogFrame(map);
  const mask = new Uint8Array(CELLS);
  let total = 0;
  for (let j = 0; j < FOG_GRID; j++)
    for (let i = 0; i < FOG_GRID; i++) {
      const x = -f.half + (i + 0.5) * f.cell;
      const z = -f.half + (j + 0.5) * f.cell;
      const er = edgeRadius(map, Math.atan2(z, x));
      if (x * x + z * z <= er * er) {
        mask[j * FOG_GRID + i] = 1;
        total++;
      }
    }
  v = { mask, total };
  countMasks.set(map, v);
  return v;
}

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
function fromB64(s: unknown): Uint8Array | null {
  if (typeof s !== "string" || !s) return null;
  try {
    const raw = atob(s.replace(/\s+/g, ""));
    if (raw.length !== BYTES) return null;
    const out = new Uint8Array(BYTES);
    for (let i = 0; i < BYTES; i++) out[i] = raw.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export interface FogStore {
  /** Id unik store (kunci cache gambar kabut). */
  readonly id: number;
  /** Buka kabut di sekitar (x, z). true bila ada sel baru yang terbuka. */
  reveal(map: MapId, x: number, z: number, radius?: number): boolean;
  /** Apakah titik (x, z) sudah terjelajahi. */
  seen(map: MapId, x: number, z: number): boolean;
  /** Persentase eksplorasi 0–100 (zona yang sudah diklaim selalu 100). */
  percent(map: MapId): number;
  /** Bertambah tiap ada perubahan di peta itu (untuk cache gambar kabut). */
  version(map: MapId): number;
  isRevealed(map: MapId, i: number, j: number): boolean;
  claimed(map: MapId): boolean;
  markClaimed(map: MapId): void;
  /** Banner "Zona Terjelajahi 100%" sudah pernah ditampilkan (supaya tidak berulang saat klaim gagal). */
  celebrated(map: MapId): boolean;
  markCelebrated(map: MapId): void;
  /** Gabung (OR) data dari server. */
  merge(maps: unknown, claimed?: unknown): void;
  /** Data bit tiap peta dalam base64 (untuk dikirim ke server). */
  exportMaps(): Partial<Record<MapId, string>>;
  /** Simpan ke localStorage bila ada perubahan. */
  persist(): void;
  /** Ada perubahan yang belum dikirim ke server. */
  serverDirty(): boolean;
  markServerSynced(): void;
}

let storeSeq = 0;

export function createFogStore(key: string): FogStore {
  const grids = new Map<MapId, Uint8Array>();
  const versions = new Map<MapId, number>();
  const counts = new Map<MapId, number>();
  let claimedSet = new Set<MapId>();
  let celebratedSet = new Set<MapId>();
  let localDirty = false;
  let remoteDirty = false;

  const grid = (map: MapId) => {
    let g = grids.get(map);
    if (!g) {
      g = new Uint8Array(BYTES);
      grids.set(map, g);
    }
    return g;
  };
  const bump = (map: MapId) => {
    versions.set(map, (versions.get(map) ?? 0) + 1);
    counts.delete(map);
    localDirty = true;
  };
  const isMap = (v: unknown): v is MapId => typeof v === "string" && (MAP_ORDER as string[]).includes(v);

  // Muat dari localStorage (aman bila diblokir / rusak).
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as { maps?: Record<string, string>; claimed?: string[]; celebrated?: string[] } | null;
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw.maps ?? {})) {
        const b = fromB64(v);
        if (isMap(k) && b) grids.set(k, b);
      }
      claimedSet = new Set((raw.claimed ?? []).filter(isMap));
      celebratedSet = new Set((raw.celebrated ?? []).filter(isMap));
    }
  } catch {
    // data lama rusak → mulai dari kabut penuh
  }

  const store: FogStore = {
    id: ++storeSeq,
    reveal(map, x, z, radius = FOG_REVEAL_RADIUS) {
      const f = fogFrame(map);
      const g = grid(map);
      const lx = x - f.cx + f.half;
      const lz = z - f.cz + f.half;
      const i0 = Math.max(0, Math.floor((lx - radius) / f.cell));
      const i1 = Math.min(FOG_GRID - 1, Math.floor((lx + radius) / f.cell));
      const j0 = Math.max(0, Math.floor((lz - radius) / f.cell));
      const j1 = Math.min(FOG_GRID - 1, Math.floor((lz + radius) / f.cell));
      const r2 = radius * radius;
      let changed = false;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = (i + 0.5) * f.cell - lx;
          const dz = (j + 0.5) * f.cell - lz;
          if (dx * dx + dz * dz > r2) continue;
          const n = j * FOG_GRID + i;
          const bit = 1 << (n & 7);
          if (g[n >> 3] & bit) continue;
          g[n >> 3] |= bit;
          changed = true;
        }
      if (changed) {
        bump(map);
        remoteDirty = true;
      }
      return changed;
    },
    isRevealed(map, i, j) {
      if (i < 0 || j < 0 || i >= FOG_GRID || j >= FOG_GRID) return false;
      const g = grids.get(map);
      if (!g) return false;
      const n = j * FOG_GRID + i;
      return (g[n >> 3] & (1 << (n & 7))) !== 0;
    },
    seen(map, x, z) {
      const f = fogFrame(map);
      const i = Math.floor((x - f.cx + f.half) / f.cell);
      const j = Math.floor((z - f.cz + f.half) / f.cell);
      return store.isRevealed(map, i, j);
    },
    percent(map) {
      if (claimedSet.has(map)) return 100;
      let c = counts.get(map);
      if (c === undefined) {
        const { mask, total } = countMask(map);
        const g = grids.get(map);
        let n = 0;
        if (g) for (let k = 0; k < CELLS; k++) if (mask[k] && g[k >> 3] & (1 << (k & 7))) n++;
        c = total ? (n / total) * 100 : 0;
        counts.set(map, c);
      }
      return c;
    },
    version: (map) => versions.get(map) ?? 0,
    claimed: (map) => claimedSet.has(map),
    markClaimed(map) {
      if (claimedSet.has(map)) return;
      claimedSet.add(map);
      celebratedSet.add(map);
      bump(map);
    },
    celebrated: (map) => celebratedSet.has(map),
    markCelebrated(map) {
      if (celebratedSet.has(map)) return;
      celebratedSet.add(map);
      localDirty = true;
    },
    merge(maps, claimed) {
      if (maps && typeof maps === "object") {
        for (const [k, v] of Object.entries(maps as Record<string, unknown>)) {
          const b = fromB64(v);
          if (!isMap(k) || !b) continue;
          const g = grid(k);
          let changed = false;
          let extra = false;
          for (let i = 0; i < BYTES; i++) {
            const nv = g[i] | b[i];
            if (nv !== g[i]) changed = true;
            if (nv !== b[i]) extra = true;
            g[i] = nv;
          }
          if (changed) bump(k);
          // Lokal punya sel yang belum ada di server → kirim balik.
          if (extra) remoteDirty = true;
        }
      }
      if (Array.isArray(claimed))
        for (const m of claimed)
          if (isMap(m) && !claimedSet.has(m)) {
            claimedSet.add(m);
            celebratedSet.add(m);
            bump(m);
          }
    },
    exportMaps() {
      const out: Partial<Record<MapId, string>> = {};
      for (const [k, g] of grids) out[k] = toB64(g);
      return out;
    },
    persist() {
      if (!localDirty) return;
      localDirty = false;
      try {
        localStorage.setItem(key, JSON.stringify({ maps: store.exportMaps(), claimed: [...claimedSet], celebrated: [...celebratedSet] }));
      } catch {
        // penyimpanan penuh/diblokir: progres tetap berlaku selama sesi ini
      }
    },
    serverDirty: () => remoteDirty,
    markServerSynced() {
      remoteDirty = false;
    },
  };

  // Karakter baru: hanya sekitar titik spawn tengah Sanctuary Plaza yang terbuka.
  store.reveal("plaza", MAPS.plaza.x, MAPS.plaza.z, FOG_START_RADIUS);
  store.persist();
  return store;
}

// ------------------------------------------------------------------ Gambar kabut (canvas, hanya di browser)

/** Tekstur awan gelap statis (dibuat sekali per ukuran). */
const cloudCache = new Map<number, HTMLCanvasElement>();
function cloudBase(size: number) {
  let c = cloudCache.get(size);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = FOG_COLOR;
    g.fillRect(0, 0, size, size);
    // Gumpalan awan lembut (deterministik) supaya kabut terlihat atmosferik, bukan warna datar.
    let s = 1337;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 70; k++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = size * (0.05 + rnd() * 0.14);
      const light = rnd() < 0.55;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, light ? "rgba(52, 62, 96, 0.22)" : "rgba(2, 3, 8, 0.35)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  cloudCache.set(size, c);
  return c;
}

/** Kuas lingkaran bergradasi lembut untuk "menghapus" kabut (destination-out). */
const brushCache = new Map<number, HTMLCanvasElement>();
function brush(r: number) {
  const key = Math.max(2, Math.round(r));
  let c = brushCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = key * 2;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(key, key, 0, key, key, key);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(0.3, "rgba(0,0,0,0.7)");
    grad.addColorStop(0.62, "rgba(0,0,0,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, key * 2, key * 2);
  }
  brushCache.set(key, c);
  return c;
}

const fogCache = new Map<string, { version: number; canvas: HTMLCanvasElement }>();

/**
 * Lapisan kabut untuk satu peta: canvas `size`×`size` yang menutupi kotak gambar peta (fogFrame).
 * Di-cache; hanya digambar ulang saat ada area baru yang terbuka.
 */
export function fogCanvas(fog: FogStore, map: MapId, size = 384): HTMLCanvasElement {
  const id = `${fog.id}:${map}:${size}`;
  const v = fog.version(map);
  const hit = fogCache.get(id);
  if (hit && hit.version === v) return hit.canvas;
  // Store lama (karakter lain) tidak dipakai lagi → buang cache-nya.
  if (!hit) for (const k of fogCache.keys()) if (!k.startsWith(`${fog.id}:`)) fogCache.delete(k);
  const c = hit?.canvas ?? document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) {
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, size, size);
    g.drawImage(cloudBase(size), 0, 0);
    g.globalCompositeOperation = "destination-out";
    const px = size / FOG_GRID;
    // Jari-jari kuas > setengah sel supaya sel bertetangga menyatu mulus; tepi tetap lembut seperti awan.
    const r = px * 2.6;
    const b = brush(r);
    const d = b.width;
    for (let j = 0; j < FOG_GRID; j++)
      for (let i = 0; i < FOG_GRID; i++) {
        if (!fog.isRevealed(map, i, j)) continue;
        g.drawImage(b, (i + 0.5) * px - d / 2, (j + 0.5) * px - d / 2);
      }
    g.globalCompositeOperation = "source-over";
  }
  fogCache.set(id, { version: v, canvas: c });
  return c;
}
