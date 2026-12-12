/**
 * Dunia KINFOLK: padang rumput realistis untuk dijelajahi karakter pilihan dari studio.
 * Langit HDRI asli + tekstur tanah PBR + model semak/batu/pakis (semua CC0 dari Poly Haven, di
 * public/characters/world/), pohon dirakit dari kulit kayu & daun foto, rumput shader yang bergoyang.
 * Kamera orang ketiga di belakang bahu (V = mata karakter). Shift = lari ninja, Spasi 2× = backflip.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
// Model dikompres dengan meshopt (gltf-transform) supaya jauh lebih kecil.
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clampLevel, decodeConfig, defaultConfig, getLevelTitle, lookKey, type CharacterConfig } from "./config";
import { drawNameplate } from "./titleCanvas";
import { createArena, type CombatStyle, type FieldCombat } from "./arena";
import { equipWeapon, type Weapon } from "./weapons";
import { createWeaponAura } from "./aura";
import { dressGear, gearLookKey, skinWeapon, styleWeapon, type GearDress } from "./gearVisuals";
import type { GearLook, WeaponVfx } from "./gear";
import { buildStructures, FORT, HAMLET } from "./structures";
import { CASTLE, CITADEL_APOTHEM, octDist, type Stair } from "./citadel";
import { canEnterMap, edgePolygon, edgeRadius, lockedText, MAPS, WAYPOINTS, type MapId } from "./realmMaps";
import { BIOMES } from "./biomes";
import { buildPlaza, GUARD, MERCHANT, PLAZA, PLAZA_PATHS, PLAZA_R, SAFE_R, SHOPKEEPER, SPAWN_POINT, ZONES, type ZoneId } from "./plaza";
import {
  applyPose,
  buildAssembly,
  disposeObject,
  loadCharacter,
  loadMocap,
  mocapDuration,
  ninjaRun,
  bowPose,
  swimPose,
  flyPose,
  castPose,
  playMocap,
  poseFrame,
  releaseAssembly,
  type Assembly,
} from "./scene";

/** Pemain lain di plaza (dari Supabase Realtime). */
export interface PeerState {
  id: string;
  name: string;
  /** Kode tampilan (encodeConfig). */
  code: string;
  x: number;
  y: number;
  z: number;
  /** Arah hadap (radian). */
  f: number;
  /** Nama animasi yang sedang diputar. */
  a: string;
  /** Level karakter (nameplate & gelar). */
  l?: number;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  f: number;
  a: string;
}

export interface World {
  dispose(): void;
  /** Posisi & animasi pemain sendiri (untuk dikirim ke pemain lain). */
  getPose(): Pose;
  upsertPeer(peer: PeerState): void;
  removePeer(id: string): void;
  /** Gelembung chat di atas kepala ("me" = diri sendiri). */
  bubble(id: string, text: string): void;
  /** Emote: animasi berulang (mis. "sit", "dance") atau sekali jalan (mis. "attack"); null = berhenti. */
  emote(name: string | null, once?: boolean): void;
  /** Ganti tampilan karakter sendiri (dari lemari). */
  setLook(config: CharacterConfig): void;
  /** Level sendiri (nameplate "[Lv. XX] Nama" + badge gelar). */
  setLevel(level: number): void;
  /** Matikan kontrol keyboard (mis. saat panel/chat terbuka). */
  setControls(enabled: boolean): void;
  /** Joystick sentuh: x = kanan, y = maju, panjang 0..1. */
  setMove(x: number, y: number): void;
  /** Geser kamera (piksel). */
  look(dx: number, dy: number): void;
  jump(): void;
  toggleView(): void;
  /** Potret wajah karakter sendiri (data URL PNG) untuk bingkai HUD; null = model belum siap. */
  portrait(): string | null;
  /** Pertarungan real-time di seluruh dunia (monster lapangan). */
  combat: FieldCombat;
  /** Pindahkan pemain ke titik (x, z) dunia. */
  teleport(x: number, z: number, facing?: number): void;
  /** Gambar peta dari atas (JPEG data URL, dibuat sekali). Promise selesai di frame berikutnya. */
  mapImage(): Promise<string | null>;
  /** Posisi langsung untuk penanda peta. */
  mapState(): MapState;
  /** Aura tubuh dari senjata utama (null = tanpa aura). */
  setAura(theme: WeaponVfx | null): void;
  /** Titik respawn tersimpan di peta ini (waypoint); null = titik bawaan peta. */
  setRespawn(p: { x: number; z: number } | null): void;
  /** Gear terpasang (tampil di tubuh + senjata bertema). */
  setGear(gear: GearLook | null): void;
  /** Terbang (bila diizinkan): di tanah = lompat lalu terbang; saat terbang = berhenti terbang (jatuh). */
  toggleFly(): void;
  /** Tombol sentuh Naik (1) / Turun (−1) / lepas (0) saat terbang. */
  setFlyLift(v: number): void;
  /** Izinkan/larang terbang (mis. setelah status DEVELOPER diketahui). */
  setCanFly(on: boolean): void;
  /** Ketinggian di atas tanah (m) saat ini. */
  altitude(): number;
  /**
   * Penunjuk jalan (misi): panah 3D di depan karakter + pilar cahaya di tujuan. Bila tujuan di dunia lain,
   * panah mengarah ke gerbang menuju dunia itu (atau ke Plaza sebagai pusat). null = matikan.
   */
  setNavTarget(t: { map: MapId; x: number; z: number; label?: string } | null): void;
  /** Jarak (m) ke titik penunjuk aktif; null = tidak aktif / sudah sampai. */
  navInfo(): { dist: number; viaGate: boolean; gateTo: MapId | null } | null;
}

/** Peta dunia: gambar mencakup x,z ∈ [−radius, radius]; utara (−Z) di atas, timur (+X) di kanan. */
export interface MapState {
  radius: number;
  player: { x: number; z: number; facing: number };
  peers: { x: number; z: number; name: string }[];
  foes: { x: number; z: number; boss: boolean }[];
  /** Tempat penting (label peta). r > 0 = lingkaran area. */
  landmarks: { id: string; name: string; x: number; z: number; r: number; kind: "zone" | "area" | "water"; label: "above" | "below" | "left" | "right" | "none" }[];
  /** Jari-jari batas yang bisa dijelajahi. */
  playRadius: number;
  /** Garis tepi peta (organik, bukan lingkaran) dalam koordinat realm. */
  edge: { x: number; z: number }[];
  /** Arah pandang kamera (radian, sama konvensi dengan facing) — minimap berputar mengikuti. */
  view: number;
  /** Waypoint crystal untuk fast travel. */
  waypoints: { id: string; name: string; x: number; z: number }[];
  /** Pusat gambar peta (koordinat realm). */
  center: { x: number; z: number };
  /** Peta yang sedang dimuat. */
  map: MapId;
  /** Gerbang ke peta tetangga. */
  gates: { to: MapId; name: string; x: number; z: number; lv: number; locked: boolean }[];
  /** Titik penunjuk jalan aktif di peta ini (tujuan atau gerbang menuju dunia tujuan); null = tidak ada. */
  nav: { x: number; z: number; viaGate: boolean } | null;
}
/** Setengah lebar area yang digambar di peta. */
/** Jari-jari gambar peta (berubah per peta; lihat MapState.radius). */
export const MAP_RADIUS = 188;
const ZONE_NAMES: Record<ZoneId, string> = {
  forge: "Toko Senjata",
  guard: "Penjaga Sanctuary",
  campfire: "Api Unggun",
  hall: "Hall of Memories",
  market: "Merchant Market",
  arena: "Papan Panduan",
  quest: "Papan Misi",
  wardrobe: "Lemari",
};

export interface WorldOptions {
  /** Level karakter sendiri untuk nameplate (null/undefined = tanpa level, mis. mode lokal). */
  level?: number | null;
  onLoading?: (progress: number | null) => void;
  onError?: () => void;
  /** Kualitas grafis: low = perangkat lama, medium = ponsel, high = PC/HP kuat. */
  quality?: Quality;
  /** Dipanggil sekali bila perangkat tetap berat walau resolusi sudah diturunkan maksimal. */
  onSlow?: () => void;
  /** Zona yang bisa diinteraksi (dekat papan misi, portal, dll.) berubah. */
  onZone?: (zone: ZoneId | null) => void;
  /** Tombol E ditekan di dalam zona. */
  onInteract?: (zone: ZoneId) => void;
  /** Nama area berubah (mis. "Campfire Plaza"). */
  onArea?: (area: string) => void;
  /** Pesan singkat untuk HUD (mis. "Tidak bisa menyerang saat berenang"). */
  onNotice?: (text: string) => void;
  /** Peta yang dimuat (default Sanctuary Plaza). */
  map?: MapId;
  /** Datang dari peta ini → muncul di gerbang yang tersambung ke sana. */
  spawnFrom?: MapId | null;
  /** Masuk gerbang yang terbuka (level cukup) → muat peta tujuan. */
  onGate?: (to: MapId) => void;
  /** Muncul di titik ini (mis. waypoint tersimpan / fast travel), bila tidak datang lewat gerbang. */
  spawnAt?: { x: number; z: number } | null;
  /** Bebas syarat level dunia (akun DEVELOPER). */
  bypassLevel?: boolean;
  /** Gerbang ditolak karena level kurang → notifikasi merah. */
  onLocked?: (text: string) => void;
  /** Boleh terbang (sekarang: akun DEVELOPER; lihat FLIGHT_PUBLIC). */
  canFly?: boolean;
  /** Mode terbang berubah (HUD tombol Naik/Turun). */
  onFlight?: (flying: boolean) => void;
}

export type Quality = "low" | "medium" | "high";

const ASSETS = "/characters/world";

// ------------------------------------------------------------------ Noise
function hash2(ix: number, iz: number, seed = 0): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function valueNoise(x: number, z: number, seed = 0): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x: number, z: number, octaves = 5, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x, z, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    z *= 2.03;
  }
  return sum / norm;
}
/** Noise bergerigi (punggung gunung). */
function ridged(x: number, z: number, octaves = 6, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(valueNoise(x, z, seed + o * 31) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.1;
    z *= 2.1;
  }
  return sum / norm;
}
/** Pembangkit acak dengan benih tetap — dunia selalu sama tiap dibuka. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ Tata letak: Kinfolk Realm
// Utara = −Z (atas peta), timur = +X. Sanctuary Plaza di tengah; tiga zona luar dengan rentang level.
const N = 321;
// Bingkai peta yang sedang dimuat (diatur createWorld; hanya satu dunia aktif sekaligus).
let OX = 0;
let OZ = 0;
let SIZE = 360;
let HALF = SIZE / 2;
let CELL = SIZE / (N - 1);
const WATER = 0;
const SPAWN = PLAZA.clone();
let PLAY_R = 140;
let MAP_ID: MapId = "plaza";
/** Tepi peta aktif per derajat (cache edgeRadius — dipanggil untuk tiap sel medan). */
const EDGE_TABLE = new Float32Array(720);
for (let i = 0; i < 720; i++) EDGE_TABLE[i] = edgeRadius("plaza", (i / 720) * Math.PI * 2);
/** Jari-jari tepi peta aktif ke arah (x, z): organik, bukan lingkaran. */
function edgeR(x: number, z: number): number {
  const a = Math.atan2(z - OZ, x - OX);
  const f = ((a / (Math.PI * 2)) * 720 + 720) % 720;
  const i = Math.floor(f);
  const t = f - i;
  return EDGE_TABLE[i] * (1 - t) + EDGE_TABLE[(i + 1) % 720] * t;
}
/** Di dalam batas peta aktif (dengan jarak aman `margin` m)? */
const insideEdge = (x: number, z: number, margin = 0) => Math.hypot(x - OX, z - OZ) <= edgeR(x, z) - margin;

// ------------------------------------------------------------------ Peta terpisah (dimuat bergantian) — data di realmMaps.ts
export { MAPS, MAP_ORDER, WAYPOINTS, type MapId } from "./realmMaps";
function setMapFrame(id: MapId) {
  const m = MAPS[id];
  MAP_ID = id;
  OX = m.x;
  OZ = m.z;
  PLAY_R = m.r;
  for (let i = 0; i < 720; i++) EDGE_TABLE[i] = edgeRadius(id, (i / 720) * Math.PI * 2);
  SIZE = 2 * (m.r + 48);
  HALF = SIZE / 2;
  CELL = SIZE / (N - 1);
  refreshPads();
}

export type RealmId = "woods" | "ruins" | "frost" | "ignis" | "crater";
/** Wilayah inti tiap dunia (label area, warna tanah, monster). Rentang level dari realmMaps (MAPS[...].levels). */
export const REALM: Record<RealmId, { name: string; x: number; z: number; r: number; lv: [number, number] }> = {
  woods: { name: "Whispering Woods", x: 0, z: -154, r: 92, lv: [1, 15] },
  ruins: { name: "Shattered Ruins", x: -157, z: 17, r: 84, lv: [16, 30] },
  frost: { name: "Frostpeak Glacier", x: 330, z: -330, r: 96, lv: [31, 45] },
  ignis: { name: "Ignis Caldera", x: 330, z: 300, r: 96, lv: [46, 55] },
  crater: { name: "Abyssal Demon Realm", x: 20, z: 157, r: 78, lv: [56, 60] },
};
/** Sungai lava Ignis Caldera (berkelok barat–timur). 1 = di alur lava. */
const IG = { x: 330, z: 300 };
const lavaZ = (x: number) => IG.z + Math.sin((x - IG.x) * 0.035) * 20 + Math.sin((x - IG.x) * 0.012 + 1) * 12;
function lavaMask(x: number, z: number): number {
  if (Math.abs(x - IG.x) > 150 || Math.abs(z - IG.z) > 150) return 0;
  return (1 - smoothstep(2.4, 4.6, Math.abs(z - lavaZ(x)))) * (1 - smoothstep(96, 112, Math.hypot(x - IG.x, z - IG.z)));
}
/** Zona di titik (x, z), null = padang/plaza. */
export function realmAt(x: number, z: number): RealmId | null {
  let best: RealmId | null = null;
  let bestD = Infinity;
  for (const id of Object.keys(REALM) as RealmId[]) {
    const r = REALM[id];
    const d = Math.hypot(x - r.x, z - r.z) / r.r;
    if (d < 1 && d < bestD) {
      best = id;
      bestD = d;
    }
  }
  return best;
}
/** Sungai dangkal di sisi timur (mengalir utara–selatan). */
const RIVER_W = 5;
const riverX = (z: number) => 122 + Math.sin(z * 0.0145 + 0.6) * 17 + Math.sin(z * 0.035 + 2) * 6;
/** Titik penting Sanctuary Outskirts (peta dunia & minimap). */
const PLAZA_POIS: MapState["landmarks"] = [
  { id: "castle", name: "Kastil Grand Sanctuary", x: CASTLE.x, z: CASTLE.z, r: 0, kind: "area", label: "above" },
  { id: "goblin", name: "Kamp Goblin", x: 178, z: -34, r: 18, kind: "area", label: "below" },
  { id: "outpost", name: "Pos Penjaga Luar", x: -16, z: 136, r: 0, kind: "area", label: "below" },
  { id: "tower", name: "Menara Tua", x: -138, z: -70, r: 0, kind: "area", label: "above" },
  { id: "cliffs", name: "Tebing Batu", x: -190, z: -156, r: 0, kind: "area", label: "above" },
];
const MAP_LANDMARKS: MapState["landmarks"] = [
  { id: "safe", name: "Kota Benteng Sanctuary · Zona Aman", x: PLAZA.x, z: PLAZA.y, r: SAFE_R, kind: "area", label: "above" },
  ...(Object.keys(REALM) as RealmId[]).map((id) => ({
    id,
    name: `${REALM[id].name} · Lv. ${REALM[id].lv[0]}–${REALM[id].lv[1]}`,
    x: REALM[id].x,
    z: REALM[id].z,
    r: REALM[id].r,
    kind: "area" as const,
    label: "above" as const,
  })),
  { id: "river", name: "Sungai Timur", x: riverX(-40), z: -40, r: 0, kind: "water", label: "right" },
  // Plaza rapat: hanya Hall, Market & Portal yang berlabel; sisanya titik (nama muncul saat disorot).
  ...ZONES.map((z) => ({ id: z.id, name: ZONE_NAMES[z.id], x: z.x, z: z.z, r: 0, kind: "zone" as const, label: "none" as const })),
];

function makePaths(): THREE.Vector2[][] {
  /** Titik jalan di luar plaza direntangkan ×1,45 (peta diperluas); ujung di plaza tetap. */
  const K = 1.45;
  const far = (pts: [number, number][]) =>
    pts.map(([x, z]) => {
      const k = 1 + (K - 1) * smoothstep(25, 45, Math.hypot(x, z));
      return [x * k, z * k] as [number, number];
    });
  const curve = (pts: [number, number][]) =>
    new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(200).map((p) => new THREE.Vector2(p.x, p.z));
  return [
    // Selatan: plaza → kawah (jalan utama, pagar di sisinya).
    curve(far([
      [0, 9],
      [3, 24],
      [-4, 40],
      [4, 58],
      [6, 76],
      [12, 88],
    ])),
    // Utara: portal plaza → membelok di sisi timur Kastil Grand Sanctuary → gerbang utara → Whispering Woods.
    curve([
      [0, -26],
      [CASTLE.x + CASTLE.w / 2 + 9, -36],
      [CASTLE.x + CASTLE.w / 2 + 10, CASTLE.z - 4],
      [4, CASTLE.z - CASTLE.d / 2 - 9],
      [0, -86],
      [8.7, -113],
      [-5.8, -142],
      [2.9, -174],
    ]),
    // Barat: Hall → Shattered Ruins.
    curve(far([
      [-26, 0],
      [-42, 6],
      [-60, 2],
      [-80, 6],
      [-96, 14],
    ])),
    // Timur: Market → menyeberangi sungai (jembatan).
    curve(far([
      [25, 0],
      [44, -6],
      [66, -2],
      [riverX(2 * 1.45) / 1.45, 2],
      [104, 4],
      [128, -6],
    ])),
    // Hutan → desa → seberang sungai (jembatan kedua).
    curve(far([
      [4, -60],
      [24, -76],
      [46, -96],
      [riverX(-110 * 1.45) / 1.45, -110],
      [112, -118],
    ])),
    ...PLAZA_PATHS.map((pts) => curve(pts)),
  ];
}

function distToPaths(paths: THREE.Vector2[][], x: number, z: number): number {
  let best = Infinity;
  for (const line of paths) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i];
      const b = line[i + 1];
      const abx = b.x - a.x;
      const abz = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.y) * abz) / (abx * abx + abz * abz || 1)));
      const dx = x - (a.x + abx * t);
      const dz = z - (a.y + abz * t);
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

/** Tinggi tanah alami (sebelum pelataran bangunan diratakan), termasuk landmark bertingkat peta aktif. */
function naturalHeight(x: number, z: number): number {
  return landmarkTerrain(x, z, baseHeight(x, z));
}
/** Tinggi tanah dasar (bukit, kawah, sungai, tebing batas) tanpa landmark. */
function baseHeight(x: number, z: number): number {
  let h = (fbm(x * 0.008 + 3.1, z * 0.008 - 1.7) - 0.5) * 14 + (fbm(x * 0.035 + 50, z * 0.035, 3, 9) - 0.5) * 2.4;
  // Whispering Woods: bukit-bukit lembut.
  const dW = Math.hypot(x - REALM.woods.x, z - REALM.woods.z) * lobe(x - REALM.woods.x, z - REALM.woods.z, 1.3);
  h += 3.5 * (1 - smoothstep(29, 101, dW)) * (fbm(x * 0.03 + 9, z * 0.03, 3, 5) - 0.3);
  // Shattered Ruins: dataran tinggi berundak (tepinya berlekuk, bukan piringan bulat).
  const dR = Math.hypot(x - REALM.ruins.x, z - REALM.ruins.z) * lobe(x - REALM.ruins.x, z - REALM.ruins.z, 2.2);
  h += 4 * (1 - smoothstep(49, 90, dR));
  // Frostpeak Glacier: perbukitan es bergerigi.
  const dF = Math.hypot(x - REALM.frost.x, z - REALM.frost.z);
  if (dF < 220) h += 8 * (1 - smoothstep(30, 108, dF)) * (ridged(x * 0.018 + 4, z * 0.018 - 8, 4, 41) - 0.32);
  // Ignis Caldera: bibir kaldera (berlekuk), cekungan kasar, alur sungai lava.
  const dI = Math.hypot(x - REALM.ignis.x, z - REALM.ignis.z) * lobe(x - REALM.ignis.x, z - REALM.ignis.z, 3.4);
  if (dI < 240) {
    h += 4.5 * Math.exp(-((dI - 74) ** 2) / (2 * 12 ** 2)) * (0.55 + 0.9 * fbm(x * 0.05, z * 0.05, 2, 61)) - 2.5 * (1 - smoothstep(20, 64, dI));
    h += (fbm(x * 0.06, z * 0.06, 3, 51) - 0.5) * 2.6 * (1 - smoothstep(80, 112, dI));
    h -= 1.3 * lavaMask(x, z);
  }
  // Abyssal Demon Realm: bibir kawah berlekuk + cekungan (tinggi bibir bervariasi, bukan cincin stadion).
  // (Hanya di petanya sendiri — peta Plaza yang luas tidak boleh ikut berkawah.)
  if (MAP_ID === "crater") {
    const dC = Math.hypot(x - REALM.crater.x, z - REALM.crater.z) * lobe(x - REALM.crater.x, z - REALM.crater.z, 4.6);
    h += 5 * Math.exp(-((dC - 67) ** 2) / (2 * 12 ** 2)) * (0.4 + 1.1 * fbm(x * 0.04 + 7, z * 0.04, 3, 71));
    h -= 8 * (1 - smoothstep(12, 61, dC));
  }
  // Sanctuary Outskirts: gundukan & bukit tanah landai di antara pepohonan (jauh dari tembok kota).
  if (MAP_ID === "plaza") {
    const wall = octDist(x - SPAWN.x, z - SPAWN.y) - CITADEL_APOTHEM;
    let m = smoothstep(40, 80, wall);
    // Tapak bangunan outskirts (kamp goblin, pos, menara, tebing) tetap mengikuti kontur lama.
    for (const p of [OUTSKIRTS.goblin, OUTSKIRTS.outpost, OUTSKIRTS.tower, OUTSKIRTS.cliffs]) if (m > 0) m *= smoothstep(26, 50, Math.hypot(x - p.x, z - p.z));
    if (m > 0) h += m * (Math.max(0, fbm(x * 0.017 + 21, z * 0.017 - 9, 3, 77) - 0.44) * 9 + (fbm(x * 0.06 - 4, z * 0.06 + 13, 2, 78) - 0.5) * 1.2);
  }
  // Sungai timur: alur dangkal dengan tepian landai.
  const dRv = Math.abs(x - riverX(z));
  // Tepian selalu di atas permukaan air → air hanya mengisi alur (tidak membanjiri daratan rendah
  // sampai ke pinggir pita air yang lurus).
  h = THREE.MathUtils.lerp(h, Math.max(h, 0.6), 1 - smoothstep(RIVER_W + 12, RIVER_W + 22, dRv));
  h = THREE.MathUtils.lerp(h, -1.5, 1 - smoothstep(RIVER_W, RIVER_W + 7, dRv));
  // Sanctuary Plaza (zona aman): rata.
  const s = Math.hypot(x - SPAWN.x, z - SPAWN.y);
  if (MAP_ID === "plaza") {
    // Dataran kota benteng: rata presisi di dalam tembok oktagonal, lalu landai ke kontur alam liar.
    const o = octDist(x - SPAWN.x, z - SPAWN.y);
    h = THREE.MathUtils.lerp(h, 1.2, 1 - smoothstep(CITADEL_APOTHEM + 4, CITADEL_APOTHEM + 38, o));
  } else h = THREE.MathUtils.lerp(h, 1.2, 1 - smoothstep(30, 42, s));
  // Batas peta: tebing batu terjal yang tidak simetris — mengikuti tepi organik (edgeR), tinggi & mulai
  // naiknya diacak noise bergerigi, jadi bukan dinding cincin mulus di sekeliling pemain.
  const r = Math.hypot(x - OX, z - OZ);
  const e = edgeR(x, z);
  const rough = ridged(x * 0.045 + 11, z * 0.045 - 5, 4, 23);
  const rise = smoothstep(e - 4 + rough * 6, e + 30 + rough * 18, r);
  h += rise ** 1.3 * (26 + 34 * rough) + rise * (fbm(x * 0.12, z * 0.12, 3, 29) - 0.5) * 9;
  return h;
}

/** Lekuk bentuk (≈ ±12% menurut arah) supaya bibir kawah, kaldera & dataran tidak bulat sempurna. */
function lobe(dx: number, dz: number, phase: number): number {
  const a = Math.atan2(dz, dx);
  return 1 + 0.08 * Math.sin(3 * a + phase) + 0.05 * Math.sin(5 * a + phase * 1.7) + 0.03 * Math.sin(8 * a + phase * 0.6);
}

// ------------------------------------------------------------------ Landmark bertingkat (medan bisa dipijak)
/** Abyssal Demon Realm: Altar Pemanggilan Demon Overlord di pelataran 3 tingkat, dikelilingi jurang kabut. */
const ALTAR = { x: REALM.crater.x, z: REALM.crater.z, floor: -8, tiers: [12.5, 9, 5.8], step: 1.25, on: false };
/** Jari-jari dalam/luar jurang kabut ke arah sudut a (berlekuk). */
const chasmR = (a: number): [number, number] => {
  const w = 1.6 * Math.sin(3 * a + 1.1) + 1.0 * Math.sin(5 * a + 2.3);
  return [25 + w, 31 + w * 0.8];
};
/** 1 di dalam jurang kabut sekitar altar. */
function chasmMask(x: number, z: number): number {
  const dx = x - ALTAR.x;
  const dz = z - ALTAR.z;
  const d = Math.hypot(dx, dz);
  if (d < 20 || d > 38) return 0;
  const [r0, r1] = chasmR(Math.atan2(dz, dx));
  return smoothstep(r0 - 0.8, r0 + 0.6, d) * (1 - smoothstep(r1 - 0.6, r1 + 0.8, d));
}
/** Shattered Ruins: kuil bertingkat (zigurat 4 undakan) dengan tangga lebar di sisi depan. */
const TEMPLE = { x: -192, z: -26, yaw: 0.45, base: 0, tiers: [22, 17, 12, 7], step: 1.4, stairHalfW: 3.6, on: false };
/** Frostpeak Glacier: retakan gletser (jurang es memanjang) — diseberangi jembatan es. */
const CREVASSE = { ax: 345, az: -262, bx: 408, bz: -318, w: 4.2, bend: 7, on: false };
function crevasseDist(x: number, z: number): number {
  const abx = CREVASSE.bx - CREVASSE.ax;
  const abz = CREVASSE.bz - CREVASSE.az;
  const len2 = abx * abx + abz * abz;
  const t = Math.max(0, Math.min(1, ((x - CREVASSE.ax) * abx + (z - CREVASSE.az) * abz) / len2));
  // Garis berkelok (sinus sepanjang retakan) supaya tidak lurus kaku.
  const off = Math.sin(t * Math.PI * 3) * CREVASSE.bend;
  const nx = -abz / Math.sqrt(len2);
  const nz = abx / Math.sqrt(len2);
  const px = CREVASSE.ax + abx * t + nx * off;
  const pz = CREVASSE.az + abz * t + nz * off;
  const endFade = Math.min(t, 1 - t) < 0.04 ? 6 : 0;
  return Math.hypot(x - px, z - pz) + endFade;
}
/** 1 di dalam retakan gletser. */
const crevasseMask = (x: number, z: number) => 1 - smoothstep(CREVASSE.w - 0.6, CREVASSE.w + 0.9, crevasseDist(x, z));
/** Koordinat lokal kuil (u = samping, v = depan(−)/belakang(+)). */
function templeUV(x: number, z: number): [number, number] {
  const dx = x - TEMPLE.x;
  const dz = z - TEMPLE.z;
  const c = Math.cos(TEMPLE.yaw);
  const s = Math.sin(TEMPLE.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}
/** Tinggi undakan kuil di titik (relatif dasar), -1 = di luar kuil. */
function templeLevel(x: number, z: number): number {
  const [u, v] = templeUV(x, z);
  const q = Math.max(Math.abs(u), Math.abs(v));
  if (q > TEMPLE.tiers[0] + 1) return -1;
  let lv = 0;
  TEMPLE.tiers.forEach((t, i) => {
    lv = Math.max(lv, (i + 1) * TEMPLE.step * smoothstep(t + 0.35, t - 0.35, q));
  });
  // Tangga lebar di depan (v < 0): tanjakan rata dari kaki kuil sampai puncak.
  if (Math.abs(u) < TEMPLE.stairHalfW && v < 0) {
    const top = TEMPLE.tiers.length * TEMPLE.step;
    const ramp = THREE.MathUtils.clamp((-v - TEMPLE.tiers[3]) / (TEMPLE.tiers[0] + 3 - TEMPLE.tiers[3]), 0, 1);
    lv = Math.max(lv, top * (1 - ramp));
  }
  return lv;
}
/** Point of interest Sanctuary Outskirts (peta Plaza, di luar tembok kota) — koordinat tetap. */
const OUTSKIRTS = {
  goblin: { x: 178, z: -34 },
  outpost: { x: -16, z: 136 },
  tower: { x: -138, z: -70 },
  cliffs: { x: -190, z: -150 },
  stoneBridgeZ: 64,
};
/** Jarak maksimal label nama NPC & monster terlihat (m). */
const NAME_RANGE = 28;
/** Pohon Purba Whispering Woods (landmark). */
const ELDER_TREE = { x: -46, z: -206 };
/** Titik bebas dari tapak landmark peta aktif (supaya pohon, batu, pilar & sarang monster tidak menumpuk). */
function landmarkClear(x: number, z: number, margin = 0): boolean {
  if (ALTAR.on && Math.hypot(x - ALTAR.x, z - ALTAR.z) < 36 + margin) return false;
  if (TEMPLE.on && Math.abs(x - TEMPLE.x) < 40 && Math.abs(z - TEMPLE.z) < 40) {
    const [u, v] = templeUV(x, z);
    if (Math.max(Math.abs(u), Math.abs(v)) < TEMPLE.tiers[0] + 5 + margin) return false;
  }
  if (CREVASSE.on && crevasseDist(x, z) < CREVASSE.w + 3 + margin) return false;
  if (MAP_ID === "woods" && Math.hypot(x - ELDER_TREE.x, z - ELDER_TREE.z) < 14 + margin) return false;
  if (MAP_ID === "plaza") {
    if (Math.hypot(x - OUTSKIRTS.goblin.x, z - OUTSKIRTS.goblin.z) < 22 + margin) return false;
    if (Math.hypot(x - OUTSKIRTS.outpost.x, z - OUTSKIRTS.outpost.z) < 13 + margin) return false;
    if (Math.hypot(x - OUTSKIRTS.tower.x, z - OUTSKIRTS.tower.z) < 13 + margin) return false;
    if (Math.abs(x - OUTSKIRTS.cliffs.x) < 30 + margin && Math.abs(z - OUTSKIRTS.cliffs.z + 6) < 14 + margin) return false;
  }
  return true;
}
/** Posisi gerbang portal peta aktif (dekat tepi, ke arah tiap peta tetangga; digeser bila jatuh di sungai). */
function gatePoints(id: MapId): { to: MapId; x: number; z: number; ang: number }[] {
  return MAPS[id].links.map((to) => {
    const m = MAPS[to];
    let ang = Math.atan2(m.z - OZ, m.x - OX);
    let x = OX + Math.cos(ang) * (edgeRadius(id, ang) - 12);
    let z = OZ + Math.sin(ang) * (edgeRadius(id, ang) - 12);
    for (let k = 1; k < 30 && riverMask(x, z) > 0; k++) {
      ang += 0.03 * (k % 2 ? k : -k);
      x = OX + Math.cos(ang) * (edgeRadius(id, ang) - 12);
      z = OZ + Math.sin(ang) * (edgeRadius(id, ang) - 12);
    }
    return { to, x, z, ang };
  });
}
/** Medan landmark: altar bertingkat, jurang kabut, kuil zigurat & retakan gletser. */
function landmarkTerrain(x: number, z: number, h: number): number {
  // Altar Abyss: undakan melingkar (tangga batu lebar) di dasar kawah.
  const dA = Math.hypot(x - ALTAR.x, z - ALTAR.z);
  if (ALTAR.on && dA < 40) {
    let tier = 0;
    ALTAR.tiers.forEach((r, i) => {
      tier = Math.max(tier, (i + 1) * ALTAR.step * smoothstep(r + 0.3, r - 0.3, dA));
    });
    if (tier > 0) h = Math.max(h, ALTAR.floor + tier);
    const cm = chasmMask(x, z);
    if (cm > 0) h = THREE.MathUtils.lerp(h, ALTAR.floor - 15, cm);
  }
  // Kuil bertingkat Shattered Ruins.
  if (TEMPLE.on && Math.abs(x - TEMPLE.x) < 34 && Math.abs(z - TEMPLE.z) < 34) {
    const lv = templeLevel(x, z);
    if (lv >= 0) {
      const [u, v] = templeUV(x, z);
      const q = Math.max(Math.abs(u), Math.abs(v));
      // Kaki kuil rata (pelataran), lalu undakan di atasnya.
      const pad = 1 - smoothstep(TEMPLE.tiers[0] - 1, TEMPLE.tiers[0] + 6, q);
      h = THREE.MathUtils.lerp(h, TEMPLE.base, pad) + lv;
    }
  }
  // Retakan gletser Frostpeak.
  if (CREVASSE.on && x > 320 && x < 430 && z > -345 && z < -235) {
    const cm = crevasseMask(x, z);
    if (cm > 0) h = THREE.MathUtils.lerp(h, h - 13, cm);
  }
  return h;
}

/** 0 di luar sungai, 1 di alur sungai (air hanya di sana). */
function riverMask(x: number, z: number): number {
  return 1 - smoothstep(RIVER_W + 2, RIVER_W + 5, Math.abs(x - riverX(z)));
}
/** 1 di dalam kawah void (tanah obsidian, tanpa rumput & pohon). */
function craterMask(x: number, z: number): number {
  if (MAP_ID !== "crater") return 0;
  return 1 - smoothstep(REALM.crater.r * 0.82, REALM.crater.r * 1.02, Math.hypot(x - REALM.crater.x, z - REALM.crater.z));
}

/** Pelataran rata di bawah benteng & desa supaya bangunan tidak tenggelam di lereng (pinggirnya landai). */
const PADS = [
  { x: FORT.x, z: FORT.z, r: 15, out: 26, h: 0 },
  { x: HAMLET.x, z: HAMLET.z, r: 14, out: 23, h: 0 },
];
/**
 * Tinggi pelataran mengikuti peta yang sedang dimuat. naturalHeight memuat tebing batas peta aktif, jadi harus
 * dihitung ulang tiap ganti peta — kalau tidak, benteng/desa mewarisi tebing peta lain (dataran 15–30 m yang
 * dindingnya bisa didaki seperti tanah datar).
 */
function refreshPads() {
  // Landmark hanya di peta pemiliknya; tinggi dasarnya dari medan peta aktif.
  ALTAR.on = MAP_ID === "crater";
  TEMPLE.on = MAP_ID === "ruins";
  CREVASSE.on = MAP_ID === "frost";
  ALTAR.floor = baseHeight(ALTAR.x, ALTAR.z);
  TEMPLE.base = baseHeight(TEMPLE.x, TEMPLE.z);
  for (const p of PADS) p.h = naturalHeight(p.x, p.z);
}
refreshPads();

function rawHeight(x: number, z: number): number {
  let h = naturalHeight(x, z);
  for (const p of PADS) {
    // Hanya pelataran milik peta aktif (bangunannya di dalam batas) — di peta lain jadi gundukan di tepi.
    if (!insideEdge(p.x, p.z)) continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.out) h = THREE.MathUtils.lerp(h, p.h, 1 - smoothstep(p.r, p.out, d));
  }
  return h;
}

/** Medan jauh: bibir dunia lalu barisan gunung bergerigi. */
function farHeight(x: number, z: number): number {
  const r = Math.hypot(x - OX, z - OZ);
  const near = rawHeight(Math.max(OX - HALF, Math.min(OX + HALF, x)), Math.max(OZ - HALF, Math.min(OZ + HALF, z)));
  const hills = 36 + (fbm(x * 0.006, z * 0.006, 4, 3) - 0.3) * 50;
  const mountains = ridged(x * 0.0032 + 7, z * 0.0032 - 2, 6, 12) * 150 * smoothstep(HALF + 120, HALF + 520, r);
  return THREE.MathUtils.lerp(near, hills, smoothstep(HALF - 8, HALF + 60, r)) + mountains;
}

interface Field {
  heights: Float32Array;
}

function heightAt(f: Field, x: number, z: number): number {
  const gx = Math.min(N - 1.001, Math.max(0, (x - OX + HALF) / CELL));
  const gz = Math.min(N - 1.001, Math.max(0, (z - OZ + HALF) / CELL));
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const h = f.heights;
  const a = h[iz * N + ix];
  const b = h[iz * N + ix + 1];
  const c = h[(iz + 1) * N + ix];
  const d = h[(iz + 1) * N + ix + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

interface Obstacle {
  x: number;
  z: number;
  r: number;
}
type Placed = { x: number; z: number; s: number; yaw: number; kind: number; tilt?: number };

// ------------------------------------------------------------------ Aset
interface Assets {
  sky: THREE.DataTexture;
  ground: Record<"grass" | "dirt" | "rock", { map: THREE.Texture; normal: THREE.Texture }>;
  bark: { map: THREE.Texture; normal: THREE.Texture };
  leafCard: THREE.Texture;
  props: Record<string, { geo: THREE.BufferGeometry; mat: THREE.Material }[]>;
}

const PROPS = ["shrub_02", "shrub_04", "fern_02", "rock_moss_set_01", "boulder_01", "rock_07", "rock_09", "tree_stump_01", "dead_tree_trunk"];
const ALPHA_PROPS = new Set(["shrub_02", "shrub_04", "fern_02"]);
/** Jarak gambar tiap model (m): yang kecil cukup dekat saja — model Poly Haven sangat detail. */
const PROP_RANGE: Record<string, number> = {
  boulder_01: 75,
  rock_moss_set_01: 75,
  dead_tree_trunk: 40,
  tree_stump_01: 45,
  shrub_02: 50,
  shrub_04: 32,
  fern_02: 30,
  rock_07: 28,
  rock_09: 18,
};
const HEAVY_PROPS = new Set(["boulder_01", "rock_moss_set_01", "dead_tree_trunk", "tree_stump_01"]);
const SHADOW_PROPS = new Set(["boulder_01", "rock_moss_set_01", "shrub_02", "tree_stump_01", "dead_tree_trunk"]);

function loadImage(url: string, manager: THREE.LoadingManager): Promise<HTMLImageElement> {
  return new THREE.ImageLoader(manager).loadAsync(url);
}

/** Kartu gumpalan daun: daun foto (dengan alpha) ditempel acak membentuk rumpun — untuk tajuk pohon. */
export async function makeLeafCard(manager: THREE.LoadingManager): Promise<THREE.Texture> {
  const [diff, alpha] = await Promise.all([loadImage(`${ASSETS}/tex/leaves_diff.jpg`, manager), loadImage(`${ASSETS}/tex/leaves_alpha.jpg`, manager)]);
  const W = diff.width;
  const H = diff.height;
  const leaf = document.createElement("canvas");
  leaf.width = W;
  leaf.height = H;
  const lg = leaf.getContext("2d")!;
  lg.drawImage(diff, 0, 0);
  const img = lg.getImageData(0, 0, W, H);
  const a = document.createElement("canvas");
  a.width = W;
  a.height = H;
  const ag = a.getContext("2d")!;
  ag.drawImage(alpha, 0, 0, W, H);
  const ad = ag.getImageData(0, 0, W, H).data;
  for (let i = 0; i < W * H; i++) img.data[i * 4 + 3] = ad[i * 4 + 1];
  lg.putImageData(img, 0, 0);
  // Kotak tiap daun di atlas (perkiraan; sisa hitam dibuang alpha).
  const rects: [number, number, number, number][] = [
    [0, 0, 0.16, 0.42],
    [0.15, 0, 0.18, 0.42],
    [0.34, 0, 0.14, 0.42],
    [0.49, 0, 0.15, 0.42],
    [0.65, 0, 0.18, 0.42],
    [0, 0.56, 0.19, 0.44],
    [0.2, 0.56, 0.17, 0.44],
    [0.39, 0.56, 0.18, 0.44],
  ];
  const S = 1024;
  const card = document.createElement("canvas");
  card.width = S;
  card.height = S;
  const g = card.getContext("2d")!;
  const r = rng(4242);
  for (let i = 0; i < 230; i++) {
    const [rx, ry, rw, rh] = rects[Math.floor(r() * rects.length)];
    const ang = r() * Math.PI * 2;
    const dist = Math.sqrt(r()) * S * 0.36;
    const x = S / 2 + Math.cos(ang) * dist;
    const y = S / 2 + Math.sin(ang) * dist;
    const scale = (0.2 + r() * 0.12) * (S / (rh * H));
    g.save();
    g.translate(x, y);
    g.rotate(ang + Math.PI / 2 + (r() - 0.5) * 1.2);
    // Daun yang digambar duluan lebih gelap (lebih dalam di rumpun).
    g.filter = `brightness(${(0.55 + (i / 230) * 0.6).toFixed(2)}) saturate(${(0.9 + r() * 0.3).toFixed(2)})`;
    g.drawImage(leaf, rx * W, ry * H, rw * W, rh * H, (-rw * W * scale) / 2, -rh * H * scale, rw * W * scale, rh * H * scale);
    g.restore();
  }
  // Piksel transparan diberi warna daun rata-rata (bukan hitam) supaya mipmap tidak menimbulkan tepi abu-abu.
  const px = g.getImageData(0, 0, S, S).data;
  const out = new Uint8Array(px.length);
  for (let i = 0; i < S * S; i++) {
    const al = px[i * 4 + 3];
    if (al > 8) {
      // getImageData sudah tidak premultiplied.
      out[i * 4] = px[i * 4];
      out[i * 4 + 1] = px[i * 4 + 1];
      out[i * 4 + 2] = px[i * 4 + 2];
    } else {
      out[i * 4] = 46;
      out[i * 4 + 1] = 62;
      out[i * 4 + 2] = 24;
    }
    out[i * 4 + 3] = al;
  }
  const tex = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export async function loadProp(id: string, loader: GLTFLoader, texLoader: THREE.TextureLoader) {
  const gltf = await loader.loadAsync(`${ASSETS}/models/${id}/${id}.gltf`);
  gltf.scene.updateMatrixWorld(true);
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
    const mat = m.material as THREE.Material;
    groups.set(mat, [...(groups.get(mat) ?? []), geo]);
  });
  const all = [...groups.values()].flat();
  const box = new THREE.Box3();
  for (const g of all) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  const c = box.getCenter(new THREE.Vector3());
  const out: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  for (const [mat, geos] of groups) {
    const geo = geos.length > 1 ? mergeGeometries(geos)! : geos[0];
    geo.translate(-c.x, -box.min.y, -c.z);
    const std = mat as THREE.MeshStandardMaterial;
    if (ALPHA_PROPS.has(id)) {
      std.alphaMap = await texLoader.loadAsync(`${ASSETS}/models/${id}/textures/${id}_alpha_1k.jpg`);
      std.alphaMap.flipY = false;
      std.alphaTest = 0.5;
      std.transparent = false;
      std.side = THREE.DoubleSide;
    }
    out.push({ geo, mat });
  }
  return out;
}

async function loadAssets(onProgress: (p: number) => void): Promise<Assets> {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => onProgress(total ? loaded / total : 0);
  const texLoader = new THREE.TextureLoader(manager);
  const tex = async (url: string, srgb: boolean) => {
    const t = await texLoader.loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const pair = async (id: string) => ({ map: await tex(`${ASSETS}/tex/${id}_diff.jpg`, true), normal: await tex(`${ASSETS}/tex/${id}_nor.jpg`, false) });
  const gltfLoader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const [sky, grass, dirt, rock, bark, leafCard, ...props] = await Promise.all([
    new HDRLoader(manager).loadAsync(`${ASSETS}/sky.hdr`),
    pair("forrest_ground_01"),
    pair("dirt_floor"),
    pair("rocky_trail"),
    pair("bark_brown_02"),
    makeLeafCard(manager),
    ...PROPS.map((id) => loadProp(id, gltfLoader, texLoader)),
  ]);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  return { sky, ground: { grass, dirt, rock }, bark, leafCard, props: Object.fromEntries(PROPS.map((id, i) => [id, props[i]])) };
}

// ------------------------------------------------------------------ Shader
const TERRAIN_GLSL = /* glsl */ `
uniform sampler2D uField;
uniform float uHalfWorld;
uniform float uCell;
uniform vec2 uOrigin;
vec4 fieldAt(vec2 p) {
  vec2 g = clamp((p - uOrigin + uHalfWorld) / uCell, vec2(0.0), vec2(${(N - 1.001).toFixed(3)}));
  ivec2 i = ivec2(floor(g));
  vec2 f = g - vec2(i);
  vec4 a = texelFetch(uField, i, 0);
  vec4 b = texelFetch(uField, i + ivec2(1, 0), 0);
  vec4 c = texelFetch(uField, i + ivec2(0, 1), 0);
  vec4 d = texelFetch(uField, i + ivec2(1, 1), 0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const GRASS_VERT = /* glsl */ `
attribute vec4 aOffset;
uniform vec2 uCenter;
uniform float uSize;
uniform float uTime;
uniform vec3 uPlayer;
uniform float uFlower;
uniform float uInner;
uniform float uWide;
varying float vT;
varying float vRand;
varying float vShade;
varying vec2 vUv;
varying float vKind;
varying vec2 vWorldXZ;
varying vec3 vNormalW;
${TERRAIN_GLSL}
#include <fog_pars_vertex>
void main() {
  vec2 rel = mod(aOffset.xy - uCenter + uSize * 0.5, uSize) - uSize * 0.5;
  vec2 wp = uCenter + rel;
  vec4 fld = fieldAt(wp);
  float dens = uFlower > 0.5 ? fld.w : fld.y;
  float keep = step(aOffset.z, dens);
  float dist = length(rel);
  float fade = 1.0 - smoothstep(uSize * 0.3, uSize * 0.5, dist);
  // LOD: lapisan jauh kosong di tengah (diisi lapisan dekat yang rapat), helainya lebih lebar.
  if (uInner > 0.0) fade *= smoothstep(uInner, uInner + 3.0, dist);
  float hgt = (uFlower > 0.5 ? mix(0.22, 0.42, aOffset.w) : mix(0.22, 0.72, aOffset.w * aOffset.w) * (0.5 + 0.5 * dens)) * keep * fade;
  // Helai yang tidak tampil (jalan, air, reruntuhan, tepi petak) dibuang total sebelum rasterisasi.
  if (keep * fade < 0.02 || hgt < 0.03) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float ang = fract(aOffset.w * 91.7 + aOffset.z * 13.3) * 6.2831;
  vec3 p = position;
  float t = uv.y;
  p.x *= uFlower > 0.5 ? 1.0 : (0.7 + aOffset.w * 0.6) * uWide;
  p.y = uFlower > 0.5 ? (p.y + hgt) : t * hgt;
  float ca = cos(ang), sa = sin(ang);
  p.xz = mat2(ca, -sa, sa, ca) * p.xz;
  if (uFlower > 0.5) p *= keep * fade;
  float gust = sin(uTime * 0.9 + wp.x * 0.05 + wp.y * 0.03) * 0.5 + 0.5;
  float w = sin(uTime * 1.8 + wp.x * 0.16 + wp.y * 0.1) * 0.5 + sin(uTime * 3.1 + wp.x * 0.47 - wp.y * 0.31) * 0.2;
  vec2 windDir = normalize(vec2(1.0, 0.35));
  float tip = uFlower > 0.5 ? 1.0 : t * t;
  // Sedikit melengkung alami + angin.
  p.xz += vec2(ca, sa) * 0.08 * tip * hgt * (aOffset.z - 0.5) * 4.0;
  p.xz += windDir * (0.05 + 0.18 * gust + 0.1 * w) * tip * max(hgt, 0.25);
  vec2 dp = wp - uPlayer.xz;
  float pd = length(dp);
  float push = (1.0 - smoothstep(0.25, 1.1, pd)) * (1.0 - step(1.6, abs(uPlayer.y - fld.x)));
  p.xz += (dp / max(pd, 0.001)) * push * 0.45 * tip * max(hgt, 0.3);
  p.y *= 1.0 - push * 0.45 * tip;
  vec3 world = vec3(wp.x, fld.x, wp.y) + p;
  vT = t;
  vRand = aOffset.w;
  vShade = fld.z;
  vUv = uv;
  vWorldXZ = wp;
  vNormalW = normalize(vec3(sa, 0.6, -ca));
  vKind = floor(fract(aOffset.z * 7.31) * 4.0);
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const GRASS_FRAG = /* glsl */ `
uniform sampler2D uSceneDepth;
uniform vec2 uGrassRes;
uniform float uSplit;
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uDry;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uAmbient;
uniform sampler2D uGround;
varying float vT;
varying float vRand;
varying float vShade;
varying vec2 vUv;
varying float vKind;
varying vec2 vWorldXZ;
varying vec3 vNormalW;
#include <fog_pars_fragment>
void main() {
  // Pass rumput terpisah (resolusi rendah): tertutup objek yang lebih dekat di depth buffer adegan utama.
  if (uSplit > 0.5 && gl_FragCoord.z > texture2D(uSceneDepth, gl_FragCoord.xy / uGrassRes).r) discard;
  vec3 ground = texture2D(uGround, vWorldXZ / 3.0).rgb;
  vec3 tip = mix(uTip, uDry, smoothstep(0.86, 1.0, vRand) * 0.7);
  vec3 albedo = mix(uBase, tip, smoothstep(0.0, 1.0, vT));
  albedo = mix(albedo, albedo * ground * 2.2, 0.35 * (1.0 - vT));
  float ao = mix(0.35, 1.0, smoothstep(0.0, 0.85, vT));
  vec3 n = normalize(vNormalW);
  float ndl = abs(dot(n, uSunDir)) * 0.6 + 0.4;
  float lit = (1.0 - vShade * 0.7);
  vec3 col = albedo * (uAmbient * ao + uSunColor * ndl * lit * ao);
  // Tembus cahaya di ujung saat melawan matahari.
  vec3 v = normalize(cameraPosition - vec3(vWorldXZ.x, 0.0, vWorldXZ.y));
  float back = pow(max(dot(-v, uSunDir), 0.0), 3.0) * vT * lit;
  col += albedo * uSunColor * back * 0.6;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const FLOWER_FRAG = /* glsl */ `
uniform sampler2D uSceneDepth;
uniform vec2 uGrassRes;
uniform float uSplit;
uniform sampler2D uMap;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
varying float vShade;
varying vec2 vUv;
varying float vKind;
#include <fog_pars_fragment>
void main() {
  if (uSplit > 0.5 && gl_FragCoord.z > texture2D(uSceneDepth, gl_FragCoord.xy / uGrassRes).r) discard;
  vec2 cell = vec2(mod(vKind, 2.0), floor(vKind / 2.0));
  vec4 tex = texture2D(uMap, (vUv + cell) * 0.5);
  if (tex.a < 0.5) discard;
  vec3 col = tex.rgb * (uAmbient + uSunColor * 0.8 * (1.0 - vShade * 0.7));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// ------------------------------------------------------------------ Pohon
/**
 * Geometri pohon. variant 0 = ek berkanopi lebar, 1 = sedang, 2 = muda/ramping, 3 = pinus menjulang.
 * lod 1 = versi jauh yang ringan: tanpa dahan, kartu daun jauh lebih sedikit tapi lebih besar (bentuk tajuk sama).
 */
export function treeGeometry(seed: number, variant: number, lod = 0) {
  if (variant === 3) return pineGeometry(seed, lod);
  const r = rng(seed);
  const wood: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const H = variant === 2 ? 5.5 + r() * 1.5 : 6.5 + r() * 2.5;
  const R = variant === 2 ? 0.22 : 0.3 + r() * 0.1;
  // Batang: melengkung sedikit, akar melebar.
  const trunk = new THREE.CylinderGeometry(R * 0.45, R, H, lod ? 6 : 12, lod ? 4 : 10, true);
  trunk.translate(0, H / 2, 0);
  const pos = trunk.getAttribute("position");
  const bendA = r() * Math.PI * 2;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const flare = 1 + Math.max(0, 1 - y / 0.9) ** 2 * 0.8;
    const bend = Math.sin((y / H) * Math.PI * 0.8) * 0.35;
    pos.setXYZ(i, pos.getX(i) * flare + Math.cos(bendA) * bend, y, pos.getZ(i) * flare + Math.sin(bendA) * bend);
  }
  const uv = trunk.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * H * 0.6);
  trunk.computeVertexNormals();
  wood.push(trunk);
  const crown = new THREE.Vector3(Math.cos(bendA) * 0.3, H * 0.92, Math.sin(bendA) * 0.3);
  const centers: { c: THREE.Vector3; rad: number }[] = [{ c: crown.clone().add(new THREE.Vector3(0, 0.6, 0)), rad: 2.2 }];
  const nb = variant === 1 ? 5 : 7;
  for (let b = 0; b < nb; b++) {
    const a = (b / nb) * Math.PI * 2 + r() * 0.6;
    const y0 = H * (0.45 + r() * 0.4);
    const len = (variant === 1 ? 1.6 : 2.4) + r() * 1.4;
    const dir = new THREE.Vector3(Math.cos(a), 0.55 + r() * 0.5, Math.sin(a)).normalize();
    const br = new THREE.CylinderGeometry(R * 0.12, R * 0.32, len, 7, 1, true);
    br.translate(0, len / 2, 0);
    br.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const start = new THREE.Vector3(Math.cos(bendA) * 0.25 * (y0 / H), y0, Math.sin(bendA) * 0.25 * (y0 / H));
    br.translate(start.x, start.y, start.z);
    const buv = br.getAttribute("uv");
    for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i), buv.getY(i) * len * 0.6);
    if (lod) br.dispose();
    else wood.push(br);
    centers.push({ c: start.clone().addScaledVector(dir, len * 0.9), rad: 1.5 + r() * 0.6 });
  }
  // Kartu daun di sekitar ujung dahan & pucuk; normal menghadap keluar tajuk (cahaya lembut).
  const canopyC = new THREE.Vector3();
  centers.forEach((c) => canopyC.add(c.c));
  canopyC.divideScalar(centers.length);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const { c, rad } of centers) {
    const cards = lod ? 11 : variant === 1 ? 70 : 85;
    for (let k = 0; k < cards; k++) {
      const off = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize().multiplyScalar(Math.cbrt(r()) * rad * (lod ? 0.75 : 1));
      const p = c.clone().add(off);
      const size = (0.95 + r() * 0.6) * (lod ? 2.5 : 1);
      const card = new THREE.PlaneGeometry(size, size);
      e.set((r() - 0.5) * Math.PI, r() * Math.PI * 2, (r() - 0.5) * Math.PI);
      q.setFromEuler(e);
      card.applyQuaternion(q);
      card.translate(p.x, p.y, p.z);
      const n = p.clone().sub(canopyC).normalize().lerp(new THREE.Vector3(0, 1, 0), 0.35).normalize();
      const nrm = card.getAttribute("normal");
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, n.x, n.y, n.z);
      leaves.push(card);
    }
  }
  return { wood: mergeGeometries(wood)!, leaves: mergeGeometries(leaves)!, height: H };
}

/** Pinus: batang lurus tinggi + tingkatan dahan berdaun yang mengecil ke pucuk (kerucut berlapis). */
function pineGeometry(seed: number, lod = 0) {
  const r = rng(seed);
  const wood: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const H = 9 + r() * 3;
  const R = 0.26;
  const trunk = new THREE.CylinderGeometry(R * 0.3, R, H, lod ? 6 : 10, lod ? 2 : 6, true);
  trunk.translate(0, H / 2, 0);
  const pos = trunk.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const flare = 1 + Math.max(0, 1 - y / 0.8) ** 2 * 0.7;
    pos.setXYZ(i, pos.getX(i) * flare, y, pos.getZ(i) * flare);
  }
  const uv = trunk.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * H * 0.6);
  trunk.computeVertexNormals();
  wood.push(trunk);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const tiers = lod ? 6 : 10;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const y = H * (0.24 + 0.76 * t);
    const rad = (1 - t) * 2.7 + 0.35;
    const cards = lod ? Math.round(2 + rad * 1.6) : Math.round(9 + rad * 11);
    for (let c = 0; c < cards; c++) {
      const a = (c / cards) * Math.PI * 2 + r() * 0.8;
      const d = rad * (0.35 + 0.6 * r());
      const size = lod ? (0.8 + rad * 0.32 + r() * 0.3) * 2.1 : 0.62 + rad * 0.2 + r() * 0.25;
      const card = new THREE.PlaneGeometry(size, size);
      // Dahan pinus: kartu hampir mendatar, menjuntai ke bawah di ujungnya.
      e.set(-Math.PI / 2 + 0.3 + r() * 0.7, -a + Math.PI / 2 + (r() - 0.5) * 0.6, (r() - 0.5) * 0.9, "YXZ");
      q.setFromEuler(e);
      card.applyQuaternion(q);
      card.translate(Math.cos(a) * d, y - d * 0.28 + (r() - 0.5) * 0.4, Math.sin(a) * d);
      const n = new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize();
      const nrm = card.getAttribute("normal");
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, n.x, n.y, n.z);
      leaves.push(card);
    }
  }
  // Pucuk.
  for (let c = 0; c < (lod ? 2 : 5); c++) {
    const card = new THREE.PlaneGeometry(0.9, 1.3);
    card.rotateY((c / 5) * Math.PI);
    card.translate(0, H + 0.35, 0);
    leaves.push(card);
  }
  return { wood: mergeGeometries(wood)!, leaves: mergeGeometries(leaves)!, height: H };
}

/**
 * fade (opsional): jarak kamera→karakter (m). Daun yang lebih dekat ke kamera daripada karakter dibuat tembus
 * (dither) supaya kanopi hutan lebat tidak menutupi layar saat kamera rendah.
 */
export function windMaterial<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: T, time: { value: number }, strength: number, minY: number, fade?: { value: number }): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    if (fade) {
      shader.uniforms.uCamFade = fade;
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uCamFade;").replace(
        "#include <alphatest_fragment>",
        `#include <alphatest_fragment>
        {
          float camD = length(vViewPosition);
          float keep = smoothstep(uCamFade - 2.4, uCamFade - 1.0, camD);
          if (keep < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > keep) discard;
        }`,
      );
    }
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 iw = instanceMatrix[3].xz;
      #else
        vec2 iw = vec2(0.0);
      #endif
      float sw = max(0.0, position.y - ${minY.toFixed(2)}) * ${strength.toFixed(3)};
      transformed.x += (sin(uTime * 1.3 + iw.x * 0.21 + position.y * 0.4) + sin(uTime * 3.7 + position.z * 2.0) * 0.25) * sw;
      transformed.z += (sin(uTime * 1.1 + iw.y * 0.17 + position.x * 0.5) + sin(uTime * 4.1 + position.x * 2.0) * 0.25) * sw * 0.6;`,
    );
  };
  return mat;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ Dunia
export function createWorld(canvas: HTMLCanvasElement, config: CharacterConfig, options: WorldOptions = {}): World {
  const quality = options.quality ?? "high";
  const lite = quality !== "high";
  const low = quality === "low";
  // ---- Peta yang dimuat: medan, isi & monster hanya untuk wilayah peta ini.
  const mapId: MapId = options.map ?? "plaza";
  setMapFrame(mapId);
  const isPlaza = mapId === "plaza";
  /** Tema dunia: langit, kabut, cahaya, tanah, cuaca. */
  const B = BIOMES[mapId];
  const bypass = !!options.bypassLevel;
  let myLevel = options.level ?? 1;
  /** Jumlah objek per kualitas: [low, medium, high]. */
  const byQ = (l: number, m: number, h: number) => (low ? l : lite ? m : h);
  const maxRatio = Math.min(window.devicePixelRatio || 1, byQ(0.8, 1.25, 1.5));
  const minRatio = byQ(0.5, 0.6, 0.6);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: low ? "default" : "high-performance" });
  renderer.setPixelRatio(maxRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = B.exposure;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  // Kabut sewarna dasar kubah langit dunia ini → bukit jauh menyatu dengan cakrawala.
  const haze = new THREE.Color(B.fog);
  scene.background = haze.clone();
  scene.fog = new THREE.FogExp2(haze.clone(), B.fogDensity);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 3000);
  const time = { value: 0 };
  let active = true;
  let ready = false;
  let progressWorld = 0;
  let progressChar = 0;
  const report = () => options.onLoading?.(ready && asm ? null : progressWorld * 0.5 + progressChar * 0.5);

  // ---- Medan (data)
  const paths = makePaths();
  const heights = new Float32Array(N * N);
  const pathD = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x = OX - HALF + ix * CELL;
      const z = OZ - HALF + iz * CELL;
      // Lantai plaza dihitung sebagai "jalan" (tanpa rumput, warna tanah jalan).
      const d = Math.min(distToPaths(paths, x, z), Math.max(0, Math.hypot(x - PLAZA.x, z - PLAZA.y) - (PLAZA_R - 0.5)));
      pathD[iz * N + ix] = d;
      // Jalan sedikit cekung; di sungai jalan tidak menimbun alur (air mengalir di bawah jembatan).
      // Kota benteng: dataran batu rata presisi (tanpa cekungan jalan) → lantai batu & kaki NPC/pemain pas di permukaan.
      const inCity = isPlaza && octDist(x - PLAZA.x, z - PLAZA.y) < CITADEL_APOTHEM + 2;
      heights[iz * N + ix] = rawHeight(x, z) - (inCity ? 0 : (1 - smoothstep(0.6, 2.2, d)) * 0.12 * (1 - riverMask(x, z)));
    }
  }
  const field: Field = { heights };
  const data = new Float32Array(N * N * 4);
  const fieldTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  fieldTex.magFilter = THREE.NearestFilter;
  fieldTex.minFilter = THREE.NearestFilter;
  const fieldUniforms = { uField: { value: fieldTex }, uHalfWorld: { value: HALF }, uCell: { value: CELL }, uOrigin: { value: new THREE.Vector2(OX, OZ) } };

  // ---- Penempatan
  const obstacles: Obstacle[] = [];
  const rand = rng(20261207);
  const free = (x: number, z: number, gap: number) => obstacles.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r + gap) ** 2);
  /** Jembatan yang bisa dipijak: pusat, arah sepanjang jembatan, setengah panjang & tinggi ujung-ujungnya. */
  interface Bridge {
    cx: number;
    cz: number;
    dx: number;
    dz: number;
    half: number;
    hA: number;
    hB: number;
  }
  const bridges: Bridge[] = [];
  const BRIDGE_HALF_W = 1.55;
  const ARCH = 0.45;
  const deckY = (b: Bridge, t: number) => THREE.MathUtils.lerp(b.hA, b.hB, (t + b.half) / (2 * b.half)) + ARCH * (1 - (t / b.half) ** 2);
  /** Tangga & undakan yang bisa dipijak (diisi kota benteng setelah dibangun). */
  const stairs: Stair[] = [];
  /** Tinggi pijakan: tanah, papan jembatan, atau tangga/undakan bila berada di atasnya. */
  const walkHeight = (x: number, z: number) => {
    let h = heightAt(field, x, z);
    for (const s of stairs) {
      const rx = x - s.cx;
      const rz = z - s.cz;
      const t = rx * s.dx + rz * s.dz;
      if (Math.abs(t) > s.half || Math.abs(-rx * s.dz + rz * s.dx) > s.halfW) continue;
      h = Math.max(h, s.h0 + (s.h1 - s.h0) * ((t + s.half) / (2 * s.half)));
    }
    for (const b of bridges) {
      const rx = x - b.cx;
      const rz = z - b.cz;
      const t = rx * b.dx + rz * b.dz;
      const sd = -rx * b.dz + rz * b.dx;
      if (Math.abs(t) <= b.half && Math.abs(sd) <= BRIDGE_HALF_W) h = Math.max(h, deckY(b, t) + 0.05);
    }
    return h;
  };
  /** Di atas papan salah satu jembatan? */
  const onBridge = (x: number, z: number) =>
    bridges.some((b) => {
      const rx = x - b.cx;
      const rz = z - b.cz;
      return Math.abs(rx * b.dx + rz * b.dz) <= b.half && Math.abs(-rx * b.dz + rz * b.dx) <= BRIDGE_HALF_W + 0.2;
    });
  /** Jurang kabut (Abyss), retakan gletser (Frostpeak) & sungai lava (Ignis) tidak bisa dilewati — kecuali lewat jembatan. */
  const hazard = (x: number, z: number) => {
    if (mapId === "crater" && chasmMask(x, z) > 0.06) return !onBridge(x, z);
    if (mapId === "frost" && crevasseMask(x, z) > 0.06) return !onBridge(x, z);
    if (mapId === "ignis" && lavaMask(x, z) > 0.5) return !onBridge(x, z);
    return false;
  };
  const gateSpots = gatePoints(mapId);
  /** Area depan gerbang portal bebas pohon & batu (kamera & jalan pemain tidak terhalang). */
  const nearGate = (x: number, z: number, r = 13) => gateSpots.some((g) => Math.hypot(g.x - x, g.z - z) < r);
  /**
   * Sanctuary Outskirts: titik sarang monster dipilih DULU (deterministik) lalu hutan dibiarkan terbuka di
   * sekitarnya — arena memakai titik yang sama, jadi monster selalu berada di lapangan terbuka, bukan di semak.
   */
  const campSpots: { x: number; z: number }[] = [];
  if (isPlaza) {
    const cr = rng(5521);
    for (let tries = 0; tries < 4000 && campSpots.length < 70; tries++) {
      const a = cr() * Math.PI * 2;
      const d = SAFE_R + 14 + Math.sqrt(cr()) * (PLAY_R - SAFE_R - 24);
      const x = PLAZA.x + Math.cos(a) * d;
      const z = PLAZA.y + Math.sin(a) * d;
      if (!insideEdge(x, z, 12) || riverMask(x, z) > 0 || Math.abs(x - riverX(z)) < RIVER_W + 6 || distToPaths(paths, x, z) < 6) continue;
      if (!landmarkClear(x, z, 8) || nearGate(x, z, 22) || campSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 24)) continue;
      campSpots.push({ x, z });
    }
  }
  const trees: Placed[] = [];
  // Hutan Sanctuary Outskirts jauh lebih lebat (dengan level-of-detail: pohon jauh memakai versi ringan).
  const treeTarget = Math.round((isPlaza ? byQ(900, 1400, 1800) : byQ(120, 170, 230)) * B.trees);
  /** Grid 8 m untuk cek jarak antarpohon dengan cepat (ribuan pohon). */
  const treeGrid = new Map<number, Placed[]>();
  const tKey = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
  const treeGap = (x: number, z: number, gap: number) => {
    const cx = Math.floor(x / 8);
    const cz = Math.floor(z / 8);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const t of treeGrid.get(tKey(cx + a, cz + b)) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (0.42 * t.s + gap) ** 2) return false;
    return true;
  };
  for (let tries = 0; tries < (isPlaza ? 90000 : 24000) && trees.length < treeTarget; tries++) {
    const x = OX + (rand() - 0.5) * 2 * (PLAY_R * 1.14 + 22);
    const z = OZ + (rand() - 0.5) * 2 * (PLAY_R * 1.14 + 22);
    const r = Math.hypot(x - OX, z - OZ);
    const er = edgeR(x, z);
    if (r > er + 22) continue;
    // Di dalam tembok kota benteng: tanpa pohon liar (taman diatur plazaDecor).
    if (isPlaza && octDist(x - PLAZA.x, z - PLAZA.y) < CITADEL_APOTHEM + 8) continue;
    if (riverMask(x, z) > 0 || craterMask(x, z) > 0.2 || lavaMask(x, z) > 0 || distToPaths(paths, x, z) < (isPlaza ? 7 : 4) || Math.hypot(x - SPAWN.x, z - SPAWN.y) < 36 || !landmarkClear(x, z) || nearGate(x, z, 20)) continue;
    const zone = realmAt(x, z);
    const forest = fbm(x * 0.02 + 7, z * 0.02 - 3, 3, 4);
    if (isPlaza) {
      // Tepian sungai: pohon boleh rapat sampai bibir air, tapi tidak di dalam alur.
      if (Math.abs(x - riverX(z)) < RIVER_W + 2.5) continue;
      // Lapangan sarang monster tetap terbuka.
      if (campSpots.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 11 * 11)) continue;
      // Hutan rapat hampir di mana-mana; padang rumput hanya di kantong kecil (noise rendah) & dekat tembok kota.
      const wall = octDist(x - PLAZA.x, z - PLAZA.y) - CITADEL_APOTHEM;
      const need = 0.3 + 0.25 * (1 - smoothstep(14, 46, wall));
      if (r < er - 8 && forest < need + rand() * 0.1) continue;
      const dense = smoothstep(0.38, 0.62, forest);
      if (!treeGap(x, z, r > er - 6 ? 2.2 : THREE.MathUtils.lerp(4.2, 2.3, dense))) continue;
      if (!free(x, z, 1.4)) continue;
      // Variasi: ek raksasa berkanopi lebar, pinus menjulang, pohon sedang, pohon muda.
      const roll = rand();
      const kind = roll < 0.3 ? 0 : roll < 0.58 ? 3 : roll < 0.82 ? 1 : 2;
      const [s0, s1] = kind === 0 ? [1.25, 1.8] : kind === 3 ? [1.0, 1.6] : kind === 1 ? [0.95, 1.35] : [0.8, 1.0];
      const s = s0 + rand() ** 1.4 * (s1 - s0);
      const t: Placed = { x, z, s, yaw: rand() * Math.PI * 2, kind };
      trees.push(t);
      const k = tKey(Math.floor(x / 8), Math.floor(z / 8));
      const cell = treeGrid.get(k);
      if (cell) cell.push(t);
      else treeGrid.set(k, [t]);
      obstacles.push({ x, z, r: 0.42 * s });
      continue;
    }
    // Hutan utara rapat; reruntuhan & padang jarang.
    const need = zone === "woods" ? 0.12 : zone === "ruins" ? 0.66 : 0.54;
    if (r < er - 8 && forest < need + rand() * 0.12) continue;
    if (Math.abs(x - FORT.x) < 28 && Math.abs(z - FORT.z) < 28) continue;
    if (!free(x, z, r > er - 6 ? 3.5 : zone === "woods" ? 2.6 : 5)) continue;
    const kind = rand() < 0.5 ? 0 : rand() < 0.5 ? 1 : 2;
    // Pohon besar (±2,5–4× tinggi karakter), di hutan utara lebih raksasa.
    const s = (0.85 + rand() * 0.45) * (zone === "woods" ? 1.6 : 1.3);
    trees.push({ x, z, s, yaw: rand() * Math.PI * 2, kind });
    obstacles.push({ x, z, r: 0.42 * s });
  }
  // Semak, pakis, batu, tunggul, kayu tumbang.
  const props: Record<string, Placed[]> = Object.fromEntries(PROPS.map((id) => [id, [] as Placed[]]));
  const scatter = (id: string, count: number, opts: { s: [number, number]; r: number; nearTree?: boolean; gap?: number; tilt?: number }) => {
    for (let tries = 0; tries < count * 40 && props[id].length < count; tries++) {
      let x: number;
      let z: number;
      if (opts.nearTree && trees.length && rand() < 0.75) {
        const t = trees[Math.floor(rand() * trees.length)];
        const a = rand() * Math.PI * 2;
        const d = 1.5 + rand() * 4;
        x = t.x + Math.cos(a) * d;
        z = t.z + Math.sin(a) * d;
      } else {
        x = OX + (rand() - 0.5) * 2 * (PLAY_R * 1.1);
        z = OZ + (rand() - 0.5) * 2 * (PLAY_R * 1.1);
      }
      if (!insideEdge(x, z, 4) || !landmarkClear(x, z) || nearGate(x, z, 8) || (isPlaza && octDist(x - PLAZA.x, z - PLAZA.y) < CITADEL_APOTHEM + 6) || riverMask(x, z) > 0.3 || craterMask(x, z) > 0.4 || lavaMask(x, z) > 0 || distToPaths(paths, x, z) < 2.2 || Math.hypot(x - SPAWN.x, z - SPAWN.y) < 32) continue;
      if (campSpots.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 8 * 8)) continue;
      const s = opts.s[0] + rand() * (opts.s[1] - opts.s[0]);
      if (opts.r > 0 && !free(x, z, opts.gap ?? 0.5)) continue;
      props[id].push({ x, z, s, yaw: rand() * Math.PI * 2, kind: 0, tilt: opts.tilt });
      if (opts.r > 0) obstacles.push({ x, z, r: opts.r * s });
    }
  };
  // Tanah tandus (salju, basalt, obsidian): tanpa semak & pakis; batu lebih banyak.
  const rockK = B.shrubs ? 1 : 1.5;
  // Sanctuary Outskirts (peta ±600 m, hutan lebat): lantai hutan jauh lebih kaya — batu berlumut, tunggul,
  // batang tumbang, semak & pakis. Model hanya digambar dekat karakter (cullProps), jadi jumlah aman untuk FPS.
  const U = isPlaza ? 1 : 0;
  // Batu besar & batang tumbang = model sangat detail (60–100 rb segitiga) → ditambah secukupnya saja.
  scatter("boulder_01", Math.round(byQ(14, 20, 30) * rockK * (U ? 2.2 : 1)), { s: [0.8, 2.4], r: 0.75, gap: 1 });
  scatter("rock_moss_set_01", byQ(4, 6, 10) * (U ? 3 : 1), { s: [0.7, 1.6], r: 1.2, gap: 1, nearTree: !!U });
  scatter("rock_07", 40 * (U ? 3 : 1), { s: [3, 9], r: 0.11 });
  scatter("rock_09", 30 * (U ? 3 : 1), { s: [8, 20], r: 0.05 });
  scatter("tree_stump_01", U ? 40 : 9, { s: [0.8, 1.3], r: 0.55, nearTree: true });
  scatter("dead_tree_trunk", U ? 22 : 7, { s: [0.9, 1.4], r: 0, nearTree: true });
  if (B.shrubs) {
    scatter("shrub_02", byQ(16, 30, 50) * (U ? 5 : 1), { s: [0.6, 1.2], r: 0.7, nearTree: true });
    scatter("shrub_04", byQ(16, 30, 50) * (U ? 4 : 1), { s: [2, 3.6], r: 0, nearTree: true });
    scatter("fern_02", byQ(30, 60, 110) * (U ? 5 : 1), { s: [0.9, 1.7], r: 0, nearTree: true });
  }

  // ---- Data shader: tinggi, rumput, teduh, bunga
  /** Arah matahari/bulan dunia ini. */
  const sunDirPre = new THREE.Vector3(...B.sunDir).normalize();
  const bakeField = (sunDir: THREE.Vector3) => {
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = OX - HALF + ix * CELL;
        const z = OZ - HALF + iz * CELL;
        const h = heights[i];
        let grass = smoothstep(1.0, 2.6, pathD[i]) * (1 - (1 - smoothstep(0.15, 0.6, h)) * riverMask(x, z));
        grass *= 0.45 + 0.55 * smoothstep(0.25, 0.65, fbm(x * 0.05, z * 0.05, 3, 21));
        grass *= 1 - craterMask(x, z);
        // Tidak ada rumput di dasar & tepi sungai yang terendam.
        if (Math.abs(x - riverX(z)) < RIVER_W + 10) grass *= smoothstep(0.15, 0.6, h);
        // Rumput hanya di tanah hijau (hutan & padang), bukan di lantai pasir/batu reruntuhan.
        if (realmAt(x, z) === "ruins") grass = 0;
        // Kota benteng berlantai batu penuh: tanpa rumput di dalam tembok.
        if (isPlaza && octDist(x - PLAZA.x, z - PLAZA.y) < CITADEL_APOTHEM + 1) grass = 0;
        grass *= B.grass;
        const flowers = grass * smoothstep(0.6, 0.75, fbm(x * 0.045 + 13, z * 0.045 - 5, 3, 33)) * 0.35 * B.flowers;
        data.set([h, grass, 0, flowers], i * 4);
      }
    }
    const off = new THREE.Vector2(-sunDir.x, -sunDir.z).multiplyScalar(1 / Math.max(sunDir.y, 0.3));
    const stamp = (cx: number, cz: number, rad: number, strength: number) => {
      for (let iz = Math.max(0, Math.floor((cz - OZ - rad + HALF) / CELL)); iz <= Math.min(N - 1, Math.ceil((cz - OZ + rad + HALF) / CELL)); iz++) {
        for (let ix = Math.max(0, Math.floor((cx - OX - rad + HALF) / CELL)); ix <= Math.min(N - 1, Math.ceil((cx - OX + rad + HALF) / CELL)); ix++) {
          const dd = Math.hypot(OX - HALF + ix * CELL - cx, OZ - HALF + iz * CELL - cz) / rad;
          const i = (iz * N + ix) * 4;
          data[i + 2] = Math.max(data[i + 2], (1 - smoothstep(0.4, 1, dd)) * strength);
        }
      }
    };
    for (const t of trees) stamp(t.x + off.x * 5 * t.s, t.z + off.y * 5 * t.s, 3.4 * t.s, 0.85);
    for (const id of ["shrub_02", "boulder_01", "rock_moss_set_01"]) for (const p of props[id]) stamp(p.x + off.x * p.s, p.z + off.y * p.s, 1.3 * p.s, 0.6);
    for (const id of ["boulder_01", "rock_moss_set_01", "tree_stump_01"]) {
      for (const p of props[id]) {
        const rad = p.s * 1.1;
        for (let iz = Math.max(0, Math.floor((p.z - OZ - rad + HALF) / CELL)); iz <= Math.min(N - 1, Math.ceil((p.z - OZ + rad + HALF) / CELL)); iz++)
          for (let ix = Math.max(0, Math.floor((p.x - OX - rad + HALF) / CELL)); ix <= Math.min(N - 1, Math.ceil((p.x - OX + rad + HALF) / CELL)); ix++) {
            const i = (iz * N + ix) * 4;
            data[i + 1] *= 0.3;
            data[i + 3] = 0;
          }
      }
    }
    fieldTex.needsUpdate = true;
  };
  bakeField(sunDirPre);

  // ---- Bobot material tanah (warna titik: r = jalan, g = batu, b = lumpur/pasir)
  const splat = (x: number, z: number, h: number, slope: number, pd: number) => {
    const r = Math.hypot(x, z);
    const dirt = 1 - smoothstep(0.9, 2.1, pd);
    const rock = Math.max(smoothstep(0.9, 1.8, slope), smoothstep(150, 260, r) * smoothstep(0.35, 0.9, slope + (h > 140 ? 1 : 0)));
    const mud = (1 - smoothstep(0.0, 0.9, h)) * (1 - smoothstep(RIVER_W + 2, RIVER_W + 9, Math.abs(x - riverX(z))));
    return [dirt, rock, mud] as const;
  };
  const groundMesh = (() => {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, N - 1, N - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    const col = new Float32Array(pos.count * 3);
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = OX - HALF + ix * CELL;
        const z = OZ - HALF + iz * CELL;
        pos.setY(i, heights[i]);
        const sx = heights[iz * N + Math.min(N - 1, ix + 1)] - heights[iz * N + Math.max(0, ix - 1)];
        const sz = heights[Math.min(N - 1, iz + 1) * N + ix] - heights[Math.max(0, iz - 1) * N + ix];
        const [d, r, m] = splat(x, z, heights[i], Math.hypot(sx, sz) / (2 * CELL) * 2, pathD[i]);
        col.set([d, r, m], i * 3);
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.translate(OX, 0, OZ);
    return g;
  })();
  const farMesh = (() => {
    const R = 1400;
    const seg = byQ(120, 160, 240);
    const g = new THREE.PlaneGeometry(R * 2, R * 2, seg, seg);
    g.rotateX(-Math.PI / 2);
    g.translate(OX, 0, OZ);
    const pos = g.getAttribute("position");
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const inside = Math.abs(x - OX) < HALF - 2 && Math.abs(z - OZ) < HALF - 2;
      pos.setY(i, inside ? rawHeight(x, z) - 3 : farHeight(x, z));
    }
    g.computeVertexNormals();
    const nor = g.getAttribute("normal");
    for (let i = 0; i < pos.count; i++) {
      const slope = Math.sqrt(1 - Math.min(1, nor.getY(i) ** 2)) / Math.max(nor.getY(i), 0.1);
      const [, r] = splat(pos.getX(i), pos.getZ(i), pos.getY(i), slope, 99);
      col.set([0, r, 0], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  })();

  // ---- Rumput & bunga (petak yang selalu mengikuti karakter)
  // Rumput LOD: petak dekat rapat + petak jauh jarang (helai lebar). Dulu satu petak besar 120 rb helai
  // di kualitas tinggi (±1 juta titik/frame) → sangat berat. Petak juga digeser ke arah pandang kamera.
  const grassSize = byQ(32, 40, 44);
  const nearSize = byQ(18, 22, 22);
  const GRASS_FAR = 110;
  const lightU = {
    uSunColor: { value: new THREE.Color(B.sun).multiplyScalar(B.sunIntensity * 0.6) },
    uSunDir: { value: sunDirPre.clone() },
    uAmbient: { value: new THREE.Color(B.ambient).multiplyScalar(0.95) },
  };
  const fieldMats: THREE.ShaderMaterial[] = [];
  const grassFwd = new THREE.Vector3();
  // Rumput & bunga dirender di pass terpisah beresolusi rendah (layer 1) — objek lain tetap tajam.
  const GRASS_LAYER = 1;
  const splitU = { uSceneDepth: { value: null as THREE.Texture | null }, uGrassRes: { value: new THREE.Vector2(1, 1) }, uSplit: { value: 0 } };
  const makeField = (
    geo: THREE.BufferGeometry,
    count: number,
    frag: string,
    flower: boolean,
    extra: Record<string, THREE.IUniform>,
    lod: { size?: number; inner?: number; wide?: number } = {},
  ) => {
    const size = lod.size ?? grassSize;
    const ig = new THREE.InstancedBufferGeometry();
    ig.index = geo.index;
    ig.setAttribute("position", geo.getAttribute("position"));
    ig.setAttribute("uv", geo.getAttribute("uv"));
    const off = new Float32Array(count * 4);
    const r = rng(flower ? 77 : 33);
    for (let i = 0; i < count; i++) off.set([r() * size, r() * size, r(), r()], i * 4);
    ig.setAttribute("aOffset", new THREE.InstancedBufferAttribute(off, 4));
    ig.instanceCount = count;
    const mat = new THREE.ShaderMaterial({
      vertexShader: GRASS_VERT,
      fragmentShader: frag,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uCenter: { value: new THREE.Vector2() },
          uSize: { value: size },
          uPlayer: { value: new THREE.Vector3() },
          uFlower: { value: flower ? 1 : 0 },
          uInner: { value: lod.inner ?? 0 },
          uWide: { value: lod.wide ?? 1 },
        },
      ]),
    });
    Object.assign(mat.uniforms, fieldUniforms, lightU, extra, splitU, { uTime: time });
    mat.userData.ahead = nearSize * 0.18; // geser petak ke depan kamera (sama untuk semua lapisan → cincin LOD pas)
    const mesh = new THREE.Mesh(ig, mat);
    mesh.frustumCulled = false;
    mesh.layers.set(GRASS_LAYER);
    scene.add(mesh);
    fieldMats.push(mat);
    return mat;
  };
  /** Rumpun 3 helai pipih meruncing yang melengkung keluar (diputar 120° satu sama lain). */
  const clumpGeo = (seg: number) => {
    const one = bladeGeo(seg);
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const g = one.clone();
      const pa = g.getAttribute("position");
      const a = k * 2.094 + 0.3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i);
        const t = pa.getY(i);
        const z = 0.11 * t * t + 0.02; // melengkung keluar
        pa.setXYZ(i, x * ca - z * sa, t, x * sa + z * ca);
      }
      parts.push(g);
    }
    const merged = mergeGeometries(parts)!;
    one.dispose();
    for (const p of parts) p.dispose();
    return merged;
  };
  const bladeGeo = (seg: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const w = 0.065 * (1 - Math.pow(t, 1.3));
      if (i < seg) {
        pos.push(-w / 2, t, 0, w / 2, t, 0);
        uv.push(0, t, 1, t);
      } else {
        pos.push(0, 1, 0);
        uv.push(0.5, 1);
      }
    }
    for (let i = 0; i < seg - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const last = (seg - 1) * 2;
    idx.push(last, last + 1, last + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  const groundU = { uGround: { value: new THREE.Texture() } };
  const grassColors = {
    uBase: { value: new THREE.Color(B.grassBase) },
    uTip: { value: new THREE.Color(B.grassTip) },
    uDry: { value: new THREE.Color(B.grassDry) },
    ...groundU,
  };
  // Dekat: rapat (kerapatan sama seperti dulu), 3 ruas. Jauh: jarang, 2 ruas, helai 2,2× lebih lebar.
  // Rumput sengaja tidak ikut naik di kualitas Tinggi (paling berat di layar beresolusi tinggi): sama dengan Sedang.
  // Tiap instans = rumpun 3 helai → jumlah instans dibagi ±2,3 supaya beban tetap sama.
  // Dunia tanpa rumput (salju, basalt, obsidian) → petak rumput tidak dibuat sama sekali (hemat GPU).
  if (B.grass > 0) {
    makeField(clumpGeo(3), byQ(3000, 5600, 5600), GRASS_FRAG, false, grassColors, { size: nearSize });
    makeField(clumpGeo(2), byQ(1500, 3000, 3000), GRASS_FRAG, false, grassColors, { size: grassSize, inner: nearSize * 0.5 - 3.5, wide: 2.2 });
    // Lapisan sangat jauh (radius ±55 m, memudar halus mulai ±33 m): jarang tapi rumpunnya lebar, jadi
    // tanah di depan mata tidak pernah tiba-tiba botak saat kamera rendah memandang ke kejauhan.
    makeField(clumpGeo(2), byQ(2200, 4200, 4200), GRASS_FRAG, false, grassColors, { size: GRASS_FAR, inner: grassSize * 0.5 - 3.5, wide: 3.6 });
  }
  const flowerTex = canvasTexture(256, 256, (g) => {
    const kinds: [string, string, number][] = [
      ["#f4f1e8", "#e3b23c", 7],
      ["#e9d36a", "#b07a24", 9],
      ["#d8d2ef", "#e8d27a", 6],
      ["#f6f3ea", "#d9a634", 12],
    ];
    kinds.forEach(([petal, center, n], k) => {
      const cx = (k % 2) * 128 + 64;
      const cy = Math.floor(k / 2) * 128 + 64;
      g.fillStyle = petal;
      for (let p = 0; p < n; p++) {
        const a = (p / n) * Math.PI * 2;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 16, 6, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = center;
      g.beginPath();
      g.arc(cx, cy, 9, 0, Math.PI * 2);
      g.fill();
    });
  });
  flowerTex.flipY = false;
  const flowerGeo = (() => {
    const a = new THREE.PlaneGeometry(0.12, 0.12);
    a.rotateX(-Math.PI / 2 + 0.4);
    const b = new THREE.PlaneGeometry(0.12, 0.12);
    b.rotateX(-Math.PI / 2 - 0.4);
    b.rotateY(Math.PI / 2);
    return mergeGeometries([a, b])!;
  })();
  if (B.flowers > 0) makeField(flowerGeo, byQ(1000, 2500, 2500), FLOWER_FRAG, true, { uMap: { value: flowerTex } });

  // ---- Cahaya
  const sun = new THREE.DirectionalLight(B.sun, B.sunIntensity);
  sun.castShadow = !low;
  sun.shadow.radius = 4; // bayangan lebih lembut
  const hemi = new THREE.HemisphereLight(B.hemiSky, B.hemiGround, B.hemiIntensity);
  scene.add(hemi);
  sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -30;
  sc.right = 30;
  sc.top = 30;
  sc.bottom = -30;
  sc.near = 1;
  sc.far = 220;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const sunDir = sunDirPre.clone();

  // ---- Properti kecil: papan nama, pagar, dermaga (pakai kayu bertekstur nanti)
  const wood = new THREE.MeshStandardMaterial({ color: "#8a6a4a", roughness: 0.85 });
  if (isPlaza) {
    const sign = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), wood);
    post.position.y = 0.8;
    const boardTex = canvasTexture(512, 192, (g) => {
      g.fillStyle = "#8f6a45";
      g.fillRect(0, 0, 512, 192);
      g.strokeStyle = "rgba(50,30,12,0.35)";
      for (let y = 12; y < 192; y += 9) {
        g.beginPath();
        g.moveTo(0, y + Math.sin(y) * 3);
        g.bezierCurveTo(170, y - 4, 340, y + 5, 512, y + Math.cos(y) * 3);
        g.stroke();
      }
      g.fillStyle = "#2b1a0e";
      g.font = "600 92px Georgia, serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("KINFOLK", 256, 100);
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.56, 0.07), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.8 }), wood]);
    board.position.y = 1.45;
    sign.add(post, board);
    sign.traverse((o) => (o.castShadow = true));
    const sx = SPAWN.x + 3;
    const sz = SPAWN.y + 17;
    sign.position.set(sx, heightAt(field, sx, sz), sz);
    sign.rotation.y = -0.35;
    scene.add(sign);
    obstacles.push({ x: sx, z: sz, r: 0.3 });
  }
  if (isPlaza) {
    const line = paths[0];
    const postGeo = new THREE.BoxGeometry(0.12, 0.95, 0.12);
    postGeo.translate(0, 0.45, 0);
    const railGeo = new THREE.BoxGeometry(0.06, 0.08, 1);
    const posts: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    let prev: THREE.Vector3 | null = null;
    for (let i = 4; i < 70; i += 3) {
      const a = line[i];
      const b = line[i + 1];
      const nx = -(b.y - a.y);
      const nz = b.x - a.x;
      const len = Math.hypot(nx, nz) || 1;
      const x = a.x + (nx / len) * 2.4;
      const z = a.y + (nz / len) * 2.4;
      // Tidak ada pagar di dalam & sekitar plaza.
      if (Math.hypot(x - PLAZA.x, z - PLAZA.y) < SAFE_R) {
        prev = null;
        continue;
      }
      const p = new THREE.Vector3(x, heightAt(field, x, z), z);
      posts.push(new THREE.Matrix4().makeRotationZ((hash2(i, 3) - 0.5) * 0.08).setPosition(p.x, p.y - 0.05, p.z));
      obstacles.push({ x, z, r: 0.2 });
      if (prev) {
        const mid = prev.clone().add(p).multiplyScalar(0.5);
        const dir = p.clone().sub(prev);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
        for (const y of [0.45, 0.75]) rails.push(new THREE.Matrix4().compose(mid.clone().setY(mid.y + y), q, new THREE.Vector3(1, 1, dir.length())));
      }
      prev = p;
    }
    for (const [geo, list] of [
      [postGeo, posts],
      [railGeo, rails],
    ] as const) {
      const m = new THREE.InstancedMesh(geo, wood, list.length);
      list.forEach((mat, i) => m.setMatrixAt(i, mat));
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
  }
  // ---- Jembatan kayu di tiap jalan yang menyeberangi sungai: sungai mengalir di bawahnya, papan bisa dipijak.
  {
    const plankGeo = new THREE.BoxGeometry(BRIDGE_HALF_W * 2 + 0.1, 0.1, 0.42);
    const railGeo = new THREE.BoxGeometry(0.1, 0.1, 1);
    const postGeo = new THREE.BoxGeometry(0.16, 1, 0.16).translate(0, 0.5, 0);
    const pileGeo = new THREE.CylinderGeometry(0.14, 0.16, 1, 8).translate(0, 0.5, 0);
    const planks: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const posts: THREE.Matrix4[] = [];
    const piles: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (const line of paths) {
      let best = -1;
      let bestD = Infinity;
      for (let i = 1; i < line.length - 1; i++) {
        const d = Math.abs(line[i].x - riverX(line[i].y));
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best < 0 || bestD > 2) continue;
      const c = line[best];
      if (!insideEdge(c.x, c.y, 4)) continue;
      const a = line[Math.max(0, best - 3)];
      const b2 = line[Math.min(line.length - 1, best + 3)];
      const dir = new THREE.Vector3(b2.x - a.x, 0, b2.y - a.y).normalize();
      // Rentang sampai tepian kering di kedua sisi.
      let half = RIVER_W + 4;
      while (half < RIVER_W + 16 && (heightAt(field, c.x + dir.x * half, c.y + dir.z * half) < 0.25 || heightAt(field, c.x - dir.x * half, c.y - dir.z * half) < 0.25)) half += 0.5;
      const br: Bridge = {
        cx: c.x,
        cz: c.y,
        dx: dir.x,
        dz: dir.z,
        half,
        hA: Math.max(0.35, heightAt(field, c.x - dir.x * half, c.y - dir.z * half)),
        hB: Math.max(0.35, heightAt(field, c.x + dir.x * half, c.y + dir.z * half)),
      };
      bridges.push(br);
      const side = new THREE.Vector3().crossVectors(up, dir);
      const q = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(dir.x, dir.z));
      for (let t = -half; t <= half; t += 0.46) {
        planks.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x + dir.x * t, deckY(br, t), c.y + dir.z * t), q, new THREE.Vector3(1, 1, 1)));
      }
      for (const sgn of [-1, 1]) {
        let prev: THREE.Vector3 | null = null;
        for (let t = -half; t <= half + 0.01; t += half / 5) {
          const base = new THREE.Vector3(c.x + dir.x * t + side.x * BRIDGE_HALF_W * sgn, deckY(br, t), c.y + dir.z * t + side.z * BRIDGE_HALF_W * sgn);
          posts.push(new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1.05, 1)));
          // Tiang penyangga dari dasar sungai.
          const bed = heightAt(field, base.x, base.z);
          if (base.y - bed > 0.4) piles.push(new THREE.Matrix4().compose(new THREE.Vector3(base.x, bed - 0.2, base.z), q, new THREE.Vector3(1, base.y - bed + 0.2, 1)));
          const top = base.clone().setY(base.y + 0.95);
          if (prev) {
            const mid = prev.clone().add(top).multiplyScalar(0.5);
            const d = top.clone().sub(prev);
            rails.push(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()), new THREE.Vector3(1, 1, d.length())));
          }
          prev = top;
        }
      }
    }
    for (const [geo, list] of [
      [plankGeo, planks],
      [railGeo, rails],
      [postGeo, posts],
      [pileGeo, piles],
    ] as const) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(geo, wood, list.length);
      list.forEach((mat, i) => m.setMatrixAt(i, mat));
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // Waypoint di peta ini saja.
  const myWaypoints = WAYPOINTS.filter((w) => w.map === mapId);
  const edgePoly = edgePolygon(mapId);

  // ---- Kinfolk Realm: isi tiap zona (InstancedMesh = satu draw call per jenis objek).
  const envAnims: ((t: number) => void)[] = [];
  const ruinMat = new THREE.MeshStandardMaterial({ color: "#a39d92", roughness: 0.92 });
  const obsidianMat = new THREE.MeshStandardMaterial({ color: "#16131d", roughness: 0.3, metalness: 0.6 });
  const voidCrystalMat = new THREE.MeshStandardMaterial({ color: "#c026d3", emissive: "#e11d48", emissiveIntensity: 2.0, roughness: 0.15, transparent: true, opacity: 0.78, toneMapped: false });
  const wpMat = new THREE.MeshStandardMaterial({ color: "#7dd3fc", emissive: "#38bdf8", emissiveIntensity: 2, roughness: 0.1, transparent: true, opacity: 0.92, toneMapped: false });
  const realmMats: THREE.Material[] = [ruinMat, obsidianMat, voidCrystalMat, wpMat];
  const realmGeos: THREE.BufferGeometry[] = [];
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true) => {
    if (!list.length) return null;
    realmGeos.push(geo);
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((mat4, i) => m.setMatrixAt(i, mat4));
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const at = (x: number, z: number, yOff = 0) => new THREE.Vector3(x, heightAt(field, x, z) + yOff, z);
  const mat4 = (p: THREE.Vector3, yaw = 0, s: THREE.Vector3 | number = 1, tilt = 0) =>
    new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.5)), typeof s === "number" ? new THREE.Vector3(s, s, s) : s);
  {
    const rr = rng(9091);
    // Shattered Ruins: pilar kuil retak, pilar roboh, gerbang batu.
    const pillars: THREE.Matrix4[] = [];
    const fallen: THREE.Matrix4[] = [];
    const lintels: THREE.Matrix4[] = [];
    const R = REALM.ruins;
    for (let i = 0; i < 110 && mapId === "ruins"; i++) {
      const a = rr() * Math.PI * 2;
      const d = 10 + Math.sqrt(rr()) * (R.r - 12);
      const x = R.x + Math.cos(a) * d;
      const z = R.z + Math.sin(a) * d;
      if (distToPaths(paths, x, z) < 3 || (Math.abs(x - FORT.x) < 24 && Math.abs(z - FORT.z) < 24) || !landmarkClear(x, z) || !free(x, z, 1.2)) continue;
      if (rr() < 0.68) {
        const h = 1.2 + rr() * 4.2;
        pillars.push(mat4(at(x, z, -0.2), rr() * 6, new THREE.Vector3(1, h, 1), (rr() - 0.5) * 0.12));
        obstacles.push({ x, z, r: 0.55 });
      } else {
        fallen.push(new THREE.Matrix4().compose(at(x, z, 0.35), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, rr() * 6, 0)), new THREE.Vector3(1, 2 + rr() * 2.5, 1)));
      }
    }
    // Gerbang (dua pilar + balok) di sepanjang jalan barat.
    for (const t of mapId === "ruins" ? [0.62, 0.84] : []) {
      const line = paths[2];
      const c = line[Math.floor(t * (line.length - 1))];
      const n = line[Math.min(line.length - 1, Math.floor(t * (line.length - 1)) + 2)];
      const dir = new THREE.Vector2(n.x - c.x, n.y - c.y).normalize();
      const yaw = Math.atan2(dir.x, dir.y);
      for (const s of [-1, 1]) {
        const x = c.x + dir.y * 3.2 * s;
        const z = c.y - dir.x * 3.2 * s;
        pillars.push(mat4(at(x, z, -0.2), yaw, new THREE.Vector3(1.1, 5.2, 1.1)));
        obstacles.push({ x, z, r: 0.6 });
      }
      lintels.push(mat4(at(c.x, c.y, 5.2), yaw + Math.PI / 2, new THREE.Vector3(8, 0.8, 1.3)));
    }
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, 1, 10).translate(0, 0.5, 0);
    instanced(pillarGeo, ruinMat, pillars);
    instanced(new THREE.CylinderGeometry(0.42, 0.42, 1, 10), ruinMat, fallen);
    instanced(new THREE.BoxGeometry(1, 1, 1), ruinMat, lintels);

    // Abyssal Demon Realm: menara obsidian & kristal merah-ungu.
    const C = REALM.crater;
    const spires: THREE.Matrix4[] = [];
    for (let i = 0; i < 64 && mapId === "crater"; i++) {
      const a = rr() * Math.PI * 2;
      const d = 8 + Math.sqrt(rr()) * (C.r - 6);
      const x = C.x + Math.cos(a) * d;
      const z = C.z + Math.sin(a) * d;
      if (distToPaths(paths, x, z) < 3 || !landmarkClear(x, z, 2) || !free(x, z, 1)) continue;
      const h = 1.5 + rr() * 5;
      spires.push(mat4(at(x, z, -0.3), rr() * 6, new THREE.Vector3(0.8 + rr(), h, 0.8 + rr()), (rr() - 0.5) * 0.4));
      obstacles.push({ x, z, r: 0.6 });
    }
    instanced(new THREE.ConeGeometry(0.7, 1, 5).translate(0, 0.5, 0), obsidianMat, spires);
    // Gugusan kristal: bongkahan obsidian di tanah + 3–5 kristal miring keluar dari batu (inti bercahaya),
    // serta obelisk batu berukir rune ungu. Semua InstancedMesh (beberapa draw call saja).
    const rocks: THREE.Matrix4[] = [];
    const shards: THREE.Matrix4[] = [];
    const cores: THREE.Matrix4[] = [];
    const obelisks: THREE.Matrix4[] = [];
    const obeliskTips: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 46 && mapId === "crater"; i++) {
      const a = rr() * Math.PI * 2;
      const d = 9 + Math.sqrt(rr()) * (C.r - 14);
      const x = C.x + Math.cos(a) * d;
      const z = C.z + Math.sin(a) * d;
      if (distToPaths(paths, x, z) < 3.2 || !landmarkClear(x, z, 2) || !free(x, z, 1.6)) continue;
      const base = at(x, z, -0.25);
      // Sebagian jadi obelisk berukir rune.
      if (i % 6 === 0) {
        const h = 4 + rr() * 2.5;
        const yaw = rr() * Math.PI;
        obelisks.push(mat4(base, yaw, new THREE.Vector3(1, h, 1), (rr() - 0.5) * 0.06));
        obeliskTips.push(mat4(base.clone().setY(base.y + h), yaw, 1));
        rocks.push(mat4(base.clone().setY(base.y + 0.05), rr() * 6, new THREE.Vector3(1.5, 0.5, 1.5)));
        obstacles.push({ x, z, r: 0.9 });
        continue;
      }
      const rs = 0.8 + rr() * 0.9;
      rocks.push(mat4(base, rr() * 6, new THREE.Vector3(rs * 1.2, rs * 0.95, rs * 1.05), (rr() - 0.5) * 0.3));
      obstacles.push({ x, z, r: rs * 0.9 });
      const n = 3 + Math.floor(rr() * 3);
      for (let k = 0; k < n; k++) {
        // Miring keluar dari pusat batu (makin luar makin miring), pangkal terbenam di batu.
        const ang = rr() * Math.PI * 2;
        const lean = k === 0 ? rr() * 0.15 : 0.3 + rr() * 0.45;
        const off = k === 0 ? 0 : rs * 0.35;
        const p = base.clone().add(new THREE.Vector3(Math.cos(ang) * off, rs * 0.25, Math.sin(ang) * off));
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(ang), 0, -Math.cos(ang)), lean);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(up, rr() * 6));
        const len = (k === 0 ? 1.5 : 0.7 + rr() * 0.8) * (0.8 + rs * 0.5);
        const w = 0.6 + rr() * 0.4;
        shards.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, len, w)));
        cores.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(w * 0.45, len * 0.8, w * 0.45)));
      }
    }
    instanced(new THREE.DodecahedronGeometry(1, 0), obsidianMat, rocks);
    // Kristal heksagonal runcing: pangkal di y=0, ujung di y≈1.
    const shardGeo = new THREE.CylinderGeometry(0.0, 0.3, 0.45, 6).translate(0, 0.775, 0);
    const shardBody = new THREE.CylinderGeometry(0.3, 0.26, 0.55, 6).translate(0, 0.275, 0);
    const crystalGeo = mergeGeometries([shardBody.toNonIndexed(), shardGeo.toNonIndexed()]) ?? shardBody;
    shardGeo.dispose();
    if (crystalGeo !== shardBody) shardBody.dispose();
    const shardMesh = instanced(crystalGeo, voidCrystalMat, shards, false);
    const coreMat = new THREE.MeshBasicMaterial({ color: "#f5d0fe", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    realmMats.push(coreMat);
    const coreMesh = instanced(crystalGeo.clone(), coreMat, cores, false);
    if (coreMesh) coreMesh.renderOrder = 1;
    void shardMesh;
    // Obelisk berukir rune (emissive map dari kanvas).
    const runeCanvas = document.createElement("canvas");
    runeCanvas.width = 256;
    runeCanvas.height = 512;
    {
      const g = runeCanvas.getContext("2d")!;
      g.fillStyle = "#000";
      g.fillRect(0, 0, 256, 512);
      g.strokeStyle = "#fff";
      g.lineCap = "round";
      const rg = rng(4242);
      for (let col = 0; col < 4; col++) {
        const cx = 32 + col * 64;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx - 22, 20);
        g.lineTo(cx - 22, 492);
        g.moveTo(cx + 22, 20);
        g.lineTo(cx + 22, 492);
        g.stroke();
        g.lineWidth = 4;
        for (let y = 40; y < 480; y += 46) {
          g.beginPath();
          const t = Math.floor(rg() * 4);
          if (t === 0) {
            g.moveTo(cx, y - 14);
            g.lineTo(cx, y + 14);
            g.moveTo(cx - 10, y - 4);
            g.lineTo(cx + 10, y + 6);
          } else if (t === 1) {
            g.arc(cx, y, 11, 0, Math.PI * 1.5);
            g.moveTo(cx, y);
            g.lineTo(cx + 11, y + 12);
          } else if (t === 2) {
            g.moveTo(cx - 11, y + 12);
            g.lineTo(cx, y - 13);
            g.lineTo(cx + 11, y + 12);
            g.moveTo(cx - 6, y + 2);
            g.lineTo(cx + 6, y + 2);
          } else {
            g.moveTo(cx - 10, y - 10);
            g.lineTo(cx + 10, y + 10);
            g.moveTo(cx + 10, y - 10);
            g.lineTo(cx - 10, y + 10);
            g.moveTo(cx, y - 14);
            g.lineTo(cx, y + 14);
          }
          g.stroke();
        }
      }
    }
    const runeTex = new THREE.CanvasTexture(runeCanvas);
    runeTex.colorSpace = THREE.SRGBColorSpace;
    const obeliskMat = new THREE.MeshStandardMaterial({ color: "#1b1724", roughness: 0.55, metalness: 0.35, emissive: "#f43f5e", emissiveMap: runeTex, emissiveIntensity: 1.6 });
    realmMats.push(obeliskMat);
    instanced(new THREE.CylinderGeometry(0.32, 0.55, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), obeliskMat, obelisks);
    instanced(new THREE.ConeGeometry(0.45, 0.8, 4).rotateY(Math.PI / 4).translate(0, 0.4, 0), voidCrystalMat, obeliskTips, false);
    // Kilau: denyut emissive kristal & rune (murah — hanya nilai material, bukan matriks per instance).
    if (mapId === "crater") {
      envAnims.push((t) => {
        voidCrystalMat.emissiveIntensity = 1.6 + Math.sin(t * 1.7) * 0.45;
        coreMat.opacity = 0.6 + Math.sin(t * 2.3 + 1) * 0.25;
        obeliskMat.emissiveIntensity = 1.3 + Math.sin(t * 1.1) * 0.5;
      });
      runeTex.needsUpdate = true;
    }
    realmGeos.push(crystalGeo);

    const cq = new THREE.Quaternion();
    const cs = new THREE.Vector3();
    const cp = new THREE.Vector3();
    // Waypoint crystal: tiang batu + kristal biru melayang di tiap zona.
    const wpBases: THREE.Matrix4[] = [];
    const wpGeo = new THREE.OctahedronGeometry(0.45).scale(0.7, 1.7, 0.7);
    realmGeos.push(wpGeo);
    const wpCrystals = new THREE.InstancedMesh(wpGeo, wpMat, Math.max(1, myWaypoints.length));
    wpCrystals.count = myWaypoints.length;
    scene.add(wpCrystals);
    for (const w of myWaypoints) {
      wpBases.push(mat4(at(w.x, w.z, -0.1), 0, new THREE.Vector3(1.4, 0.5, 1.4)));
      obstacles.push({ x: w.x, z: w.z, r: 0.9 });
    }
    instanced(new THREE.CylinderGeometry(0.75, 0.95, 1, 8).translate(0, 0.5, 0), ruinMat, wpBases);
    const wm = new THREE.Matrix4();
    envAnims.push((t) => {
      myWaypoints.forEach((w, i) => {
        cp.set(w.x, heightAt(field, w.x, w.z) + 1.6 + Math.sin(t * 1.5 + i) * 0.15, w.z);
        cq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 0.8 + i);
        wpCrystals.setMatrixAt(i, wm.compose(cp, cq, cs.setScalar(1)));
      });
      wpCrystals.instanceMatrix.needsUpdate = true;
    });
  }
  // ---- Kubah langit per dunia: gradasi 3 warna (dasar = kabut, cakrawala, zenit) + benda langit ikonik.
  // Satu ShaderMaterial; semua fitur dikendalikan uniform (awan, matahari, senja, aurora, gunung berapi, gerhana, petir).
  const CEL = { sun: 0, dusk: 1, aurora: 2, volcano: 3, eclipse: 4 } as const;
  const skyU = {
    uSun: { value: sunDirPre.clone() },
    uTime: time,
    uZenith: { value: new THREE.Color(B.zenith) },
    uHorizon: { value: new THREE.Color(B.horizon) },
    uFogC: { value: new THREE.Color(B.fog) },
    uSunCol: { value: new THREE.Color(B.sun) },
    uCloudCol: { value: new THREE.Color(B.cloudColor) },
    uClouds: { value: B.clouds },
    uStars: { value: B.stars },
    uMode: { value: CEL[B.celestial] },
    uFlash: { value: 0 },
    uBolt: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1900, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyU,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // selalu di belakang semua objek
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uZenith, uHorizon, uFogC, uSunCol, uCloudCol;
        uniform float uTime, uClouds, uStars, uMode, uFlash, uBolt;
        varying vec3 vDir;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += n2(p) * a; p *= 2.03; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float az = atan(d.z, d.x);
          // Gradasi 3 warna (nilai uniform sudah linear): kabut → cakrawala → zenit.
          vec3 col = mix(uFogC, uHorizon, smoothstep(-0.04, 0.08, h));
          col = mix(col, uZenith, smoothstep(0.06, 0.62, h));
          vec3 sd = normalize(uSun);
          float s = max(dot(d, sd), 0.0);
          // Bintang (malam).
          if (uStars > 0.0) {
            vec3 p = d * 170.0;
            float r = hash(floor(p));
            float star = step(0.985, r) * (1.0 - smoothstep(0.02, 0.22, length(fract(p) - 0.5))) * smoothstep(0.12, 0.45, h);
            star *= 0.55 + 0.45 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
            col += vec3(0.85, 0.9, 1.0) * star * 1.4 * uStars;
          }
          if (uMode < 0.5) {
            // Siang: piringan matahari + pendar.
            col += uSunCol * pow(s, 6.0) * 0.18 + uSunCol * pow(s, 64.0) * 0.5 + uSunCol * smoothstep(0.9993, 0.9997, s) * 6.0;
          } else if (uMode < 1.5) {
            // Senja: matahari rendah besar, cakrawala jingga membara di sekitarnya.
            col += vec3(1.0, 0.42, 0.15) * pow(s, 4.0) * 0.45 * smoothstep(-0.1, 0.3, h);
            col += uSunCol * smoothstep(0.9975, 0.9985, s) * 5.0 + uSunCol * pow(s, 40.0) * 0.6;
          } else if (uMode < 2.5) {
            // Aurora Borealis: tirai cahaya cyan-emerald yang bergelombang.
            if (h > 0.03) {
              vec2 q = d.xz / (h + 0.25);
              float band = 0.0;
              for (int i = 0; i < 3; i++) {
                float fi = float(i);
                float wave = sin(q.x * (0.9 + fi * 0.35) + uTime * (0.12 + fi * 0.05) + fbm(q * 0.6 + fi * 3.1 + uTime * 0.03) * 3.5);
                float line = q.y + 0.6 - fi * 0.55 + wave * 0.35;
                band += exp(-line * line * 9.0) * (0.55 + 0.45 * fbm(vec2(q.x * 3.0 + uTime * 0.2, fi)));
              }
              float rays = 0.6 + 0.4 * n2(vec2(az * 60.0, uTime * 0.3));
              float k = band * rays * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.75, 0.98, h));
              vec3 aur = mix(vec3(0.05, 0.9, 0.55), vec3(0.15, 0.75, 1.0), smoothstep(0.2, 0.7, h)) + vec3(0.5, 0.15, 0.6) * smoothstep(0.45, 0.8, h) * 0.4;
              col += aur * k * 0.55;
            }
            // Bulan pucat.
            col += vec3(0.75, 0.85, 1.0) * (smoothstep(0.99955, 0.9997, s) * 2.2 + pow(s, 90.0) * 0.25);
          } else if (uMode < 3.5) {
            // Gunung berapi aktif di cakrawala (arah matahari berlawanan) + asap & pijar lava.
            float va = atan(-sd.z, -sd.x);
            float da = abs(mod(az - va + 3.14159, 6.28318) - 3.14159);
            // Puncak ±27° di atas cakrawala supaya tetap menjulang di balik tebing kaldera.
            float top = 0.5 - da * 0.75;
            float crater = 0.46;
            float prof = min(top, crater) + (n2(vec2(az * 40.0, 1.0)) - 0.5) * 0.012;
            if (h < prof && h > -0.02) {
              vec3 rock = vec3(0.025, 0.012, 0.008);
              // Aliran lava menuruni lereng.
              float flow = smoothstep(0.75, 0.95, n2(vec2(da * 90.0, h * 8.0 - uTime * 0.15))) * smoothstep(0.0, 0.2, h);
              col = rock + vec3(1.0, 0.32, 0.04) * flow * 1.6 + vec3(0.9, 0.2, 0.02) * smoothstep(prof - 0.03, prof, h) * step(crater, top) * 1.5;
            }
            // Pijar & asap di atas kawah.
            float glow = exp(-da * da * 160.0) * exp(-max(h - crater, 0.0) * 10.0) * step(crater - 0.02, h);
            col += vec3(1.0, 0.35, 0.05) * glow * 1.4;
            float smoke = fbm(vec2(da * 9.0 - (h - crater) * 2.0, h * 5.0 - uTime * 0.12)) * smoothstep(0.0, 0.08, h - crater) * exp(-da * da * 14.0 / (0.2 + (h - crater) * 4.0));
            col = mix(col, vec3(0.06, 0.025, 0.02) + vec3(0.5, 0.12, 0.02) * glow, clamp(smoke * 1.4, 0.0, 0.85));
          } else {
            // Gerhana Bulan Merah Raksasa: piringan gelap, cincin korona merah darah.
            float ang = acos(clamp(dot(d, sd), -1.0, 1.0));
            float R = 0.085;
            float disc = 1.0 - smoothstep(R - 0.002, R, ang);
            float ring = exp(-pow((ang - R) / 0.006, 2.0)) * 2.2 + exp(-max(ang - R, 0.0) * 22.0) * 0.55 * step(R, ang);
            float flick = 0.85 + 0.15 * sin(uTime * 1.3 + n2(vec2(ang * 80.0, uTime)) * 2.0);
            col += vec3(1.0, 0.08, 0.12) * ring * flick;
            col = mix(col, vec3(0.05, 0.0, 0.01) + vec3(0.35, 0.02, 0.03) * smoothstep(R * 0.2, R, ang), disc);
          }
          // Awan bergerak (proyeksi bidang langit).
          if (uClouds > 0.0 && h > 0.0) {
            vec2 cq = d.xz / (h + 0.12) * 0.9 + vec2(uTime * 0.012, uTime * 0.004);
            float c = smoothstep(1.0 - uClouds * 0.9, 1.15 - uClouds * 0.5, fbm(cq * 1.3) + fbm(cq * 3.1) * 0.35);
            c *= smoothstep(0.0, 0.18, h);
            vec3 cc = uCloudCol * (0.55 + 0.45 * smoothstep(0.0, 0.5, h)) + uSunCol * pow(s, 6.0) * 0.35;
            col = mix(col, cc, c * 0.85);
          }
          // Petir ungu jauh: langit berkilat + kilat bergerigi di arah acak.
          if (uFlash > 0.0) {
            col += vec3(0.45, 0.2, 0.9) * uFlash * 0.35 * smoothstep(-0.05, 0.5, h);
            float bx = abs(mod(az - uBolt + 3.14159, 6.28318) - 3.14159);
            float jag = (n2(vec2(h * 40.0, uBolt * 7.0)) - 0.5) * 0.05 + (n2(vec2(h * 9.0, uBolt * 3.0)) - 0.5) * 0.08;
            float bolt = (1.0 - smoothstep(0.0, 0.004, abs(bx + jag))) * step(0.02, h) * step(h, 0.42);
            col += vec3(0.85, 0.7, 1.0) * bolt * uFlash * 3.0;
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  envAnims.push(() => sky.position.copy(camera.position));
  // Petir jauh (Abyssal Demon Realm): kilatan acak 4–11 dtk, kadang dua kali beruntun.
  if (B.lightning) {
    let nextBolt = 3;
    let lastT = 0;
    const hemiBase = hemi.intensity;
    envAnims.push((t) => {
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      if (t > nextBolt) {
        skyU.uFlash.value = 1;
        skyU.uBolt.value = Math.random() * Math.PI * 2 - Math.PI;
        nextBolt = t + (Math.random() < 0.3 ? 0.25 : 4 + Math.random() * 7);
      }
      skyU.uFlash.value = Math.max(0, skyU.uFlash.value - dt * 4.5);
      hemi.intensity = hemiBase + skyU.uFlash.value * 0.9;
    });
  }
  {
    const rr = rng(5511);
    const crystalMat = (c: string, i: number) =>
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.12, transparent: true, opacity: 0.9, toneMapped: false });
    const blueMat = crystalMat("#38bdf8", 2);
    const runeMat = crystalMat("#2dd4bf", 1.8);
    realmMats.push(blueMat, runeMat);
    const shardGeo = new THREE.OctahedronGeometry(0.35).scale(0.5, 1.8, 0.5).translate(0, 0.45, 0);
    realmGeos.push(shardGeo);
    const cluster = (zone: RealmId, count: number, mat: THREE.Material, scale: [number, number]) => {
      const R = REALM[zone];
      const list: THREE.Matrix4[] = [];
      for (let tries = 0; tries < count * 30 && list.length < count * 4; tries++) {
        const a = rr() * Math.PI * 2;
        const d = 6 + Math.sqrt(rr()) * (R.r - 8);
        const x = R.x + Math.cos(a) * d;
        const z = R.z + Math.sin(a) * d;
        if (distToPaths(paths, x, z) < 2.5 || riverMask(x, z) > 0 || !landmarkClear(x, z) || !free(x, z, 0.8)) continue;
        // Gugusan 3–5 kristal miring keluar dari satu titik.
        const n = 3 + Math.floor(rr() * 3);
        const base = scale[0] + rr() * (scale[1] - scale[0]);
        for (let k = 0; k < n; k++) {
          const ang = (k / n) * Math.PI * 2 + rr();
          const lean = k === 0 ? 0 : 0.35 + rr() * 0.35;
          const p = at(x + Math.cos(ang) * 0.15, z + Math.sin(ang) * 0.15, -0.05);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(ang) * lean, rr() * 6, -Math.cos(ang) * lean));
          const sc = base * (k === 0 ? 1.3 : 0.6 + rr() * 0.5);
          list.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(sc, sc, sc)));
        }
        obstacles.push({ x, z, r: 0.5 * base });
        if (list.length >= count * 4) break;
      }
      instanced(shardGeo, mat, list, false);
    };
    if (mapId === "woods") cluster("woods", byQ(12, 18, 26), blueMat, [0.8, 1.6]);
    if (mapId === "ruins") cluster("ruins", byQ(10, 14, 20), runeMat, [0.9, 1.8]);
  }
  // ---- Landmark per dunia (InstancedMesh: beberapa draw call saja).
  {
    const rr = rng(7341);
    const scatterIn = (zone: RealmId, count: number, minD: number, gap: number, fn: (x: number, z: number) => void) => {
      const R = REALM[zone];
      let n = 0;
      for (let tries = 0; tries < count * 40 && n < count; tries++) {
        const a = rr() * Math.PI * 2;
        const d = minD + Math.sqrt(rr()) * (MAPS[mapId].r - 8 - minD);
        const x = R.x + Math.cos(a) * d;
        const z = R.z + Math.sin(a) * d;
        if (lavaMask(x, z) > 0 || riverMask(x, z) > 0 || !landmarkClear(x, z, 2) || !insideEdge(x, z, 3) || !free(x, z, gap)) continue;
        if (myWaypoints.some((w) => Math.hypot(w.x - x, w.z - z) < 9)) continue;
        fn(x, z);
        n++;
      }
    };
    const prism = (() => {
      const body = new THREE.CylinderGeometry(0.5, 0.58, 0.82, 6).translate(0, 0.41, 0).toNonIndexed();
      const tip = new THREE.ConeGeometry(0.5, 0.18, 6).translate(0, 0.91, 0).toNonIndexed();
      const g = mergeGeometries([body, tip])!;
      body.dispose();
      tip.dispose();
      g.computeVertexNormals();
      return g;
    })();
    realmGeos.push(prism);
    if (mapId === "frost") {
      // Pilar kristal es raksasa mencuat dari salju (+ lingkaran pilar di takhta Glacier Valkyrie).
      const iceMat = new THREE.MeshStandardMaterial({ color: "#bfeaff", emissive: "#38bdf8", emissiveIntensity: 0.35, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.86 });
      realmMats.push(iceMat);
      const pillars: THREE.Matrix4[] = [];
      scatterIn("frost", byQ(26, 36, 48), 16, 2.5, (x, z) => {
        const n = 1 + Math.floor(rr() * 3);
        for (let k = 0; k < n; k++) {
          const h = (k === 0 ? 6 : 2.5) + rr() * (k === 0 ? 11 : 5);
          const w = (k === 0 ? 1.6 : 0.8) + rr() * 1.4;
          const ox = k === 0 ? 0 : (rr() - 0.5) * 3;
          const oz = k === 0 ? 0 : (rr() - 0.5) * 3;
          pillars.push(mat4(at(x + ox, z + oz, -0.6), rr() * 6, new THREE.Vector3(w, h, w), (rr() - 0.5) * 0.35));
        }
        obstacles.push({ x, z, r: 1.3 });
      });
      const C = REALM.frost;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = C.x + Math.cos(a) * 15;
        const z = C.z + Math.sin(a) * 15;
        pillars.push(mat4(at(x, z, -0.5), a, new THREE.Vector3(2.2, 13 + (i % 2) * 5, 2.2), 0.12));
        obstacles.push({ x, z, r: 1.2 });
      }
      instanced(prism, iceMat, pillars);
      envAnims.push((t) => {
        iceMat.emissiveIntensity = 0.3 + Math.sin(t * 0.8) * 0.08;
      });
    }
    if (mapId === "ignis") {
      // Tiang basalt heksagonal bergerombol + batu lava berpijar.
      const basaltMat = new THREE.MeshStandardMaterial({ color: "#1c1917", roughness: 0.85, metalness: 0.1 });
      const emberMat = new THREE.MeshStandardMaterial({ color: "#2a0d05", emissive: "#ea580c", emissiveIntensity: 1.6, roughness: 0.6 });
      realmMats.push(basaltMat, emberMat);
      const cols: THREE.Matrix4[] = [];
      const embers: THREE.Matrix4[] = [];
      scatterIn("ignis", byQ(22, 30, 40), 14, 2.5, (x, z) => {
        const n = 3 + Math.floor(rr() * 5);
        for (let k = 0; k < n; k++) {
          const a = rr() * Math.PI * 2;
          const d = k === 0 ? 0 : 0.9 + rr() * 1.6;
          cols.push(mat4(at(x + Math.cos(a) * d, z + Math.sin(a) * d, -0.3), 0, new THREE.Vector3(1.4, 2 + rr() * 7, 1.4)));
        }
        obstacles.push({ x, z, r: 2 });
      });
      scatterIn("ignis", byQ(14, 20, 28), 8, 1.2, (x, z) => {
        embers.push(mat4(at(x, z, -0.2), rr() * 6, 0.6 + rr() * 0.8, (rr() - 0.5) * 0.4));
        obstacles.push({ x, z, r: 0.7 });
      });
      instanced(prism, basaltMat, cols);
      instanced(new THREE.DodecahedronGeometry(1, 0), emberMat, embers);
      envAnims.push((t) => {
        emberMat.emissiveIntensity = 1.3 + Math.sin(t * 2.1) * 0.4;
      });
    }
    // ================================================================ Landmark bertingkat per dunia
    // Arsitektur besar yang bisa dipijak/dijelajah (medannya di landmarkTerrain): gerbang kota Plaza, Pohon Purba
    // Woods, Kuil Zigurat Ruins, retakan & jembatan es Frostpeak, jembatan batu di atas lava Ignis, serta kompleks
    // gerbang gotik + jurang kabut + Altar Pemanggilan Demon Overlord di Abyss.
    {
      const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, shadow = true) => {
        realmGeos.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.applyMatrix4(m);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      };
      const yawQ = (yaw: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
      /** Penghalang memanjang (dinding) sebagai deretan lingkaran. */
      const wallObstacles = (x1: number, z1: number, x2: number, z2: number, r: number) => {
        const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (r * 1.4)));
        for (let i = 0; i <= n; i++) obstacles.push({ x: x1 + ((x2 - x1) * i) / n, z: z1 + ((z2 - z1) * i) / n, r });
      };
      /** Jembatan batu/es yang bisa dipijak (masuk daftar `bridges`, jadi walkHeight & penghalang ikut). */
      const stoneBridge = (cx: number, cz: number, ang: number, half: number, deck: THREE.Material, trim: THREE.Material, pierDepth: number) => {
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const br = {
          cx,
          cz,
          dx,
          dz,
          half,
          hA: heightAt(field, cx - dx * half, cz - dz * half) + 0.1,
          hB: heightAt(field, cx + dx * half, cz + dz * half) + 0.1,
        };
        bridges.push(br);
        const yaw = Math.atan2(dx, dz);
        const q = yawQ(yaw);
        const slabs: THREE.Matrix4[] = [];
        const rails: THREE.Matrix4[] = [];
        const piers: THREE.Matrix4[] = [];
        for (let t = -half; t <= half + 0.01; t += 0.9) {
          const y = deckY(br, t);
          slabs.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + dx * t, y - 0.22, cz + dz * t), q, new THREE.Vector3(BRIDGE_HALF_W * 2 + 0.5, 0.45, 0.95)));
          for (const sg of [-1, 1]) {
            const px = cx + dx * t + dz * (BRIDGE_HALF_W + 0.15) * sg;
            const pz = cz + dz * t - dx * (BRIDGE_HALF_W + 0.15) * sg;
            rails.push(new THREE.Matrix4().compose(new THREE.Vector3(px, y + 0.4, pz), q, new THREE.Vector3(0.35, 0.85, 0.95)));
          }
        }
        // Pilar penyangga di kedua ujung & tengah, turun ke dasar jurang/lava.
        for (const t of [-half + 1, 0, half - 1]) {
          const y = deckY(br, t);
          piers.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + dx * t, y - 0.45 - pierDepth / 2, cz + dz * t), q, new THREE.Vector3(BRIDGE_HALF_W * 1.4, pierDepth, 1.6)));
        }
        instanced(box(1, 1, 1), deck, slabs);
        instanced(box(1, 1, 1), trim, rails);
        instanced(box(1, 1, 1), trim, piers);
        return br;
      };
      /** Pita kabut/pendar mengikuti garis (cincin jurang atau retakan). */
      const mistStrip = (pts: { x: number; z: number; w: number }[], y: (x: number, z: number) => number, mat: THREE.Material, closed: boolean) => {
        const pos: number[] = [];
        const idx: number[] = [];
        pts.forEach((p, i) => {
          const n = pts[(i + 1) % pts.length];
          const pr = pts[(i - 1 + pts.length) % pts.length];
          let tx = n.x - pr.x;
          let tz = n.z - pr.z;
          const l = Math.hypot(tx, tz) || 1;
          tx /= l;
          tz /= l;
          pos.push(p.x - tz * p.w, y(p.x, p.z), p.z + tx * p.w, p.x + tz * p.w, y(p.x, p.z), p.z - tx * p.w);
          if (i < pts.length - 1 || closed) {
            const a = i * 2;
            const b = ((i + 1) % pts.length) * 2;
            idx.push(a, b, a + 1, a + 1, b, b + 1);
          }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        realmGeos.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 2;
        scene.add(mesh);
        return mesh;
      };

      // ---------------------------------------------------------------- Sanctuary Outskirts (luar tembok kota): POI tetap
      if (mapId === "plaza") {
        const leather = new THREE.MeshStandardMaterial({ color: "#8a6a48", roughness: 0.95, side: THREE.DoubleSide });
        const stake = new THREE.MeshStandardMaterial({ color: "#5b3f26", roughness: 0.9 });
        const mossStone = new THREE.MeshStandardMaterial({ color: "#8b8b80", roughness: 0.95 });
        const moss = new THREE.MeshStandardMaterial({ color: "#4f7a39", roughness: 1 });
        const fireMat = new THREE.MeshBasicMaterial({ color: "#ff9a3c", toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const chestMat = new THREE.MeshStandardMaterial({ color: "#7a4a1e", roughness: 0.7 });
        const goldTrim = new THREE.MeshStandardMaterial({ color: "#d4a017", roughness: 0.35, metalness: 0.8 });
        const rockMat = new THREE.MeshStandardMaterial({ color: "#7b7568", roughness: 0.95, flatShading: true });
        realmMats.push(leather, stake, mossStone, moss, fireMat, chestMat, goldTrim, rockMat);
        // Kamp Goblin: tenda kulit, api unggun, pagar kayu runcing melingkar & peti harta.
        {
          const G = OUTSKIRTS.goblin;
          const tents: THREE.Matrix4[] = [];
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + 0.4;
            tents.push(mat4(at(G.x + Math.cos(a) * 9, G.z + Math.sin(a) * 9, -0.1), a, new THREE.Vector3(2.6, 3.2, 2.6)));
            obstacles.push({ x: G.x + Math.cos(a) * 9, z: G.z + Math.sin(a) * 9, r: 2.2 });
          }
          instanced(new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0), leather, tents);
          const stakes: THREE.Matrix4[] = [];
          for (let i = 0; i < 46; i++) {
            const a = (i / 46) * Math.PI * 2;
            if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.25) continue; // pintu masuk (barat)
            const x = G.x + Math.cos(a) * 17;
            const z = G.z + Math.sin(a) * 17;
            stakes.push(new THREE.Matrix4().compose(at(x, z, 0.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35)), new THREE.Vector3(0.22, 2.4, 0.22)));
            obstacles.push({ x, z, r: 0.5 });
          }
          instanced(new THREE.ConeGeometry(1, 1, 5), stake, stakes);
          const fy = heightAt(field, G.x, G.z);
          addMesh(new THREE.ConeGeometry(0.7, 1.6, 8), fireMat, new THREE.Matrix4().makeTranslation(G.x, fy + 0.8, G.z), false);
          const logs: THREE.Matrix4[] = [];
          for (let i = 0; i < 5; i++) logs.push(new THREE.Matrix4().compose(new THREE.Vector3(G.x, fy + 0.2, G.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (i / 5) * Math.PI * 2, Math.PI / 2.4)), new THREE.Vector3(0.18, 1.4, 0.18)));
          instanced(new THREE.CylinderGeometry(1, 1, 1, 6), stake, logs);
          obstacles.push({ x: G.x, z: G.z, r: 1.2 });
          addMesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), chestMat, new THREE.Matrix4().makeTranslation(G.x + 4, heightAt(field, G.x + 4, G.z - 3) + 0.4, G.z - 3));
          addMesh(new THREE.BoxGeometry(1.45, 0.12, 0.95), goldTrim, new THREE.Matrix4().makeTranslation(G.x + 4, heightAt(field, G.x + 4, G.z - 3) + 0.85, G.z - 3));
          obstacles.push({ x: G.x + 4, z: G.z - 3, r: 0.9 });
          if (!low) {
            const l = new THREE.PointLight("#ff8a3a", 10, 16, 1.7);
            l.position.set(G.x, fy + 1.6, G.z);
            scene.add(l);
          }
          envAnims.push((t) => {
            fireMat.opacity = 0.75 + Math.sin(t * 11) * 0.15;
          });
        }
        // Pos Penjaga Luar (selatan) & Menara Tua runtuh (barat): pilar berlumut & sisa dinding.
        for (const [P, tall] of [
          [OUTSKIRTS.outpost, false],
          [OUTSKIRTS.tower, true],
        ] as [{ x: number; z: number }, boolean][]) {
          const walls: THREE.Matrix4[] = [];
          const caps: THREE.Matrix4[] = [];
          const pts: [number, number, number][] = [
            [-5, -4, 0],
            [5, -4, 0],
            [-5, 4, Math.PI / 2],
          ];
          for (const [ox, oz, yaw] of pts) {
            const h = 1.6 + ((ox + oz + 9) % 3) * 0.9;
            walls.push(mat4(at(P.x + ox, P.z + oz, h / 2 - 0.2), yaw, new THREE.Vector3(7, h, 0.9)));
            caps.push(mat4(at(P.x + ox, P.z + oz, h - 0.1), yaw, new THREE.Vector3(7.2, 0.25, 1.05)));
            for (let k = -3; k <= 3; k += 1.5) obstacles.push({ x: P.x + ox + (yaw ? 0 : k), z: P.z + oz + (yaw ? k : 0), r: 0.8 });
          }
          if (tall) {
            const ty = heightAt(field, P.x, P.z);
            addMesh(new THREE.CylinderGeometry(3.4, 4, 13, 12, 1, true), mossStone, new THREE.Matrix4().makeTranslation(P.x, ty + 6.3, P.z));
            addMesh(new THREE.CylinderGeometry(3.5, 3.5, 0.6, 12, 1, true), moss, new THREE.Matrix4().makeTranslation(P.x, ty + 12.8, P.z), false);
            obstacles.push({ x: P.x, z: P.z, r: 4.2 });
          }
          for (const [ox, oz] of [
            [-7, 7],
            [7, 7],
            [8, -1],
          ] as [number, number][]) {
            walls.push(mat4(at(P.x + ox, P.z + oz, 1.6), 0, new THREE.Vector3(1.1, 3.4, 1.1), 0.08));
            caps.push(mat4(at(P.x + ox, P.z + oz, 3.35), 0, new THREE.Vector3(1.3, 0.3, 1.3)));
            obstacles.push({ x: P.x + ox, z: P.z + oz, r: 0.9 });
          }
          instanced(new THREE.BoxGeometry(1, 1, 1), mossStone, walls);
          instanced(new THREE.BoxGeometry(1, 1, 1), moss, caps);
        }
        // Tebing batu bertingkat (barat laut).
        {
          const R0 = OUTSKIRTS.cliffs;
          const blocks: THREE.Matrix4[] = [];
          for (let row = 0; row < 4; row++) {
            for (let i = 0; i < 9 - row * 2; i++) {
              const x = R0.x - 22 + row * 5 + i * 5.2;
              const z = R0.z - row * 4.5;
              const h = 3 + row * 3.2;
              blocks.push(new THREE.Matrix4().compose(at(x, z, h / 2 - 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (i * 0.37 + row) % 1, 0)), new THREE.Vector3(5.6, h, 5)));
              obstacles.push({ x, z, r: 2.6 });
            }
          }
          instanced(new THREE.DodecahedronGeometry(0.62, 0), rockMat, blocks);
        }
        // Jembatan batu kedua di atas Sungai Timur.
        stoneBridge(riverX(OUTSKIRTS.stoneBridgeZ), OUTSKIRTS.stoneBridgeZ, 0, RIVER_W + 6, mossStone, mossStone, 2.5);
      }

      // ---------------------------------------------------------------- Whispering Woods: Pohon Purba raksasa
      if (mapId === "woods") {
        const tx = ELDER_TREE.x;
        const tz = ELDER_TREE.z;
        const base = heightAt(field, tx, tz) - 0.5;
        const bark = new THREE.MeshStandardMaterial({ color: "#4a3426", roughness: 0.95 });
        const leaves = new THREE.MeshStandardMaterial({ color: "#2f6b2a", roughness: 0.85, flatShading: true });
        const glow = new THREE.MeshStandardMaterial({ color: "#a7f3d0", emissive: "#34d399", emissiveIntensity: 1.6, toneMapped: false });
        realmMats.push(bark, leaves, glow);
        addMesh(new THREE.CylinderGeometry(2.4, 3.8, 28, 14), bark, new THREE.Matrix4().makeTranslation(tx, base + 14, tz));
        const roots: THREE.Matrix4[] = [];
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + 0.3;
          const p = new THREE.Vector3(tx + Math.cos(a) * 3.6, base + 1.2, tz + Math.sin(a) * 3.6);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), 0.55, Math.sin(a)).normalize());
          roots.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
        }
        instanced(new THREE.CylinderGeometry(0.5, 1.3, 7, 8), bark, roots);
        const crowns: THREE.Matrix4[] = [];
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const d = i === 0 ? 0 : 7 + rr() * 3;
          crowns.push(mat4(new THREE.Vector3(tx + Math.cos(a) * d, base + 27 + rr() * 5 - d * 0.3, tz + Math.sin(a) * d), rr() * 6, 7 + rr() * 4));
        }
        instanced(new THREE.IcosahedronGeometry(1, 1), leaves, crowns);
        // Kunang-kunang pendar di sekitar akar.
        const motes: THREE.Matrix4[] = [];
        for (let i = 0; i < 26; i++) {
          const a = rr() * Math.PI * 2;
          const d = 5 + rr() * 9;
          motes.push(mat4(new THREE.Vector3(tx + Math.cos(a) * d, base + 1 + rr() * 6, tz + Math.sin(a) * d), 0, 0.12 + rr() * 0.1));
        }
        instanced(new THREE.OctahedronGeometry(1), glow, motes, false);
        obstacles.push({ x: tx, z: tz, r: 4.6 });
      }

      // ---------------------------------------------------------------- Shattered Ruins: Kuil Zigurat bertingkat
      if (mapId === "ruins") {
        const tStone = new THREE.MeshStandardMaterial({ color: "#b4a58c", roughness: 0.93 });
        const tDark = new THREE.MeshStandardMaterial({ color: "#8a7d68", roughness: 0.95 });
        const rune = new THREE.MeshStandardMaterial({ color: "#134e4a", emissive: "#2dd4bf", emissiveIntensity: 1.6, toneMapped: false });
        realmMats.push(tStone, tDark, rune);
        const q = yawQ(TEMPLE.yaw);
        const toWorld = (u: number, v: number) => {
          const c = Math.cos(TEMPLE.yaw);
          const s = Math.sin(TEMPLE.yaw);
          return { x: TEMPLE.x + u * c + v * s, z: TEMPLE.z - u * s + v * c };
        };
        const tiers: THREE.Matrix4[] = [];
        TEMPLE.tiers.forEach((t, i) => {
          const top = TEMPLE.base + (i + 1) * TEMPLE.step;
          tiers.push(new THREE.Matrix4().compose(new THREE.Vector3(TEMPLE.x, top - TEMPLE.step / 2 - 0.02, TEMPLE.z), q, new THREE.Vector3(t * 2, TEMPLE.step + 0.04, t * 2)));
        });
        instanced(box(1, 1, 1), tStone, tiers);
        // Tangga lebar di depan.
        const steps: THREE.Matrix4[] = [];
        const top = TEMPLE.tiers.length * TEMPLE.step;
        for (let v = -(TEMPLE.tiers[0] + 3); v <= -TEMPLE.tiers[3]; v += 0.7) {
          const p = toWorld(0, v);
          const ramp = THREE.MathUtils.clamp((-v - TEMPLE.tiers[3]) / (TEMPLE.tiers[0] + 3 - TEMPLE.tiers[3]), 0, 1);
          const y = TEMPLE.base + top * (1 - ramp);
          steps.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, y - 0.3, p.z), q, new THREE.Vector3(TEMPLE.stairHalfW * 2, 0.6, 0.72)));
        }
        instanced(box(1, 1, 1), tDark, steps);
        // Pilar di sudut & tepi tiap undakan, kuil kecil (4 tiang + atap) di puncak.
        const cols: THREE.Matrix4[] = [];
        TEMPLE.tiers.forEach((t, i) => {
          const y = TEMPLE.base + (i + 1) * TEMPLE.step;
          const e = t - 1;
          for (const [u, v] of [[-e, -e], [e, -e], [-e, e], [e, e], [0, e], [-e, 0], [e, 0]] as [number, number][]) {
            if (i === TEMPLE.tiers.length - 1) continue;
            if (Math.abs(u) < TEMPLE.stairHalfW + 1 && v < 0) continue;
            const p = toWorld(u, v);
            const h = 3 + rr() * 2.5 - (rr() < 0.25 ? 2 : 0);
            cols.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, y + h / 2, p.z), q, new THREE.Vector3(1, h, 1)));
            obstacles.push({ x: p.x, z: p.z, r: 0.7 });
          }
        });
        const summit = TEMPLE.base + top;
        for (const [u, v] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]] as [number, number][]) {
          const p = toWorld(u, v);
          cols.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, summit + 2.6, p.z), q, new THREE.Vector3(1.1, 5.2, 1.1)));
          obstacles.push({ x: p.x, z: p.z, r: 0.75 });
        }
        instanced(new THREE.CylinderGeometry(0.45, 0.52, 1, 12), tStone, cols);
        addMesh(box(9.5, 0.9, 9.5), tDark, new THREE.Matrix4().compose(new THREE.Vector3(TEMPLE.x, summit + 5.6, TEMPLE.z), q, new THREE.Vector3(1, 1, 1)));
        addMesh(new THREE.ConeGeometry(6.6, 2.6, 4), tStone, new THREE.Matrix4().compose(new THREE.Vector3(TEMPLE.x, summit + 7.3, TEMPLE.z), yawQ(TEMPLE.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
        // Prasasti rune bercahaya di tengah puncak + dua obelisk penjaga di kaki tangga.
        addMesh(new THREE.OctahedronGeometry(0.8), rune, new THREE.Matrix4().makeTranslation(TEMPLE.x, summit + 1.6, TEMPLE.z), false);
        for (const sg of [-1, 1]) {
          const p = toWorld(sg * (TEMPLE.stairHalfW + 2.2), -(TEMPLE.tiers[0] + 2.5));
          const yb = heightAt(field, p.x, p.z);
          addMesh(new THREE.CylinderGeometry(0.5, 1.1, 9, 4), tDark, new THREE.Matrix4().compose(new THREE.Vector3(p.x, yb + 4.5, p.z), yawQ(TEMPLE.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
          addMesh(new THREE.OctahedronGeometry(0.55), rune, new THREE.Matrix4().makeTranslation(p.x, yb + 9.6, p.z), false);
          obstacles.push({ x: p.x, z: p.z, r: 1.1 });
        }
        envAnims.push((t) => {
          rune.emissiveIntensity = 1.3 + Math.sin(t * 1.5) * 0.5;
        });
      }

      // ---------------------------------------------------------------- Frostpeak: retakan gletser, jembatan es & tebing es
      if (mapId === "frost") {
        const ice = new THREE.MeshStandardMaterial({ color: "#cdefff", emissive: "#38bdf8", emissiveIntensity: 0.25, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 });
        const iceDeep = new THREE.MeshStandardMaterial({ color: "#7cc8ee", emissive: "#0ea5e9", emissiveIntensity: 0.3, roughness: 0.15, transparent: true, opacity: 0.82 });
        const mist = new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
        realmMats.push(ice, iceDeep, mist);
        // Garis tengah retakan (dari crevasseDist): sampel sepanjang segmen.
        const pts: { x: number; z: number; w: number }[] = [];
        const abx = CREVASSE.bx - CREVASSE.ax;
        const abz = CREVASSE.bz - CREVASSE.az;
        const L = Math.hypot(abx, abz);
        const nx = -abz / L;
        const nz = abx / L;
        for (let i = 0; i <= 60; i++) {
          const t = i / 60;
          const off = Math.sin(t * Math.PI * 3) * CREVASSE.bend;
          pts.push({ x: CREVASSE.ax + abx * t + nx * off, z: CREVASSE.az + abz * t + nz * off, w: CREVASSE.w + 0.6 });
        }
        const mm = mistStrip(pts, (x, z) => heightAt(field, x + nx * 8, z + nz * 8) - 5, mist, false);
        envAnims.push((t) => {
          mist.opacity = 0.26 + Math.sin(t * 0.7) * 0.06;
          mm.position.y = Math.sin(t * 0.5) * 0.3;
        });
        // Bilah es di kedua bibir retakan.
        const shards: THREE.Matrix4[] = [];
        pts.forEach((p, i) => {
          if (i % 2) return;
          for (const sg of [-1, 1]) {
            const x = p.x + nx * (CREVASSE.w + 1.2) * sg;
            const z = p.z + nz * (CREVASSE.w + 1.2) * sg;
            const h = 1.5 + rr() * 3.5;
            shards.push(mat4(at(x, z, -0.4), rr() * 6, new THREE.Vector3(0.9 + rr(), h, 0.9 + rr()), (rr() - 0.5) * 0.5));
          }
        });
        instanced(prism, ice, shards);
        // Dua jembatan es melengkung menyeberangi retakan.
        for (const t of [0.3, 0.74]) {
          const off = Math.sin(t * Math.PI * 3) * CREVASSE.bend;
          const cx = CREVASSE.ax + abx * t + nx * off;
          const cz = CREVASSE.az + abz * t + nz * off;
          stoneBridge(cx, cz, Math.atan2(nz, nx), CREVASSE.w + 3.5, ice, iceDeep, 12);
        }
        // Tebing gletser: lempeng es raksasa miring di luar tepi peta (bukan dinding cincin).
        const cliffs: THREE.Matrix4[] = [];
        for (let i = 0; i < byQ(40, 56, 72); i++) {
          const a = (i / byQ(40, 56, 72)) * Math.PI * 2 + rr() * 0.08;
          const er = edgeRadius(mapId, a);
          // Berdiri di kaki tebing batas (bukan di puncaknya) → dinding gletser, tidak melayang.
          const d = er + 2 + rr() * 4;
          const x = OX + Math.cos(a) * d;
          const z = OZ + Math.sin(a) * d;
          const foot = heightAt(field, OX + Math.cos(a) * (er - 1), OZ + Math.sin(a) * (er - 1));
          const h = 14 + rr() * 22;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rr() - 0.5) * 0.25, -a + Math.PI / 2 + (rr() - 0.5) * 0.6, (rr() - 0.5) * 0.2));
          cliffs.push(new THREE.Matrix4().compose(new THREE.Vector3(x, foot - 1.5, z), q, new THREE.Vector3(8 + rr() * 8, h, 3 + rr() * 3)));
        }
        instanced(prism, iceDeep, cliffs);
      }

      // ---------------------------------------------------------------- Ignis: jembatan batu di atas sungai lava
      if (mapId === "ignis") {
        const basalt = new THREE.MeshStandardMaterial({ color: "#2b2522", roughness: 0.9 });
        const trim = new THREE.MeshStandardMaterial({ color: "#3a2f2a", roughness: 0.85 });
        const lantern = new THREE.MeshStandardMaterial({ color: "#2a0d05", emissive: "#f97316", emissiveIntensity: 2.2, toneMapped: false });
        realmMats.push(basalt, trim, lantern);
        const lamps: THREE.Matrix4[] = [];
        for (const ox of [-62, -8, 48]) {
          const x = IG.x + ox;
          const z = lavaZ(x);
          if (!insideEdge(x, z, 10)) continue;
          // Tegak lurus alur lava (turunan lavaZ).
          const slope = (lavaZ(x + 0.5) - lavaZ(x - 0.5)) / 1;
          const ang = Math.atan2(1, -slope);
          const br = stoneBridge(x, z, ang, 8.5, basalt, trim, 4);
          for (const end of [-1, 1]) {
            for (const sg of [-1, 1]) {
              const t = end * (br.half - 0.6);
              const px = x + br.dx * t + br.dz * (BRIDGE_HALF_W + 0.2) * sg;
              const pz = z + br.dz * t - br.dx * (BRIDGE_HALF_W + 0.2) * sg;
              lamps.push(mat4(new THREE.Vector3(px, deckY(br, t) + 1.2, pz), 0, new THREE.Vector3(0.35, 0.5, 0.35)));
            }
          }
        }
        instanced(new THREE.OctahedronGeometry(1), lantern, lamps, false);
        envAnims.push((t) => {
          lantern.emissiveIntensity = 1.8 + Math.sin(t * 3.1) * 0.5;
        });
      }

      // ---------------------------------------------------------------- Abyss: gerbang gotik, jurang kabut & Altar Pemanggilan
      if (mapId === "crater") {
        const darkStone = new THREE.MeshStandardMaterial({ color: "#1b1622", roughness: 0.62, metalness: 0.35 });
        const altarStone = new THREE.MeshStandardMaterial({ color: "#26202f", roughness: 0.7, metalness: 0.25 });
        const rim = new THREE.MeshStandardMaterial({ color: "#3b0712", emissive: "#e11d48", emissiveIntensity: 1.8, toneMapped: false });
        const runeVio = new THREE.MeshStandardMaterial({ color: "#2e1065", emissive: "#a855f7", emissiveIntensity: 2, toneMapped: false, side: THREE.DoubleSide });
        const mist = new THREE.MeshBasicMaterial({ color: "#7e22ce", transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
        const mist2 = new THREE.MeshBasicMaterial({ color: "#be123c", transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
        realmMats.push(darkStone, altarStone, rim, runeVio, mist, mist2);
        const A0 = { x: ALTAR.x, z: ALTAR.z };
        // Undakan altar (tangga batu melingkar lebar) — mengikuti undakan medan.
        ALTAR.tiers.forEach((r, i) => {
          const top = ALTAR.floor + (i + 1) * ALTAR.step;
          addMesh(new THREE.CylinderGeometry(r, r + 0.35, ALTAR.step + 0.06, 48), altarStone, new THREE.Matrix4().makeTranslation(A0.x, top - ALTAR.step / 2 - 0.03, A0.z));
          addMesh(new THREE.TorusGeometry(r - 0.15, 0.08, 6, 64), rim, new THREE.Matrix4().compose(new THREE.Vector3(A0.x, top + 0.02, A0.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)), false);
        });
        const summit = ALTAR.floor + ALTAR.tiers.length * ALTAR.step;
        // Lingkaran pemanggilan berpendar + kristal inti melayang di puncak.
        const circle = addMesh(new THREE.RingGeometry(2.2, 4.4, 6, 1), runeVio, new THREE.Matrix4().compose(new THREE.Vector3(A0.x, summit + 0.05, A0.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)), false);
        const core = addMesh(new THREE.OctahedronGeometry(1.4).scale(0.8, 1.7, 0.8), rim, new THREE.Matrix4().makeTranslation(A0.x, summit + 9, A0.z), false);
        // 4 obelisk di tepi puncak.
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const x = A0.x + Math.cos(a) * 5;
          const z = A0.z + Math.sin(a) * 5;
          addMesh(new THREE.CylinderGeometry(0.28, 0.6, 5.5, 4), darkStone, new THREE.Matrix4().compose(new THREE.Vector3(x, summit + 2.75, z), yawQ(a), new THREE.Vector3(1, 1, 1)));
          addMesh(new THREE.OctahedronGeometry(0.4), rim, new THREE.Matrix4().makeTranslation(x, summit + 6, z), false);
          obstacles.push({ x, z, r: 0.8 });
        }
        // Pilar raksasa gotik melingkari altar (antara altar & jurang).
        const pillars: THREE.Matrix4[] = [];
        const spires: THREE.Matrix4[] = [];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2;
          const x = A0.x + Math.cos(a) * 19.5;
          const z = A0.z + Math.sin(a) * 19.5;
          const yb = heightAt(field, x, z) - 0.5;
          const h = 15 + (i % 2) * 5;
          pillars.push(new THREE.Matrix4().compose(new THREE.Vector3(x, yb + h / 2, z), yawQ(a), new THREE.Vector3(2.2, h, 2.2)));
          spires.push(new THREE.Matrix4().compose(new THREE.Vector3(x, yb + h + 2.5, z), yawQ(a + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
          obstacles.push({ x, z, r: 1.5 });
        }
        instanced(box(1, 1, 1), darkStone, pillars);
        instanced(new THREE.ConeGeometry(1.7, 5, 4), darkStone, spires);
        // Kabut jurang: dua pita pendar mengikuti bentuk jurang yang berlekuk.
        const ring = (lift: number, widen: number) =>
          Array.from({ length: 120 }, (_, i) => {
            const a = (i / 120) * Math.PI * 2;
            const [r0, r1] = chasmR(a);
            const rm = (r0 + r1) / 2;
            return { x: A0.x + Math.cos(a) * rm, z: A0.z + Math.sin(a) * rm, w: (r1 - r0) / 2 + widen, lift };
          });
        const m1 = mistStrip(ring(0, 0.4), () => ALTAR.floor - 6, mist, true);
        const m2 = mistStrip(ring(0, 1.2), () => ALTAR.floor - 2.5, mist2, true);
        // Jembatan batu di atas jurang: utama ke arah waypoint + tiga lainnya.
        const wp = myWaypoints[0];
        const mainA = wp ? Math.atan2(wp.z - A0.z, wp.x - A0.x) : Math.PI / 2;
        let mainBridge: { cx: number; cz: number; dx: number; dz: number; half: number; hA: number; hB: number } | null = null;
        for (let k = 0; k < 4; k++) {
          const a = mainA + (k * Math.PI) / 2;
          const [r0, r1] = chasmR(a);
          const rm = (r0 + r1) / 2;
          const br = stoneBridge(A0.x + Math.cos(a) * rm, A0.z + Math.sin(a) * rm, a, (r1 - r0) / 2 + 3, darkStone, altarStone, 16);
          if (k === 0) mainBridge = br;
        }
        // Kompleks gerbang gotik di ujung luar jembatan utama: dua menara, lengkung runcing, dinding sayap & tangga lebar.
        if (mainBridge) {
          const [, r1] = chasmR(mainA);
          const gd = r1 + 6;
          const gx = A0.x + Math.cos(mainA) * gd;
          const gz = A0.z + Math.sin(mainA) * gd;
          const tx = -Math.sin(mainA);
          const tz = Math.cos(mainA);
          const yaw = Math.atan2(Math.cos(mainA), Math.sin(mainA));
          const gy = heightAt(field, gx, gz) - 0.4;
          const gate = new THREE.Group();
          gate.position.set(gx, gy, gz);
          gate.rotation.y = yaw;
          const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rz = 0) => {
            realmGeos.push(geo);
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z);
            m.rotation.z = rz;
            m.castShadow = true;
            m.receiveShadow = true;
            gate.add(m);
          };
          for (const sg of [-1, 1]) {
            // Menara gerbang.
            part(box(3.4, 22, 3.4), darkStone, sg * 5.2, 11, 0);
            part(new THREE.ConeGeometry(2.9, 8, 4), darkStone, sg * 5.2, 26, 0);
            part(box(0.6, 5, 0.3), rim, sg * 5.2, 15, -1.8);
            // Lengkung runcing (dua balok miring bertemu di tengah).
            part(box(1.2, 8.6, 1.6), darkStone, sg * 2.2, 14.2, 0, sg * 0.5);
            // Dinding sayap + menara kecil di ujung.
            part(box(10, 9, 1.6), darkStone, sg * 12, 4.5, 0.6);
            part(new THREE.CylinderGeometry(1.6, 1.9, 13, 8), darkStone, sg * 17.6, 6.5, 0.6);
            part(new THREE.ConeGeometry(2.1, 6, 8), darkStone, sg * 17.6, 16, 0.6);
            // Penghalang menara & dinding.
            const wx = gx + tx * 5.2 * sg;
            const wz = gz + tz * 5.2 * sg;
            obstacles.push({ x: wx, z: wz, r: 2.3 });
            wallObstacles(gx + tx * 7.5 * sg, gz + tz * 7.5 * sg, gx + tx * 17.6 * sg, gz + tz * 17.6 * sg, 1.3);
          }
          part(new THREE.OctahedronGeometry(1.3), rim, 0, 19.2, 0);
          scene.add(gate);
          // Tangga lebar menuju gerbang (sisi luar).
          const steps: THREE.Matrix4[] = [];
          for (let i = 0; i < 6; i++) {
            const d = gd + 3 + i * 1.3;
            const x = A0.x + Math.cos(mainA) * d;
            const z = A0.z + Math.sin(mainA) * d;
            steps.push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(field, x, z) - 0.05 + (5 - i) * 0.06, z), yawQ(yaw), new THREE.Vector3(9 - i * 0.2, 0.35, 1.25)));
          }
          instanced(box(1, 1, 1), altarStone, steps);
        }
        envAnims.push((t) => {
          rim.emissiveIntensity = 1.6 + Math.sin(t * 1.3) * 0.5;
          runeVio.emissiveIntensity = 1.8 + Math.sin(t * 2.1) * 0.6;
          circle.rotation.z = t * 0.35;
          core.position.y = summit + 9 + Math.sin(t * 0.9) * 0.6;
          core.rotation.y = t * 0.6;
          mist.opacity = 0.3 + Math.sin(t * 0.8) * 0.07;
          mist2.opacity = 0.15 + Math.sin(t * 1.1 + 1) * 0.05;
          m1.position.y = Math.sin(t * 0.4) * 0.4;
          m2.position.y = Math.sin(t * 0.5 + 2) * 0.3;
        });
      }
    }
    if (mapId === "crater") {
      // Kristal melayang (naik-turun pelan) di sekitar kawah. Kompleks gerbang gotik & altar: lihat blok landmark bertingkat.
      const glowRed = new THREE.MeshStandardMaterial({ color: "#3b0712", emissive: "#e11d48", emissiveIntensity: 2.2, toneMapped: false });
      realmMats.push(glowRed);
      // Kristal melayang (naik-turun pelan) + kabut bayangan di tanah (lihat cuaca "ash").
      const floatMat = new THREE.MeshStandardMaterial({ color: "#a21caf", emissive: "#e11d48", emissiveIntensity: 1.8, roughness: 0.1, transparent: true, opacity: 0.85, toneMapped: false });
      realmMats.push(floatMat);
      const fGeo = new THREE.OctahedronGeometry(0.7).scale(0.7, 1.8, 0.7);
      realmGeos.push(fGeo);
      const floats: { x: number; z: number; y: number; s: number; ph: number }[] = [];
      scatterIn("crater", byQ(10, 16, 24), 10, 1, (x, z) => floats.push({ x, z, y: heightAt(field, x, z) + 3 + rr() * 5, s: 0.7 + rr() * 1.6, ph: rr() * 6 }));
      const fm = new THREE.InstancedMesh(fGeo, floatMat, Math.max(1, floats.length));
      fm.count = floats.length;
      scene.add(fm);
      const fq = new THREE.Quaternion();
      const fp = new THREE.Vector3();
      const fs = new THREE.Vector3();
      const fmx = new THREE.Matrix4();
      const yAxis = new THREE.Vector3(0, 1, 0);
      envAnims.push((t) => {
        floats.forEach((f, i) => {
          fp.set(f.x, f.y + Math.sin(t * 0.9 + f.ph) * 0.6, f.z);
          fq.setFromAxisAngle(yAxis, t * 0.4 + f.ph);
          fm.setMatrixAt(i, fmx.compose(fp, fq, fs.setScalar(f.s)));
        });
        fm.instanceMatrix.needsUpdate = true;
        glowRed.emissiveIntensity = 1.8 + Math.sin(t * 1.4) * 0.6;
      });
    }
  }

  // ---- Rim-light karakter (Ruins, Frostpeak, Ignis, Abyss): cahaya tepi berwarna dunia.
  // Lampu titik kecil di belakang karakter (jangkauan pendek) → hanya tepi tubuh & tanah di dekatnya yang kena.
  const rimLight = B.rim ? new THREE.PointLight(B.rim, mapId === "crater" ? 9 : 5, 7, 1.4) : null;
  if (rimLight) scene.add(rimLight);

  // ---- Cuaca partikel di sekitar pemain (satu draw call, gerak di shader):
  // serbuk sari / debu cahaya / debu pasir / salju turun / bara api naik / abu iblis + kabut bayangan di tanah.
  const WEATHER = {
    pollen: { n: byQ(40, 70, 90), mode: 0, color: "#fffbe6", size: 14, box: 32, h: 6, alpha: 0.5 },
    motes: { n: byQ(40, 70, 90), mode: 0, color: "#fde68a", size: 18, box: 32, h: 5, alpha: 0.8 },
    dust: { n: byQ(50, 90, 120), mode: 0, color: "#ffb37a", size: 12, box: 36, h: 5, alpha: 0.55 },
    snow: { n: byQ(500, 900, 1400), mode: 1, color: "#eef6ff", size: 16, box: 44, h: 16, alpha: 0.9 },
    embers: { n: byQ(160, 280, 420), mode: 2, color: "#ff7a1a", size: 16, box: 40, h: 14, alpha: 1 },
    ash: { n: byQ(160, 260, 380), mode: 2, color: "#ff3a6a", size: 13, box: 40, h: 12, alpha: 0.85 },
  } as const;
  const W = WEATHER[B.weather];
  const weatherU = {
    uCenter: { value: new THREE.Vector3() },
    uTime: time,
    uMap: { value: null as THREE.Texture | null },
    uColor: { value: new THREE.Color(W.color) },
    uMode: { value: W.mode as number },
    uSize: { value: W.size as number },
    uBox: { value: W.box as number },
    uH: { value: W.h as number },
    uAlpha: { value: W.alpha as number },
  };
  {
    const glowTex = canvasTexture(64, 64, (c) => {
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.3, "rgba(255,255,220,0.6)");
      gr.addColorStop(1, "rgba(255,255,200,0)");
      c.fillStyle = gr;
      c.fillRect(0, 0, 64, 64);
    });
    weatherU.uMap.value = glowTex;
    const makeLayer = (n: number, u: typeof weatherU, blending: THREE.Blending, seedN: number) => {
      const pos = new Float32Array(n * 3);
      const seed = new Float32Array(n);
      const rr = rng(seedN);
      for (let i = 0; i < n; i++) {
        pos.set([(rr() - 0.5) * u.uBox.value, rr(), (rr() - 0.5) * u.uBox.value], i * 3);
        seed[i] = rr() * 100;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending,
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform vec3 uCenter;
          uniform float uTime, uMode, uSize, uBox, uH;
          varying float vA;
          void main() {
            vec3 p = position;
            float hb = uBox * 0.5;
            // Petak yang mengikuti pemain (dibungkus).
            p.xz = mod(p.xz - uCenter.xz + hb, uBox) - hb + uCenter.xz;
            float y;
            if (uMode < 0.5) {
              // Melayang pelan (serbuk/debu cahaya).
              p.x += sin(uTime * 0.6 + aSeed) * 0.8;
              p.z += cos(uTime * 0.5 + aSeed * 1.3) * 0.8;
              y = 0.4 + p.y * uH + sin(uTime * 0.9 + aSeed * 2.1) * 0.35;
              vA = 0.35 + 0.65 * max(0.0, sin(uTime * 1.7 + aSeed * 3.0));
            } else if (uMode < 1.5) {
              // Salju turun sambil bergoyang.
              y = mod(p.y * uH - uTime * (0.9 + fract(aSeed) * 0.8), uH) - 2.0;
              p.x += sin(uTime * 0.8 + aSeed) * 0.6;
              p.z += cos(uTime * 0.6 + aSeed * 1.7) * 0.6;
              vA = 1.0 - smoothstep(uH - 5.0, uH - 2.0, y);
            } else if (uMode < 2.5) {
              // Bara/abu naik berkelok.
              y = mod(p.y * uH + uTime * (0.8 + fract(aSeed) * 1.2), uH) - 1.0;
              p.x += sin(uTime * 1.3 + aSeed + y * 0.5) * 0.7;
              p.z += cos(uTime * 1.1 + aSeed * 1.3 + y * 0.4) * 0.7;
              vA = smoothstep(-1.0, 0.5, y) * (1.0 - smoothstep(uH * 0.55, uH - 1.0, y)) * (0.55 + 0.45 * sin(uTime * 6.0 + aSeed * 5.0));
            } else {
              // Kabut bayangan rendah di tanah.
              p.x += sin(uTime * 0.12 + aSeed) * 2.0;
              p.z += cos(uTime * 0.1 + aSeed * 1.7) * 2.0;
              y = 0.2 + p.y * uH;
              vA = 0.6 + 0.4 * sin(uTime * 0.4 + aSeed);
            }
            p.y = uCenter.y + y;
            vA *= 1.0 - smoothstep(hb * 0.6, hb, length(p.xz - uCenter.xz));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = uSize * 1.6 / max(0.5, -mv.z) * (uMode > 2.5 ? 18.0 : 1.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uColor;
          uniform float uAlpha, uMode;
          varying float vA;
          void main() {
            vec4 t = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(uColor * (uMode > 2.5 ? 1.0 : 1.6), t.a * vA * uAlpha);
          }`,
      });
      const pts = new THREE.Points(g, mat);
      pts.frustumCulled = false;
      scene.add(pts);
    };
    makeLayer(W.n, weatherU, THREE.AdditiveBlending, 777);
    if (B.weather === "ash") {
      // Kabut bayangan pekat di tanah (titik besar, campuran biasa, ungu gelap).
      const mistU = { ...weatherU, uColor: { value: new THREE.Color("#1a0618") }, uMode: { value: 3 }, uSize: { value: 9 }, uBox: { value: 48 }, uH: { value: 1.2 }, uAlpha: { value: 0.32 } };
      makeLayer(byQ(40, 70, 110), mistU, THREE.NormalBlending, 991);
    }
  }

  // ---- Gerbang antar-peta: di tepi peta, menghadap peta tetangga. Level kurang → tertutup.
  interface Gate {
    to: MapId;
    x: number;
    z: number;
    dx: number;
    dz: number;
    disc: THREE.ShaderMaterial;
  }
  const gates: Gate[] = [];
  {
    const label = (to: MapId) =>
      canvasTexture(512, 160, (g) => {
        g.fillStyle = "rgba(10,12,24,0.72)";
        g.beginPath();
        g.roundRect(8, 8, 496, 144, 28);
        g.fill();
        g.strokeStyle = MAPS[to].color;
        g.lineWidth = 4;
        g.stroke();
        g.textAlign = "center";
        g.fillStyle = "#f5f3ff";
        g.font = "700 50px Georgia, serif";
        g.fillText(MAPS[to].name, 256, 72, 470);
        g.fillStyle = "#fcd34d";
        g.font = "600 34px system-ui, sans-serif";
        g.fillText(MAPS[to].range, 256, 124);
      });
    for (const { to, x, z, ang } of gatePoints(mapId)) {
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const g = new THREE.Group();
      const yaw = Math.atan2(dx, dz);
      g.position.set(x, heightAt(field, x, z), z);
      g.rotation.y = yaw;
      // Gerbang batu dimensional: undakan, pilar berukir rune menyala, lengkung batu & batu rune melayang.
      const runeCol = new THREE.Color(MAPS[to].color);
      const runeMat = new THREE.MeshStandardMaterial({ color: "#1f1b26", emissive: runeCol, emissiveIntensity: 1.8, roughness: 0.5, toneMapped: false });
      realmMats.push(runeMat);
      for (let i = 0; i < 2; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(8.4 - i * 1.4, 0.3, 3.2 - i * 0.8), ruinMat);
        step.position.y = 0.15 + i * 0.3;
        step.receiveShadow = true;
        g.add(step);
      }
      for (const sgn of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 6.2, 1.3).translate(0, 3.1 + 0.6, 0), ruinMat);
        pillar.position.x = sgn * 2.55;
        pillar.castShadow = true;
        g.add(pillar);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), ruinMat);
        cap.position.set(sgn * 2.55, 7.05, 0);
        cap.castShadow = true;
        g.add(cap);
        // Ukiran rune bercahaya di muka pilar (depan & belakang).
        for (const face of [-1, 1]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.6, 0.04), runeMat);
          strip.position.set(sgn * 2.55, 3.6, face * 0.67);
          g.add(strip);
        }
        obstacles.push({ x: x + Math.cos(yaw) * sgn * 2.55, z: z - Math.sin(yaw) * sgn * 2.55, r: 0.8 });
      }
      // Lengkung batu di atas portal + kunci lengkung kristal.
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.5, 8, 24, Math.PI), ruinMat);
      arch.position.y = 7.0;
      arch.castShadow = true;
      g.add(arch);
      const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.55).scale(0.8, 1.3, 0.8), runeMat);
      keystone.position.y = 9.75;
      g.add(keystone);
      // Batu rune melayang mengitari portal.
      const orbit = new THREE.Group();
      orbit.position.y = 3.6;
      for (let i = 0; i < 4; i++) {
        const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), runeMat);
        const a = (i / 4) * Math.PI * 2;
        stone.position.set(Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0);
        orbit.add(stone);
      }
      g.add(orbit);
      envAnims.push((t) => {
        orbit.rotation.z = t * 0.5;
        keystone.rotation.y = t * 0.8;
      });
      // Pusaran portal (warna diatur tiap frame: biru-ungu = terbuka, merah = terkunci).
      const disc = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: time, uColor: { value: new THREE.Color("#8b5cf6") } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float a = atan(p.y, p.x);
            // Spiral dua lengan + denyut cincin tepi + inti terang.
            float spiral = 0.5 + 0.5 * sin(a * 2.0 + log(r + 0.05) * 7.0 - uTime * 3.4);
            float fine = 0.5 + 0.5 * sin(a * 7.0 - r * 14.0 + uTime * 2.1);
            float rim = smoothstep(0.78, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
            float core = 1.0 - smoothstep(0.0, 0.35, r);
            float edge = smoothstep(1.0, 0.86, r);
            vec3 col = uColor * (0.3 + spiral * 0.85 + fine * 0.2) + vec3(1.0) * core * 0.55 + uColor * rim * 1.6;
            gl_FragColor = vec4(col, edge * (0.5 + 0.35 * spiral + rim * 0.4));
          }`,
      });
      const portal = new THREE.Mesh(new THREE.CircleGeometry(2.05, 48).scale(1, 1.3, 1).translate(0, 3.5, 0), disc);
      g.add(portal);
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(to), transparent: true, depthWrite: false }));
      sign.scale.set(4.2, 1.3, 1);
      sign.position.y = 11.2;
      g.add(sign);
      scene.add(g);
      gates.push({ to, x, z, dx, dz, disc });
    }
  }
  /** Titik muncul: di depan gerbang asal (datang dari peta lain), plaza, atau waypoint/pusat peta. */
  const arrival = options.spawnFrom ? gates.find((g) => g.to === options.spawnFrom) : undefined;
  const spawnPt = arrival
    ? new THREE.Vector2(arrival.x - arrival.dx * 8, arrival.z - arrival.dz * 8)
    : options.spawnAt
      ? new THREE.Vector2(options.spawnAt.x, options.spawnAt.z)
      : isPlaza
      ? SPAWN_POINT.clone()
      : myWaypoints[0]
        ? new THREE.Vector2(myWaypoints[0].x, myWaypoints[0].z + 3)
        : new THREE.Vector2(OX, OZ);
  const spawnFacing = arrival ? Math.atan2(-arrival.dx, -arrival.dz) : Math.PI;
  /** Titik acuan level monster: pintu masuk dari Plaza (atau pusat plaza) — makin jauh, makin tinggi levelnya. */
  const plazaGate = gates.find((g) => g.to === "plaza");
  const levelAnchor = isPlaza ? new THREE.Vector2(PLAZA.x, PLAZA.y) : plazaGate ? new THREE.Vector2(plazaGate.x, plazaGate.z) : new THREE.Vector2(OX, OZ);
  let respawnPt: { x: number; z: number } | null = null;

  // ---- Campfire Plaza (api unggun, Hall of Memories, Merchant Market, papan panduan, papan misi, lemari)
  const plaza = isPlaza
    ? buildPlaza({
        scene,
        loader: new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
        heightAt: (x, z) => heightAt(field, x, z),
        obstacles,
        low,
        canvasTexture,
        roads: paths,
      })
    : null;
  if (plaza) stairs.push(...plaza.citadel.stairs);
  // Landmark Kenney: Benteng Kerangka & Desa Pos Jaga.
  const structures = buildStructures({
    scene,
    loader: new GLTFLoader(),
    heightAt: (x, z) => heightAt(field, x, z),
    obstacles,
    lights: !lite,
    fort: mapId === "ruins",
    hamlet: mapId === "woods",
  });

  // ---- Bangun semua yang butuh aset (langit, tanah bertekstur, pohon, semak, batu, air)
  const groundMats: THREE.Material[] = [];
  /** Tekstur detail tanah prosedural (CanvasTexture berulang): bintik, serat batu, retakan halus. */
  const detailTex = canvasTexture(256, 256, (g) => {
    const r = rng(4040);
    g.fillStyle = "rgb(150,150,150)";
    g.fillRect(0, 0, 256, 256);
    // Variasi warna lebar (bercak).
    for (let i = 0; i < 90; i++) {
      const v = 110 + Math.floor(r() * 90);
      g.fillStyle = `rgba(${v},${v},${v},0.18)`;
      g.beginPath();
      g.arc(r() * 256, r() * 256, 8 + r() * 26, 0, Math.PI * 2);
      g.fill();
    }
    // Bintik kerikil.
    for (let i = 0; i < 1600; i++) {
      const v = r() < 0.5 ? 70 + Math.floor(r() * 50) : 190 + Math.floor(r() * 60);
      g.fillStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.4})`;
      const sz = 0.6 + r() * 1.8;
      g.fillRect(r() * 256, r() * 256, sz, sz);
    }
    // Serat & retakan halus.
    g.lineCap = "round";
    for (let i = 0; i < 38; i++) {
      let x = r() * 256;
      let y = r() * 256;
      g.strokeStyle = `rgba(55,55,55,${0.25 + r() * 0.35})`;
      g.lineWidth = 0.6 + r() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 34;
        y += (r() - 0.5) * 34;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.colorSpace = THREE.NoColorSpace;
  detailTex.anisotropy = 4;
  const propSets: { list: Placed[]; matrices: THREE.Matrix4[]; meshes: THREE.InstancedMesh[]; range: number }[] = [];
  /** Pohon per varian: matriks & warna semua pohon + mesh detail (dekat) dan ringan (jauh). */
  const treeSets: { list: Placed[]; matrices: THREE.Matrix4[]; colors: THREE.Color[]; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] }[] = [];
  const TREE_NEAR = byQ(28, 36, 44);
  /** Jarak kamera→karakter untuk fade daun dekat kamera (diperbarui tiap frame). */
  const leafFade = { value: 0 };
  let lastCull = new THREE.Vector2(Infinity, Infinity);
  /**
   * Isi ulang instans yang berada dalam jangkauan karakter (dipanggil saat karakter sudah pindah > 4 m).
   * all = semua model & pohon (ringan) digambar — dipakai sekali saat memotret World Map dari atas.
   */
  const cullProps = (force = false, all = false) => {
    const px = player.pos.x;
    const pz = player.pos.z;
    if (!force && Math.hypot(px - lastCull.x, pz - lastCull.y) < 4) return;
    lastCull = all ? new THREE.Vector2(Infinity, Infinity) : new THREE.Vector2(px, pz);
    const near2 = all ? -1 : TREE_NEAR * TREE_NEAR;
    for (const set of treeSets) {
      let n = 0;
      let f = 0;
      set.list.forEach((t, i) => {
        const isNear = (t.x - px) ** 2 + (t.z - pz) ** 2 <= near2;
        const meshes = isNear ? set.near : set.far;
        const k = isNear ? n++ : f++;
        meshes[0].setMatrixAt(k, set.matrices[i]);
        meshes[1].setMatrixAt(k, set.matrices[i]);
        meshes[1].setColorAt(k, set.colors[i]);
      });
      set.near.forEach((mesh) => (mesh.count = n));
      set.far.forEach((mesh) => (mesh.count = f));
      for (const mesh of [...set.near, ...set.far]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    for (const set of propSets) {
      let n = 0;
      const r2 = all ? Infinity : set.range * set.range;
      set.list.forEach((p, i) => {
        if ((p.x - px) ** 2 + (p.z - pz) ** 2 > r2) return;
        for (const mesh of set.meshes) mesh.setMatrixAt(n, set.matrices[i]);
        n++;
      });
      for (const mesh of set.meshes) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
  const buildWithAssets = (A: Assets) => {
    // Langit & cahaya dari HDRI.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(A.sky).texture;
    pmrem.dispose();
    scene.environment = env;
    // HDRI hanya untuk pantulan PBR (redup, senja); langit = kubah gradien senja; matahari tetap rendah keemasan.
    scene.environmentIntensity = B.env;
    lightU.uSunDir.value.copy(sunDir);
    bakeField(sunDir);
    groundU.uGround.value = A.ground.grass.map;
    wood.map = A.bark.map;
    wood.normalMap = A.bark.normal;
    wood.color.set("#c9a98a");
    wood.needsUpdate = true;
    // Batu kuno abu-abu: hanya normal map (tekstur warna batu jalan terlalu cokelat).
    ruinMat.normalMap = A.ground.rock.normal;
    ruinMat.color.set("#a8a49c");
    ruinMat.needsUpdate = true;

    // Tanah: campuran rumput / tanah jalan / batu / lumpur dengan tekstur foto + normal map.
    const makeGround = (geo: THREE.BufferGeometry, far: boolean) => {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          tGrass: { value: A.ground.grass.map },
          tGrassN: { value: A.ground.grass.normal },
          tDirt: { value: A.ground.dirt.map },
          tDirtN: { value: A.ground.dirt.normal },
          tRock: { value: A.ground.rock.map },
          tRockN: { value: A.ground.rock.normal },
          tDetail: { value: detailTex },
          uTime: time,
        });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;")
          .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNor = normalize(mat3(modelMatrix) * objectNormal);");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vWPos;
            varying vec3 vWNor;
            uniform sampler2D tGrass, tGrassN, tDirt, tDirtN, tRock, tRockN, tDetail;
            uniform float uTime;
            vec3 splatW;
            float vVoid;
            float vLava;
            float vIce;
            #define BIOME ${B.ground}
            float lavaD(vec2 p) {
              float lz = ${IG.z.toFixed(1)} + sin((p.x - ${IG.x.toFixed(1)}) * 0.035) * 20.0 + sin((p.x - ${IG.x.toFixed(1)}) * 0.012 + 1.0) * 12.0;
              return abs(p.y - lz);
            }
            vec3 tri(sampler2D t, float s) {
              // Dua skala dicampur supaya pengulangan tekstur tidak kelihatan.
              return mix(texture2D(t, vWPos.xz / s).rgb, texture2D(t, vWPos.xz / (s * 3.7) + 0.37).rgb, 0.4);
            }`,
          )
          .replace(
            "#include <color_fragment>",
            `splatW = vColor.rgb;
            vec3 cGrass = tri(tGrass, ${far ? "18.0" : "3.2"}) * vec3(0.3, 0.5, 0.32);
            vec3 cDirt = tri(tDirt, 2.6);
            vec3 cRock = tri(tRock, ${far ? "24.0" : "4.0"});
            vec3 cMud = cDirt * vec3(0.55, 0.5, 0.45);
            vec3 albedo = cGrass;
            albedo = mix(albedo, cRock, splatW.g);
            albedo = mix(albedo, cMud, splatW.b);
            albedo = mix(albedo, cDirt, splatW.r);
            // Warna zona (dihitung dari posisi, tanpa tekstur tambahan).
            float edgeN = (tri(tRock, 9.0).r - 0.45) * 10.0;
            float mWoods = ${mapId === "woods" ? "1.0" : "0.0"} * (1.0 - smoothstep(${(REALM.woods.r * 0.7).toFixed(1)}, ${(REALM.woods.r * 1.05).toFixed(1)}, length(vWPos.xz - vec2(${REALM.woods.x.toFixed(1)}, ${REALM.woods.z.toFixed(1)})) + edgeN));
            float mRuins = ${mapId === "ruins" ? "1.0" : "0.0"} * (1.0 - smoothstep(${(REALM.ruins.r * 0.65).toFixed(1)}, ${(REALM.ruins.r * 1.0).toFixed(1)}, length(vWPos.xz - vec2(${REALM.ruins.x.toFixed(1)}, ${REALM.ruins.z.toFixed(1)})) + edgeN));
            vVoid = ${mapId === "crater" ? "1.0" : "0.0"} * (1.0 - smoothstep(${(REALM.crater.r * 0.8).toFixed(1)}, ${(REALM.crater.r * 1.02).toFixed(1)}, length(vWPos.xz - vec2(${REALM.crater.x.toFixed(1)}, ${REALM.crater.z.toFixed(1)})) + edgeN));
            albedo = mix(albedo, albedo * vec3(0.72, 0.92, 0.62), mWoods * (1.0 - splatW.r) * 0.8);
            vec3 ruinStone = vec3(dot(mix(cRock, cDirt, 0.3), vec3(0.33))) * vec3(1.02, 1.0, 0.96) * 1.1;
            albedo = mix(albedo, ruinStone, mRuins * 0.7);
            vec3 obsidian = vec3(0.025, 0.022, 0.035) + cRock * vec3(0.05, 0.045, 0.07);
            albedo = mix(albedo, obsidian, vVoid);
            vLava = 0.0;
            vIce = 0.0;
            #if BIOME == 1
              // Frostpeak: salju putih kebiruan, es mengilap di cekungan, batu di lereng curam.
              float drift = tri(tRock, 7.0).r;
              vec3 snow = vec3(0.82, 0.88, 0.97) * mix(0.9, 1.06, drift);
              vIce = smoothstep(0.52, 0.62, texture2D(tDetail, vWPos.xz / 41.0).r) * (1.0 - splatW.g);
              vec3 ice = vec3(0.45, 0.68, 0.86);
              albedo = mix(snow, ice, vIce * 0.85);
              albedo = mix(albedo, cRock * vec3(0.55, 0.62, 0.72), splatW.g * 0.85);
            #elif BIOME == 2
              // Ignis: kerak basalt hitam pekat + alur lava.
              float b1 = texture2D(tDetail, vWPos.xz / 49.0 + 0.27).r;
              float b2 = texture2D(tDetail, vWPos.xz / 13.0 + 0.66).r;
              vec3 basalt = (vec3(0.035, 0.03, 0.03) + cRock * vec3(0.07, 0.06, 0.055)) * mix(0.6, 1.4, b1) * mix(0.85, 1.15, b2);
              albedo = mix(basalt, cDirt * vec3(0.2, 0.15, 0.12), splatW.r * 0.55);
              vLava = (1.0 - smoothstep(2.4, 4.4, lavaD(vWPos.xz))) * (1.0 - smoothstep(92.0, 104.0, length(vWPos.xz - vec2(${IG.x.toFixed(1)}, ${IG.z.toFixed(1)}))));
              albedo = mix(albedo, vec3(0.35, 0.08, 0.01), vLava);
            #elif BIOME == 3
              // Abyss: obsidian retak berlapis — variasi gelap-terang dari noise 3 skala (tidak berulang seperti ubin).
              vVoid = 1.0;
              float o1 = texture2D(tDetail, vWPos.xz / 53.0 + 0.31).r;
              float o2 = texture2D(tDetail, vWPos.xz / 17.0 + 0.77).r;
              float o3 = texture2D(tDetail, vWPos.xz / 6.3 + 0.12).r;
              float shade = mix(0.55, 1.45, o1) * mix(0.8, 1.2, o2) * mix(0.9, 1.1, o3);
              albedo = (vec3(0.034, 0.026, 0.045) + cRock * vec3(0.07, 0.05, 0.08)) * shade;
              albedo = mix(albedo, albedo * vec3(1.25, 0.9, 1.35), smoothstep(0.55, 0.75, o2) * 0.5);
              albedo = mix(albedo, cDirt * vec3(0.16, 0.12, 0.13), splatW.r * 0.6);
            #elif BIOME == 4
              // Ruins: tanah pasir & batu hangat di bawah senja.
              vec3 sand = mix(cDirt, cRock, 0.4) * vec3(1.15, 0.98, 0.78);
              albedo = mix(albedo, sand, (1.0 - splatW.r * 0.5) * 0.55);
            #endif
            // Detail prosedural berulang (40×40 di seluruh peta): serat batu, retakan, variasi warna.
            float det = texture2D(tDetail, vWPos.xz / 9.0).r;
            albedo *= mix(0.72, 1.16, det);
            diffuseColor.rgb = albedo;`,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            #if BIOME == 1
              roughnessFactor = mix(roughnessFactor, 0.18, vIce);
            #elif BIOME == 2
              roughnessFactor = mix(roughnessFactor, 0.35, vLava);
            #elif BIOME == 3
              roughnessFactor = 0.72;
            #endif`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `{
              float sg = ${far ? "18.0" : "3.2"};
              vec3 nG = texture2D(tGrassN, vWPos.xz / sg).xyz * 2.0 - 1.0;
              vec3 nD = texture2D(tDirtN, vWPos.xz / 2.6).xyz * 2.0 - 1.0;
              vec3 nR = texture2D(tRockN, vWPos.xz / ${far ? "24.0" : "4.0"}).xyz * 2.0 - 1.0;
              vec3 tn = mix(mix(mix(nG, nR, splatW.g), nD * 0.8, splatW.b), nD, splatW.r);
              vec3 Nw = normalize(vWNor);
              vec3 T = normalize(vec3(1.0, 0.0, 0.0) - Nw * Nw.x);
              vec3 B = cross(T, Nw);
              vec3 nW = normalize(T * tn.x + B * tn.y + Nw * max(tn.z, 0.2));
              normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
            }`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            if (vVoid > 0.01) {
              // Retakan energi organik: garis kontur noise yang dibelokkan (bukan pola sin berulang seperti jaring).
              vec2 wq = vWPos.xz / 29.0 + vec2(texture2D(tDetail, vWPos.xz / 71.0 + 0.13).r, texture2D(tDetail, vWPos.xz / 67.0 + 0.58).r) * 0.9;
              float cn = texture2D(tDetail, wq).r;
              float crack = 1.0 - smoothstep(0.0, 0.03, abs(cn - 0.5));
              // Hanya menyala di jalur & sekitar Altar Pemanggilan; di dataran lain sangat redup.
              float altarGlow = 1.0 - smoothstep(10.0, 24.0, length(vWPos.xz - vec2(${ALTAR.x.toFixed(1)}, ${ALTAR.z.toFixed(1)})));
              crack *= clamp(splatW.r * 1.6 + altarGlow, 0.0, 1.0) * 0.92 + 0.08;
              float pulse = 0.6 + 0.4 * sin(uTime * 1.6 + vWPos.x * 0.15 + vWPos.z * 0.1);
              vec3 runeC = mix(vec3(0.9, 0.05, 0.12), vec3(0.5, 0.1, 0.85), 0.5 + 0.5 * sin(vWPos.x * 0.05 + vWPos.z * 0.04));
              totalEmissiveRadiance += runeC * crack * vVoid * pulse * ${B.ground === 3 ? "0.9" : "1.3"};
            }
            #if BIOME == 2
            {
              // Retakan lava menyala di kerak basalt + sungai lava mengalir (emissive #ea580c).
              vec2 wq = vWPos.xz / 23.0 + vec2(texture2D(tDetail, vWPos.xz / 61.0 + 0.41).r, texture2D(tDetail, vWPos.xz / 59.0 + 0.09).r) * 0.9;
              float cn = texture2D(tDetail, wq).r;
              // Retakan lava organik hanya di dekat sungai lava & jalur (tidak menutupi seluruh tanah).
              float nearLava = 1.0 - smoothstep(4.0, 18.0, lavaD(vWPos.xz));
              float crack = (1.0 - smoothstep(0.0, 0.028, abs(cn - 0.5))) * clamp(nearLava + splatW.r * 0.8, 0.0, 1.0);
              float pulse = 0.65 + 0.35 * sin(uTime * 2.0 + vWPos.x * 0.2 - vWPos.z * 0.13);
              float flow = 0.7 + 0.3 * sin(vWPos.x * 0.6 - uTime * 1.5 + sin(vWPos.z * 0.8) * 2.0);
              vec3 lava = vec3(0.92, 0.35, 0.05);
              totalEmissiveRadiance += lava * crack * pulse * 1.1 * (1.0 - vLava);
              totalEmissiveRadiance += mix(lava, vec3(1.0, 0.75, 0.2), flow * 0.6) * vLava * flow * 1.8;
            }
            #endif`,
          );
      };
      groundMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    makeGround(groundMesh, false);
    makeGround(farMesh, true);

    // Air danau: PBR (memantulkan langit HDRI) dengan warna & bening menurut kedalaman, riak bergerak.
    {
      const mat = new THREE.MeshStandardMaterial({ color: "#1d4b52", roughness: 0.04, metalness: 0, transparent: true, depthWrite: false });
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, fieldUniforms, { uTime: time, uWaterA: { value: new THREE.Color(B.water[0]) }, uWaterB: { value: new THREE.Color(B.water[1]) } });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
          .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\nuniform vec3 uWaterA, uWaterB;\n${TERRAIN_GLSL}`)
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            // Di luar data medan peta ini kedalaman tidak diketahui → jangan gambar air (mencegah air melayang).
            if (any(greaterThan(abs(vWPos.xz - uOrigin), vec2(uHalfWorld - 2.0)))) discard;
            float depth = ${WATER.toFixed(1)} - fieldAt(vWPos.xz).x;
            if (depth < -0.02) discard;
            // Biru-toska senja, semi-transparan (maks 0,78).
            diffuseColor.rgb = mix(uWaterA, uWaterB, smoothstep(0.0, 2.0, depth));
            diffuseColor.a = mix(0.32, 0.78, smoothstep(0.0, 1.4, depth));
            // Pengaman: pudar sebelum tepi pita air (tidak ada garis lurus di daratan).
            float rx = 122.0 + sin(vWPos.z * 0.0145 + 0.6) * 17.0 + sin(vWPos.z * 0.035 + 2.0) * 6.0;
            diffuseColor.a *= 1.0 - smoothstep(${(RIVER_W + 4.5).toFixed(1)}, ${(RIVER_W + 6.5).toFixed(1)}, abs(vWPos.x - rx));
            if (diffuseColor.a < 0.01) discard;`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `{
              vec2 p = vWPos.xz;
              float t = uTime;
              vec2 g = vec2(0.0);
              g += vec2(cos(p.x * 1.9 + t * 1.3), cos(p.y * 2.3 + t * 1.1)) * 0.06;
              g += vec2(cos(p.x * 4.7 - p.y * 2.1 + t * 2.2), cos(p.y * 5.3 + p.x * 1.7 - t * 1.9)) * 0.03;
              g += vec2(cos(p.x * 11.0 + p.y * 7.0 + t * 3.1), cos(p.y * 12.0 - p.x * 6.0 + t * 2.7)) * 0.012;
              normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);
            }`,
          );
      };
      // Pita air mengikuti alur sungai (shader membuang bagian yang lebih tinggi dari permukaan air).
      // Hanya bagian sungai yang lewat di dalam peta ini (peta tanpa sungai = tanpa air).
      const seg = 180;
      const pos: number[] = [];
      const idx: number[] = [];
      const w = RIVER_W + 7;
      let prevOk = false;
      for (let i = 0; i <= seg; i++) {
        const z = OZ - HALF + (SIZE * i) / seg;
        const x = riverX(z);
        const ok = Math.abs(x - OX) < HALF + w && Math.abs(z - OZ) <= HALF;
        if (ok) {
          const k = pos.length / 3;
          pos.push(x - w, 0, z, x + w, 0, z);
          if (prevOk) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
        }
        prevOk = ok;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setIndex(idx);
      const water = new THREE.Mesh(g, mat);
      water.position.set(0, WATER, 0);
      water.renderOrder = 2;
      if (idx.length) scene.add(water);
    }

    // Pohon.
    const barkMat = new THREE.MeshStandardMaterial({ map: A.bark.map, normalMap: A.bark.normal, roughness: 0.95 });
    const leafMat = windMaterial(
      // Lambert (bukan PBR): daun = lapisan kartu bertumpuk → shading per piksel jauh lebih murah di hutan lebat.
      new THREE.MeshLambertMaterial({ map: A.leafCard, alphaTest: 0.42, side: THREE.DoubleSide, color: new THREE.Color(B.leaf).multiplyScalar(1.12) }),
      time,
      0.018,
      2.5,
      leafFade,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    // Level-of-detail: ≤ TREE_NEAR m pakai pohon detail (berbayang); lebih jauh pakai versi ringan (kartu
    // daun sedikit tapi besar, tanpa dahan) — hutan lebat ribuan pohon tetap ringan. Diisi ulang di cullProps.
    for (let variant = 0; variant < 4; variant++) {
      const list = trees.filter((t) => t.kind === variant);
      if (!list.length) continue;
      const seed = 101 + variant * 17;
      const geo = treeGeometry(seed, variant);
      const far = treeGeometry(seed, variant, 1);
      const nearWood = new THREE.InstancedMesh(geo.wood, barkMat, list.length);
      const nearLeaf = new THREE.InstancedMesh(geo.leaves, leafMat, list.length);
      const farWood = new THREE.InstancedMesh(far.wood, barkMat, list.length);
      const farLeaf = new THREE.InstancedMesh(far.leaves, leafMat, list.length);
      const matrices: THREE.Matrix4[] = [];
      const colors: THREE.Color[] = [];
      list.forEach((t) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw);
        m.compose(new THREE.Vector3(t.x, heightAt(field, t.x, t.z) - 0.15, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
        matrices.push(m.clone());
        // Variasi warna daun per pohon (hijau hutan; pinus hijau tua; Frostpeak: tajuk bersalju; Ruins: kering keemasan).
        const v = hash2(Math.round(t.x * 7), Math.round(t.z * 7), 5);
        if (B.ground === 1) colors.push(new THREE.Color().setHSL(0.58, 0.25 + v * 0.15, 0.82 + v * 0.12));
        else if (B.ground === 4) colors.push(new THREE.Color().setHSL(0.11 + v * 0.05, 0.35 + v * 0.2, 0.45 + v * 0.15));
        else if (variant === 3) colors.push(new THREE.Color().setHSL(0.36 + v * 0.04, 0.3 + v * 0.12, 0.26 + v * 0.08));
        else if (variant === 2) colors.push(new THREE.Color().setHSL(0.24 + v * 0.05, 0.42 + v * 0.15, 0.48 + v * 0.12));
        else colors.push(new THREE.Color().setHSL(0.27 + v * 0.07, 0.35 + v * 0.2, 0.42 + v * 0.18));
      });
      for (const mesh of [nearLeaf, farLeaf]) mesh.setColorAt(0, colors[0]);
      for (const mesh of [nearWood, nearLeaf, farWood, farLeaf]) {
        const isNear = mesh === nearWood || mesh === nearLeaf;
        mesh.castShadow = isNear;
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.frustumCulled = false;
        scene.add(mesh);
      }
      treeSets.push({ list, matrices, colors, near: [nearWood, nearLeaf], far: [farWood, farLeaf] });
    }

    // Model Poly Haven (instans) — hanya yang dekat karakter yang digambar (lihat cullProps).
    for (const id of PROPS) {
      const list = props[id];
      if (!list.length) continue;
      const matrices = list.map((p, i) => {
        q.setFromEuler(new THREE.Euler((hash2(i, 5) - 0.5) * 0.15, p.yaw, (hash2(i, 6) - 0.5) * 0.15));
        const y = heightAt(field, p.x, p.z) - (id.startsWith("rock") || id === "boulder_01" ? 0.12 * p.s : 0.03);
        return new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(p.s, p.s, p.s));
      });
      // Batu ikut warna dunia (salju kebiruan, basalt gelap, obsidian, pasir senja).
      if (B.rock !== "#ffffff" && !ALPHA_PROPS.has(id)) for (const { mat } of A.props[id]) (mat as THREE.MeshStandardMaterial).color?.multiply(new THREE.Color(B.rock));
      const meshes = A.props[id].map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.count = 0;
        mesh.castShadow = SHADOW_PROPS.has(id);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
      });
      // Outskirts (hutan lebat): model berat cukup digambar lebih dekat — pepohonan menutupi yang jauh.
      propSets.push({ list, matrices, meshes, range: (PROP_RANGE[id] ?? 50) * (isPlaza ? (HEAVY_PROPS.has(id) ? 0.55 : 0.8) : 1) });
    }
    cullProps(true);
  };

  // ---- Karakter
  const player = {
    pos: new THREE.Vector3(spawnPt.x, heightAt(field, spawnPt.x, spawnPt.y), spawnPt.y),
    vel: new THREE.Vector3(),
    vy: 0,
    grounded: true,
    jumps: 0,
    flip: 0,
    flipping: false,
    ninja: 0,
    bow: 0, cast: 0,
    facing: spawnFacing,
    anim: "",
    animT: 0,
  };
  let asm: Assembly | null = null;
  // ---- Air: mengarungi (dangkal) & berenang (dalam). Kedalaman = WATER − tinggi dasar.
  const SWIM_DEPTH = 0.85;
  let swimming = false;
  let wading = false;
  let swimW = 0; // 0..1 transisi pose berenang
  let swimTilt = 0; // kemiringan badan (rad)
  let swimPhase = 0;
  let swimDashUntil = 0;
  let swimDashReady = 0;
  let shiftWas = false;
  let swimHintAt = -10;
  /** Serangan & skill dinonaktifkan saat berenang. */
  const canFight = () => {
    if (!swimming) return true;
    const now = performance.now() / 1000;
    if (now - swimHintAt > 2.5) {
      swimHintAt = now;
      options.onNotice?.("Tidak bisa menyerang saat berenang.");
    }
    return false;
  };
  const name = config.name.trim();
  /** Label nama di atas kepala: ukuran tetap di layar supaya selalu terbaca. */
  /**
   * Gelembung bicara = elemen HTML di atas kanvas (bukan tekstur WebGL): tetap tajam walau resolusi 3D
   * diturunkan otomatis demi FPS. Posisi layar dihitung tiap frame dari titik dunia (lihat layoutBubbles).
   */
  const bubbleLayer = document.createElement("div");
  bubbleLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5";
  if (canvas.parentElement) {
    if (getComputedStyle(canvas.parentElement).position === "static") canvas.parentElement.style.position = "relative";
    canvas.parentElement.appendChild(bubbleLayer);
  }
  const domBubbles = new Set<{ el: HTMLDivElement; position: THREE.Vector3 }>();
  const makeBubble = (text: string) => {
    const el = document.createElement("div");
    el.style.cssText =
      "position:absolute;left:0;top:0;max-width:240px;padding:6px 11px;border-radius:12px;background:rgba(255,255,255,0.96);color:#111318;" +
      "font:600 13px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,0.3);" +
      "white-space:normal;overflow-wrap:break-word;will-change:transform;display:none";
    el.textContent = text;
    const tail = document.createElement("span");
    tail.style.cssText = "position:absolute;left:50%;bottom:-5px;width:10px;height:10px;margin-left:-5px;background:rgba(255,255,255,0.96);transform:rotate(45deg)";
    el.appendChild(tail);
    bubbleLayer.appendChild(el);
    const entry = { el, position: new THREE.Vector3(0, -9999, 0) };
    domBubbles.add(entry);
    return {
      sprite: entry,
      dispose() {
        domBubbles.delete(entry);
        el.remove();
      },
    };
  };
  const projV = new THREE.Vector3();
  /** Taruh gelembung HTML di atas kepala (proyeksi kamera); sembunyikan bila di belakang kamera / terlalu jauh. */
  const layoutBubbles = () => {
    if (!domBubbles.size) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    for (const b of domBubbles) {
      projV.copy(b.position);
      const far = projV.distanceTo(camera.position) > 40;
      projV.project(camera);
      if (far || projV.z > 1 || b.position.y < -9000) {
        b.el.style.display = "none";
        continue;
      }
      b.el.style.display = "block";
      const x = (projV.x * 0.5 + 0.5) * w;
      const y = (-projV.y * 0.5 + 0.5) * h;
      b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, calc(-100% - 8px))`;
    }
  };
  const makeLabel = (text: string, opts: { bubble?: boolean } = {}) => {
    const tex = canvasTexture(1024, 256, (g) => {
      if (!text) return;
      g.font = opts.bubble ? "500 64px system-ui, -apple-system, sans-serif" : "600 96px system-ui, -apple-system, sans-serif";
      const w = Math.min(1000, g.measureText(text).width + 120);
      const x = (1024 - w) / 2;
      g.fillStyle = opts.bubble ? "rgba(255,255,255,0.92)" : "rgba(10,12,16,0.55)";
      g.beginPath();
      g.roundRect(x, 48, w, 160, opts.bubble ? 40 : 80);
      g.fill();
      g.fillStyle = opts.bubble ? "#111318" : "#ffffff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 512, 132, 940);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, transparent: true, fog: false, sizeAttenuation: false }));
    sprite.scale.set(0.24, 0.06, 1);
    sprite.renderOrder = 10;
    scene.add(sprite);
    return {
      sprite,
      dispose() {
        scene.remove(sprite);
        tex.dispose();
        sprite.material.dispose();
      },
    };
  };
  /**
   * Nameplate: "[Lv. XX] Nama" + badge gelar berwarna tier di bawahnya. Tier tertinggi bergradien
   * mengalir → kanvasnya digambar ulang ±12×/detik (hanya untuk nameplate tier itu).
   */
  const makePlate = (plateName: string, level: number | null) => {
    if (level === null) {
      const l = makeLabel(plateName);
      return { sprite: l.sprite, level: null as number | null, setLevel: () => {}, animate: () => {}, dispose: l.dispose };
    }
    const W = 1024;
    const H = 512;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    let lv = clampLevel(level);
    let last = -1;
    const draw = (phase: number) => {
      drawNameplate(g, W, H, lv, plateName, phase);
      tex.needsUpdate = true;
    };
    draw(0);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, transparent: true, fog: false, sizeAttenuation: false }));
    sprite.scale.set(0.24, 0.12, 1);
    // Titik jangkar = baris nama (badge gelar menggantung di bawahnya, di atas kepala).
    sprite.center.set(0.5, 0.82);
    sprite.renderOrder = 10;
    scene.add(sprite);
    return {
      sprite,
      get level() {
        return lv;
      },
      setLevel(next: number) {
        const n = clampLevel(next);
        if (n === lv) return;
        lv = n;
        draw(0);
      },
      animate(t: number) {
        if (!getLevelTitle(lv).gradient || !sprite.visible) return;
        const step = Math.floor(t * 12);
        if (step === last) return;
        last = step;
        draw((t / 3) % 1);
      },
      dispose() {
        scene.remove(sprite);
        tex.dispose();
        sprite.material.dispose();
      },
    };
  };
  const nameLabel = makePlate(name, options.level ?? null);
  const tag = nameLabel.sprite;
  tag.visible = !!name;
  const tagTex = { dispose: () => nameLabel.dispose() };

  // ---- Gelembung chat (diri sendiri & pemain lain)
  const bubbles = new Map<string, { label: ReturnType<typeof makeBubble>; until: number }>();
  const setBubble = (id: string, text: string) => {
    bubbles.get(id)?.label.dispose();
    const clean = text.length > 120 ? `${text.slice(0, 118)}…` : text;
    bubbles.set(id, { label: makeBubble(clean), until: performance.now() + 6000 });
  };
  const placeBubble = (id: string, x: number, y: number, z: number) => {
    const b = bubbles.get(id);
    if (!b) return;
    if (performance.now() > b.until) {
      b.label.dispose();
      bubbles.delete(id);
      return;
    }
    b.label.sprite.position.set(x, y + 0.45, z);
  };

  // ---- Pemain lain (multiplayer)
  interface Peer {
    state: PeerState;
    pos: THREE.Vector3;
    facing: number;
    asm: Assembly | null;
    key: string;
    loading: string | null;
    anim: string;
    animT: number;
    label: ReturnType<typeof makePlate>;
  }
  const peers = new Map<string, Peer>();
  const MAX_PEERS = byQ(6, 12, 20);
  const loadPeerLook = (peer: Peer) => {
    const cfg = decodeConfig(peer.state.code);
    if (!cfg) return;
    const key = lookKey(cfg);
    if (peer.key === key || peer.loading === key) return;
    peer.loading = key;
    loadCharacter(cfg, () => {})
      .then((source) => {
        if (!active || peers.get(peer.state.id) !== peer || peer.loading !== key) return;
        if (peer.asm) {
          scene.remove(peer.asm.root);
          releaseAssembly(peer.asm);
        }
        const next = buildAssembly(source, key);
        next.root.rotation.order = "YXZ";
        next.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = !low;
        });
        peer.asm = next;
        peer.key = key;
        peer.loading = null;
        peer.anim = "";
        scene.add(next.root);
      })
      .catch(() => (peer.loading = null));
  };
  const upsertPeer = (state: PeerState) => {
    let peer = peers.get(state.id);
    if (!peer) {
      if (peers.size >= MAX_PEERS) return;
      peer = {
        state,
        pos: new THREE.Vector3(state.x, state.y, state.z),
        facing: state.f,
        asm: null,
        key: "",
        loading: null,
        anim: "",
        animT: 0,
        label: makePlate(state.name, state.l ?? null),
      };
      peers.set(state.id, peer);
    } else if (peer.state.name !== state.name || (peer.label.level === null) !== (state.l == null)) {
      peer.label.dispose();
      peer.label = makePlate(state.name, state.l ?? null);
    } else if (state.l != null) peer.label.setLevel(state.l);
    peer.state = state;
    loadPeerLook(peer);
  };
  const removePeer = (id: string) => {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.label.dispose();
    if (peer.asm) {
      scene.remove(peer.asm.root);
      releaseAssembly(peer.asm);
    }
    bubbles.get(id)?.label.dispose();
    bubbles.delete(id);
  };
  const stepPeers = (dt: number) => {
    const k = 1 - Math.exp(-dt * 10);
    for (const peer of peers.values()) {
      const s = peer.state;
      peer.pos.x += (s.x - peer.pos.x) * k;
      peer.pos.y += (s.y - peer.pos.y) * k;
      peer.pos.z += (s.z - peer.pos.z) * k;
      // Terlalu jauh dari posisi terakhir (teleport) → langsung pindah.
      if (peer.pos.distanceToSquared(new THREE.Vector3(s.x, s.y, s.z)) > 100) peer.pos.set(s.x, s.y, s.z);
      let diff = s.f - peer.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      peer.facing += diff * k;
      const top = peer.asm?.topY ?? 1.8;
      peer.label.sprite.position.set(peer.pos.x, peer.pos.y + top + 0.2, peer.pos.z);
      peer.label.animate(performance.now() / 1000);
      placeBubble(s.id, peer.pos.x, peer.pos.y + top + 0.2, peer.pos.z);
      const asm = peer.asm;
      if (!asm) continue;
      const want = s.a || "idle";
      if (peer.anim !== want && playMocap(asm, want, 0.25)) {
        peer.anim = want;
        peer.animT = 0;
      }
      peer.animT += dt;
      asm.root.position.copy(peer.pos);
      asm.root.rotation.set(0, peer.facing, 0);
      asm.root.updateMatrixWorld(true);
      for (const inst of asm.instances) poseFrame(inst, dt, peer.animT);
    }
  };

  // ---- NPC penjaga toko (hanya di Sanctuary Plaza): "Penjual Scam" (Toko Senjata) & "Juragan Diskon" (Merchant Market).
  interface Npc {
    id: string;
    spot: { x: number; z: number; facing: number; name: string };
    lines: readonly string[];
    asm: Assembly | null;
    animT: number;
    facing: number;
    label: ReturnType<typeof makePlate>;
    nextLine: number;
    y: number;
  }
  const NPC_DEFS: { id: string; spot: Npc["spot"]; look: Partial<CharacterConfig>; lines: readonly string[] }[] = [
    {
      id: "npc-scam",
      spot: SHOPKEEPER,
      look: { hair: "short", hairColor: "darkbrown", beard: "full", top: "vest", topColor: "kuning", bottom: "peasant", bottomColor: "hitam", extra: "beanie" },
      lines: [
        "Pedang asli, garansi 1 detik!",
        "Diskon 90%... dari harga yang sudah kunaikkan 1000%.",
        "Enhance gagal? Itu takdir, bukan salahku.",
        "Psst... perisai ini dulu punya naga. Sungguh.",
        "Beli dua, bayar tiga. Promo spesial!",
        "Tidak ada refund. Tidak ada pertanyaan.",
      ],
    },
    {
      id: "npc-mart",
      spot: MERCHANT,
      look: { gender: "f", hair: "buns", hairColor: "auburn", top: "tunic", topColor: "hijau", bottom: "peasant", bottomColor: "asli", extra: "none" },
      lines: [
        "Ramuan segar! Baru diseduh... minggu lalu.",
        "Kostum baru dari kota! Bikin kamu 0% lebih kuat, 100% lebih keren.",
        "Beli 5 ramuan, gratis senyum termanis!",
        "Gulungan scroll ini ditulis penyihir asli. Asli banget.",
        "Harga teman! Teman siapa? Teman saya.",
        "Koinmu kelihatan kesepian, sini titip ke saya.",
      ],
    },
    {
      id: "npc-guard",
      spot: GUARD,
      look: { hair: "short", hairColor: "darkbrown", beard: "full", top: "belted", topColor: "biru", bottom: "peasant", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam", extra: "pauldron" },
      lines: [
        "Gerhana Bulan Merah semakin dekat… kami butuh Awakened Traveler.",
        "Lima Segel menjaga Kinfolk. Sekarang tinggal satu yang utuh.",
        "Hei, Pengembara! Bicaralah padaku (E) bila kau siap menerima mandat.",
        "Jangan masuk Abyss sebelum kau cukup kuat.",
      ],
    },
  ];
  const npcs: Npc[] = isPlaza
    ? NPC_DEFS.map((d) => ({ id: d.id, spot: d.spot, lines: d.lines, asm: null, animT: 0, facing: d.spot.facing, label: makePlate(d.spot.name, null), nextLine: 3 + Math.random() * 4, y: heightAt(field, d.spot.x, d.spot.z) }))
    : [];
  NPC_DEFS.forEach((d, i) => {
    const npc = npcs[i];
    if (!npc) return;
    const cfg: CharacterConfig = { ...defaultConfig, ...d.look };
    // Tunggu data animasi (mocap) juga: kalau model NPC siap duluan, animasi idle tidak terpasang → badan tak tampil.
    Promise.all([loadCharacter(cfg, () => {}), loadMocap()])
      .then(([source]) => {
        if (!active) return;
        const a = buildAssembly(source, lookKey(cfg));
        a.root.rotation.order = "YXZ";
        a.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = !low;
        });
        playMocap(a, "idle", 0);
        npc.asm = a;
        scene.add(a.root);
      })
      .catch((err) => console.error("NPC gagal dimuat:", d.id, err));
  });
  const stepNpcs = (dt: number, t: number) => {
    for (const npc of npcs) {
      const { spot } = npc;
      const dx = player.pos.x - spot.x;
      const dz = player.pos.z - spot.z;
      const near = dx * dx + dz * dz < 64;
      // Noleh ke pemain kalau dekat, tapi tetap dalam ±70° dari arah konter.
      let want = spot.facing;
      if (near) {
        let rel = Math.atan2(dx, dz) - spot.facing;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        want = spot.facing + THREE.MathUtils.clamp(rel, -1.2, 1.2);
      }
      let diff = want - npc.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      npc.facing += diff * (1 - Math.exp(-dt * 4));
      npc.nextLine -= dt;
      if (near && npc.nextLine <= 0) {
        setBubble(npc.id, npc.lines[Math.floor(Math.random() * npc.lines.length)]);
        npc.nextLine = 9 + Math.random() * 6;
      }
      const top = npc.asm?.topY ?? 1.8;
      npc.label.sprite.position.set(spot.x, npc.y + top + 0.2, spot.z);
      // Label nama hanya ≤ 28 m dari pemain (memudar mulai 22 m) — tidak menembus tembok kota dari luar.
      const labelD = Math.sqrt(dx * dx + dz * dz);
      npc.label.sprite.visible = labelD < NAME_RANGE;
      npc.label.sprite.material.opacity = 1 - smoothstep(NAME_RANGE - 6, NAME_RANGE, labelD);
      npc.label.animate(t);
      placeBubble(npc.id, spot.x, npc.y + top + 0.2, spot.z);
      const a = npc.asm;
      if (!a) continue;
      npc.animT += dt;
      a.root.position.set(spot.x, npc.y, spot.z);
      a.root.rotation.set(0, npc.facing, 0);
      a.root.updateMatrixWorld(true);
      for (const inst of a.instances) poseFrame(inst, dt, npc.animT);
    }
  };

  /** Jarak minimum antar-pusat badan (NPC ↔ NPC, NPC ↔ pemain). */
  const NPC_GAP = 1.4;
  /** Semua badan NPC + pemain (kecuali `skip`) — untuk collision & steering. */
  const npcBodies = (skip?: unknown): { x: number; z: number }[] => {
    const out: { x: number; z: number }[] = [];
    for (const n of npcs) if (n.asm) out.push({ x: n.spot.x, z: n.spot.z });
    for (const t of townies) if (t !== skip && t.asm) out.push({ x: t.pos.x, z: t.pos.z });
    if (skip) out.push({ x: player.pos.x, z: player.pos.z });
    return out;
  };
  // ---- Warga & penjaga Kota Benteng (ambient NPC, hanya di Plaza): 8 penjaga (gerbang, tangga kastil, patroli
  // jalan utama) + 10 warga (jalan-jalan dari rumah ke alun-alun & mengobrol di air mancur). Rute tetap (deterministik).
  interface Townie {
    look: Partial<CharacterConfig>;
    route: { x: number; z: number }[];
    /** Diam di tempat dengan animasi ini (null = berjalan mengikuti rute bolak-balik). */
    stand: string | null;
    facing: number;
    pos: THREE.Vector3;
    seg: number;
    dir: 1 | -1;
    wait: number;
    asm: Assembly | null;
    anim: string;
    animT: number;
  }
  const townies: Townie[] = [];
  if (isPlaza && plaza) {
    const cit = plaza.citadel;
    const GUARD_LOOKS: Partial<CharacterConfig>[] = [
      { hair: "short", hairColor: "black", beard: "full", top: "belted", topColor: "biru", bottom: "ranger", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam", extra: "pauldron" },
      { hair: "buzz", hairColor: "darkbrown", beard: "none", top: "belted", topColor: "merah", bottom: "ranger", bottomColor: "hitam", shoes: "ranger", shoeColor: "hitam", extra: "pauldron" },
    ];
    const FOLK_LOOKS: Partial<CharacterConfig>[] = [
      { gender: "f", hair: "buns", hairColor: "auburn", top: "tunic", topColor: "hijau", bottom: "peasant", bottomColor: "asli" },
      { hair: "short", hairColor: "brown", top: "vest", topColor: "kuning", bottom: "peasant", bottomColor: "hitam", extra: "beanie" },
      { gender: "f", hair: "long", hairColor: "blonde", top: "plain", topColor: "putih", bottom: "ranger", bottomColor: "asli" },
      { hair: "buzz", hairColor: "darkbrown", beard: "full", top: "peasant", topColor: "asli", bottom: "peasant", bottomColor: "asli", extra: "hood" },
      { gender: "f", hair: "ponytail", hairColor: "black", top: "tunic", topColor: "ungu", bottom: "peasant", bottomColor: "ungu" },
      { hair: "spiky", hairColor: "red", top: "ranger", topColor: "hijau", bottom: "ranger", bottomColor: "hijau", shoes: "ranger", extra: "headband" },
    ];
    const add = (look: Partial<CharacterConfig>, route: { x: number; z: number }[], stand: string | null, facing = 0) =>
      townies.push({ look, route, stand, facing, pos: new THREE.Vector3(route[0].x, walkHeight(route[0].x, route[0].z), route[0].z), seg: 0, dir: 1, wait: townies.length * 0.7, asm: null, anim: "", animT: townies.length * 0.37 });
    // Penjaga gerbang: berdiri di sisi dalam tiap gerbang, menghadap keluar.
    cit.gates.forEach((g, i) => {
      const x = g.x - g.nx * 5 + -g.nz * 3.2;
      const z = g.z - g.nz * 5 + g.nx * 3.2;
      add(GUARD_LOOKS[i % 2], [{ x, z }], "idle", Math.atan2(g.nx, g.nz));
    });
    // Penjaga tangga kastil.
    for (const sx of [-4.2, 4.2]) add(GUARD_LOOKS[0], [{ x: cit.castleStairs.x + sx, z: cit.castleStairs.z }], "idle", 0);
    // Jalur jalan utama (titik jalan batu di dalam tembok), dipakai patroli & warga.
    const avenues = paths
      .filter((l) => l[0] && octDist(l[0].x - PLAZA.x, l[0].y - PLAZA.y) < SAFE_R)
      .map((l) =>
        l
          .filter((p, k) => k % 6 === 0 && octDist(p.x - PLAZA.x, p.y - PLAZA.y) < SAFE_R - 7 && Math.hypot(p.x - PLAZA.x, p.y - PLAZA.y) > PLAZA_R + 4)
          .map((p) => ({ x: p.x, z: p.y })),
      )
      .filter((r) => r.length >= 3);
    // Patroli: dua penjaga bolak-balik di dua jalan utama terpanjang.
    [...avenues].sort((a, b) => b.length - a.length).slice(0, 2).forEach((r, i) => add(GUARD_LOOKS[(i + 1) % 2], r, null));
    // Warga: dari pintu rumah → jalan terdekat → tepi alun-alun (bolak-balik).
    const plazaRing = (x: number, z: number) => {
      const a = Math.atan2(z - PLAZA.y, x - PLAZA.x);
      return { x: PLAZA.x + Math.cos(a) * (PLAZA_R + 2.5), z: PLAZA.y + Math.sin(a) * (PLAZA_R + 2.5) };
    };
    cit.doors.slice(0, 6).forEach((d, i) => {
      let best = avenues[0]?.[0] ?? { x: PLAZA.x, z: PLAZA.y + 14 };
      for (const r of avenues) for (const p of r) if (Math.hypot(p.x - d.x, p.z - d.z) < Math.hypot(best.x - d.x, best.z - d.z)) best = p;
      add(FOLK_LOOKS[i % FOLK_LOOKS.length], [d, best, plazaRing(best.x, best.z)], null);
    });
    // Warga mengobrol berpasangan di dekat air mancur (saling berhadapan).
    // (Di ruang kosong alun-alun — jauh dari papan misi/lemari, air mancur & penjaga.)
    const chats: [number, number, number, number, string][] = [
      [6.8, 2.6, 8.1, 3.7, "talk"],
      [-8.3, 2.4, -9.6, 3.5, "fold"],
    ];
    chats.forEach(([ax, az, bx, bz, anim], i) => {
      add(FOLK_LOOKS[(i * 2 + 1) % FOLK_LOOKS.length], [{ x: PLAZA.x + ax, z: PLAZA.y + az }], anim, Math.atan2(bx - ax, bz - az));
      add(FOLK_LOOKS[(i * 2 + 4) % FOLK_LOOKS.length], [{ x: PLAZA.x + bx, z: PLAZA.y + bz }], i ? "phone" : "idle", Math.atan2(ax - bx, az - bz));
    });
    townies.forEach((tw) => {
      const cfg: CharacterConfig = { ...defaultConfig, ...tw.look };
      Promise.all([loadCharacter(cfg, () => {}), loadMocap()])
        .then(([source]) => {
          if (!active) return;
          const a = buildAssembly(source, lookKey(cfg));
          a.root.rotation.order = "YXZ";
          a.root.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) o.castShadow = false;
          });
          tw.asm = a;
          scene.add(a.root);
        })
        .catch((err) => console.error("Warga kota gagal dimuat:", err));
    });
  }
  /** Penghalang statis di sekitar rute tiap warga (dihitung sekali; dipakai steering menghindar properti jalan). */
  const routeObstacles = new Map<Townie, Obstacle[]>();
  const nearRoute = (tw: Townie) => {
    let list = routeObstacles.get(tw);
    if (list) return list;
    list = obstacles.filter((o) =>
      tw.route.some((a, i) => {
        const b = tw.route[i + 1] ?? a;
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((o.x - a.x) * abx + (o.z - a.z) * abz) / (abx * abx + abz * abz || 1)));
        return Math.hypot(o.x - (a.x + abx * t), o.z - (a.z + abz * t)) < o.r + 3;
      }),
    );
    routeObstacles.set(tw, list);
    return list;
  };
  const stepTownies = (dt: number) => {
    for (const tw of townies) {
      // Gerak di rute (tetap jalan walau jauh, supaya posisi konsisten saat pemain datang).
      let moving = false;
      if (!tw.stand && tw.route.length > 1) {
        if (tw.wait > 0) tw.wait -= dt;
        else {
          const next = tw.route[tw.seg + tw.dir];
          if (!next) {
            tw.dir = tw.dir === 1 ? -1 : 1;
            tw.wait = 2 + (tw.route.length % 3);
          } else {
            const dx = next.x - tw.pos.x;
            const dz = next.z - tw.pos.z;
            const d = Math.hypot(dx, dz);
            if (d <= 0.6) {
              tw.seg += tw.dir;
            } else {
              // Steering: arah ke titik rute + dorongan menjauh dari NPC lain, pemain & properti di dekatnya.
              let sx = dx / d;
              let sz = dz / d;
              let blockedAhead = false;
              for (const b of npcBodies(tw)) {
                const ox = tw.pos.x - b.x;
                const oz = tw.pos.z - b.z;
                const od = Math.hypot(ox, oz);
                if (od > 2.6 || od < 1e-4) continue;
                const w = (2.6 - od) / 2.6;
                sx += (ox / od) * w * 1.6;
                sz += (oz / od) * w * 1.6;
                // Belok ke samping (bukan hanya mundur) supaya berpapasan dengan mulus.
                sx += (-oz / od) * w * 0.9;
                sz += (ox / od) * w * 0.9;
                if (od < NPC_GAP + 0.15 && (dx * -ox + dz * -oz) / d > od * 0.7) blockedAhead = true;
              }
              for (const o of nearRoute(tw)) {
                const ox = tw.pos.x - o.x;
                const oz = tw.pos.z - o.z;
                const od = Math.hypot(ox, oz);
                const lim = o.r + 1.1;
                if (od > lim || od < 1e-4) continue;
                const w = (lim - od) / lim;
                sx += (ox / od) * w * 2;
                sz += (oz / od) * w * 2;
              }
              const sl = Math.hypot(sx, sz) || 1;
              const speed = (blockedAhead ? 0.35 : 1.45) * dt;
              tw.pos.x += (sx / sl) * speed;
              tw.pos.z += (sz / sl) * speed;
              moving = true;
              let diff = Math.atan2(sx, sz) - tw.facing;
              diff = Math.atan2(Math.sin(diff), Math.cos(diff));
              tw.facing += diff * (1 - Math.exp(-dt * 6));
            }
          }
        }
        // Koreksi keras: tidak pernah tumpang tindih dengan badan lain (jarak pusat ≥ 1,4 m) atau properti.
        for (const b of npcBodies(tw)) {
          const ox = tw.pos.x - b.x;
          const oz = tw.pos.z - b.z;
          const od = Math.hypot(ox, oz);
          if (od >= NPC_GAP || od < 1e-4) continue;
          tw.pos.x = b.x + (ox / od) * NPC_GAP;
          tw.pos.z = b.z + (oz / od) * NPC_GAP;
        }
        for (const o of nearRoute(tw)) {
          const ox = tw.pos.x - o.x;
          const oz = tw.pos.z - o.z;
          const od = Math.hypot(ox, oz);
          const lim = o.r + 0.4;
          if (od >= lim || od < 1e-4) continue;
          tw.pos.x = o.x + (ox / od) * lim;
          tw.pos.z = o.z + (oz / od) * lim;
        }
      }
      const a = tw.asm;
      if (!a) continue;
      const far = (tw.pos.x - player.pos.x) ** 2 + (tw.pos.z - player.pos.z) ** 2 > 80 * 80;
      a.root.visible = !far;
      if (far) continue;
      const want = tw.stand ?? (moving ? "walk" : "idle");
      if (tw.anim !== want && playMocap(a, want, 0.3)) {
        tw.anim = want;
        tw.animT = 0;
      }
      tw.animT += dt;
      tw.pos.y = walkHeight(tw.pos.x, tw.pos.z);
      a.root.position.copy(tw.pos);
      a.root.rotation.set(0, tw.facing, 0);
      a.root.updateMatrixWorld(true);
      for (const inst of a.instances) poseFrame(inst, dt, tw.animT);
    }
  };

  // ---- Penunjuk jalan misi: panah emas melayang di depan karakter + pilar cahaya di titik tujuan.
  let navGoal: { map: MapId; x: number; z: number } | null = null;
  const navMat = new THREE.MeshBasicMaterial({ color: "#fbbf24", transparent: true, opacity: 0.95, depthTest: false, toneMapped: false });
  const navArrow = new THREE.Group();
  {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 10).rotateX(Math.PI / 2).translate(0, 0, -0.05), navMat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 14).rotateX(Math.PI / 2).translate(0, 0, 0.38), navMat);
    navArrow.add(shaft, head);
    navArrow.traverse((o) => (o.renderOrder = 12));
  }
  navArrow.visible = false;
  scene.add(navArrow);
  const beamMat = new THREE.MeshBasicMaterial({ color: "#fcd34d", transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const navBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 60, 16, 1, true).translate(0, 30, 0), beamMat);
  const navRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 32).rotateX(-Math.PI / 2), beamMat);
  navBeam.visible = navRing.visible = false;
  scene.add(navBeam, navRing);
  /** Titik penunjuk di peta ini: tujuan langsung, gerbang ke dunia tujuan, atau gerbang ke Plaza (pusat semua dunia). */
  const navPoint = (): { x: number; z: number; viaGate: boolean; gateTo: MapId | null } | null => {
    if (!navGoal) return null;
    if (navGoal.map === mapId) return { x: navGoal.x, z: navGoal.z, viaGate: false, gateTo: null };
    const g = gates.find((x) => x.to === navGoal!.map) ?? gates.find((x) => x.to === "plaza");
    return g ? { x: g.x, z: g.z, viaGate: true, gateTo: g.to } : null;
  };
  const stepNav = (t: number) => {
    const p = navPoint();
    if (!p) {
      navArrow.visible = navBeam.visible = navRing.visible = false;
      return;
    }
    const dx = p.x - player.pos.x;
    const dz = p.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    // Sampai di tujuan akhir → penunjuk mati sendiri.
    if (!p.viaGate && dist < 3.5) {
      navGoal = null;
      navArrow.visible = navBeam.visible = navRing.visible = false;
      return;
    }
    const yaw = Math.atan2(dx, dz);
    navArrow.visible = true;
    navArrow.position.set(player.pos.x + Math.sin(yaw) * 1.6, player.pos.y + 2.35 + Math.sin(t * 3) * 0.08, player.pos.z + Math.cos(yaw) * 1.6);
    navArrow.rotation.set(0, yaw, 0);
    navMat.opacity = 0.75 + Math.sin(t * 4) * 0.2;
    const gy = heightAt(field, p.x, p.z);
    navBeam.visible = navRing.visible = true;
    navBeam.position.set(p.x, gy, p.z);
    navRing.position.set(p.x, gy + 0.08, p.z);
    navRing.scale.setScalar(1 + Math.sin(t * 2.5) * 0.15);
    beamMat.opacity = 0.28 + Math.sin(t * 2) * 0.08;
  };

  // ---- Emote (duduk, joget, serang…)
  let emote: { name: string; until: number } | null = null;

  // ---- Zona & area
  let zone: ZoneId | null = null;
  let area = "";
  // Gerbang: masuk lingkaran gerbang → cek level → pindah peta (atau ditolak & didorong mundur).
  let gateArmed = false; // harus keluar dulu dari gerbang tempat muncul sebelum bisa dipakai
  const checkGates = () => {
    let inside: Gate | null = null;
    for (const g of gates) {
      const locked = !canEnterMap(g.to, myLevel, bypass);
      g.disc.uniforms.uColor.value.set(locked ? "#ef4444" : MAPS[g.to].color);
      if (Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 2.3) inside = g;
    }
    if (!inside) {
      gateArmed = true;
      return;
    }
    if (!gateArmed) return;
    gateArmed = false;
    if (!canEnterMap(inside.to, myLevel, bypass)) {
      if (options.onLocked) options.onLocked(lockedText(inside.to));
      else options.onNotice?.(lockedText(inside.to));
      player.pos.x -= inside.dx * 3.5;
      player.pos.z -= inside.dz * 3.5;
      player.vel.set(0, 0, 0);
      return;
    }
    options.onGate?.(inside.to);
  };
  const checkZones = () => {
    checkGates();
    let next: ZoneId | null = null;
    for (const z of isPlaza ? ZONES : []) {
      if ((player.pos.x - z.x) ** 2 + (player.pos.z - z.z) ** 2 < z.r * z.r) {
        next = z.id;
        break;
      }
    }
    if (next !== zone) {
      zone = next;
      options.onZone?.(zone);
    }
    const d = Math.hypot(player.pos.x - PLAZA.x, player.pos.z - PLAZA.y);
    const rz = realmAt(player.pos.x, player.pos.z);
    const here = MAPS[mapId];
    const nextArea = isPlaza
      ? d < SAFE_R
        ? "Kota Benteng Sanctuary · Zona Aman"
        : riverMask(player.pos.x, player.pos.z) > 0 || Math.abs(player.pos.x - riverX(player.pos.z)) < 14
          ? "Sungai Timur · Sanctuary Outskirts"
          : "Sanctuary Outskirts · Lv. 1–15"
      : rz === mapId
        ? `${REALM[rz].name} · ${here.range}`
        : lavaMask(player.pos.x, player.pos.z) > 0
          ? `Sungai Lava · ${here.name}`
          : `${here.name} · ${here.range}`;
    if (nextArea !== area) {
      area = nextArea;
      options.onArea?.(area);
    }
  };

  loadAssets((p) => {
    progressWorld = p;
    report();
  })
    .then((A) => {
      if (!active) return;
      buildWithAssets(A);
      ready = true;
      progressWorld = 1;
      report();
    })
    .catch(() => {
      if (!active) return;
      // Tanpa aset tetap bisa main (tanah polos).
      ready = true;
      const mat = new THREE.MeshStandardMaterial({ color: "#5d7036", roughness: 1 });
      const mesh = new THREE.Mesh(groundMesh, mat);
      mesh.receiveShadow = true;
      scene.add(mesh);
      report();
    });
  let lookToken = 0;
  const loadPlayer = (cfg: CharacterConfig, first: boolean) => {
    const token = ++lookToken;
    return loadCharacter(cfg, (p) => {
      if (!first) return;
      progressChar = p;
      report();
    }).then((source) => {
      if (!active || token !== lookToken) return;
      if (asm) {
        scene.remove(asm.root);
        releaseAssembly(asm);
      }
      asm = buildAssembly(source, lookKey(cfg));
      asm.root.rotation.order = "YXZ";
      asm.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      applyPose(asm, "stand", 0.01);
      player.anim = "";
      scene.add(asm.root);
      progressChar = 1;
      report();
    });
  };
  loadPlayer(config, true).catch(() => {
    options.onLoading?.(null);
    options.onError?.();
  });
  loadMocap().then(() => {
    player.anim = "";
  });

  // ---- Arena battle (adegan 3D di depan portal)
  const arena = createArena({
    scene,
    loader: new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    heightAt: (x, z) => walkHeight(x, z),
    canvasTexture,
    low,
    safe: isPlaza ? { x: PLAZA.x, z: PLAZA.y, r: SAFE_R } : { x: spawnPt.x, z: spawnPt.y, r: 10 },
    center: { x: OX, z: OZ },
    obstacles,
    // Sanctuary Plaza: inti kota tetap Zona Aman; padang di luarnya berisi monster pemula (Lv. 1–4).
    fieldCamps: isPlaza ? (low ? 26 : 44) : undefined,
    campSpots: isPlaza ? campSpots : undefined,
    fixedCamps: isPlaza
      ? [
          // Sanctuary Outskirts: Kamp Goblin (timur, seberang sungai), Treant Terkutuk & sarang di tepi sungai.
          { id: "goblin_scout", x: OUTSKIRTS.goblin.x - 6, z: OUTSKIRTS.goblin.z + 4, n: 3 },
          { id: "goblin_scout", x: OUTSKIRTS.goblin.x + 8, z: OUTSKIRTS.goblin.z - 5, n: 3 },
          { id: "treant", x: OUTSKIRTS.goblin.x + 24, z: OUTSKIRTS.goblin.z + 22, n: 1, title: "Corrupted Treant" },
          { id: "forest_slime", x: riverX(60) - 14, z: 60, n: 4 },
          { id: "forest_slime", x: riverX(-90) - 14, z: -90, n: 4 },
          { id: "dire_wolf", x: OUTSKIRTS.tower.x + 10, z: OUTSKIRTS.tower.z + 12, n: 3 },
        ]
      : ([
          // Shattered Ruins: benteng kerangka terkutuk.
          { id: "fallen_paladin", x: FORT.x, z: FORT.z, n: 1 },
          { id: "cursed_skeleton", x: FORT.x - 4, z: FORT.z - 3, n: 4 },
          { id: "cursed_skeleton", x: FORT.x + 4.5, z: FORT.z - 4, n: 2 },
          { id: "stone_golem", x: FORT.x, z: FORT.z + 13, n: 1 },
          // Whispering Woods: desa pos jaga.
          { id: "goblin_scout", x: HAMLET.x + 16, z: HAMLET.z - 8, n: 2 },
          { id: "dire_wolf", x: HAMLET.x - 10, z: HAMLET.z + 18, n: 3 },
          // Frostpeak Glacier: takhta Glacier Valkyrie (mini-boss) di lingkaran pilar es.
          { id: "glacier_valkyrie", x: REALM.frost.x, z: REALM.frost.z, n: 1, title: "Glacier Valkyrie" },
          { id: "frost_wolf", x: REALM.frost.x - 22, z: REALM.frost.z + 8, n: 3 },
          // Ignis Caldera: sarang Inferno Drake (mini-boss) di tengah kaldera.
          { id: "inferno_drake", x: REALM.ignis.x, z: REALM.ignis.z - 30, n: 1, title: "Inferno Drake" },
          { id: "magma_brute", x: REALM.ignis.x + 18, z: REALM.ignis.z - 40, n: 1 },
          // Abyssal Demon Realm: Demon Overlord (World Boss) di dasar kawah + pengawal.
          { id: "demon_overlord", x: REALM.crater.x, z: REALM.crater.z, n: 1, title: "Demon Overlord · World Boss" },
          { id: "demon_knight", x: REALM.crater.x - 14, z: REALM.crater.z - 10, n: 2 },
          { id: "demon_knight", x: REALM.crater.x + 15, z: REALM.crater.z + 6, n: 2 },
          { id: "shadow_fiend", x: REALM.crater.x + 4, z: REALM.crater.z - 22, n: 3 },
        ] as { id: string; x: number; z: number; n: number; title?: string }[]).filter((c) => insideEdge(c.x, c.z, 6) && realmAt(c.x, c.z) === mapId),
    avoid: [
      { x: FORT.x, z: FORT.z, r: 22 },
      { x: HAMLET.x, z: HAMLET.z, r: 18 },
      { x: REALM.crater.x, z: REALM.crater.z, r: 26 },
      { x: TEMPLE.x, z: TEMPLE.z, r: 30 },
      { x: ELDER_TREE.x, z: ELDER_TREE.z, r: 12 },
      ...(isPlaza
        ? [
            { x: OUTSKIRTS.goblin.x, z: OUTSKIRTS.goblin.z, r: 24 },
            { x: OUTSKIRTS.outpost.x, z: OUTSKIRTS.outpost.z, r: 12 },
            { x: OUTSKIRTS.tower.x, z: OUTSKIRTS.tower.z, r: 10 },
            { x: OUTSKIRTS.cliffs.x, z: OUTSKIRTS.cliffs.z, r: 26 },
          ]
        : []),
      { x: REALM.frost.x, z: REALM.frost.z, r: 22 },
      { x: REALM.ignis.x, z: REALM.ignis.z - 30, r: 20 },
      ...myWaypoints.map((w) => ({ x: w.x, z: w.z, r: 9 })),
      ...gates.map((g) => ({ x: g.x, z: g.z, r: 14 })),
    ],
    // Level monster tetap per peta (tidak ikut level pemain): makin jauh dari pintu masuk peta, makin kuat.
    region: (x, z) => {
      const range = MAPS[mapId].levels;
      if (!range) return null;
      // Plaza: makin jauh dari tembok kota makin kuat (Lv. 1 di depan gerbang → Lv. 15 di tepi peta).
      const t = isPlaza
        ? THREE.MathUtils.clamp((Math.hypot(x - levelAnchor.x, z - levelAnchor.y) - SAFE_R) / (PLAY_R - SAFE_R), 0, 1)
        : THREE.MathUtils.clamp(Math.hypot(x - levelAnchor.x, z - levelAnchor.y) / (PLAY_R * 1.6), 0, 1);
      return { id: mapId, min: range[0], max: range[1], t };
    },
    playR: PLAY_R,
    // Monster tidak masuk air, tapi bisa lewat jembatan.
    blocked: (x, z) => !insideEdge(x, z, 2) || hazard(x, z) || (riverMask(x, z) > 0.5 && walkHeight(x, z) < WATER - 0.4),
    duration: mocapDuration,
    playerTop: () => asm?.topY ?? 1.8,
    backflip: () => {
      player.vy = 7.2;
      player.grounded = false;
      player.jumps = 2;
      player.flipping = true;
      player.flip = 0;
    },
    leap: () => {
      player.vy = 8.6;
      player.grounded = false;
      player.jumps = 2;
    },
    respawn: () => {
      // Bangkit di waypoint tersimpan (bila ada di peta ini), kalau tidak di titik bawaan peta.
      const x = respawnPt ? respawnPt.x : spawnPt.x;
      const z = respawnPt ? respawnPt.z : spawnPt.y;
      player.pos.set(x, heightAt(field, x, z), z);
      player.vel.set(0, 0, 0);
      player.facing = spawnFacing;
      player.anim = "";
    },
  });
  let arenaSeq = -1;
  let shoulder = 0;
  // Senjata di tangan sesuai gaya bertarung (hanya saat pertarungan aktif).
  let weapon: Weapon | null = null;
  let weaponFor: { asm: Assembly | null; style: CombatStyle | null; gear: string } = { asm: null, style: null, gear: "" };
  // Gear tubuh (helm, armor, sarung tangan, aksesori, sub-weapon) — selalu tampil, juga di plaza.
  let gearLook: GearLook | null = null;
  let dress: GearDress | null = null;
  let dressFor: { asm: Assembly | null; gear: string } = { asm: null, gear: "" };
  // Model baru: tunggu animasi berjalan sebentar supaya gear diukur dari pose berdiri, bukan pose awal.
  let asmSeen: Assembly | null = null;
  let asmSeenAt = 0;
  const syncDress = (t: number) => {
    const k = gearLookKey(gearLook);
    if (dressFor.asm === asm && dressFor.gear === k) return;
    if (asm !== asmSeen) {
      asmSeen = asm;
      asmSeenAt = t;
    }
    if (asm && t - asmSeenAt < 0.4) return;
    dress?.dispose();
    dress = asm ? dressGear(asm.instances[0].model, gearLook) : null;
    dressFor = { asm, gear: k };
  };
  const syncWeapon = () => {
    const want = arena.enabled && asm ? arena.style : null;
    const k = gearLookKey(gearLook);
    if (weaponFor.asm === asm && weaponFor.style === want && weaponFor.gear === k) return;
    weapon?.dispose();
    weapon = want && asm ? skinWeapon(styleWeapon(equipWeapon(asm.instances[0].model, want), gearLook?.weapon), gearLook?.costume?.weaponSkin) : null;
    weaponFor = { asm, style: want, gear: k };
  };
  // Aura senjata utama (plaza & lapangan).
  const aura = createWeaponAura(scene, low);
  const auraHand = new THREE.Vector3();
  const combatMove = new THREE.Vector3();
  const baseExposure = renderer.toneMappingExposure;

  // ---- Input
  const keys = new Set<string>();
  let touchMove = new THREE.Vector2();
  let firstPerson = false;
  let jumpQueued = false;
  // ---- Terbang (Dynamic Flight & Aerial Gliding)
  let canFly = !!options.canFly;
  let flying = false;
  /** Bobot pose terbang 0..1, maju 0..1, boost 0..1, kemiringan badan & roll (banking). */
  let flyW = 0;
  let flyFwd = 0;
  let flyBoost = 0;
  let flyTilt = 0;
  let flyBank = 0;
  let flyLift = 0;
  let landT = 0;
  let takeoffT = 0;
  let prevFacing = 0;
  let flyFovFx = 0;
  const setFlying = (on: boolean) => {
    if (flying === on) return;
    flying = on;
    options.onFlight?.(on);
  };
  // Sky-Step Aura (tanpa sayap): lingkaran rune tipis di bawah kaki saat take-off + jejak angin dari kaki & tangan
  // saat melesat. Dengan sayap: hanya kepakan sayap (lihat dress.setFlight).
  const runeRingTex = canvasTexture(256, 256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = "rgba(255,255,255,0.95)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 118, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 96, 0, Math.PI * 2);
    g.stroke();
    g.font = "600 18px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "rgba(255,255,255,0.9)";
    const glyphs = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ";
    for (let i = 0; i < 16; i++) {
      g.save();
      g.rotate((i / 16) * Math.PI * 2);
      g.fillText(glyphs[i], 0, -107);
      g.restore();
    }
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      if (i === 0) g.moveTo(Math.cos(a) * 92, Math.sin(a) * 92);
      else g.lineTo(Math.cos(a) * 92, Math.sin(a) * 92);
    }
    g.stroke();
  });
  const runeRing = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: runeRingTex, color: "#7dd3fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  runeRing.visible = false;
  runeRing.renderOrder = 3;
  scene.add(runeRing);
  let runeT = 0;
  const trailTex = canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.35, "rgba(200,240,255,0.55)");
    gr.addColorStop(1, "rgba(160,220,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
  const trail = Array.from({ length: 64 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: trailTex, color: "#a5f3fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.visible = false;
    scene.add(sp);
    return { sp, life: 0 };
  });
  let trailNext = 0;
  let trailIdx = 0;
  const trailPts = [new THREE.Vector3(0.1, 0.06, -0.32), new THREE.Vector3(-0.1, 0.06, -0.32), new THREE.Vector3(0.3, 0.8, -0.38), new THREE.Vector3(-0.3, 0.8, -0.38)];
  const trailTmp = new THREE.Vector3();
  const takeoffBurst = () => {
    runeT = 1;
  };
  const stepFlyFx = (dt: number, t: number, hasWings: boolean) => {
    // Lingkaran rune: muncul di bawah kaki saat take-off, membesar & memudar ±1,2 dtk.
    if (runeT > 0 && !hasWings) {
      runeT = Math.max(0, runeT - dt / 1.2);
      runeRing.visible = runeT > 0;
      const k = 1 - runeT;
      runeRing.position.set(player.pos.x, player.pos.y + 0.04, player.pos.z);
      runeRing.scale.setScalar(1.4 + k * 1.6);
      runeRing.rotation.y = t * 1.5;
      (runeRing.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.75;
    } else {
      runeT = 0;
      runeRing.visible = false;
    }
    // Jejak angin/aura dari ujung kaki & tangan saat melesat (tanpa sayap).
    const want = !hasWings && flying && (flyBoost > 0.25 || flyFwd > 0.75) && asm;
    if (want && t >= trailNext && asm) {
      trailNext = t + 0.03;
      asm.root.updateMatrixWorld(true);
      for (const p of trailPts) {
        const it = trail[trailIdx];
        trailIdx = (trailIdx + 1) % trail.length;
        it.life = 1;
        it.sp.visible = true;
        it.sp.position.copy(asm.root.localToWorld(trailTmp.copy(p)));
      }
    }
    for (const it of trail) {
      if (it.life <= 0) continue;
      it.life = Math.max(0, it.life - dt / 0.45);
      it.sp.visible = it.life > 0;
      it.sp.scale.setScalar(0.32 * it.life + 0.05);
      (it.sp.material as THREE.SpriteMaterial).opacity = it.life * 0.7;
    }
  };
  const cam = { yaw: 0, pitch: 0.5, dist: 7.4, target: new THREE.Vector3(SPAWN_POINT.x, 2, SPAWN_POINT.y) };
  let controls = true;
  const onKey = (e: KeyboardEvent, down: boolean) => {
    const k = e.code;
    // Sedang mengetik (chat, form) atau panel terbuka → keyboard bukan untuk karakter.
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
    if (!controls) {
      keys.clear();
      return;
    }
    // E = interaksi di dekat bangunan, selain itu Skill 01. R = Skill 02, Q = Ultimate, F = dodge. Shift tetap lari.
    if (down && !e.repeat) {
      if (k === "KeyE" && zone) {
        options.onInteract?.(zone);
        return;
      }
      if (arena.enabled) {
        if ((k === "KeyE" || k === "KeyR" || k === "KeyQ" || k === "KeyF") && !canFight()) return;
        if (k === "KeyE") return arena.combat.input("skill");
        if (k === "KeyR") return arena.combat.input("skill2");
        if (k === "KeyQ") return arena.combat.input("ult");
        if (k === "KeyF") return arena.combat.input("dash");
      }
    }
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"].includes(k)) e.preventDefault();
    // Terbang: Ctrl = turun — cegah pintasan browser yang bisa dicegah (Ctrl+S/D/A…) selama terbang.
    if (flying && (e.ctrlKey || k === "ControlLeft" || k === "ControlRight")) e.preventDefault();
    if (down) {
      if (k === "Space" && !e.repeat) jumpQueued = true;
      if (k === "KeyV" && !e.repeat) firstPerson = !firstPerson;
      keys.add(k);
    } else keys.delete(k);
  };
  const keyDown = (e: KeyboardEvent) => onKey(e, true);
  const keyUp = (e: KeyboardEvent) => onKey(e, false);
  const blur = () => keys.clear();
  const look = (dx: number, dy: number) => {
    cam.yaw -= dx * 0.0026;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.0022, -0.45, 1.1);
  };
  // Mouse selalu tampil (tanpa pointer lock): seret = putar kamera, klik (tanpa geser) = serang,
  // klik kanan = dodge. Serangan jarak jauh membidik ke arah kursor.
  let dragging = false;
  let dragMoved = 0;
  const cursor = new THREE.Vector2();
  let cursorIn = false;
  const aimRay = new THREE.Raycaster();
  const centerNdc = new THREE.Vector2(0, 0);
  // Ngeker (Ranger): tahan klik kiri = tarik busur + kamera zoom ke bahu, lepas = panah meluncur.
  let aimHold = false;
  let aimZoom = 0;
  const reticle = document.createElement("div");
  reticle.style.cssText = "position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;pointer-events:none;opacity:0;transition:opacity .12s;z-index:5";
  reticle.innerHTML =
    '<svg viewBox="0 0 46 46" width="46" height="46" style="overflow:visible">' +
    '<circle data-r="ring" cx="23" cy="23" r="20" fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity=".85"/>' +
    '<circle cx="23" cy="23" r="2" fill="#fff"/>' +
    '<path d="M23 0v7M23 39v7M0 23h7M39 23h7" stroke="#fff" stroke-width="1.6" stroke-opacity=".7"/></svg>';
  const reticleRing = reticle.querySelector<SVGCircleElement>("[data-r=ring]");
  const host = canvas.parentElement;
  if (host) {
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(reticle);
  }
  const endAim = () => {
    aimHold = false;
    reticle.style.opacity = "0";
    canvas.style.cursor = "";
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!dragging) return;
    // Saat ngeker, geser mouse = membidik (lebih halus karena kamera zoom).
    const k = aimHold ? 0.55 : 1;
    look(e.movementX * k, e.movementY * k);
    if (aimHold) return;
    dragMoved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (dragMoved > 6) canvas.style.cursor = "grabbing";
  };
  const onHover = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = canvas.getBoundingClientRect();
    cursor.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    cursorIn = true;
  };
  const onLeave = () => (cursorIn = false);
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.button === 2 && arena.enabled && controls && canFight()) arena.combat.input("dash");
    if (e.button === 0 || e.button === 1) {
      dragging = true;
      dragMoved = 0;
    }
    if (e.button === 0 && arena.enabled && controls && !firstPerson && arena.bowDraw()) {
      aimHold = true;
      canvas.style.cursor = "none";
    }
  };
  const onContext = (e: Event) => {
    if (arena.enabled) e.preventDefault();
  };
  const onUp = (e: PointerEvent) => {
    if (aimHold && e.button === 0) {
      dragging = false;
      endAim();
      arena.bowRelease();
      return;
    }
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = "";
    if (e.button === 0 && dragMoved <= 6 && e.target === canvas && arena.enabled && controls && canFight()) arena.combat.input("attack");
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 3, 12);
  };
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", blur);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onHover);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("contextmenu", onContext);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  // ---- Render bertingkat: adegan utama tajam (MSAA, resolusi penuh) ke buffer HDR, rumput di setengah
  // resolusi, lalu digabung + tone mapping sekali. Kualitas rendah tetap render langsung (rumputnya sedikit).
  const split = !low;
  const mainRT = split
    ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lite ? 0 : 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
    : null;
  const grassRT = split ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true }) : null;
  if (mainRT?.depthTexture) {
    mainRT.depthTexture.minFilter = THREE.NearestFilter;
    mainRT.depthTexture.magFilter = THREE.NearestFilter;
  }
  /** Resolusi rumput rendah & dibatasi: ±0,6 piksel CSS per piksel rumput, lebar maksimal 1280 px. */
  const grassScale = () => THREE.MathUtils.clamp(0.6 / renderer.getPixelRatio(), 0.3, 1);
  const GRASS_MAX_W = 1280;
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: { tMain: { value: mainRT?.texture ?? null }, tGrass: { value: grassRT?.texture ?? null } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMain;
      uniform sampler2D tGrass;
      varying vec2 vUv;
      void main() {
        vec4 m = texture2D(tMain, vUv);
        vec4 g = texture2D(tGrass, vUv);
        gl_FragColor = vec4(mix(m.rgb, g.rgb, g.a), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const compositeScene = new THREE.Scene();
  const compositeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
  quad.frustumCulled = false;
  compositeScene.add(quad);
  const clearCol = new THREE.Color();
  const renderFrame = () => {
    if (!mainRT || !grassRT) {
      camera.layers.enable(GRASS_LAYER);
      renderer.render(scene, camera);
      return;
    }
    camera.layers.set(0);
    renderer.setRenderTarget(mainRT);
    renderer.render(scene, camera);
    // Rumput: tanpa langit & tanpa menggambar ulang bayangan, latar transparan.
    const bg = scene.background;
    const prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearCol);
    scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    splitU.uSceneDepth.value = mainRT.depthTexture;
    splitU.uSplit.value = 1;
    camera.layers.set(GRASS_LAYER);
    renderer.setRenderTarget(grassRT);
    renderer.clear();
    renderer.render(scene, camera);
    camera.layers.set(0);
    scene.background = bg;
    renderer.setClearColor(clearCol, prevAlpha);
    renderer.setRenderTarget(null);
    renderer.render(compositeScene, compositeCam);
    renderer.shadowMap.autoUpdate = true;
    splitU.uSplit.value = 0;
  };
  const sizeTargets = () => {
    if (!mainRT || !grassRT) return;
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    mainRT.setSize(v.x, v.y);
    const k = Math.min(grassScale(), GRASS_MAX_W / Math.max(1, v.x));
    const gw = Math.max(1, Math.round(v.x * k));
    const gh = Math.max(1, Math.round(v.y * k));
    grassRT.setSize(gw, gh);
    splitU.uGrassRes.value.set(gw, gh);
  };

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    sizeTargets();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---- Riak & percikan air (pool tetap: 12 cincin + 28 tetes, tanpa alokasi per frame).
  const rippleGeo = new THREE.RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: 12 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: "#cffafe", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(rippleGeo, mat);
    m.visible = false;
    m.renderOrder = 3;
    scene.add(m);
    return { m, mat, life: 1, max: 1.2, r1: 1.6 };
  });
  const drops = Array.from({ length: 28 }, () => {
    const mat = new THREE.SpriteMaterial({ map: weatherU.uMap.value, color: "#e0f2fe", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.scale.setScalar(0.12);
    scene.add(sp);
    return { sp, mat, v: new THREE.Vector3(), life: 1, max: 0.6 };
  });
  let rippleIdx = 0;
  let dropIdx = 0;
  let rippleNext = 0;
  const spawnRipple = (x: number, z: number, r1: number, max: number) => {
    const r = ripples[rippleIdx++ % ripples.length];
    r.m.position.set(x, WATER + 0.03, z);
    r.life = 0;
    r.max = max;
    r.r1 = r1;
    r.m.visible = true;
  };
  function spawnSplash(x: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const d = drops[dropIdx++ % drops.length];
      d.sp.position.set(x + (Math.random() - 0.5) * 0.4, WATER + 0.08, z + (Math.random() - 0.5) * 0.4);
      d.v.set((Math.random() - 0.5) * 1.8, 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 1.8);
      d.life = 0;
      d.max = 0.45 + Math.random() * 0.3;
      d.sp.visible = true;
    }
  }
  const updateWater = (dt: number, t: number, moving: boolean) => {
    if (swimming || wading) {
      const every = swimming ? (moving ? 0.28 : 0.9) : moving ? 0.34 : 99;
      if (t >= rippleNext) {
        rippleNext = t + every;
        spawnRipple(player.pos.x, player.pos.z, swimming ? 1.4 : 0.95, swimming ? 1.3 : 0.9);
        if (moving) spawnSplash(player.pos.x, player.pos.z, wading ? 5 : 3);
      }
    }
    for (const r of ripples) {
      if (!r.m.visible) continue;
      r.life += dt;
      const k = r.life / r.max;
      if (k >= 1) {
        r.m.visible = false;
        continue;
      }
      r.m.scale.setScalar(0.25 + (r.r1 - 0.25) * (1 - (1 - k) * (1 - k)));
      r.mat.opacity = 0.28 * (1 - k) * (1 - k);
    }
    for (const d of drops) {
      if (!d.sp.visible) continue;
      d.life += dt;
      d.v.y -= 9.8 * dt;
      d.sp.position.addScaledVector(d.v, dt);
      d.mat.opacity = 0.8 * (1 - d.life / d.max);
      if (d.life >= d.max || d.sp.position.y < WATER) d.sp.visible = false;
    }
  };

  // ---- Gerak karakter
  // Sungai tidak lagi menghalangi: pemain bebas mengarungi & berenang menyeberang.
  const blocked = (x: number, z: number) => !insideEdge(x, z) || hazard(x, z);
  /** Dorong keluar dari semua penghalang; diulang beberapa kali supaya tidak terselip di sela lingkaran yang bertumpuk. */
  const resolve = (p: THREE.Vector3) => {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const o of obstacles) {
        const ox = p.x - o.x;
        const oz = p.z - o.z;
        const min = o.r + 0.32;
        if (Math.abs(ox) > min || Math.abs(oz) > min) continue;
        const d2 = ox * ox + oz * oz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2);
          if (d < 1e-6) {
            p.x += min;
          } else {
            p.x = o.x + (ox / d) * min;
            p.z = o.z + (oz / d) * min;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    // Badan NPC (toko, penjaga & warga): silinder lunak — pemain tidak bisa menembus/bertumpuk (jarak pusat ≥ 1,4 m).
    for (const b of npcBodies()) {
      const ox = p.x - b.x;
      const oz = p.z - b.z;
      const d2 = ox * ox + oz * oz;
      if (d2 >= NPC_GAP * NPC_GAP) continue;
      const d = Math.sqrt(d2) || 1e-4;
      p.x = b.x + (ox / d) * NPC_GAP;
      p.z = b.z + (oz / d) * NPC_GAP;
    }
  };
  const tryMove = (dx: number, dz: number) => {
    const p = player.pos;
    // Langkah kecil (maks 0,2 m) supaya dash/lari cepat tidak menembus dinding tipis.
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    const sx = dx / n;
    const sz = dz / n;
    for (let i = 0; i < n; i++) {
      if (!blocked(p.x + sx, p.z + sz)) {
        p.x += sx;
        p.z += sz;
      } else if (!blocked(p.x + sx, p.z)) p.x += sx;
      else if (!blocked(p.x, p.z + sz)) p.z += sz;
      resolve(p);
    }
  };

  const ANIM_SPEED: Record<string, number> = { walk: 1.5, jog: 3.6, sprint: 6.6 };
  const setAnim = (anim: string, blend: number) => {
    if (!asm || player.anim === anim) return;
    if (playMocap(asm, anim, blend)) {
      player.anim = anim;
      player.animT = 0;
    }
  };

  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const look3 = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const viewDir = new THREE.Vector3();
  const camRay = new THREE.Raycaster();
  const camBack = new THREE.Vector3();
  let camDistNow = 8;
  const flipPivot = new THREE.Vector3();
  const timer = new THREE.Timer();
  timer.connect(document);
  let raf = 0;
  const FLIP_TIME = 0.62;

  const step = (dt: number, t: number) => {
    time.value = t;
    if (arena.engaged) firstPerson = false;
    fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    right.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    let ix = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
    let iy = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    let mag = Math.min(1, Math.hypot(ix, iy));
    const touching = touchMove.lengthSq() > 0.0004;
    if (touching) {
      ix = touchMove.x;
      iy = touchMove.y;
      mag = Math.min(1, touchMove.length());
    }
    move.copy(right).multiplyScalar(ix).addScaledVector(fwd, iy);
    if (move.lengthSq() > 1e-6) move.normalize();
    // Jalan biasa; Shift (atau joystick didorong penuh) = lari ninja.
    // Bertarung: selalu lari ringan (Shift dipakai untuk dodge), melambat saat menyerang.
    // Bertarung: jalan otomatis jadi lari ringan; Shift tetap lari cepat.
    const fighting = arena.engaged;
    const run = touching ? mag > 0.9 : keys.has("ShiftLeft") || keys.has("ShiftRight");
    // Air: dangkal −15%; dalam = berenang (75% kecepatan lari), Shift = swim dash singkat ke depan.
    // Hanya di alur sungai (lembah kering yang kebetulan rendah bukan air); jembatan = pijakan.
    const depthHere = riverMask(player.pos.x, player.pos.z) > 0.5 ? WATER - walkHeight(player.pos.x, player.pos.z) : -1;
    swimming = depthHere > SWIM_DEPTH && !player.flipping && player.pos.y < WATER - 0.2;
    wading = !swimming && depthHere > 0.1 && player.grounded;
    const shiftNow = keys.has("ShiftLeft") || keys.has("ShiftRight");
    if (swimming && shiftNow && !shiftWas && t >= swimDashReady) {
      swimDashUntil = t + 0.45;
      swimDashReady = t + 1.3;
      spawnSplash(player.pos.x, player.pos.z, 10);
    }
    shiftWas = shiftNow;
    let speed = (run ? 8.2 : fighting ? 5 : 2.1) * arena.moveScale * (touching ? Math.max(mag, 0.5) : mag);
    // Terbang: 7 m/dtk, Shift = Aerial Boost ×2 (arah mengikuti kamera).
    if (flying) speed = (shiftNow ? 14 : 7) * (touching ? Math.max(mag, 0.5) : mag);
    else if (swimming) speed = 8.2 * 0.75 * (touching ? Math.max(mag, 0.5) : mag) * (t < swimDashUntil ? 1.8 : 1) * (run ? 1 : 0.7);
    else if (wading) speed *= 0.85;
    desired.copy(move).multiplyScalar(speed);
    player.vel.lerp(desired, 1 - Math.exp(-dt * (flying ? 3.2 : player.grounded ? (fighting ? 14 : 9) : 2.5)));
    // Terbang tinggi: melintas di atas pohon & batu (hanya batas peta yang menahan).
    const airborneHigh = flying && player.pos.y - walkHeight(player.pos.x, player.pos.z) > 2.6;
    if (airborneHigh) {
      const nx = player.pos.x + player.vel.x * dt;
      const nz = player.pos.z + player.vel.z * dt;
      if (!blocked(nx, nz)) {
        player.pos.x = nx;
        player.pos.z = nz;
      }
    } else tryMove(player.vel.x * dt, player.vel.z * dt);
    if (arena.enabled) {
      // Dash / maju saat menebas / salto mundur.
      const d = arena.displacement(dt);
      if (d.lengthSq() > 0) tryMove(d.x, d.y);
      combatMove.copy(move).multiplyScalar(mag);
    }
    const flat = Math.hypot(player.vel.x, player.vel.z);
    if (flat > 0.3) {
      const target = Math.atan2(player.vel.x, player.vel.z);
      let diff = target - player.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.facing += diff * (1 - Math.exp(-dt * 11));
    }
    // Lompat; lompat kedua di udara = backflip — atau TERBANG bila diizinkan (Space 2× / tombol Fly).
    const ground = walkHeight(player.pos.x, player.pos.z);
    if (jumpQueued && swimming) jumpQueued = false;
    if (flying && swimming) setFlying(false);
    if (jumpQueued && flying) jumpQueued = false; // Space saat terbang = naik (ditahan), bukan lompat
    if (jumpQueued && canFly && !player.grounded && !swimming) {
      jumpQueued = false;
      setFlying(true);
      player.flipping = false;
      player.flip = 0;
      player.vy = Math.max(player.vy, 2.5);
      takeoffT = 1;
      takeoffBurst();
    }
    if (jumpQueued) {
      if (player.grounded) {
        player.vy = 6.4;
        player.grounded = false;
        player.jumps = 1;
      } else if (player.jumps === 1) {
        player.vy = 7.4;
        player.jumps = 2;
        player.flipping = true;
        player.flip = 0;
      }
    }
    jumpQueued = false;
    const ascend = flying && (keys.has("Space") || flyLift > 0);
    const descend = flying && (keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyZ") || flyLift < 0);
    if (flying) {
      // Naik / turun / melayang (sedikit naik-turun alami); mendarat saat menyentuh tanah.
      // Take-off: otomatis naik ±5 m dulu supaya langsung terasa terbang. Naik 9 m/dtk (boost 16), turun 10 (boost 18).
      const lifting = takeoffT > 0.35 && player.pos.y - ground < 5;
      const vGoal = ascend || lifting ? (shiftNow ? 16 : 9) : descend ? (shiftNow ? -18 : -10) : 0;
      player.vy += (vGoal - player.vy) * (1 - Math.exp(-dt * 5));
      player.pos.y += player.vy * dt;
      // Batas ketinggian: 160 m di atas tanah.
      player.pos.y = Math.min(player.pos.y, ground + 160);
      player.grounded = false;
      player.jumps = 2;
      if (player.pos.y <= ground && !ascend) {
        player.pos.y = ground;
        player.vy = 0;
        player.grounded = true;
        player.jumps = 0;
        setFlying(false);
        landT = 1;
      } else if (player.pos.y < ground) player.pos.y = ground;
    } else if (swimming) {
      // Mengapung: kaki ditahan halus di WATER − 0,85 (dada & kepala di atas permukaan).
      player.grounded = true;
      player.vy = 0;
      player.jumps = 0;
      player.pos.y += (WATER - SWIM_DEPTH - player.pos.y) * (1 - Math.exp(-dt * 5));
    } else if (!player.grounded) {
      player.vy -= 19 * dt;
      player.pos.y += player.vy * dt;
      if (player.pos.y <= ground) {
        player.pos.y = ground;
        player.vy = 0;
        player.grounded = true;
        player.jumps = 0;
      }
    } else if (player.pos.y - ground > 0.35) {
      player.grounded = false;
      player.jumps = 1;
    } else player.pos.y = ground;
    if (player.flipping) {
      player.flip += dt / FLIP_TIME;
      if (player.flip >= 1 || player.grounded) {
        player.flip = 0;
        player.flipping = false;
      }
    }

    if (!arena.enabled) combatMove.set(0, 0, 0);
    arena.update(dt, t, { pos: player.pos, facing: player.facing, move: combatMove });
    if (arena.enabled && (arena.engaged || arena.anim)) {
      emote = null;
      // Lock-on: putar cepat menghadap musuh saat menyerang.
      const fa = arena.faceAngle;
      if (fa !== null) {
        let diff = fa - player.facing;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        player.facing += diff * (1 - Math.exp(-dt * 28));
      }
    }

    if (asm) {
      let rate = 1;
      // Menembak / merapal sambil jalan: kaki tetap melangkah, gerakan tembak cukup di badan atas (overlay).
      const strafeShot = arena.enabled && arena.anim === "cast" && arena.style !== "melee" && player.grounded && flat > 0.35;
      if (swimming) {
        // Badan & lengan diatur swimPose; dasar animasi diam supaya kaki tidak "berjalan" di air.
        setAnim("idle", 0.25);
      } else if (flying && !(arena.enabled && arena.anim)) {
        // Terbang: dasar animasi diam, pose diatur flyPose (melayang / melesat).
        setAnim("idle", 0.3);
      } else if (arena.enabled && arena.anim && !strafeShot) {
        // Animasi aksi (tebas, tembak, rapal, dodge, terpental…). Nomor urut baru = mulai ulang walau namanya sama.
        if (arena.animSeq !== arenaSeq) {
          arenaSeq = arena.animSeq;
          player.anim = "";
        }
        setAnim(arena.anim, 0.1);
      } else if (arena.engaged || strafeShot) {
        arenaSeq = arena.animSeq;
        if (!player.grounded) setAnim("jump", 0.15);
        else if (flat < 0.35) setAnim(arena.idleAnim, 0.2);
        else {
          setAnim("jog", 0.15);
          rate = THREE.MathUtils.clamp(flat / ANIM_SPEED.jog, 0.7, 1.5);
        }
      } else {
        if (emote && (flat > 0.35 || !player.grounded || (emote.until && performance.now() > emote.until))) emote = null;
        if (!player.grounded) setAnim("jump", 0.15);
        else if (flat < 0.35) setAnim(emote?.name ?? "idle", 0.3);
        else {
          const anim = flat < 3 ? "walk" : flat < 5.6 ? "jog" : "sprint";
          setAnim(anim, 0.22);
          rate = THREE.MathUtils.clamp(flat / ANIM_SPEED[anim], 0.6, 1.5);
        }
      }
      player.animT += dt * rate;
      // Backflip: putar ke belakang 360° di sekitar pinggang (eased).
      const f = player.flipping ? player.flip : 0;
      const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      // Berenang: badan dimiringkan ke depan (±70° saat mengayuh maju, ±20° saat treading).
      const swimmingMove = swimming && flat > 0.5;
      swimW += ((swimming ? 1 : 0) - swimW) * (1 - Math.exp(-dt * 6));
      swimTilt += ((swimming ? (swimmingMove ? 1.22 : 0.35) : 0) - swimTilt) * (1 - Math.exp(-dt * 5));
      swimPhase += dt * (swimmingMove ? (t < swimDashUntil ? 9 : 5.5) : 2.4);
      // Terbang: condong 10° ke belakang saat melayang, 35° maju, 52° boost; miring (roll) ≤ 25° saat berbelok.
      const flyMoving = flying ? THREE.MathUtils.clamp(flat / 5, 0, 1) : 0;
      const boosting = flying && shiftNow && flat > 3 ? 1 : 0;
      const kf = 1 - Math.exp(-dt * 5);
      flyW += ((flying ? 1 : 0) - flyW) * (1 - Math.exp(-dt * 6));
      flyFwd += (flyMoving - flyFwd) * kf;
      flyBoost += (boosting - flyBoost) * (1 - Math.exp(-dt * 4));
      const tiltGoal = flying ? THREE.MathUtils.lerp(-0.17, THREE.MathUtils.lerp(0.61, 0.91, flyBoost), flyFwd) : 0;
      flyTilt += (tiltGoal - flyTilt) * kf;
      let yawRate = player.facing - prevFacing;
      yawRate = Math.atan2(Math.sin(yawRate), Math.cos(yawRate)) / Math.max(dt, 1e-3);
      prevFacing = player.facing;
      const bankGoal = flying ? THREE.MathUtils.clamp(-yawRate * 0.3, -0.436, 0.436) * flyFwd : 0;
      flyBank += (bankGoal - flyBank) * (1 - Math.exp(-dt * 4));
      landT = Math.max(0, landT - dt * 2.8);
      takeoffT = Math.max(0, takeoffT - dt * 1.2);
      const flipAngle = -e * Math.PI * 2 + swimTilt + flyTilt;
      asm.root.rotation.set(flipAngle, player.facing, flyBank);
      flipPivot.set(0, 0.95, 0);
      const rotated = flipPivot.clone().applyEuler(new THREE.Euler(flipAngle, player.facing, flyBank, "YXZ"));
      const pivotWorld = flipPivot.clone().applyEuler(new THREE.Euler(0, player.facing, 0, "YXZ"));
      asm.root.position.copy(player.pos).add(pivotWorld).sub(rotated);
      // Melayang: pinggul naik-turun pelan; mendarat: lutut mengeper (pinggul turun sedikit).
      asm.root.position.y += Math.sin(t * 1.6) * 0.09 * flyW * (1 - flyFwd) - Math.sin(landT * Math.PI) * 0.12;
      asm.root.updateMatrixWorld(true);
      for (const inst of asm.instances) poseFrame(inst, dt, player.animT);
      swimPose(asm, swimW, swimPhase, THREE.MathUtils.clamp(flat / 3, 0, 1));
      flyPose(asm, flyW, flyFwd, flyBoost, t, Math.sin(landT * Math.PI));
      const ninjaTarget = player.grounded && run && flat > 5.6 && !swimming && !wading ? 1 : 0;
      player.ninja += (ninjaTarget - player.ninja) * (1 - Math.exp(-dt * 8));
      ninjaRun(asm, player.ninja);
      // Ranger: angkat busur & tarik tali saat menembak (atau membidik dengan mouse saat bertarung).
      const drawing = arena.enabled && arena.style === "ranged" && !arena.down && (arena.anim === "cast" || arena.drawCharge >= 0);
      player.bow += ((drawing ? 1 : 0) - player.bow) * (1 - Math.exp(-dt * 14));
      bowPose(asm, player.bow, Math.asin(THREE.MathUtils.clamp(look3.y, -1, 1)));
      // Arcanist merapal sambil jalan: tangan tongkat terangkat ke depan.
      const casting = strafeShot && arena.style === "mage";
      player.cast += ((casting ? 1 : 0) - player.cast) * (1 - Math.exp(-dt * 16));
      castPose(asm, player.cast);
      asm.root.visible = !firstPerson;
      syncDress(t);
      // Sayap: kepakan cepat saat take-off & naik, bentang lebar saat glide cepat.
      dress?.setFlight?.({ on: flyW, flap: flying ? (takeoffT > 0.3 ? 2.4 : ascend ? 1.8 : 1.15 - flyBoost * 0.5) : 1, spread: flyBoost * flyFwd });
      dress?.update(t);
      stepFlyFx(dt, t, !!dress?.hasWings);
      syncWeapon();
      weapon?.update(t, player.bow);
    }
    tag.position.set(player.pos.x, player.pos.y + (asm?.topY ?? 1.8) + 0.2, player.pos.z);
    // Titik tangan: senjata di tangan (saat bertarung) atau kira-kira tangan kanan.
    if (weapon) weapon.obj.getWorldPosition(auraHand);
    else auraHand.set(player.pos.x - Math.cos(player.facing) * 0.32, player.pos.y + 0.85, player.pos.z + Math.sin(player.facing) * 0.32);
    aura.update(dt, t, player.pos, auraHand, !!asm && !firstPerson);
    updateWater(dt, t, Math.hypot(player.vel.x, player.vel.z) > 0.5);
    // Nameplate sendiri tidak ditampilkan (level, HP & MP sudah ada di HUD) — layar tengah bersih.
    // Pemain lain & monster tetap memakai nameplate.
    tag.visible = false;
    nameLabel.animate(t);
    placeBubble("me", player.pos.x, player.pos.y + (asm?.topY ?? 1.8) + 0.2, player.pos.z);
    checkZones();
    stepPeers(dt);
    stepNpcs(dt, t);
    stepTownies(dt);
    stepNav(t);
    plaza?.update(dt, t);
    for (const a of envAnims) a(t);
    structures.update(t);

    // Kamera orang ketiga di belakang bahu kanan.
    const pitch = cam.pitch;
    look3.set(-Math.sin(cam.yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(cam.yaw) * Math.cos(pitch));
    // Bertarung: kamera sedikit ke kanan (kamera bahu) supaya karakter tidak menutupi bidikan.
    const aiming = arena.enabled && arena.engaged && !firstPerson;
    shoulder += ((aiming ? 1 : 0) - shoulder) * (1 - Math.exp(-dt * 6));
    // Ngeker: busur ditarik → kamera mendekat ke bahu kanan & FOV menyempit (zoom).
    const charge = arena.enabled ? arena.drawCharge : -1;
    if (aimHold && charge < 0) endAim(); // dibatalkan (pingsan, ganti gaya)
    const zoomGoal = charge >= 0 && !firstPerson ? 1 : 0;
    aimZoom += (zoomGoal - aimZoom) * (1 - Math.exp(-dt * (zoomGoal ? 9 : 7)));
    if (charge >= 0) {
      reticle.style.opacity = "1";
      // Lingkaran mengecil saat tarikan penuh, jadi emas saat siap.
      reticleRing?.setAttribute("r", String(20 - charge * 11));
      reticleRing?.setAttribute("stroke", charge >= 1 ? "#fcd34d" : "#ffffff");
    }
    // Normal: karakter di tengah-bawah layar, kamera agak tinggi & jauh di belakang.
    // Fokus kamera ±1,6 m di atas kaki, sedikit ke kanan (over-the-shoulder) supaya sayap/jubah tidak menutupi depan.
    goal.set(player.pos.x, player.pos.y + (firstPerson ? 1.62 : 1.6 - aimZoom * 0.05), player.pos.z);
    // Ngeker: karakter di sepertiga kiri layar (badan atas terlihat), crosshair di tengah.
    if (!firstPerson) goal.addScaledVector(right, 0.35 + shoulder * 0.2 * (1 - aimZoom) + aimZoom * 0.2);
    const kx = 1 - Math.exp(-dt * 14);
    const ky = 1 - Math.exp(-dt * 7);
    cam.target.x += (goal.x - cam.target.x) * kx;
    cam.target.z += (goal.z - cam.target.z) * kx;
    cam.target.y += (goal.y - cam.target.y) * ky;
    if (firstPerson) cam.target.copy(goal).addScaledVector(fwd, 0.15);
    // Saat lari, kamera sedikit mundur & FOV melebar (terasa cepat).
    const runFx = player.ninja;
    // Terbang tinggi: kabut menipis bertahap supaya daratan di bawah tetap terlihat.
    const fogNow = scene.fog as THREE.FogExp2 | null;
    if (fogNow) {
      const alt = Math.max(0, player.pos.y - walkHeight(player.pos.x, player.pos.z) - 8);
      fogNow.density = B.fogDensity / (1 + alt / 45);
    }
    // Aerial Boost: FOV melebar halus (+12°) untuk sensasi kecepatan tinggi.
    flyFovFx += (flyBoost * flyW - flyFovFx) * (1 - Math.exp(-dt * 3));
    const fovGoal = THREE.MathUtils.lerp(58 + runFx * 8 + flyFovFx * 12, 46 - Math.max(0, charge) * 6, aimZoom);
    camera.fov += (fovGoal - camera.fov) * (1 - Math.exp(-dt * (aimZoom > 0.01 ? 10 : 4)));
    camera.updateProjectionMatrix();
    const dist = firstPerson ? 0.01 : THREE.MathUtils.lerp(cam.dist + runFx * 0.6, 3.3, aimZoom);
    // Kamera tidak menembus bangunan: jarak dipendekkan sampai di depan dinding/atap yang menghalangi.
    let camD = dist;
    if (!firstPerson && plaza && plaza.blockers.length) {
      camRay.set(cam.target, camBack.copy(look3).negate());
      camRay.far = dist;
      const hit = camRay.intersectObjects(plaza.blockers, true)[0];
      if (hit) camD = Math.max(1.2, hit.distance - 0.35);
    }
    // Mendekat seketika, menjauh pelan (tidak "meloncat").
    camDistNow = camD < camDistNow ? camD : camDistNow + (camD - camDistNow) * (1 - Math.exp(-dt * 4));
    camera.position.copy(cam.target).addScaledVector(look3, -(firstPerson ? dist : camDistNow));
    const floor = heightAt(field, camera.position.x, camera.position.z) + 0.35;
    if (camera.position.y < floor) camera.position.y = floor;
    // Pandangan sedikit menengadah (±10°) → karakter di sepertiga bawah layar, medan depan terlihat luas.
    const tilt = firstPerson ? 0 : 0.18 * (1 - aimZoom);
    const pv = pitch - tilt;
    viewDir.set(-Math.sin(cam.yaw) * Math.cos(pv), -Math.sin(pv), -Math.cos(cam.yaw) * Math.cos(pv));
    camera.lookAt(camera.position.clone().add(viewDir));
    // Garis bidik: dari kamera melewati kursor mouse (serangan jarak jauh & ultimate mengarah ke sana).
    if (arena.enabled && !firstPerson && (cursorIn || aimHold)) {
      camera.updateMatrixWorld();
      // Ngeker: bidik ke tengah layar (crosshair); selain itu ke kursor.
      aimRay.setFromCamera(aimHold ? centerNdc : cursor, camera);
      arena.setAim(aimRay.ray.origin, aimRay.ray.direction);
    } else arena.setAim(null);
    // Getar kamera saat serangan mendarat.
    if (arena.shake > 0.002) {
      const a = arena.shake * 0.12;
      camera.position.x += (Math.random() - 0.5) * a;
      camera.position.y += (Math.random() - 0.5) * a;
      camera.position.z += (Math.random() - 0.5) * a * 0.5;
    }
    // Ledakan skill: lingkungan gelap sejenak.
    renderer.toneMappingExposure = baseExposure * (1 - 0.45 * arena.darken);

    cullProps();
    leafFade.value = firstPerson ? 0 : camera.position.distanceTo(player.pos);
    camera.getWorldDirection(grassFwd);
    grassFwd.y = 0;
    if (grassFwd.lengthSq() > 1e-6) grassFwd.normalize();
    for (const m of fieldMats) {
      const ahead = (m.userData.ahead as number) ?? 0;
      m.uniforms.uCenter.value.set(player.pos.x + grassFwd.x * ahead, player.pos.z + grassFwd.z * ahead);
      m.uniforms.uPlayer.value.copy(player.pos);
    }
    weatherU.uCenter.value.set(player.pos.x, heightAt(field, player.pos.x, player.pos.z), player.pos.z);
    // Rim-light: cahaya dari belakang karakter (searah pandang kamera) → tepi tubuh menyala.
    if (rimLight) {
      const fx = player.pos.x - camera.position.x;
      const fz = player.pos.z - camera.position.z;
      const fl = Math.hypot(fx, fz) || 1;
      rimLight.position.set(player.pos.x + (fx / fl) * 1.8, player.pos.y + 1.7, player.pos.z + (fz / fl) * 1.8);
    }
    // Bayangan tajam di sekitar karakter: kamera bayangan mengikuti (dibulatkan ke texel supaya tidak berkedip).
    const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
    const cx = Math.round(player.pos.x / texel) * texel;
    const cz = Math.round(player.pos.z / texel) * texel;
    sun.position.set(cx, player.pos.y, cz).addScaledVector(sunDir, 110);
    sun.target.position.set(cx, player.pos.y, cz);
  };

  // Resolusi adaptif: turunkan bila FPS rendah, naikkan lagi bila longgar.
  let ratio = maxRatio;
  let slowStrikes = 0;
  let frames = 0;
  let frameTime = 0;
  const adapt = (dt: number) => {
    if (!ready || !asm) return;
    frames++;
    frameTime += dt;
    if (frameTime < 1.5) return;
    const fps = frames / frameTime;
    frames = 0;
    frameTime = 0;
    // Sudah di resolusi terendah tapi masih tersendat → sarankan kualitas lebih rendah (sekali).
    if (fps < 32 && ratio <= minRatio + 0.01 && slowStrikes >= 0 && ++slowStrikes >= 2) {
      slowStrikes = -1;
      options.onSlow?.();
    }
    const next = fps < 45 ? Math.max(minRatio, ratio - 0.15) : fps > 58 ? Math.min(maxRatio, ratio + 0.1) : ratio;
    if (Math.abs(next - ratio) > 0.01) {
      ratio = next;
      renderer.setPixelRatio(ratio);
      resize();
    }
  };

  const loop = (ts?: number) => {
    raf = requestAnimationFrame(loop);
    timer.update(ts);
    const raw = timer.getDelta();
    adapt(Math.max(0, raw));
    // Frame pertama bisa memberi delta negatif (jam rAF vs performance.now) — kunci ke 0..0,05.
    const dt = THREE.MathUtils.clamp(raw, 0, 0.05);
    step(dt, timer.getElapsed());
    if (mapWaiters.length && ready) snapshotMap();
    renderFrame();
    layoutBubbles();
  };

  // ---- Peta dunia: satu kali render dari atas (ortografis, tanpa kabut & label), lalu disimpan.
  let mapUrl: string | null = null;
  let mapWaiters: ((url: string | null) => void)[] = [];
  const snapshotMap = () => {
    const S = 1024;
    const R = HALF - 4;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 900);
    cam.position.set(OX, 400, OZ);
    cam.up.set(0, 0, -1);
    cam.lookAt(OX, 0, OZ);
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.visible && ((o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints)) {
        o.visible = false;
        hidden.push(o);
      }
    });
    if (asm && asm.root.visible) {
      asm.root.visible = false;
      hidden.push(asm.root);
    }
    if (sky.visible) {
      sky.visible = false;
      hidden.push(sky);
    }
    // Peta dari atas sedikit lebih terang daripada suasana senja supaya jalan & zona terbaca.
    const prevExposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = prevExposure * 1.7;
    const fog = scene.fog as THREE.FogExp2 | null;
    const density = fog?.density ?? 0;
    if (fog) fog.density = 0;
    const prevRatio = renderer.getPixelRatio();
    const size = renderer.getSize(new THREE.Vector2());
    let url: string | null = null;
    // Semua pohon (versi ringan), batu & semak ikut tergambar → hutan lebat, bukit batu & jalur terbaca di peta.
    cullProps(true, true);
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(S, S, false);
      renderer.render(scene, cam);
      url = canvas.toDataURL("image/jpeg", 0.86);
    } catch {
      url = null;
    }
    renderer.setPixelRatio(prevRatio);
    renderer.setSize(size.x, size.y, false);
    if (fog) fog.density = density;
    renderer.toneMappingExposure = prevExposure;
    for (const o of hidden) o.visible = true;
    cullProps(true);
    mapUrl = url;
    const w = mapWaiters;
    mapWaiters = [];
    w.forEach((fn) => fn(url));
  };
  loop();

  return {
    getPose() {
      return { x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2), f: +player.facing.toFixed(2), a: player.anim || "idle" };
    },
    upsertPeer,
    removePeer,
    bubble: setBubble,
    emote(nameArg, once) {
      if (!nameArg) {
        emote = null;
        return;
      }
      const dur = once ? mocapDuration(nameArg) : 0;
      emote = { name: nameArg, until: once ? performance.now() + Math.max(0.4, dur) * 1000 : 0 };
      player.anim = "";
    },
    setLook(cfg) {
      void loadPlayer(cfg, false).catch(() => undefined);
    },
    setRespawn(p) {
      respawnPt = p && insideEdge(p.x, p.z) ? { x: p.x, z: p.z + 3 } : null;
    },
    setLevel(level) {
      myLevel = level;
      nameLabel.setLevel(level);
    },
    setAura(theme) {
      aura.set(theme);
    },
    setGear(gear) {
      gearLook = gear;
    },
    setControls(enabled) {
      controls = enabled;
      if (!enabled) {
        keys.clear();
        touchMove = new THREE.Vector2();
      }
    },
    setMove(x, y) {
      touchMove = new THREE.Vector2(x, y);
    },
    look,
    jump() {
      jumpQueued = true;
    },
    toggleFly() {
      if (!canFly) return;
      if (flying) {
        setFlying(false);
        return;
      }
      if (swimming) return;
      if (player.grounded) {
        player.vy = 6.4;
        player.grounded = false;
        player.jumps = 1;
      }
      setFlying(true);
      player.vy = Math.max(player.vy, 3);
      takeoffT = 1;
      takeoffBurst();
    },
    setFlyLift(v) {
      flyLift = Math.sign(v);
    },
    setCanFly(on) {
      canFly = on;
      if (!on) setFlying(false);
    },
    setNavTarget(tg) {
      navGoal = tg ? { map: tg.map, x: tg.x, z: tg.z } : null;
    },
    navInfo() {
      const p = navPoint();
      return p ? { dist: Math.hypot(p.x - player.pos.x, p.z - player.pos.z), viaGate: p.viaGate, gateTo: p.gateTo } : null;
    },
    altitude() {
      return Math.max(0, player.pos.y - walkHeight(player.pos.x, player.pos.z));
    },
    toggleView() {
      firstPerson = !firstPerson;
    },
    portrait() {
      if (!asm || !active) return null;
      const S = 128;
      const rt = new THREE.WebGLRenderTarget(S, S);
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const head = new THREE.Vector3(player.pos.x, player.pos.y + (asm.topY ?? 1.8) - 0.22, player.pos.z);
      const pc = new THREE.PerspectiveCamera(28, 1, 0.05, 30);
      pc.position.set(head.x + Math.sin(player.facing) * 1.15, head.y + 0.06, head.z + Math.cos(player.facing) * 1.15);
      pc.lookAt(head);
      const prev = renderer.getRenderTarget();
      const px = new Uint8Array(S * S * 4);
      try {
        renderer.setRenderTarget(rt);
        renderer.render(scene, pc);
        renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
      } finally {
        renderer.setRenderTarget(prev);
        rt.dispose();
      }
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const g = c.getContext("2d");
      if (!g) return null;
      const img = g.createImageData(S, S);
      // Piksel WebGL dimulai dari bawah → balik vertikal.
      for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
      g.putImageData(img, 0, 0);
      return c.toDataURL("image/png");
    },
    combat: arena.combat,
    mapImage() {
      if (mapUrl) return Promise.resolve(mapUrl);
      return new Promise((resolve) => mapWaiters.push(resolve));
    },
    mapState() {
      return {
        radius: HALF - 4,
        player: { x: player.pos.x, z: player.pos.z, facing: player.facing },
        peers: [...peers.values()].map((p) => ({ x: p.pos.x, z: p.pos.z, name: p.state.name })),
        foes: arena.combat.foeDots(),
        landmarks: isPlaza
          ? [...MAP_LANDMARKS.filter((l) => l.kind === "zone" || l.id === "safe" || l.id === "river"), ...PLAZA_POIS]
          : MAP_LANDMARKS.filter((l) => l.kind !== "zone" && l.id !== "safe" && Math.hypot(l.x - OX, l.z - OZ) < HALF),
        playRadius: PLAY_R,
        edge: edgePoly,
        view: cam.yaw + Math.PI,
        waypoints: myWaypoints,
        center: { x: OX, z: OZ },
        map: mapId,
        gates: gates.map((g) => ({ to: g.to, name: MAPS[g.to].name, x: g.x, z: g.z, lv: MAPS[g.to].lv, locked: !canEnterMap(g.to, myLevel, bypass) })),
        nav: (() => {
          const p = navPoint();
          return p ? { x: p.x, z: p.z, viaGate: p.viaGate } : null;
        })(),
      };
    },
    teleport(x, z, facing) {
      setFlying(false);
      player.pos.set(x, heightAt(field, x, z), z);
      player.vel.set(0, 0, 0);
      if (facing !== undefined) player.facing = facing;
    },
    dispose() {
      active = false;
      cancelAnimationFrame(raf);
      timer.dispose();
      ro.disconnect();
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("pointerup", onUp);
      reticle.remove();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("contextmenu", onContext);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointermove", onHover);
      canvas.removeEventListener("pointerleave", onLeave);
      if (asm) {
        scene.remove(asm.root);
        releaseAssembly(asm);
      }
      for (const id of [...peers.keys()]) removePeer(id);
      for (const tw of townies) {
        if (tw.asm) {
          scene.remove(tw.asm.root);
          releaseAssembly(tw.asm);
        }
      }
      for (const npc of npcs) {
        npc.label.dispose();
        if (npc.asm) {
          scene.remove(npc.asm.root);
          releaseAssembly(npc.asm);
        }
      }
      for (const b of bubbles.values()) b.label.dispose();
      runeRingTex.dispose();
      trailTex.dispose();
      bubbleLayer.remove();
      plaza?.dispose();
      structures.dispose();
      weapon?.dispose();
      dress?.dispose();
      aura.dispose();
      arena.dispose();
      disposeObject(scene);
      for (const m of groundMats) m.dispose();
      fieldTex.dispose();
      flowerTex.dispose();
      tagTex.dispose();
      scene.environment?.dispose();
      (scene.background as THREE.Texture | null)?.dispose?.();
      mainRT?.depthTexture?.dispose();
      mainRT?.dispose();
      grassRT?.dispose();
      compositeMat.dispose();
      quad.geometry.dispose();
      renderer.dispose();
    },
  };
}
