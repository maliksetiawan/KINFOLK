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
import { clampLevel, decodeConfig, getLevelTitle, lookKey, type CharacterConfig } from "./config";
import { drawNameplate } from "./titleCanvas";
import { createArena, type CombatStyle, type FieldCombat } from "./arena";
import { equipWeapon, type Weapon } from "./weapons";
import { createWeaponAura } from "./aura";
import { dressGear, gearLookKey, styleWeapon, type GearDress } from "./gearVisuals";
import type { GearLook, WeaponVfx } from "./gear";
import { buildStructures, FORT, HAMLET } from "./structures";
import { buildPlaza, PLAZA, PLAZA_PATHS, PLAZA_R, SAFE_R, SPAWN_POINT, ZONES, type ZoneId } from "./plaza";
import {
  applyPose,
  buildAssembly,
  disposeObject,
  loadCharacter,
  loadMocap,
  mocapDuration,
  ninjaRun,
  bowPose,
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
  /** Gear terpasang (tampil di tubuh + senjata bertema). */
  setGear(gear: GearLook | null): void;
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
}
/** Setengah lebar area yang digambar di peta. */
export const MAP_RADIUS = 110;
const ZONE_NAMES: Record<ZoneId, string> = {
  campfire: "Api Unggun",
  hall: "Hall of Memories",
  market: "Merchant Market",
  arena: "Portal Arena",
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

// ------------------------------------------------------------------ Tata letak
const SIZE = 260;
const HALF = SIZE / 2;
const N = 257;
const CELL = SIZE / (N - 1);
const WATER = 0;
const LAKE = new THREE.Vector2(-30, 20);
const LAKE_R = 24;
const SPAWN = new THREE.Vector2(0, 52);
const PLAY_R = 104;
const MAP_LANDMARKS: MapState["landmarks"] = [
  { id: "safe", name: "Campfire Plaza · Zona Aman", x: PLAZA.x, z: PLAZA.y, r: SAFE_R, kind: "area", label: "above" },
  { id: "lake", name: "Danau", x: LAKE.x, z: LAKE.y, r: 0, kind: "water", label: "below" },
  // Plaza rapat: hanya Hall, Market & Portal yang berlabel; sisanya titik (nama muncul saat disorot).
  ...ZONES.map((z) => ({ id: z.id, name: ZONE_NAMES[z.id], x: z.x, z: z.z, r: 0, kind: "zone" as const, label: z.id === "hall" ? ("left" as const) : z.id === "market" ? ("right" as const) : z.id === "arena" ? ("above" as const) : ("none" as const) })),
];

function makePaths(): THREE.Vector2[][] {
  const curve = (pts: [number, number][]) =>
    new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(160).map((p) => new THREE.Vector2(p.x, p.z));
  return [
    curve([
      [0, 70],
      [2, 52],
      [-3, 34],
      [5, 16],
      [18, 0],
      [30, -14],
      [38, -28],
      [41, -36],
    ]),
    curve([
      [-3, 32],
      [-10, 30],
      [-16, 26],
      [-20, 22],
    ]),
    curve([
      [18, 0],
      [34, 8],
      [52, 6],
      [66, -6],
    ]),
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

/** Tinggi tanah alami (sebelum pelataran bangunan diratakan). */
function naturalHeight(x: number, z: number): number {
  let h = (fbm(x * 0.008 + 3.1, z * 0.008 - 1.7) - 0.5) * 14 + (fbm(x * 0.035 + 50, z * 0.035, 3, 9) - 0.5) * 2.4;
  h += 9.5 * Math.exp(-((x - 42) ** 2 + (z + 38) ** 2) / (2 * 20 ** 2));
  h += 6 * Math.exp(-((x + 58) ** 2 + (z + 46) ** 2) / (2 * 17 ** 2));
  h += 4 * Math.exp(-((x - 70) ** 2 + (z - 40) ** 2) / (2 * 16 ** 2));
  const d = Math.hypot(x - LAKE.x, z - LAKE.y) / LAKE_R;
  h = THREE.MathUtils.lerp(h, 0.8, 1 - smoothstep(1.0, 1.9, d));
  h = THREE.MathUtils.lerp(h, -3.4, 1 - smoothstep(0.3, 1.05, d));
  // Plaza (spawn) + Hall & Market di sekitarnya: rata.
  const s = Math.hypot(x - SPAWN.x, z - SPAWN.y);
  h = THREE.MathUtils.lerp(h, 1.2, 1 - smoothstep(25, 36, s));
  const r = Math.hypot(x, z);
  h += smoothstep(92, 128, r) ** 2 * 26;
  return h;
}

/** Pelataran rata di bawah benteng & desa supaya bangunan tidak tenggelam di lereng (pinggirnya landai). */
const PADS = [
  { x: FORT.x, z: FORT.z, r: 15, out: 26 },
  { x: HAMLET.x, z: HAMLET.z, r: 14, out: 23 },
].map((p) => ({ ...p, h: naturalHeight(p.x, p.z) }));

function rawHeight(x: number, z: number): number {
  let h = naturalHeight(x, z);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.out) h = THREE.MathUtils.lerp(h, p.h, 1 - smoothstep(p.r, p.out, d));
  }
  return h;
}

/** Medan jauh: bibir dunia lalu barisan gunung bergerigi. */
function farHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const near = rawHeight(Math.max(-HALF, Math.min(HALF, x)), Math.max(-HALF, Math.min(HALF, z)));
  const hills = 26 + (fbm(x * 0.006, z * 0.006, 4, 3) - 0.3) * 50;
  const mountains = ridged(x * 0.0032 + 7, z * 0.0032 - 2, 6, 12) * 150 * smoothstep(260, 620, r);
  return THREE.MathUtils.lerp(near, hills, smoothstep(118, 170, r)) + mountains;
}

/** 0 di luar danau, 1 di dalam cekungan danau (air hanya ada di sana, bukan di semua lembah rendah). */
function lakeMask(x: number, z: number): number {
  return 1 - smoothstep(1.0, 1.3, Math.hypot(x - LAKE.x, z - LAKE.y) / LAKE_R);
}

interface Field {
  heights: Float32Array;
}

function heightAt(f: Field, x: number, z: number): number {
  const gx = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL));
  const gz = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL));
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

/** Arah matahari dari piksel paling terang di HDRI. */
function sunFromHdr(tex: THREE.DataTexture): THREE.Vector3 {
  const { data, width, height } = tex.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const half = data instanceof Uint16Array;
  let best = -1;
  let bx = 0;
  let by = 0;
  for (let y = 0; y < height / 2; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const v = half ? THREE.DataUtils.fromHalfFloat(data[i]) + THREE.DataUtils.fromHalfFloat(data[i + 1]) : data[i] + data[i + 1];
      if (v > best) {
        best = v;
        bx = x;
        by = y;
      }
    }
  }
  const u = (bx + 0.5) / width;
  const v = 1 - (by + 0.5) / height;
  const phi = (u - 0.5) * Math.PI * 2;
  const theta = (v - 0.5) * Math.PI;
  const dir = new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi));
  if (dir.y < 0.25) dir.y = Math.max(0.35, Math.abs(dir.y));
  return dir.normalize();
}

// ------------------------------------------------------------------ Shader
const TERRAIN_GLSL = /* glsl */ `
uniform sampler2D uField;
uniform float uHalfWorld;
uniform float uCell;
vec4 fieldAt(vec2 p) {
  vec2 g = clamp((p + uHalfWorld) / uCell, vec2(0.0), vec2(${(N - 1.001).toFixed(3)}));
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
  float fade = 1.0 - smoothstep(uSize * 0.3, uSize * 0.5, length(rel));
  float hgt = (uFlower > 0.5 ? mix(0.22, 0.42, aOffset.w) : mix(0.22, 0.72, aOffset.w * aOffset.w) * (0.5 + 0.5 * dens)) * keep * fade;
  float ang = fract(aOffset.w * 91.7 + aOffset.z * 13.3) * 6.2831;
  vec3 p = position;
  float t = uv.y;
  p.x *= uFlower > 0.5 ? 1.0 : (0.7 + aOffset.w * 0.6);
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
uniform sampler2D uMap;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
varying float vShade;
varying vec2 vUv;
varying float vKind;
#include <fog_pars_fragment>
void main() {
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
export function treeGeometry(seed: number, variant: number) {
  const r = rng(seed);
  const wood: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const H = variant === 2 ? 5.5 + r() * 1.5 : 6.5 + r() * 2.5;
  const R = variant === 2 ? 0.22 : 0.3 + r() * 0.1;
  // Batang: melengkung sedikit, akar melebar.
  const trunk = new THREE.CylinderGeometry(R * 0.45, R, H, 12, 10, true);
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
    wood.push(br);
    centers.push({ c: start.clone().addScaledVector(dir, len * 0.9), rad: 1.5 + r() * 0.6 });
  }
  // Kartu daun di sekitar ujung dahan & pucuk; normal menghadap keluar tajuk (cahaya lembut).
  const canopyC = new THREE.Vector3();
  centers.forEach((c) => canopyC.add(c.c));
  canopyC.divideScalar(centers.length);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const { c, rad } of centers) {
    const cards = variant === 1 ? 70 : 85;
    for (let k = 0; k < cards; k++) {
      const off = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize().multiplyScalar(Math.cbrt(r()) * rad);
      const p = c.clone().add(off);
      const size = 0.95 + r() * 0.6;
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

export function windMaterial<T extends THREE.MeshStandardMaterial>(mat: T, time: { value: number }, strength: number, minY: number): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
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
  /** Jumlah objek per kualitas: [low, medium, high]. */
  const byQ = (l: number, m: number, h: number) => (low ? l : lite ? m : h);
  const maxRatio = Math.min(window.devicePixelRatio || 1, byQ(0.8, 1.25, 1.5));
  const minRatio = byQ(0.5, 0.6, 0.6);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: low ? "default" : "high-performance" });
  renderer.setPixelRatio(maxRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const haze = new THREE.Color("#b9c9d8");
  scene.background = haze.clone();
  scene.fog = new THREE.FogExp2(haze.clone(), 0.0021);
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
      const x = -HALF + ix * CELL;
      const z = -HALF + iz * CELL;
      // Lantai plaza dihitung sebagai "jalan" (tanpa rumput, warna tanah jalan).
      const d = Math.min(distToPaths(paths, x, z), Math.max(0, Math.hypot(x - PLAZA.x, z - PLAZA.y) - (PLAZA_R - 0.5)));
      pathD[iz * N + ix] = d;
      heights[iz * N + ix] = rawHeight(x, z) - (1 - smoothstep(0.6, 2.2, d)) * 0.12;
    }
  }
  const field: Field = { heights };
  const data = new Float32Array(N * N * 4);
  const fieldTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  fieldTex.magFilter = THREE.NearestFilter;
  fieldTex.minFilter = THREE.NearestFilter;
  const fieldUniforms = { uField: { value: fieldTex }, uHalfWorld: { value: HALF }, uCell: { value: CELL } };

  // ---- Penempatan
  const obstacles: Obstacle[] = [];
  const rand = rng(20261207);
  const free = (x: number, z: number, gap: number) => obstacles.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r + gap) ** 2);
  const trees: Placed[] = [];
  for (let tries = 0; tries < 8000 && trees.length < byQ(80, 120, 190); tries++) {
    const x = (rand() - 0.5) * 2 * 125;
    const z = (rand() - 0.5) * 2 * 125;
    const r = Math.hypot(x, z);
    if (r > 124) continue;
    const h = heightAt(field, x, z);
    if ((h < 0.7 && lakeMask(x, z) > 0) || distToPaths(paths, x, z) < 4 || Math.hypot(x - SPAWN.x, z - SPAWN.y) < 33) continue;
    const forest = fbm(x * 0.02 + 7, z * 0.02 - 3, 3, 4);
    if (r < 96 && forest < 0.44 + rand() * 0.12) continue;
    if (!free(x, z, r > 100 ? 3.5 : 5)) continue;
    const kind = rand() < 0.5 ? 0 : rand() < 0.5 ? 1 : 2;
    const s = 0.85 + rand() * 0.45;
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
        x = (rand() - 0.5) * 2 * 102;
        z = (rand() - 0.5) * 2 * 102;
      }
      if (Math.hypot(x, z) > 110 || (heightAt(field, x, z) < 0.35 && lakeMask(x, z) > 0) || distToPaths(paths, x, z) < 2.2 || Math.hypot(x - SPAWN.x, z - SPAWN.y) < 29) continue;
      const s = opts.s[0] + rand() * (opts.s[1] - opts.s[0]);
      if (opts.r > 0 && !free(x, z, opts.gap ?? 0.5)) continue;
      props[id].push({ x, z, s, yaw: rand() * Math.PI * 2, kind: 0, tilt: opts.tilt });
      if (opts.r > 0) obstacles.push({ x, z, r: opts.r * s });
    }
  };
  scatter("boulder_01", byQ(10, 14, 22), { s: [0.8, 2.2], r: 0.75, gap: 1 });
  scatter("rock_moss_set_01", byQ(4, 6, 10), { s: [0.7, 1.4], r: 1.2, gap: 1 });
  scatter("rock_07", 40, { s: [3, 9], r: 0.11 });
  scatter("rock_09", 30, { s: [8, 20], r: 0.05 });
  scatter("tree_stump_01", 9, { s: [0.8, 1.2], r: 0.55, nearTree: true });
  scatter("dead_tree_trunk", 7, { s: [0.9, 1.3], r: 0, nearTree: true });
  scatter("shrub_02", byQ(16, 30, 55), { s: [0.6, 1.1], r: 0.7, nearTree: true });
  scatter("shrub_04", byQ(16, 30, 55), { s: [2, 3.5], r: 0, nearTree: true });
  scatter("fern_02", byQ(30, 60, 120), { s: [0.9, 1.6], r: 0, nearTree: true });

  // ---- Data shader: tinggi, rumput, teduh, bunga
  const sunDirPre = new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  const bakeField = (sunDir: THREE.Vector3) => {
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = -HALF + ix * CELL;
        const z = -HALF + iz * CELL;
        const h = heights[i];
        let grass = smoothstep(1.0, 2.6, pathD[i]) * (1 - (1 - smoothstep(0.15, 0.6, h)) * lakeMask(x, z));
        grass *= 0.45 + 0.55 * smoothstep(0.25, 0.65, fbm(x * 0.05, z * 0.05, 3, 21));
        const flowers = grass * smoothstep(0.6, 0.75, fbm(x * 0.045 + 13, z * 0.045 - 5, 3, 33)) * 0.35;
        data.set([h, grass, 0, flowers], i * 4);
      }
    }
    const off = new THREE.Vector2(-sunDir.x, -sunDir.z).multiplyScalar(1 / Math.max(sunDir.y, 0.3));
    const stamp = (cx: number, cz: number, rad: number, strength: number) => {
      for (let iz = Math.max(0, Math.floor((cz - rad + HALF) / CELL)); iz <= Math.min(N - 1, Math.ceil((cz + rad + HALF) / CELL)); iz++) {
        for (let ix = Math.max(0, Math.floor((cx - rad + HALF) / CELL)); ix <= Math.min(N - 1, Math.ceil((cx + rad + HALF) / CELL)); ix++) {
          const dd = Math.hypot(-HALF + ix * CELL - cx, -HALF + iz * CELL - cz) / rad;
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
        for (let iz = Math.max(0, Math.floor((p.z - rad + HALF) / CELL)); iz <= Math.min(N - 1, Math.ceil((p.z + rad + HALF) / CELL)); iz++)
          for (let ix = Math.max(0, Math.floor((p.x - rad + HALF) / CELL)); ix <= Math.min(N - 1, Math.ceil((p.x + rad + HALF) / CELL)); ix++) {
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
    const lakeD = Math.hypot(x - LAKE.x, z - LAKE.y) / LAKE_R;
    const mud = (1 - smoothstep(0.0, 0.8, h)) * (1 - smoothstep(1.0, 1.3, lakeD));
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
        const x = -HALF + ix * CELL;
        const z = -HALF + iz * CELL;
        pos.setY(i, heights[i]);
        const sx = heights[iz * N + Math.min(N - 1, ix + 1)] - heights[iz * N + Math.max(0, ix - 1)];
        const sz = heights[Math.min(N - 1, iz + 1) * N + ix] - heights[Math.max(0, iz - 1) * N + ix];
        const [d, r, m] = splat(x, z, heights[i], Math.hypot(sx, sz) / (2 * CELL) * 2, pathD[i]);
        col.set([d, r, m], i * 3);
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  })();
  const farMesh = (() => {
    const R = 1400;
    const seg = byQ(120, 160, 240);
    const g = new THREE.PlaneGeometry(R * 2, R * 2, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const inside = Math.abs(x) < HALF - 2 && Math.abs(z) < HALF - 2;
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
  const grassSize = byQ(32, 40, 54);
  const lightU = {
    uSunColor: { value: new THREE.Color(1, 0.95, 0.85).multiplyScalar(1.45) },
    uSunDir: { value: sunDirPre.clone() },
    uAmbient: { value: new THREE.Color("#8aa0b8").multiplyScalar(0.42) },
  };
  const fieldMats: THREE.ShaderMaterial[] = [];
  const makeField = (geo: THREE.BufferGeometry, count: number, frag: string, flower: boolean, extra: Record<string, THREE.IUniform>) => {
    const ig = new THREE.InstancedBufferGeometry();
    ig.index = geo.index;
    ig.setAttribute("position", geo.getAttribute("position"));
    ig.setAttribute("uv", geo.getAttribute("uv"));
    const off = new Float32Array(count * 4);
    const r = rng(flower ? 77 : 33);
    for (let i = 0; i < count; i++) off.set([r() * grassSize, r() * grassSize, r(), r()], i * 4);
    ig.setAttribute("aOffset", new THREE.InstancedBufferAttribute(off, 4));
    ig.instanceCount = count;
    const mat = new THREE.ShaderMaterial({
      vertexShader: GRASS_VERT,
      fragmentShader: frag,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uCenter: { value: new THREE.Vector2() }, uSize: { value: grassSize }, uPlayer: { value: new THREE.Vector3() }, uFlower: { value: flower ? 1 : 0 } },
      ]),
    });
    Object.assign(mat.uniforms, fieldUniforms, lightU, extra, { uTime: time });
    const mesh = new THREE.Mesh(ig, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    fieldMats.push(mat);
    return mat;
  };
  const blade = (() => {
    const seg = 4;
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
  })();
  const groundU = { uGround: { value: new THREE.Texture() } };
  makeField(blade, byQ(22000, 50000, 120000), GRASS_FRAG, false, {
    uBase: { value: new THREE.Color("#1f3410") },
    uTip: { value: new THREE.Color("#5f8a26") },
    uDry: { value: new THREE.Color("#9c9452") },
    ...groundU,
  });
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
  makeField(flowerGeo, byQ(1000, 2500, 6000), FLOWER_FRAG, true, { uMap: { value: flowerTex } });

  // ---- Cahaya
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.castShadow = !low;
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
  {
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
  {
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
  {
    const end = paths[1][paths[1].length - 1];
    const dir = new THREE.Vector2(LAKE.x - end.x, LAKE.y - end.y).normalize();
    const dock = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.36), wood);
      plank.position.set((hash2(i, 9) - 0.5) * 0.06, 0.32, i * 0.42);
      plank.rotation.y = (hash2(i, 4) - 0.5) * 0.04;
      plank.castShadow = plank.receiveShadow = true;
      dock.add(plank);
    }
    for (const [x, z] of [
      [-0.7, 1],
      [0.7, 1],
      [-0.7, 3.2],
      [0.7, 3.2],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2), wood);
      leg.position.set(x, -0.6, z);
      dock.add(leg);
    }
    dock.position.set(end.x + dir.x * 1.5, WATER, end.y + dir.y * 1.5);
    dock.rotation.y = Math.atan2(dir.x, dir.y);
    scene.add(dock);
  }

  // ---- Campfire Plaza (api unggun, Hall of Memories, Merchant Market, Portal Arena, papan misi, lemari)
  const plaza = buildPlaza({
    scene,
    loader: new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    heightAt: (x, z) => heightAt(field, x, z),
    obstacles,
    low,
    canvasTexture,
  });
  // Landmark Kenney: Benteng Kerangka & Desa Pos Jaga.
  const structures = buildStructures({
    scene,
    loader: new GLTFLoader(),
    heightAt: (x, z) => heightAt(field, x, z),
    obstacles,
  });

  // ---- Bangun semua yang butuh aset (langit, tanah bertekstur, pohon, semak, batu, air)
  const groundMats: THREE.Material[] = [];
  const propSets: { list: Placed[]; matrices: THREE.Matrix4[]; meshes: THREE.InstancedMesh[]; range: number }[] = [];
  let lastCull = new THREE.Vector2(Infinity, Infinity);
  /** Isi ulang instans yang berada dalam jangkauan karakter (dipanggil saat karakter sudah pindah > 4 m). */
  const cullProps = (force = false) => {
    const px = player.pos.x;
    const pz = player.pos.z;
    if (!force && Math.hypot(px - lastCull.x, pz - lastCull.y) < 4) return;
    lastCull = new THREE.Vector2(px, pz);
    for (const set of propSets) {
      let n = 0;
      const r2 = set.range * set.range;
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
    scene.environmentIntensity = 0.65;
    scene.background = A.sky;
    scene.backgroundIntensity = 0.9;
    sunDir.copy(sunFromHdr(A.sky));
    lightU.uSunDir.value.copy(sunDir);
    bakeField(sunDir);
    groundU.uGround.value = A.ground.grass.map;
    wood.map = A.bark.map;
    wood.normalMap = A.bark.normal;
    wood.color.set("#c9a98a");
    wood.needsUpdate = true;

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
            uniform sampler2D tGrass, tGrassN, tDirt, tDirtN, tRock, tRockN;
            vec3 splatW;
            vec3 tri(sampler2D t, float s) {
              // Dua skala dicampur supaya pengulangan tekstur tidak kelihatan.
              return mix(texture2D(t, vWPos.xz / s).rgb, texture2D(t, vWPos.xz / (s * 3.7) + 0.37).rgb, 0.4);
            }`,
          )
          .replace(
            "#include <color_fragment>",
            `splatW = vColor.rgb;
            vec3 cGrass = tri(tGrass, ${far ? "18.0" : "3.2"}) * vec3(0.5, 0.72, 0.3);
            vec3 cDirt = tri(tDirt, 2.6);
            vec3 cRock = tri(tRock, ${far ? "24.0" : "4.0"});
            vec3 cMud = cDirt * vec3(0.55, 0.5, 0.45);
            vec3 albedo = cGrass;
            albedo = mix(albedo, cRock, splatW.g);
            albedo = mix(albedo, cMud, splatW.b);
            albedo = mix(albedo, cDirt, splatW.r);
            diffuseColor.rgb = albedo;`,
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
        Object.assign(shader.uniforms, fieldUniforms, { uTime: time });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
          .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\n${TERRAIN_GLSL}`)
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            float depth = ${WATER.toFixed(1)} - fieldAt(vWPos.xz).x;
            if (depth < -0.02) discard;
            diffuseColor.rgb = mix(vec3(0.22, 0.27, 0.18), vec3(0.03, 0.12, 0.14), smoothstep(0.0, 2.5, depth));
            diffuseColor.a = mix(0.25, 0.94, smoothstep(0.0, 1.6, depth));`,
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
      const g = new THREE.CircleGeometry(LAKE_R * 1.4, 128);
      g.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(g, mat);
      water.position.set(LAKE.x, WATER, LAKE.y);
      water.renderOrder = 2;
      scene.add(water);
    }

    // Pohon.
    const barkMat = new THREE.MeshStandardMaterial({ map: A.bark.map, normalMap: A.bark.normal, roughness: 0.95 });
    const leafMat = windMaterial(
      new THREE.MeshStandardMaterial({ map: A.leafCard, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, color: "#d8e6c4" }),
      time,
      0.018,
      2.5,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let variant = 0; variant < 3; variant++) {
      const list = trees.filter((t) => t.kind === variant);
      if (!list.length) continue;
      const geo = treeGeometry(101 + variant * 17, variant);
      const woodMesh = new THREE.InstancedMesh(geo.wood, barkMat, list.length);
      const leafMesh = new THREE.InstancedMesh(geo.leaves, leafMat, list.length);
      list.forEach((t, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw);
        m.compose(new THREE.Vector3(t.x, heightAt(field, t.x, t.z) - 0.15, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
        woodMesh.setMatrixAt(i, m);
        leafMesh.setMatrixAt(i, m);
      });
      for (const mesh of [woodMesh, leafMesh]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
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
      const meshes = A.props[id].map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.count = 0;
        mesh.castShadow = SHADOW_PROPS.has(id);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
      });
      propSets.push({ list, matrices, meshes, range: PROP_RANGE[id] ?? 50 });
    }
    cullProps(true);
  };

  // ---- Karakter
  const player = {
    pos: new THREE.Vector3(SPAWN_POINT.x, heightAt(field, SPAWN_POINT.x, SPAWN_POINT.y), SPAWN_POINT.y),
    vel: new THREE.Vector3(),
    vy: 0,
    grounded: true,
    jumps: 0,
    flip: 0,
    flipping: false,
    ninja: 0,
    bow: 0, cast: 0,
    facing: Math.PI,
    anim: "",
    animT: 0,
  };
  let asm: Assembly | null = null;
  const name = config.name.trim();
  /** Label nama di atas kepala: ukuran tetap di layar supaya selalu terbaca. */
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
  const bubbles = new Map<string, { label: ReturnType<typeof makeLabel>; until: number }>();
  const setBubble = (id: string, text: string) => {
    bubbles.get(id)?.label.dispose();
    const clean = text.length > 60 ? `${text.slice(0, 58)}…` : text;
    bubbles.set(id, { label: makeLabel(clean, { bubble: true }), until: performance.now() + 6000 });
  };
  const placeBubble = (id: string, x: number, y: number, z: number) => {
    const b = bubbles.get(id);
    if (!b) return;
    if (performance.now() > b.until) {
      b.label.dispose();
      bubbles.delete(id);
      return;
    }
    b.label.sprite.position.set(x, y + 0.42, z);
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

  // ---- Emote (duduk, joget, serang…)
  let emote: { name: string; until: number } | null = null;

  // ---- Zona & area
  let zone: ZoneId | null = null;
  let area = "";
  const checkZones = () => {
    let next: ZoneId | null = null;
    for (const z of ZONES) {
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
    const nextArea = d < SAFE_R ? "Campfire Plaza · Zona Aman" : "Padang KINFOLK";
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
    heightAt: (x, z) => heightAt(field, x, z),
    canvasTexture,
    low,
    safe: { x: PLAZA.x, z: PLAZA.y, r: SAFE_R },
    obstacles,
    fixedCamps: [
      { id: "skel_warrior", x: FORT.x, z: FORT.z, n: 1 },
      { id: "skel_minion", x: FORT.x - 4, z: FORT.z - 3, n: 4 },
      { id: "skel_mage", x: FORT.x + 4.5, z: FORT.z - 4, n: 2 },
      { id: "skel_rogue", x: FORT.x, z: FORT.z + 13, n: 2 },
      { id: "boar", x: HAMLET.x + 16, z: HAMLET.z - 8, n: 2 },
      { id: "wolf", x: HAMLET.x - 10, z: HAMLET.z + 18, n: 3 },
    ],
    avoid: [
      { x: FORT.x, z: FORT.z, r: 22 },
      { x: HAMLET.x, z: HAMLET.z, r: 18 },
    ],
    playR: PLAY_R,
    blocked: (x, z) => Math.hypot(x, z) > PLAY_R - 2 || (lakeMask(x, z) > 0.5 && heightAt(field, x, z) < WATER - 0.4),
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
      const x = SPAWN_POINT.x;
      const z = SPAWN_POINT.y;
      player.pos.set(x, heightAt(field, x, z), z);
      player.vel.set(0, 0, 0);
      player.facing = Math.PI;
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
    weapon = want && asm ? styleWeapon(equipWeapon(asm.instances[0].model, want), gearLook?.weapon) : null;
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
  const cam = { yaw: 0, pitch: 0.3, dist: 6, target: new THREE.Vector3(SPAWN_POINT.x, 2, SPAWN_POINT.y) };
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
        if (k === "KeyE") return arena.combat.input("skill");
        if (k === "KeyR") return arena.combat.input("skill2");
        if (k === "KeyQ") return arena.combat.input("ult");
        if (k === "KeyF") return arena.combat.input("dash");
      }
    }
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"].includes(k)) e.preventDefault();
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
    if (e.button === 2 && arena.enabled && controls) arena.combat.input("dash");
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
    if (e.button === 0 && dragMoved <= 6 && e.target === canvas && arena.enabled && controls) arena.combat.input("attack");
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 2.5, 12);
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

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---- Gerak karakter
  const blocked = (x: number, z: number) => Math.hypot(x, z) > PLAY_R || (lakeMask(x, z) > 0.5 && heightAt(field, x, z) < WATER - 0.85);
  const tryMove = (dx: number, dz: number) => {
    const p = player.pos;
    if (!blocked(p.x + dx, p.z + dz)) {
      p.x += dx;
      p.z += dz;
    } else if (!blocked(p.x + dx, p.z)) p.x += dx;
    else if (!blocked(p.x, p.z + dz)) p.z += dz;
    for (const o of obstacles) {
      const ox = p.x - o.x;
      const oz = p.z - o.z;
      const min = o.r + 0.32;
      const d2 = ox * ox + oz * oz;
      if (d2 < min * min && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = o.x + (ox / d) * min;
        p.z = o.z + (oz / d) * min;
      }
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
    const speed = (run ? 8.2 : fighting ? 5 : 2.1) * arena.moveScale * (touching ? Math.max(mag, 0.5) : mag);
    desired.copy(move).multiplyScalar(speed);
    player.vel.lerp(desired, 1 - Math.exp(-dt * (player.grounded ? (fighting ? 14 : 9) : 2.5)));
    tryMove(player.vel.x * dt, player.vel.z * dt);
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
    // Lompat; lompat kedua di udara = backflip.
    const ground = heightAt(field, player.pos.x, player.pos.z);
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
    if (!player.grounded) {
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
      if (arena.enabled && arena.anim && !strafeShot) {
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
      const flipAngle = -e * Math.PI * 2;
      asm.root.rotation.set(flipAngle, player.facing, 0);
      flipPivot.set(0, 0.95, 0);
      const rotated = flipPivot.clone().applyEuler(new THREE.Euler(flipAngle, player.facing, 0, "YXZ"));
      const pivotWorld = flipPivot.clone().applyEuler(new THREE.Euler(0, player.facing, 0, "YXZ"));
      asm.root.position.copy(player.pos).add(pivotWorld).sub(rotated);
      asm.root.updateMatrixWorld(true);
      for (const inst of asm.instances) poseFrame(inst, dt, player.animT);
      const ninjaTarget = player.grounded && run && flat > 5.6 ? 1 : 0;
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
      dress?.update(t);
      syncWeapon();
      weapon?.update(t, player.bow);
    }
    tag.position.set(player.pos.x, player.pos.y + (asm?.topY ?? 1.8) + 0.2, player.pos.z);
    // Titik tangan: senjata di tangan (saat bertarung) atau kira-kira tangan kanan.
    if (weapon) weapon.obj.getWorldPosition(auraHand);
    else auraHand.set(player.pos.x - Math.cos(player.facing) * 0.32, player.pos.y + 0.85, player.pos.z + Math.sin(player.facing) * 0.32);
    aura.update(dt, t, player.pos, auraHand, !!asm && !firstPerson);
    // Saat ngeker nameplate sendiri disembunyikan supaya tidak menutupi bidikan.
    tag.visible = !!name && !firstPerson && aimZoom < 0.25;
    nameLabel.animate(t);
    placeBubble("me", player.pos.x, player.pos.y + (asm?.topY ?? 1.8) + 0.2, player.pos.z);
    checkZones();
    stepPeers(dt);
    plaza.update(dt, t);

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
    goal.set(player.pos.x, player.pos.y + (firstPerson ? 1.62 : 1.75 - aimZoom * 0.1), player.pos.z);
    // Ngeker: karakter di sepertiga kiri layar (badan atas terlihat), crosshair di tengah.
    if (!firstPerson) goal.addScaledVector(right, shoulder * 0.3 * (1 - aimZoom) + aimZoom * 0.42);
    const kx = 1 - Math.exp(-dt * 14);
    const ky = 1 - Math.exp(-dt * 7);
    cam.target.x += (goal.x - cam.target.x) * kx;
    cam.target.z += (goal.z - cam.target.z) * kx;
    cam.target.y += (goal.y - cam.target.y) * ky;
    if (firstPerson) cam.target.copy(goal).addScaledVector(fwd, 0.15);
    // Saat lari, kamera sedikit mundur & FOV melebar (terasa cepat).
    const runFx = player.ninja;
    const fovGoal = THREE.MathUtils.lerp(58 + runFx * 8, 46 - Math.max(0, charge) * 6, aimZoom);
    camera.fov += (fovGoal - camera.fov) * (1 - Math.exp(-dt * (aimZoom > 0.01 ? 10 : 4)));
    camera.updateProjectionMatrix();
    const dist = firstPerson ? 0.01 : THREE.MathUtils.lerp(cam.dist + runFx * 0.6, 3.3, aimZoom);
    camera.position.copy(cam.target).addScaledVector(look3, -dist);
    const floor = heightAt(field, camera.position.x, camera.position.z) + 0.35;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(camera.position.clone().add(look3));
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
    for (const m of fieldMats) {
      m.uniforms.uCenter.value.set(player.pos.x, player.pos.z);
      m.uniforms.uPlayer.value.copy(player.pos);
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
    renderer.render(scene, camera);
  };

  // ---- Peta dunia: satu kali render dari atas (ortografis, tanpa kabut & label), lalu disimpan.
  let mapUrl: string | null = null;
  let mapWaiters: ((url: string | null) => void)[] = [];
  const snapshotMap = () => {
    const S = 1024;
    const R = MAP_RADIUS;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 900);
    cam.position.set(0, 400, 0);
    cam.up.set(0, 0, -1);
    cam.lookAt(0, 0, 0);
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
    const fog = scene.fog as THREE.FogExp2 | null;
    const density = fog?.density ?? 0;
    if (fog) fog.density = 0;
    const prevRatio = renderer.getPixelRatio();
    const size = renderer.getSize(new THREE.Vector2());
    let url: string | null = null;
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
    for (const o of hidden) o.visible = true;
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
    setLevel(level) {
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
    toggleView() {
      firstPerson = !firstPerson;
    },
    combat: arena.combat,
    mapImage() {
      if (mapUrl) return Promise.resolve(mapUrl);
      return new Promise((resolve) => mapWaiters.push(resolve));
    },
    mapState() {
      return {
        radius: MAP_RADIUS,
        player: { x: player.pos.x, z: player.pos.z, facing: player.facing },
        peers: [...peers.values()].map((p) => ({ x: p.pos.x, z: p.pos.z, name: p.state.name })),
        foes: arena.combat.foeDots(),
        landmarks: MAP_LANDMARKS,
        playRadius: PLAY_R,
      };
    },
    teleport(x, z, facing) {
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
      for (const b of bubbles.values()) b.label.dispose();
      plaza.dispose();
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
      renderer.dispose();
    },
  };
}
