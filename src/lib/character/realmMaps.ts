/**
 * Data peta Kinfolk Realm (tanpa three.js — dipakai HUD & mesin dunia).
 * Koordinat realm: utara = −Z, timur = +X. Tiap peta dimuat terpisah (layar loading saat pindah),
 * tersambung lewat gerbang, dan terkunci sampai level pemain cukup (kecuali akun DEVELOPER).
 *
 * 6 dunia berjenjang: Sanctuary Plaza (aman) → Whispering Woods → Shattered Ruins → Frostpeak Glacier
 * → Ignis Caldera → Abyssal Demon Realm (endgame). Id "crater" dipertahankan untuk Abyssal Demon Realm
 * supaya data lama (Fog of War, waypoint, respawn) tetap terbaca.
 */
export type MapId = "plaza" | "woods" | "ruins" | "frost" | "ignis" | "crater";

export interface MapInfo {
  name: string;
  /** Pusat peta (koordinat realm) & jari-jari area jelajah. */
  x: number;
  z: number;
  r: number;
  /** Level minimal untuk masuk. */
  lv: number;
  /** Rentang level monster [min, max]; null = tanpa monster. (Plaza: monster pemula hanya di padang luar Zona Aman.) */
  levels: [number, number] | null;
  links: MapId[];
  tagline: string;
  range: string;
  /** Warna tema bioma (UI peta, minimap, kartu Realm). */
  color: string;
}

export const MAPS: Record<MapId, MapInfo> = {
  plaza: {
    name: "Sanctuary Plaza",
    x: 0,
    z: 0,
    // ±600 m: Kota Benteng (zona aman di dalam tembok) + Sanctuary Outskirts (alam liar bermonster).
    r: 300,
    lv: 1,
    levels: [1, 15],
    links: ["woods", "ruins", "frost", "ignis", "crater"],
    tagline: "Kota Benteng aman · Merchant · Blacksmith · Hall of Memories · luar tembok: Sanctuary Outskirts Lv. 1–15",
    range: "Kota Aman · Luar Lv. 1–15",
    color: "#fbbf24",
  },
  woods: {
    name: "Whispering Woods",
    x: 0,
    z: -160,
    r: 108,
    lv: 1,
    levels: [5, 15],
    links: ["plaza", "ruins"],
    tagline: "Hutan rimbun & padang berbukit · Forest Slime, Dire Wolf, Goblin Scout",
    range: "Lv. 5–15",
    color: "#4ade80",
  },
  ruins: {
    name: "Shattered Ruins",
    x: -160,
    z: 18,
    r: 108,
    lv: 16,
    levels: [16, 30],
    links: ["plaza", "woods", "frost"],
    tagline: "Gurun batu & kuil runtuh di bawah senja · Cursed Skeleton, Stone Golem, Fallen Paladin",
    range: "Lv. 16–30",
    color: "#fb923c",
  },
  frost: {
    name: "Frostpeak Glacier",
    x: 330,
    z: -330,
    r: 108,
    lv: 31,
    levels: [31, 45],
    links: ["plaza", "ruins", "ignis"],
    tagline: "Gletser di bawah Aurora · Frost Wolf, Ice Crystal Golem, Glacier Valkyrie",
    range: "Lv. 31–45",
    color: "#67e8f9",
  },
  ignis: {
    name: "Ignis Caldera",
    x: 330,
    z: 300,
    r: 108,
    lv: 46,
    levels: [46, 55],
    links: ["plaza", "frost", "crater"],
    tagline: "Kaldera basalt & sungai lava · Fire Salamander, Magma Brute, Inferno Drake",
    range: "Lv. 46–55",
    color: "#f97316",
  },
  crater: {
    name: "Abyssal Demon Realm",
    x: 20,
    z: 160,
    r: 102,
    lv: 56,
    levels: [56, 60],
    links: ["plaza", "ignis"],
    tagline: "Dataran obsidian di bawah Gerhana Merah · Shadow Fiend, Demon Knight, Demon Overlord",
    range: "Lv. 56–60+",
    color: "#e11d48",
  },
};
export const MAP_ORDER: MapId[] = ["plaza", "woods", "ruins", "frost", "ignis", "crater"];

/** Akun DEVELOPER bebas masuk semua dunia. */
export const isDeveloperName = (name: string | null | undefined) => (name ?? "").trim().toUpperCase() === "DEVELOPER";
/**
 * Terbang (Dynamic Flight): sekarang khusus akun DEVELOPER (Game Master). Ubah ke `true` untuk membuka ke semua pemain.
 */
export const FLIGHT_PUBLIC = false;
export const canUseFlight = (name: string | null | undefined) => FLIGHT_PUBLIC || isDeveloperName(name);
/** Boleh masuk peta ini? */
export const canEnterMap = (id: MapId, level: number, bypass = false) => bypass || level >= MAPS[id].lv;
/** Pesan level kurang (notifikasi merah). */
export const lockedText = (id: MapId) => `Butuh Lv. ${MAPS[id].lv} untuk memasuki ${MAPS[id].name}`;

/** Waypoint crystal: fast travel di dalam peta + titik simpan respawn. */
export const WAYPOINTS: { id: string; map: MapId; name: string; x: number; z: number }[] = [
  { id: "plaza", map: "plaza", name: "Sanctuary Plaza", x: -9, z: 11 },
  { id: "woods", map: "woods", name: "Whispering Woods", x: 9, z: -150 },
  { id: "ruins", map: "ruins", name: "Shattered Ruins", x: -128, z: 10 },
  { id: "frost", map: "frost", name: "Frostpeak Glacier", x: 318, z: -318 },
  { id: "ignis", map: "ignis", name: "Ignis Caldera", x: 318, z: 288 },
  { id: "crater", map: "crater", name: "Abyssal Demon Realm", x: 12, z: 120 },
];

// ------------------------------------------------------------------ Tepi peta organik (bukan lingkaran)
/**
 * Bentuk tepi tiap peta: jari-jari berubah menurut arah (tanjung, teluk, lekuk) — tidak lagi cincin bulat.
 * Gabungan gelombang sudut berfrekuensi berbeda dengan fase per peta, jadi tiap dunia bentuknya lain.
 * Rata-rata ≈ MAPS[id].r (luas hampir sama → target eksplorasi Fog of War tidak berubah); simpangan ±13%.
 * Dipakai mesin dunia (batas jalan & tebing), Fog of War, minimap & peta dunia supaya selalu sama.
 */
const EDGE_WAVES: Record<MapId, [number, number, number][]> = {
  // [frekuensi, amplitudo, fase]
  plaza: [[2, 0.5, 0.4], [3, 0.32, 2.1], [5, 0.2, 4.0], [8, 0.1, 1.2], [13, 0.05, 5.1]],
  woods: [[2, 0.45, 1.9], [3, 0.38, 0.3], [4, 0.22, 3.3], [7, 0.12, 2.2], [11, 0.06, 0.7]],
  ruins: [[2, 0.55, 5.2], [3, 0.25, 1.4], [5, 0.24, 2.6], [9, 0.1, 4.4], [14, 0.05, 3.0]],
  frost: [[2, 0.4, 3.6], [3, 0.42, 4.9], [6, 0.2, 0.9], [8, 0.12, 2.8], [15, 0.06, 1.7]],
  ignis: [[2, 0.52, 0.9], [4, 0.3, 3.9], [5, 0.2, 5.6], [7, 0.12, 0.2], [12, 0.06, 2.4]],
  crater: [[2, 0.48, 2.7], [3, 0.3, 5.8], [5, 0.24, 1.1], [9, 0.11, 3.7], [13, 0.06, 4.6]],
};
const EDGE_NORM: Record<MapId, number> = Object.fromEntries(
  (Object.keys(EDGE_WAVES) as MapId[]).map((id) => [id, EDGE_WAVES[id].reduce((s, w) => s + w[1], 0)]),
) as Record<MapId, number>;

/** Jari-jari tepi peta ke arah sudut `angle` (radian, atan2(z, x) dari pusat peta). */
export function edgeRadius(id: MapId, angle: number): number {
  let s = 0;
  for (const [f, a, p] of EDGE_WAVES[id]) s += a * Math.sin(f * angle + p);
  return MAPS[id].r * (1 + 0.13 * (s / EDGE_NORM[id]));
}
/** Jari-jari tepi pada arah titik (x, z). */
export const edgeAt = (id: MapId, x: number, z: number) => edgeRadius(id, Math.atan2(z - MAPS[id].z, x - MAPS[id].x));
/** Titik (x, z) di dalam batas peta (dengan jarak aman `margin` m dari tepi)? */
export const insideMap = (id: MapId, x: number, z: number, margin = 0) =>
  Math.hypot(x - MAPS[id].x, z - MAPS[id].z) <= edgeAt(id, x, z) - margin;
/** Garis tepi peta (koordinat realm) untuk digambar di minimap & peta dunia. */
export function edgePolygon(id: MapId, n = 96): { x: number; z: number }[] {
  const m = MAPS[id];
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = edgeRadius(id, a);
    return { x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r };
  });
}
