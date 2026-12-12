/**
 * Mesin 3D "Create Your Character" (three.js).
 *
 * Merakit karakter modular (lihat modular.ts), menormalkan ukurannya,
 * menurunkan lengan dari pose-A ke pose berdiri, lalu menggerakkan leher & kepala
 * mengikuti kursor, plus pilihan gaya (pose statis & animasi jalan/lari). Hanya dimuat di halaman /karakter (import dinamis).
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { lookKey, type CharacterConfig } from "./config";
import { assembleCharacter } from "./modular";
import { equipWeapon, type Weapon } from "./weapons";
import { dressGear, gearLookKey, skinWeapon, styleWeapon, type GearDress, type GearLook } from "./gearVisuals";
import { installHairSway } from "./headwear";
import { createWeaponAura } from "./aura";
import { weaponVfx } from "./gear";

export type View = "portrait" | "full" | "face";

export interface Stage {
  setConfig(config: CharacterConfig): void;
  setView(view: View): void;
  /** Render satu frame berukuran w×h (piksel) dengan latar transparan → data URL PNG. */
  capture(width: number, height: number, view: View): string;
  /** Jalankan / hentikan loop animasi (mis. saat tab atau kanvas tidak terlihat). */
  setActive(active: boolean): void;
  /** Gear terpasang: tampil di tubuh (helm, armor, dll.) + senjata bertema & aura. null = tanpa gear. */
  setGear(gear: GearLook | null): void;
  dispose(): void;
}

export interface StageOptions {
  /** Sudut putar karakter (derajat) untuk HUD. */
  onAzimuth?: (degrees: number) => void;
  /** Progres memuat model: 0..1, atau null bila selesai. */
  onLoading?: (progress: number | null) => void;
  onError?: () => void;
}

// ----------------------------------------------------------------- Palet
export const GLOW: Record<CharacterConfig["glow"], number> = {
  red: 0xff3b3b,
  azure: 0x6f8fff,
  violet: 0xa77bff,
  amber: 0xffc35a,
  mint: 0x4dffc3,
  white: 0xf4f6ff,
  pink: 0xff5fb8,
  cyan: 0x3fe0ff,
  orange: 0xff7a2f,
  lime: 0xb6ff3b,
  magenta: 0xff2fe0,
  ice: 0xbfe8ff,
};

type ParticleSpec =
  | { kind: "none" }
  | { kind: "rain"; color: number; opacity: number; additive?: boolean }
  | {
      kind: "points";
      count: number;
      color: number;
      size: number;
      opacity: number;
      /** m/detik; positif = jatuh, negatif = naik, 0 = diam. */
      fall: number;
      sway?: number;
      wind?: number;
      /** Lebar, tinggi, kedalaman area; zFar = taruh jauh di belakang (bintang). */
      area: [number, number, number];
      zFar?: boolean;
      additive?: boolean;
      twinkle?: boolean;
    };

interface SceneLook {
  /** Warna kabut — disamakan dengan latar CSS di belakang kanvas. */
  fog: number;
  fogNear: number;
  fogFar: number;
  env: number;
  key: number;
  keyIntensity: number;
  fill: number;
  exposure: number;
  particles: ParticleSpec;
}

const STARS: ParticleSpec = { kind: "points", count: 700, color: 0xdfe6ff, size: 0.025, opacity: 0.9, fall: 0, area: [16, 8, 6], zFar: true, additive: true, twinkle: true };

const LOOKS: Record<CharacterConfig["scene"], SceneLook> = {
  rain: { fog: 0xc3c9d3, fogNear: 6, fogFar: 18, env: 0.9, key: 0xffffff, keyIntensity: 2.0, fill: 0xdfe6f2, exposure: 1.0, particles: { kind: "rain", color: 0x3a4250, opacity: 0.32 } },
  night: { fog: 0x0a1630, fogNear: 7, fogFar: 20, env: 0.5, key: 0xbfd0ff, keyIntensity: 1.7, fill: 0x2a3d7a, exposure: 1.05, particles: STARS },
  mist: { fog: 0x2b2640, fogNear: 4, fogFar: 13, env: 0.65, key: 0xe6dcff, keyIntensity: 1.8, fill: 0x6a5aa8, exposure: 1.05, particles: { kind: "points", count: 260, color: 0xd8ccff, size: 0.02, opacity: 0.55, fall: 0.02, sway: 0.1, area: [6, 3.5, 4], additive: true } },
  studio: { fog: 0x0d0f15, fogNear: 9, fogFar: 24, env: 0.75, key: 0xffffff, keyIntensity: 2.4, fill: 0x8899bb, exposure: 1.0, particles: { kind: "none" } },
  snow: { fog: 0xdfe6ee, fogNear: 6, fogFar: 18, env: 1.0, key: 0xffffff, keyIntensity: 2.0, fill: 0xdfe8f5, exposure: 1.0, particles: { kind: "points", count: 900, color: 0xffffff, size: 0.035, opacity: 0.95, fall: 0.35, sway: 0.25, area: [7, 4, 5] } },
  sunset: { fog: 0x6a2a3c, fogNear: 5, fogFar: 16, env: 0.7, key: 0xffb27a, keyIntensity: 2.6, fill: 0x7a4a9a, exposure: 1.05, particles: { kind: "points", count: 220, color: 0xffd2a0, size: 0.022, opacity: 0.6, fall: -0.03, sway: 0.1, area: [6, 3.5, 4], additive: true } },
  neon: { fog: 0x1a0830, fogNear: 5, fogFar: 16, env: 0.55, key: 0xd6c8ff, keyIntensity: 1.6, fill: 0xff3fc8, exposure: 1.05, particles: { kind: "rain", color: 0xff6ad5, opacity: 0.4, additive: true } },
  desert: { fog: 0xd8b07a, fogNear: 5, fogFar: 16, env: 0.95, key: 0xffe2b0, keyIntensity: 2.6, fill: 0xc89060, exposure: 1.0, particles: { kind: "points", count: 700, color: 0xb98a55, size: 0.016, opacity: 0.55, fall: 0.04, sway: 0.15, wind: 1.3, area: [7, 3, 5] } },
  ember: { fog: 0x2a0804, fogNear: 4, fogFar: 14, env: 0.5, key: 0xffb080, keyIntensity: 1.8, fill: 0xff5a1f, exposure: 1.05, particles: { kind: "points", count: 280, color: 0xff7a2f, size: 0.03, opacity: 0.9, fall: -0.45, sway: 0.2, area: [6, 4, 4], additive: true, twinkle: true } },
  sakura: { fog: 0xf0c8d6, fogNear: 6, fogFar: 18, env: 1.0, key: 0xfff0f4, keyIntensity: 2.0, fill: 0xffc0d8, exposure: 1.0, particles: { kind: "points", count: 240, color: 0xff9cc2, size: 0.05, opacity: 0.95, fall: 0.25, sway: 0.5, wind: 0.2, area: [7, 4, 5] } },
  aurora: { fog: 0x06222a, fogNear: 6, fogFar: 18, env: 0.55, key: 0xc8fff0, keyIntensity: 1.6, fill: 0x2fd2a0, exposure: 1.05, particles: { ...STARS, count: 500, color: 0xbfffee } },
  void: { fog: 0x000000, fogNear: 8, fogFar: 22, env: 0.35, key: 0xffffff, keyIntensity: 1.6, fill: 0x222222, exposure: 1.0, particles: { kind: "none" } },
};

// ------------------------------------------------------------- Tekstur
let glowTexture: THREE.Texture | null = null;
function getGlowTexture(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

function shadowTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.6)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------- Partikel
function makeParticles(spec: ParticleSpec): { obj: THREE.Object3D | null; update: (dt: number) => void } {
  if (spec.kind === "rain") {
    const count = 1100;
    const pos = new Float32Array(count * 6);
    const speed = new Float32Array(count);
    const len = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 7;
      const y = Math.random() * 4;
      const z = (Math.random() - 0.5) * 5 - 0.3;
      len[i] = 0.06 + Math.random() * 0.12;
      pos.set([x, y, z, x - len[i] * 0.08, y + len[i], z], i * 6);
      speed[i] = 4 + Math.random() * 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
        blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    lines.frustumCulled = false;
    return {
      obj: lines,
      update: (dt) => {
        const a = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < count; i++) {
          let y = a.getY(i * 2) - speed[i] * dt;
          if (y < -0.1) y += 4.1;
          a.setY(i * 2, y);
          a.setY(i * 2 + 1, y + len[i]);
        }
        a.needsUpdate = true;
      },
    };
  }
  if (spec.kind === "points") {
    const { count, area } = spec;
    const [w, h, d] = area;
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * w;
      pos[i * 3 + 1] = Math.random() * h;
      pos[i * 3 + 2] = spec.zFar ? -3 - Math.random() * d : (Math.random() - 0.5) * d;
      speed[i] = 0.6 + Math.random() * 0.8;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: spec.color,
      size: spec.size,
      map: getGlowTexture(),
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false,
      blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    const moving = spec.fall !== 0 || !!spec.sway || !!spec.wind;
    let t = 0;
    return {
      obj: points,
      update: (dt) => {
        t += dt;
        if (spec.twinkle) mat.opacity = spec.opacity * (0.85 + Math.sin(t * 1.3) * 0.15);
        if (!moving) return;
        const a = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < count; i++) {
          let y = a.getY(i) - spec.fall * speed[i] * dt;
          let x = a.getX(i) + ((spec.wind ?? 0) * speed[i] + Math.sin(t * 1.2 + phase[i]) * (spec.sway ?? 0)) * dt;
          if (y < 0) y += h;
          else if (y > h) y -= h;
          if (x > w / 2) x -= w;
          else if (x < -w / 2) x += w;
          a.setXY(i, x, y);
        }
        a.needsUpdate = true;
      },
    };
  }
  return { obj: null, update: () => {} };
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}

// ------------------------------------------------------------- Karakter
const TARGET_HEIGHT = 1.8;

interface Rig {
  head?: THREE.Bone;
  neck?: THREE.Bone;
  spine?: THREE.Bone;
  rest: Map<THREE.Bone, THREE.Quaternion>;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^.*[:|]/, "")
    .replace(/^mixamorig/, "")
    .replace(/[^a-z0-9]/g, "");
}

export function findBone(root: THREE.Object3D, ...names: string[]): THREE.Bone | undefined {
  let found: THREE.Bone | undefined;
  const wanted = names.map(normalizeName);
  root.traverse((o) => {
    if (found || !(o as THREE.Bone).isBone) return;
    if (wanted.includes(normalizeName(o.name))) found = o as THREE.Bone;
  });
  return found;
}

function firstChildBone(bone: THREE.Bone | undefined): THREE.Bone | undefined {
  return bone?.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();

/** Putar tulang (dalam ruang dunia) supaya arah tulang → anaknya menghadap `target`. */
function aimBone(root: THREE.Object3D, bone: THREE.Bone | undefined, child: THREE.Object3D | undefined, target: THREE.Vector3) {
  if (!bone || !child || !bone.parent) return;
  root.updateMatrixWorld(true);
  const a = bone.getWorldPosition(_v1);
  const dir = child.getWorldPosition(_v2).sub(a).normalize();
  const delta = _q1.setFromUnitVectors(dir, target.clone().normalize());
  const boneWorld = bone.getWorldQuaternion(_q2);
  const parentWorld = bone.parent.getWorldQuaternion(_q3);
  const nextWorld = delta.multiply(boneWorld);
  bone.quaternion.copy(parentWorld.invert().multiply(nextWorld));
}


const charCache = new Map<string, Promise<THREE.Group>>();

/** Rakit + normalkan karakter modular untuk satu tampilan (di-cache beberapa tampilan terakhir). */
export function loadCharacter(config: CharacterConfig, onProgress: (p: number) => void): Promise<THREE.Group> {
  const key = lookKey(config);
  let p = charCache.get(key);
  if (p) {
    charCache.delete(key);
    charCache.set(key, p);
    onProgress(1);
    return p;
  }
  p = assembleCharacter(config, onProgress).then(({ model, clips }) => prepareSource(model, clips));
  charCache.set(key, p);
  p.catch(() => charCache.delete(key));
  // Batasi cache: tampilan lama dibuang (materialnya saja; geometri & tekstur dipakai bersama).
  while (charCache.size > 6) {
    const [oldKey, old] = charCache.entries().next().value!;
    charCache.delete(oldKey);
    old.then((g) =>
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) (m.material as THREE.Material).dispose();
      }),
    ).catch(() => undefined);
  }
  return p;
}

/** Normalkan model sumber SEKALI: tinggi 1,8 m, kaki di lantai, lengan turun. Tidak pernah ditampilkan langsung. */
function prepareSource(model: THREE.Group, clips: THREE.AnimationClip[]): THREE.Group {
  model.userData.clips = clips;
  model.updateMatrixWorld(true);
  // Topi/rambut procedural tidak ikut diukur (topi penyihir tidak boleh membuat badan mengecil).
  const acc: [THREE.Object3D, THREE.Object3D][] = [];
  model.traverse((o) => {
    if (o.userData.accessory && o.parent) acc.push([o, o.parent]);
  });
  acc.forEach(([o]) => o.removeFromParent());
  const box = new THREE.Box3().setFromObject(model, true);
  acc.forEach(([o, parent]) => parent.add(o));
  const size = box.getSize(new THREE.Vector3());
  // heightScale: slider tinggi badan (diisi perakit modular).
  const s = (TARGET_HEIGHT * ((model.userData.heightScale as number | undefined) ?? 1)) / Math.max(size.y, 0.001);
  const center = box.getCenter(new THREE.Vector3());
  model.scale.multiplyScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  model.updateMatrixWorld(true);

  // Turunkan lengan dari pose-A, tekuk siku sedikit. Karakter menghadap +Z → kiri = +X.
  const leftArm = findBone(model, "LeftArm", "upperarm_l", "LeftUpperArm");
  const rightArm = findBone(model, "RightArm", "upperarm_r", "RightUpperArm");
  const leftFore = findBone(model, "LeftForeArm", "lowerarm_l", "LeftLowerArm");
  const rightFore = findBone(model, "RightForeArm", "lowerarm_r", "RightLowerArm");
  const leftHand = findBone(model, "LeftHand", "hand_l");
  const rightHand = findBone(model, "RightHand", "hand_r");
  aimBone(model, leftArm, leftFore ?? firstChildBone(leftArm), new THREE.Vector3(0.24, -1, 0.02));
  aimBone(model, rightArm, rightFore ?? firstChildBone(rightArm), new THREE.Vector3(-0.24, -1, 0.02));
  aimBone(model, leftFore, leftHand ?? firstChildBone(leftFore), new THREE.Vector3(0.1, -1, 0.22));
  aimBone(model, rightFore, rightHand ?? firstChildBone(rightFore), new THREE.Vector3(-0.1, -1, 0.22));
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
  });
  return model;
}

export interface Instance {
  root: THREE.Group;
  model: THREE.Object3D;
  rig: Rig;
  /** Material per mesh (salinan dari sumber, supaya model di cache tidak ikut berubah). */
  originals: Map<THREE.Mesh, THREE.Material>;
  finishMats: THREE.Material[];
  /** Garis tepi hitam untuk finishing Anime (salinan mesh berkulit, digambar sisi belakangnya). */
  outlines: THREE.SkinnedMesh[];
  /** Pose dasar semua tulang (berdiri) — untuk kembali dari animasi jalan/lari. */
  base: { bone: THREE.Bone; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[];
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  action: THREE.AnimationAction | null;
  /** Gerakan gaya yang aktif + putaran tulang di tiap keyframe-nya. */
  motion: Motion | null;
  frames: Map<THREE.Bone, THREE.Quaternion>[];
  /** Putaran tulang hasil penghalusan (frame sebelumnya) untuk emote yang bergerak. */
  smooth: Map<THREE.Bone, THREE.Quaternion>;
  /** Transisi antar-gaya: posisi semua tulang saat gaya diganti, lalu dibaurkan ke gaya baru. */
  from: { q: THREE.Quaternion; p: THREE.Vector3 }[] | null;
  blend: number;
  /** Lama transisi yang sedang berjalan (detik). */
  blendTime: number;
  /** Animasi mocap (Quaternius) yang sedang diputar, sudah dipetakan ke tulang model ini. */
  mocap: MocapPlay | null;
  /** Pose-T model ini (putaran dunia tiap tulang kanonik) — dihitung sekali saat pertama dipakai. */
  tpose: MocapRig | null;
}

export interface Assembly {
  key: string;
  root: THREE.Group;
  instances: Instance[];
  headY: number;
  /** Tinggi pangkal leher & puncak kepala termasuk topi/helm — untuk bingkai Portrait. */
  neckY: number;
  topY: number;
  height: number;
  /** Seberapa jauh kepala turun dari posisi berdiri & bergeser ke samping (dihaluskan) — untuk Portrait. */
  headDrop: number;
  headX: number;
}

function makeInstance(source: THREE.Group): Instance {
  const model = cloneSkinned(source);
  const root = new THREE.Group();
  root.add(model);
  const originals = new Map<THREE.Mesh, THREE.Material>();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as THREE.Material).clone();
    mesh.material = mat;
    originals.set(mesh, mat);
    if (mesh.userData.sway) installHairSway(mesh);
  });
  const rig: Rig = {
    head: findBone(model, "Head"),
    neck: findBone(model, "neck", "neck_01"),
    spine: findBone(model, "Spine02", "Spine2", "Spine1", "Spine", "spine_02"),
    rest: new Map(),
  };
  for (const b of [rig.head, rig.neck, rig.spine]) if (b) rig.rest.set(b, b.quaternion.clone());
  const base: Instance["base"] = [];
  model.traverse((o) => {
    const b = o as THREE.Bone;
    if (b.isBone) base.push({ bone: b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() });
  });
  root.updateMatrixWorld(true);
  return {
    root,
    model,
    rig,
    originals,
    finishMats: [],
    outlines: [],
    base,
    mixer: new THREE.AnimationMixer(model),
    clips: (source.userData.clips as THREE.AnimationClip[] | undefined) ?? [],
    action: null,
    motion: null,
    frames: [],
    smooth: new Map(),
    from: null,
    blend: 1,
    blendTime: POSE_BLEND,
    mocap: null,
    tpose: null,
  };
}

// ------------------------------------------------------------------ Gaya
type Dir = [number, number, number];
interface Aim {
  bone: string;
  child: string;
  dir: Dir;
}

/**
 * Satu gaya = deretan keyframe (arah tulang + angkat badan). Satu keyframe = pose diam;
 * lebih dari satu = emote yang berulang tiap `period` detik.
 */
interface Motion {
  frames: { aims: Aim[]; lift?: number }[];
  period?: number;
  /** Patah-patah (robot): cepat pindah lalu diam di tiap keyframe. */
  snap?: boolean;
  /** Berputar di tempat (radian/detik). */
  spin?: number;
  /** Pakai animasi mocap (nama di ual.json) — gerakan asli manusia, jauh lebih halus. */
  mocap?: string;
}

/** Lengan/kaki kiri; versi kanan dicerminkan (x dibalik). Karakter menghadap +Z, kiri = +X. */
const left = (bone: string, child: string, dir: Dir): Aim => ({ bone: `Left${bone}`, child: `Left${child}`, dir });
const right = (bone: string, child: string, dir: Dir): Aim => ({ bone: `Right${bone}`, child: `Right${child}`, dir: [-dir[0], dir[1], dir[2]] });
const both = (bone: string, child: string, dir: Dir): Aim[] => [left(bone, child, dir), right(bone, child, dir)];
const arm = (side: typeof left, upper: Dir, fore: Dir): Aim[] => [side("Arm", "ForeArm", upper), side("ForeArm", "Hand", fore)];
const arms = (upper: Dir, fore: Dir): Aim[] => [...arm(left, upper, fore), ...arm(right, upper, fore)];

const handOnHip: [Dir, Dir] = [
  [0.62, -0.72, -0.22],
  [-0.68, -0.64, 0.3],
];
const armDown: [Dir, Dir] = [
  [0.24, -1, 0.02],
  [0.1, -1, 0.22],
];

const MOTIONS: Record<Exclude<CharacterConfig["pose"], "walk" | "run">, Motion> = {
  stand: { mocap: "idle", frames: [{ aims: [] }] },
  relaxed: { frames: [{ aims: arm(left, ...handOnHip) }] },
  hips: { frames: [{ aims: arms(...handOnHip) }] },
  hero: {
    frames: [
      {
        aims: [
          ...arms([0.42, -1, 0.04], [0.34, -1, 0.18]),
          ...both("UpLeg", "Leg", [0.17, -1, 0.02]),
          ...both("Leg", "Foot", [0.1, -1, -0.02]),
        ],
      },
    ],
  },
  wave: {
    period: 1.6,
    frames: [{ aims: arm(right, [0.88, 0.32, 0.2], [0.28, 1, 0.22]) }, { aims: arm(right, [0.88, 0.32, 0.2], [-0.22, 1, 0.22]) }],
  },
  victory: {
    period: 2.4,
    frames: [
      { aims: arms([0.55, 0.82, 0.12], [0.28, 1, 0.06]) },
      { aims: arms([0.5, 0.86, 0.1], [0.15, 1, 0.12]), lift: 0.02 },
    ],
  },
  dance: { mocap: "dance", frames: [{ aims: [] }] },
  clap: {
    period: 0.55,
    frames: [{ aims: arms([0.22, -0.55, 0.8], [-0.78, 0.15, 0.62]) }, { aims: arms([0.3, -0.55, 0.78], [0.18, 0.2, 1]), lift: -0.01 }],
  },
  flex: {
    period: 1.5,
    frames: [{ aims: arms([1, 0.1, 0.05], [0.05, 1, 0.15]) }, { aims: arms([1, 0.16, 0.12], [-0.3, 0.95, 0.4]), lift: 0.01 }],
  },
  jump: {
    period: 0.95,
    frames: [
      { aims: arms(...armDown), lift: -0.05 },
      { aims: arms([0.55, 0.82, 0.12], [0.28, 1, 0.06]), lift: 0.24 },
    ],
  },
  robot: {
    period: 1.4,
    snap: true,
    frames: [
      { aims: [...arm(left, [1, 0, 0], [0, 1, 0.05]), ...arm(right, [1, 0, 0], [0, -1, 0.05])] },
      { aims: [...arm(left, [0.35, -0.8, 0.5], [0, 0, 1]), ...arm(right, [0.35, -0.8, 0.5], [0, 0, 1])], lift: -0.015 },
      { aims: [...arm(left, [1, 0, 0], [0, -1, 0.05]), ...arm(right, [1, 0, 0], [0, 1, 0.05])] },
      { aims: [...arm(left, [0.35, -0.8, 0.5], [0, 0, 1]), ...arm(right, [0.35, -0.8, 0.5], [0, 0, 1])], lift: -0.015 },
    ],
  },
  spin: { spin: 3.2, frames: [{ aims: arms([1, 0.05, 0], [1, 0.12, 0.1]) }] },
  hype: {
    period: 0.9,
    frames: [
      { aims: [...arm(left, [0.5, 0.85, 0.1], [0.5, 1, 0.1]), ...arm(right, [0.5, 0.85, 0.1], [-0.15, 1, 0.1])], lift: 0.01 },
      { aims: [...arm(left, [0.5, 0.85, 0.1], [-0.15, 1, 0.1]), ...arm(right, [0.5, 0.85, 0.1], [0.5, 1, 0.1])], lift: -0.03 },
    ],
  },
  talk: { mocap: "talk", frames: [{ aims: [] }] },
  fold: { mocap: "fold", frames: [{ aims: [] }] },
  yes: { mocap: "yes", frames: [{ aims: [] }] },
  no: { mocap: "no", frames: [{ aims: [] }] },
  phone: { mocap: "phone", frames: [{ aims: [] }] },
  spell: { mocap: "spell", frames: [{ aims: [] }] },
  guard: { mocap: "guard", frames: [{ aims: [] }] },
  combo: { mocap: "combo", frames: [{ aims: [] }] },
  punch: { mocap: "punch", frames: [{ aims: [] }] },
  hook: { mocap: "hook", frames: [{ aims: [] }] },
  crouch: { mocap: "crouch", frames: [{ aims: [] }] },
  zombie: { mocap: "zombie", frames: [{ aims: [] }] },
  strut: { mocap: "strut", frames: [{ aims: [] }] },
};

function resetBones(inst: Instance) {
  for (const { bone, p, q, s } of inst.base) {
    bone.position.copy(p);
    bone.quaternion.copy(q);
    bone.scale.copy(s);
  }
}

// ------------------------------------------------------- Mocap (Quaternius UAL, CC0)
// ual.json berisi putaran DUNIA tiap tulang kanonik relatif pose-T sumber, per frame (30 fps),
// sudah diseragamkan arah hadapnya (+Z, kiri = +X). Untuk model kita: bangun pose-T yang sama
// (arahkan tiap tulang ke arah pose-T sumber), lalu putaran dunia = delta · putaran pose-T.
interface MocapData {
  fps: number;
  bones: string[];
  restDir: Record<string, [number, number, number]>;
  anims: Record<string, { frames: number; q: Float32Array; hips: Float32Array }>;
}
interface MocapRig {
  bones: (THREE.Bone | undefined)[];
  rest: THREE.Quaternion[];
  hipH: number;
}
interface MocapPlay {
  anim: MocapData["anims"][string];
  /** Geseran pinggul ke samping/depan dimatikan untuk klip yang berpindah tempat (root motion). */
  planar: boolean;
  meanX: number;
  meanZ: number;
}

const MOCAP_URL = "/characters/anims/ual.json";
/** Nama tulang model (gaya Mixamo) untuk tiap tulang kanonik. */
const MOCAP_BONES: Record<string, string[]> = {
  hips: ["Hips", "pelvis"],
  spine: ["Spine", "spine_01"],
  chest: ["Spine01", "Spine1", "spine_02"],
  upperChest: ["Spine02", "Spine2", "spine_03"],
  neck: ["neck", "Neck", "neck_01"],
  head: ["Head"],
  shoulderL: ["LeftShoulder", "clavicle_l"],
  armL: ["LeftArm", "upperarm_l"],
  forearmL: ["LeftForeArm", "lowerarm_l"],
  handL: ["LeftHand", "hand_l"],
  shoulderR: ["RightShoulder", "clavicle_r"],
  armR: ["RightArm", "upperarm_r"],
  forearmR: ["RightForeArm", "lowerarm_r"],
  handR: ["RightHand", "hand_r"],
  upLegL: ["LeftUpLeg", "thigh_l"],
  legL: ["LeftLeg", "calf_l"],
  footL: ["LeftFoot", "foot_l"],
  toeL: ["LeftToeBase", "ball_l"],
  upLegR: ["RightUpLeg", "thigh_r"],
  legR: ["RightLeg", "calf_r"],
  footR: ["RightFoot", "foot_r"],
  toeR: ["RightToeBase", "ball_r"],
};
const MOCAP_CHILD: Record<string, string | null> = {
  hips: "spine", spine: "chest", chest: "upperChest", upperChest: "neck", neck: "head", head: null,
  shoulderL: "armL", armL: "forearmL", forearmL: "handL", handL: null,
  shoulderR: "armR", armR: "forearmR", forearmR: "handR", handR: null,
  upLegL: "legL", legL: "footL", footL: "toeL", toeL: null,
  upLegR: "legR", legR: "footR", footR: "toeR", toeR: null,
};

let mocapData: MocapData | null = null;
let mocapPromise: Promise<MocapData | null> | null = null;

export function loadMocap(): Promise<MocapData | null> {
  mocapPromise ??= fetch(MOCAP_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((raw) => {
      if (!raw) return null;
      const anims: MocapData["anims"] = {};
      for (const [k, a] of Object.entries(raw.anims as Record<string, { frames: number; q: number[]; hips: number[] }>)) {
        anims[k] = { frames: a.frames, q: new Float32Array(a.q), hips: new Float32Array(a.hips) };
      }
      mocapData = { fps: raw.fps, bones: raw.bones, restDir: raw.restDir, anims };
      return mocapData;
    })
    .catch(() => null);
  return mocapPromise;
}

/** Putaran objek relatif `root` instans (tanpa putaran badan) — dari rantai putaran lokal. */
function rootQuat(inst: Instance, obj: THREE.Object3D | null, out: THREE.Quaternion): THREE.Quaternion {
  out.identity();
  for (let o = obj; o && o !== inst.root; o = o.parent) out.premultiply(o.quaternion);
  return out;
}

/** Bangun pose-T model (dari pose dasar) yang searah dengan pose-T sumber mocap. Root harus menghadap depan. */
function mocapRig(inst: Instance, data: MocapData): MocapRig {
  if (inst.tpose) return inst.tpose;
  const spun = inst.root.rotation.y;
  inst.root.rotation.y = 0;
  resetBones(inst);
  inst.root.updateMatrixWorld(true);
  const bones = data.bones.map((c) => findBone(inst.model, ...(MOCAP_BONES[c] ?? [c])));
  // Nama tulang punggung tidak bisa dipercaya urutannya (Grab3D: Hips → Spine02 → Spine01 → Spine).
  // Urutkan menurut kedalaman hirarki: paling dekat pinggul = spine, lalu chest, upperChest.
  const slots = ["spine", "chest", "upperChest"].map((c) => data.bones.indexOf(c));
  const depth = (o: THREE.Object3D) => {
    let d = 0;
    for (let p = o.parent; p; p = p.parent) d++;
    return d;
  };
  const spineBones = slots.map((i) => bones[i]).filter((x): x is THREE.Bone => !!x).sort((x, y) => depth(x) - depth(y));
  slots.forEach((i, k) => (bones[i] = spineBones[k]));
  const byName = new Map(data.bones.map((c, i) => [c, bones[i]]));
  for (const c of data.bones) {
    const bone = byName.get(c);
    let next = MOCAP_CHILD[c];
    while (next && !byName.get(next)) next = MOCAP_CHILD[next];
    const child = next ? byName.get(next) : undefined;
    if (bone && child) aimBone(inst.model, bone, child, new THREE.Vector3(...data.restDir[c]));
  }
  const rest = bones.map((b) => (b ? rootQuat(inst, b, new THREE.Quaternion()) : new THREE.Quaternion()));
  resetBones(inst);
  inst.root.updateMatrixWorld(true);
  const hips = bones[0];
  inst.root.rotation.y = spun;
  const hipH = hips ? Math.max(0.5, inst.root.worldToLocal(hips.getWorldPosition(new THREE.Vector3())).y) : 0.95;
  inst.tpose = { bones, rest, hipH };
  return inst.tpose;
}

function startMocap(anim: MocapData["anims"][string]): MocapPlay {
  const h = anim.hips;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sx = 0, sz = 0;
  for (let i = 0; i < h.length; i += 3) {
    minX = Math.min(minX, h[i]); maxX = Math.max(maxX, h[i]); sx += h[i];
    minZ = Math.min(minZ, h[i + 2]); maxZ = Math.max(maxZ, h[i + 2]); sz += h[i + 2];
  }
  return { anim, planar: maxX - minX < 0.3 && maxZ - minZ < 0.3, meanX: sx / anim.frames, meanZ: sz / anim.frames };
}

const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qp = new THREE.Quaternion();

/** Pasang satu frame mocap (interpolasi antar-frame) ke tulang; balikan geseran pinggul (meter). */
function mocapFrame(inst: Instance, play: MocapPlay, t: number, out: THREE.Vector3) {
  const data = mocapData!;
  const rig = inst.tpose!;
  const { anim } = play;
  const n = anim.frames;
  const u = (((t * data.fps) % n) + n) % n;
  const i = Math.floor(u);
  const j = (i + 1) % n;
  const f = u - i;
  const nb = data.bones.length;
  for (let b = 0; b < nb; b++) {
    const bone = rig.bones[b];
    if (!bone) continue;
    _qa.fromArray(anim.q, (i * nb + b) * 4);
    _qb.fromArray(anim.q, (j * nb + b) * 4);
    _qa.slerp(_qb, f).multiply(rig.rest[b]); // putaran target relatif root
    rootQuat(inst, bone.parent, _qp).invert();
    bone.quaternion.copy(_qp.multiply(_qa));
  }
  const h = anim.hips;
  const lerp = (k: number) => THREE.MathUtils.lerp(h[i * 3 + k], h[j * 3 + k], f);
  out.set(play.planar ? lerp(0) - play.meanX : 0, lerp(1), play.planar ? lerp(2) - play.meanZ : 0).multiplyScalar(rig.hipH);
}

/** Lama transisi antar-gaya (detik). */
const POSE_BLEND = 0.8;

/**
 * Terapkan gaya ke semua instans rakitan. Target dihitung dengan badan menghadap depan (putaran 0);
 * posisi tulang saat ini disimpan supaya loop animasi bisa membaurkannya pelan-pelan ke gaya baru.
 */
export function applyPose(asm: Assembly, pose: CharacterConfig["pose"], blendTime = POSE_BLEND) {
  const yaw = asm.root.rotation.y;
  asm.root.rotation.y = 0;
  asm.root.updateMatrixWorld(true);
  for (const inst of asm.instances) {
    const snapshot = inst.base.map(({ bone }) => ({ q: bone.quaternion.clone(), p: bone.position.clone() }));
    inst.frames = [];
    inst.motion = null;
    inst.smooth.clear();
    inst.mixer.stopAllAction();
    inst.action = null;
    inst.mocap = null;
    const want = MOTIONS[pose === "walk" || pose === "run" ? "stand" : pose]?.mocap;
    const mocapAnim = want && mocapData ? mocapData.anims[want] : undefined;
    const clip = pose === "walk" || pose === "run" ? inst.clips.find((c) => c.name.toLowerCase().includes(pose)) : undefined;
    if (clip) {
      inst.action = inst.mixer.clipAction(clip).play();
    } else if (mocapAnim) {
      mocapRig(inst, mocapData!);
      inst.mocap = startMocap(mocapAnim);
    } else {
      const motion = MOTIONS[pose === "walk" || pose === "run" ? "stand" : pose];
      inst.motion = motion;
      // Tiap keyframe dihitung dari pose dasar; semua keyframe menyimpan tulang yang sama.
      const names = [...new Set(motion.frames.flatMap((f) => f.aims.map((a) => a.bone)))];
      const bones = names.map((n) => findBone(inst.model, n)).filter((b): b is THREE.Bone => !!b);
      for (const frame of motion.frames) {
        resetBones(inst);
        for (const aim of frame.aims) {
          const bone = findBone(inst.model, aim.bone);
          const child = findBone(inst.model, aim.child);
          if (bone && child) aimBone(inst.model, bone, child, new THREE.Vector3(...aim.dir));
        }
        inst.frames.push(new Map(bones.map((b) => [b, b.quaternion.clone()])));
      }
    }
    // Kembalikan pose saat ini; loop membaurkannya ke gaya baru.
    inst.base.forEach(({ bone }, i) => {
      bone.quaternion.copy(snapshot[i].q);
      bone.position.copy(snapshot[i].p);
    });
    inst.from = snapshot;
    inst.blend = 0;
    inst.blendTime = blendTime;
  }
  asm.root.rotation.y = yaw;
  asm.root.updateMatrixWorld(true);
}

/** Putar satu animasi mocap langsung (nama di ual.json), dibaurkan dari pose sekarang. False bila data belum siap. */
export function playMocap(asm: Assembly, name: string, blendTime = 0.25): boolean {
  const anim = mocapData?.anims[name];
  if (!anim) return false;
  const yaw = asm.root.rotation.y;
  asm.root.rotation.y = 0;
  asm.root.updateMatrixWorld(true);
  for (const inst of asm.instances) {
    const snapshot = inst.base.map(({ bone }) => ({ q: bone.quaternion.clone(), p: bone.position.clone() }));
    inst.frames = [];
    inst.motion = null;
    inst.smooth.clear();
    inst.mixer.stopAllAction();
    inst.action = null;
    mocapRig(inst, mocapData!);
    inst.base.forEach(({ bone }, i) => {
      bone.quaternion.copy(snapshot[i].q);
      bone.position.copy(snapshot[i].p);
    });
    inst.mocap = startMocap(anim);
    // Tanpa transisi (blendTime 0) → langsung pose baru; jangan simpan pose awal (hindari 0/0 = NaN di poseFrame).
    inst.from = blendTime > 0 ? snapshot : null;
    inst.blend = blendTime > 0 ? 0 : 1;
    inst.blendTime = blendTime;
  }
  asm.root.rotation.y = yaw;
  asm.root.updateMatrixWorld(true);
  return true;
}

const _nq = new THREE.Quaternion();
const _nq2 = new THREE.Quaternion();
const _naxis = new THREE.Vector3();

/** Putar tulang di ruang dunia (sumbu dunia). Matriks induk harus sudah terbaru. */
function rotateBoneWorld(bone: THREE.Bone | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone?.parent || Math.abs(angle) < 1e-5) return;
  bone.parent.updateWorldMatrix(true, false);
  const parentWorld = bone.parent.getWorldQuaternion(_nq);
  const world = _nq2.copy(parentWorld).multiply(bone.quaternion);
  world.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  bone.quaternion.copy(parentWorld.invert().multiply(world));
}

/**
 * Gaya lari ninja: badan condong ke depan, kedua lengan lurus ke belakang. Ditumpuk di atas animasi
 * lari (mocap) dengan bobot `w` (0..1) — panggil setelah poseFrame.
 */
/**
 * Pose memanah (ditumpuk di atas mocap): dada menyamping, lengan kiri lurus memegang busur ke arah bidikan,
 * siku kanan terangkat ke belakang & tangan kanan menarik tali sampai pipi. `pitch` = sudut bidik naik/turun (rad).
 */
export function bowPose(asm: Assembly, w: number, pitch = 0) {
  if (w < 0.01) return;
  const rootQ = asm.root.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0);
  const py = Math.sin(THREE.MathUtils.clamp(pitch, -0.6, 0.6));
  for (const inst of asm.instances) {
    const { model, rig } = inst;
    // Bahu kiri maju ke arah sasaran (putar dada ke kanan).
    rotateBoneWorld(rig.spine, up, -0.55 * w);
    rotateBoneWorld(rig.head, up, 0.45 * w);
    const L = (n: string) => findBone(model, `Left${n}`);
    const R = (n: string) => findBone(model, `Right${n}`);
    const aims: [THREE.Bone | undefined, THREE.Bone | undefined, THREE.Vector3][] = [
      // Lengan busur: lurus ke depan (sumbu +Z akar = arah hadap), sedikit ke kiri.
      [L("Arm"), L("ForeArm"), new THREE.Vector3(0.12, py + 0.06, 1)],
      [L("ForeArm"), L("Hand"), new THREE.Vector3(0.08, py + 0.06, 1)],
      // Lengan penarik: siku ke belakang-samping setinggi bahu, tangan kembali ke pipi.
      [R("Arm"), R("ForeArm"), new THREE.Vector3(-1, py * 0.6 + 0.2, -0.15)],
      [R("ForeArm"), R("Hand"), new THREE.Vector3(0.72, py * 0.4 + 0.22, 0.66)],
    ];
    for (const [bone, child, dir] of aims) {
      if (!bone || !child) continue;
      const before = bone.quaternion.clone();
      aimBone(model, bone, child, dir.clone().normalize().applyQuaternion(rootQ));
      bone.quaternion.copy(before.slerp(bone.quaternion, w));
    }
  }
}

/** Merapal sambil jalan (overlay): lengan kanan (tongkat) terangkat lurus ke depan, dada sedikit memutar. */
export function castPose(asm: Assembly, w: number) {
  if (w < 0.01) return;
  const rootQ = asm.root.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0);
  for (const inst of asm.instances) {
    const { model, rig } = inst;
    rotateBoneWorld(rig.spine, up, 0.2 * w);
    const aims: [THREE.Bone | undefined, THREE.Bone | undefined, THREE.Vector3][] = [
      [findBone(model, "RightArm"), findBone(model, "RightForeArm"), new THREE.Vector3(-0.25, 0.15, 1)],
      [findBone(model, "RightForeArm"), findBone(model, "RightHand"), new THREE.Vector3(-0.05, 0.3, 1)],
    ];
    for (const [bone, child, dir] of aims) {
      if (!bone || !child) continue;
      const before = bone.quaternion.clone();
      aimBone(model, bone, child, dir.clone().normalize().applyQuaternion(rootQ));
      bone.quaternion.copy(before.slerp(bone.quaternion, w));
    }
  }
}

/**
 * Pose berenang prosedural (di atas animasi idle). Ruang badan: +Y = arah kepala, +Z = depan (setelah badan
 * dimiringkan ±70°, +Z menghadap dasar air & −Z ke langit).
 * - Bergerak: kayuh gaya bebas bergantian (lengan berputar di bidang Y–Z) + tendangan kaki pelan.
 * - Diam: treading water — lengan mengayuh menyamping pelan, kaki mengayuh kecil.
 * `phase` = fase kayuhan (radian), `moving` 0..1.
 */
export function swimPose(asm: Assembly, w: number, phase: number, moving: number) {
  if (w < 0.01) return;
  const rootQ = asm.root.getWorldQuaternion(new THREE.Quaternion());
  const dir = new THREE.Vector3();
  const idleDir = new THREE.Vector3();
  for (const inst of asm.instances) {
    const { model, rig } = inst;
    // Kepala menengadah supaya wajah tetap di atas air saat badan mendatar.
    _naxis.set(1, 0, 0).applyQuaternion(rootQ);
    rotateBoneWorld(rig.head, _naxis, -0.75 * w * moving);
    rotateBoneWorld(rig.neck, _naxis, -0.35 * w * moving);
    for (const side of ["Left", "Right"] as const) {
      const s = side === "Left" ? 1 : -1;
      const off = side === "Left" ? 0 : Math.PI;
      // Lengan: atas kepala (+Y) → tarik ke bawah (+Z) → pinggul (−Y) → kembali lewat atas air (−Z).
      const th = phase + off;
      dir.set(s * 0.28, Math.cos(th), Math.sin(th)).normalize();
      // Treading: sapuan menyamping pelan di depan dada.
      idleDir.set(s * 0.85, -0.35 + Math.sin(phase * 0.8 + off) * 0.15, 0.45 + Math.sin(phase + off) * 0.35).normalize();
      dir.lerp(idleDir, 1 - moving).normalize();
      const upper = findBone(model, `${side}Arm`);
      const fore = findBone(model, `${side}ForeArm`);
      const hand = findBone(model, `${side}Hand`);
      const foreDir = dir.clone().add(new THREE.Vector3(0, 0, 0.35 * (1 - Math.abs(Math.cos(th))))).normalize();
      for (const [bone, child, d] of [
        [upper, fore, dir],
        [fore, hand, foreDir],
      ] as const) {
        if (!bone || !child) continue;
        const before = bone.quaternion.clone();
        aimBone(model, bone, child, d.clone().applyQuaternion(rootQ));
        bone.quaternion.copy(before.slerp(bone.quaternion, w));
      }
      // Kaki: tendangan naik-turun bergantian (lebih kecil saat diam).
      const kick = Math.sin(phase * 2.2 + off) * (0.18 + 0.2 * moving);
      const thigh = findBone(model, `${side}UpLeg`);
      const shin = findBone(model, `${side}Leg`);
      const foot = findBone(model, `${side}Foot`);
      for (const [bone, child, d] of [
        [thigh, shin, new THREE.Vector3(s * 0.12, -1, kick)],
        [shin, foot, new THREE.Vector3(s * 0.1, -1, kick * 1.6 - 0.08)],
      ] as const) {
        if (!bone || !child) continue;
        const before = bone.quaternion.clone();
        aimBone(model, bone, child, d.normalize().applyQuaternion(rootQ));
        bone.quaternion.copy(before.slerp(bone.quaternion, w));
      }
    }
  }
}

export function ninjaRun(asm: Assembly, w: number) {
  if (w < 0.01) return;
  const rootQ = asm.root.getWorldQuaternion(new THREE.Quaternion());
  for (const inst of asm.instances) {
    const { model, rig } = inst;
    _naxis.set(1, 0, 0).applyQuaternion(rootQ);
    rotateBoneWorld(rig.spine, _naxis, 0.62 * w);
    rotateBoneWorld(rig.head, _naxis, -0.5 * w);
    for (const side of ["Left", "Right"] as const) {
      const s = side === "Left" ? 1 : -1;
      const upper = findBone(model, `${side}Arm`);
      const fore = findBone(model, `${side}ForeArm`);
      const hand = findBone(model, `${side}Hand`);
      for (const [bone, child, dir] of [
        [upper, fore, new THREE.Vector3(0.16 * s, 0.1, -1)],
        [fore, hand, new THREE.Vector3(0.12 * s, 0.16, -1)],
      ] as const) {
        if (!bone || !child) continue;
        const before = bone.quaternion.clone();
        aimBone(model, bone, child, dir.clone().normalize().applyQuaternion(rootQ));
        bone.quaternion.copy(before.slerp(bone.quaternion, w));
      }
    }
  }
}

/**
 * Pose terbang prosedural (di atas animasi diam), dicampur halus dengan bobot `w`:
 * - Air Idle (fwd 0): lengan terbuka rileks di samping, kaki kanan menekuk santai, kaki kiri menjuntai lebih rendah,
 *   ayunan napas pelan.
 * - Maju / Boost (fwd 1): kaki lurus rapat ke belakang, lengan ditarik aerodinamis ke belakang (gaya anime),
 *   kepala menengadah melawan condong badan. `boost` merapatkan lengan & kaki lebih jauh.
 * - `land` 0..1: lutut mengeper saat mendarat.
 * Arah di rangka badan: +Z depan, +X kiri, +Y atas (lihat swimPose).
 */
export function flyPose(asm: Assembly, w: number, fwd: number, boost: number, t: number, land = 0) {
  if (w < 0.01 && land < 0.01) return;
  const rootQ = asm.root.getWorldQuaternion(new THREE.Quaternion());
  const v = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const breath = Math.sin(t * 1.6);
  for (const inst of asm.instances) {
    const { model, rig } = inst;
    if (w >= 0.01) {
      _naxis.set(1, 0, 0).applyQuaternion(rootQ);
      // Badan condong ke depan → kepala menengadah supaya pandangan tetap ke depan.
      rotateBoneWorld(rig.head, _naxis, (-0.55 * fwd - 0.2 * boost + 0.08 * (1 - fwd)) * w);
      rotateBoneWorld(rig.neck, _naxis, -0.25 * fwd * w);
      rotateBoneWorld(rig.spine, _naxis, (0.06 * breath * (1 - fwd) - 0.12 * fwd) * w);
      for (const side of ["Left", "Right"] as const) {
        const s = side === "Left" ? 1 : -1;
        const off = side === "Left" ? 0 : 1.7;
        // Lengan: idle terbuka ke samping-bawah (melayang), maju = disapu ke belakang di samping pinggul.
        const sway = Math.sin(t * 1.3 + off) * 0.06;
        const upIdle = v.set(s * 0.78, -0.62 + sway, 0.12).normalize();
        const upFwd = v2.set(s * (0.2 - boost * 0.08), -0.55 + boost * 0.15, -0.8).normalize();
        const upper = upIdle.clone().lerp(upFwd, fwd).normalize();
        const foreIdle = new THREE.Vector3(s * 0.55, -0.78 + sway, 0.3).normalize();
        const foreFwd = new THREE.Vector3(s * (0.14 - boost * 0.06), -0.45 + boost * 0.2, -0.88).normalize();
        const fore = foreIdle.lerp(foreFwd, fwd).normalize();
        const ua = findBone(model, `${side}Arm`);
        const fa = findBone(model, `${side}ForeArm`);
        const hand = findBone(model, `${side}Hand`);
        for (const [bone, child, d] of [
          [ua, fa, upper],
          [fa, hand, fore],
        ] as const) {
          if (!bone || !child) continue;
          const before = bone.quaternion.clone();
          aimBone(model, bone, child, d.clone().applyQuaternion(rootQ));
          bone.quaternion.copy(before.slerp(bone.quaternion, w));
        }
        // Kaki: idle kanan menekuk (lutut ke depan), kiri menjuntai; maju = lurus rapat ke belakang.
        const bent = side === "Right";
        const kick = Math.sin(t * 2.1 + off) * 0.05 * (1 - fwd);
        const thighIdle = bent ? new THREE.Vector3(s * 0.1, -0.78, 0.5 + kick) : new THREE.Vector3(s * 0.06, -1, 0.08 + kick);
        const shinIdle = bent ? new THREE.Vector3(s * 0.06, -1, -0.38) : new THREE.Vector3(s * 0.04, -1, -0.06);
        const thighFwd = new THREE.Vector3(s * 0.03, -1, -0.22 - boost * 0.12);
        const shinFwd = new THREE.Vector3(s * 0.02, -1, -0.3 - boost * 0.15);
        const thigh = thighIdle.normalize().lerp(thighFwd.normalize(), fwd).normalize();
        const shin = shinIdle.normalize().lerp(shinFwd.normalize(), fwd).normalize();
        const ul = findBone(model, `${side}UpLeg`);
        const ll = findBone(model, `${side}Leg`);
        const foot = findBone(model, `${side}Foot`);
        for (const [bone, child, d] of [
          [ul, ll, thigh],
          [ll, foot, shin],
        ] as const) {
          if (!bone || !child) continue;
          const before = bone.quaternion.clone();
          aimBone(model, bone, child, d.clone().applyQuaternion(rootQ));
          bone.quaternion.copy(before.slerp(bone.quaternion, w));
        }
        // Telapak kaki menunjuk (pointed toes) saat terbang maju.
        if (foot) {
          _naxis.set(1, 0, 0).applyQuaternion(rootQ);
          rotateBoneWorld(foot, _naxis, 0.5 * fwd * w);
        }
      }
    }
    // Mendarat: lutut mengeper (paha maju, tulang kering ke belakang) lalu kembali halus.
    if (land >= 0.01) {
      for (const side of ["Left", "Right"] as const) {
        const s = side === "Left" ? 1 : -1;
        const ul = findBone(model, `${side}UpLeg`);
        const ll = findBone(model, `${side}Leg`);
        const foot = findBone(model, `${side}Foot`);
        for (const [bone, child, d] of [
          [ul, ll, new THREE.Vector3(s * 0.08, -0.8, 0.55)],
          [ll, foot, new THREE.Vector3(s * 0.05, -0.85, -0.5)],
        ] as const) {
          if (!bone || !child) continue;
          const before = bone.quaternion.clone();
          aimBone(model, bone, child, d.normalize().applyQuaternion(rootQ));
          bone.quaternion.copy(before.slerp(bone.quaternion, land * 0.6));
        }
      }
    }
  }
}

/** Durasi animasi mocap (detik), 0 bila tidak ada. */
export function mocapDuration(name: string): number {
  const a = mocapData?.anims[name];
  return a && mocapData ? a.frames / mocapData.fps : 0;
}

const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (x: number) => x * x * (3 - 2 * x);
const _qBlend = new THREE.Quaternion();

/** Susun pose satu frame: gaya (animasi / keyframe) lalu baurkan dari pose sebelumnya bila sedang transisi. */
const _hip = new THREE.Vector3();

export function poseFrame(inst: Instance, dt: number, t: number) {
  let lift = 0;
  _hip.set(0, 0, 0);
  const m = inst.motion;
  if (inst.mocap) {
    resetBones(inst);
    mocapFrame(inst, inst.mocap, t, _hip);
    lift = _hip.y;
  } else if (inst.action) {
    inst.mixer.setTime(t);
  } else if (m && inst.frames.length) {
    resetBones(inst);
    const n = inst.frames.length;
    if (n === 1) {
      for (const [bone, q] of inst.frames[0]) bone.quaternion.copy(q);
      lift = m.frames[0].lift ?? 0;
    } else {
      const u = (((t / (m.period ?? 1)) % 1) + 1) % 1 * n;
      const i = Math.floor(u) % n;
      const j = (i + 1) % n;
      const f = u - Math.floor(u);
      // Tanpa jeda di tiap keyframe (kecepatan rata), lalu dihaluskan per tulang supaya sudutnya
      // membulat — gerakan mengalir, tidak patah-patah. Robot sengaja sedikit lebih tegas.
      const e = m.snap ? smooth(Math.min(1, f / 0.45)) : f;
      const rate = 1 - Math.exp(-dt * (m.snap ? 14 : 9));
      for (const [bone, a] of inst.frames[i]) {
        const target = _qBlend.copy(a).slerp(inst.frames[j].get(bone)!, e);
        let q = inst.smooth.get(bone);
        if (!q) inst.smooth.set(bone, (q = target.clone()));
        else q.slerp(target, rate);
        bone.quaternion.copy(q);
      }
      lift = THREE.MathUtils.lerp(m.frames[i].lift ?? 0, m.frames[j].lift ?? 0, smooth(f));
    }
  }
  // Angkat badan (memantul / melompat) & berputar — dihaluskan supaya pergantian gaya tidak menyentak.
  const k = 1 - Math.exp(-dt * 18);
  inst.root.position.y += (lift - inst.root.position.y) * k;
  inst.root.position.x += (_hip.x - inst.root.position.x) * k;
  inst.root.position.z += (_hip.z - inst.root.position.z) * k;
  if (m?.spin) inst.root.rotation.y += dt * m.spin;
  else {
    const home = Math.round(inst.root.rotation.y / (Math.PI * 2)) * Math.PI * 2;
    inst.root.rotation.y += (home - inst.root.rotation.y) * (1 - Math.exp(-dt * 4));
  }
  if (inst.from) {
    // Lindungi dari dt = 0 / blendTime = 0 (0/0 = NaN menempel di semua tulang → badan tak tergambar).
    inst.blend = inst.blendTime > 0 ? Math.min(1, inst.blend + Math.max(0, dt) / inst.blendTime) : 1;
    if (!Number.isFinite(inst.blend)) inst.blend = 1;
    const e = easeInOut(inst.blend);
    inst.base.forEach(({ bone }, i) => {
      const f = inst.from![i];
      bone.quaternion.copy(_qBlend.copy(f.q).slerp(bone.quaternion, e));
      bone.position.lerpVectors(f.p, bone.position, e);
    });
    if (inst.blend >= 1) inst.from = null;
  }
}

/** Siapkan karakter dari model sumber + ukuran untuk bingkai kamera. */
export function buildAssembly(source: THREE.Group, key: string): Assembly {
  const root = new THREE.Group();
  const inst = makeInstance(source);
  root.add(inst.root);
  root.updateMatrixWorld(true);
  const headBone = findBone(inst.model, "Head")?.getWorldPosition(new THREE.Vector3());
  const neckBone = findBone(inst.model, "neck", "neck_01")?.getWorldPosition(new THREE.Vector3());
  const headY = headBone ? headBone.y : TARGET_HEIGHT * 0.9;
  const neckY = neckBone ? neckBone.y : headY - 0.12;
  // Slider tinggi badan & ukuran kepala ikut menggeser bingkai kamera.
  const h = TARGET_HEIGHT * ((source.userData.heightScale as number | undefined) ?? 1);
  const topY = h + (((source.userData.headScale as number | undefined) ?? 1) - 1) * 0.25;
  return { key, root, instances: [inst], headY, neckY, topY, height: h, headDrop: 0, headX: 0 };
}

/** Bahan finishing: buang warna asli, pertahankan relief (normal map) → seperti patung/zirah. */
/** Efek bahan untuk seluruh karakter (belum dipakai di UI; disiapkan untuk kosmetik toko). */
export type Finish = "original" | "lacquer" | "chrome" | "gold" | "rosegold" | "bronze" | "porcelain" | "pearl" | "jade" | "obsidian" | "glass" | "hologram" | "crimson" | "anime";

// ------------------------------------------------------------------ Anime
let toonRamp: THREE.DataTexture | null = null;
/** Tiga tingkat terang-gelap yang tegas (cel shading). */
function getToonRamp(): THREE.DataTexture {
  if (toonRamp) return toonRamp;
  toonRamp = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 165, 165, 165, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.generateMipmaps = false;
  toonRamp.needsUpdate = true;
  return toonRamp;
}

let outlineMaterial: THREE.MeshBasicMaterial | null = null;
/** Garis tepi: sisi belakang mesh digelembungkan sedikit di ruang layar (tebal tetap di layar). */
function getOutlineMaterial(): THREE.MeshBasicMaterial {
  if (outlineMaterial) return outlineMaterial;
  const mat = new THREE.MeshBasicMaterial({ color: 0x0a0a12, side: THREE.BackSide, fog: false });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
#ifdef USE_SKINNING
  {
    vec3 kfN = normalize(normalMatrix * objectNormal);
    vec2 kfDir = (projectionMatrix * vec4(kfN, 0.0)).xy;
    if (dot(kfDir, kfDir) > 0.0) gl_Position.xy += normalize(kfDir) * 0.0026 * gl_Position.w;
  }
#endif`,
    );
  };
  mat.customProgramCacheKey = () => "kf-outline";
  outlineMaterial = mat;
  return mat;
}

function setOutlines(inst: Instance, on: boolean) {
  for (const o of inst.outlines) o.removeFromParent();
  inst.outlines = [];
  if (!on) return;
  for (const mesh of inst.originals.keys()) {
    const skinned = mesh as THREE.SkinnedMesh;
    if (!skinned.isSkinnedMesh || !mesh.parent) continue;
    const outline = new THREE.SkinnedMesh(skinned.geometry, getOutlineMaterial());
    outline.bind(skinned.skeleton, skinned.bindMatrix);
    outline.position.copy(mesh.position);
    outline.quaternion.copy(mesh.quaternion);
    outline.scale.copy(mesh.scale);
    outline.frustumCulled = false;
    mesh.parent.add(outline);
    inst.outlines.push(outline);
  }
}

function finishMaterial(src: THREE.MeshStandardMaterial, finish: Finish, glow: number): THREE.Material {
  if (finish === "anime") {
    // Warna asli dipertahankan, cahaya dipecah jadi 3 tingkat tegas seperti gambar anime.
    return new THREE.MeshToonMaterial({
      map: src.map ?? null,
      color: src.map ? 0xffffff : src.color,
      gradientMap: getToonRamp(),
      alphaTest: src.alphaTest,
      transparent: src.transparent,
    });
  }
  const mat = new THREE.MeshPhysicalMaterial({
    normalMap: src.normalMap ?? null,
    aoMap: src.aoMap ?? null,
    alphaTest: src.alphaTest,
  });
  if (src.normalScale) mat.normalScale.copy(src.normalScale);
  const set = (color: number, metalness: number, roughness: number) => {
    mat.color.setHex(color);
    mat.metalness = metalness;
    mat.roughness = roughness;
  };
  switch (finish) {
    case "lacquer":
      set(0x0e1015, 0.45, 0.28);
      mat.clearcoat = 1;
      mat.clearcoatRoughness = 0.06;
      break;
    case "chrome":
      set(0xd6dbe4, 1, 0.16);
      break;
    case "gold":
      set(0xe2b45a, 1, 0.24);
      break;
    case "rosegold":
      set(0xe8a990, 1, 0.22);
      break;
    case "bronze":
      set(0x9c6a3a, 1, 0.38);
      mat.clearcoat = 0.3;
      break;
    case "porcelain":
      set(0xf1f2f5, 0, 0.38);
      mat.clearcoat = 0.8;
      mat.clearcoatRoughness = 0.12;
      break;
    case "pearl":
      set(0xf6f2f8, 0.1, 0.22);
      mat.iridescence = 1;
      mat.iridescenceIOR = 1.35;
      mat.clearcoat = 1;
      mat.clearcoatRoughness = 0.08;
      break;
    case "jade":
      set(0x3f8f6e, 0, 0.18);
      mat.clearcoat = 1;
      mat.clearcoatRoughness = 0.05;
      mat.sheen = 0.6;
      mat.sheenColor.setHex(0x9fffd8);
      break;
    case "obsidian":
      set(0x07060c, 0.3, 0.07);
      mat.clearcoat = 1;
      mat.clearcoatRoughness = 0.02;
      mat.iridescence = 0.6;
      mat.iridescenceIOR = 1.6;
      break;
    case "glass":
      set(0xeaf2ff, 0, 0.04);
      mat.transmission = 1;
      mat.thickness = 0.6;
      mat.ior = 1.45;
      mat.clearcoat = 1;
      break;
    case "crimson":
      set(0xb3121f, 0.85, 0.24);
      mat.clearcoat = 1;
      mat.clearcoatRoughness = 0.05;
      break;
    case "hologram":
      set(0x05060a, 0.8, 0.3);
      mat.emissive.setHex(glow);
      mat.emissiveIntensity = 0.9;
      mat.transparent = true;
      mat.opacity = 0.6;
      break;
  }
  return mat;
}

export function applyFinish(asm: Assembly, finish: Finish, glow: number) {
  for (const inst of asm.instances) {
    inst.finishMats.forEach((m) => m.dispose());
    inst.finishMats = [];
    setOutlines(inst, finish === "anime");
    for (const [mesh, original] of inst.originals) {
      if (finish === "original") {
        mesh.material = original;
        continue;
      }
      const mat = finishMaterial(original as THREE.MeshStandardMaterial, finish, glow);
      mesh.material = mat;
      inst.finishMats.push(mat);
    }
  }
}

export function releaseAssembly(asm: Assembly) {
  // Geometri & tekstur milik model sumber (di cache) — hanya material salinan yang dibuang.
  for (const inst of asm.instances) {
    inst.finishMats.forEach((m) => m.dispose());
    inst.originals.forEach((m) => m.dispose());
    inst.finishMats = [];
    inst.mixer.stopAllAction();
    inst.mixer.uncacheRoot(inst.model);
  }
}

// ------------------------------------------------------------------ Stage
interface CamPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

/** Ruang tambahan di atas kepala untuk gaya yang mengangkat tangan (Full figure). */
const POSE_HEADROOM: Partial<Record<CharacterConfig["pose"], number>> = { victory: 0.5, wave: 0.2, jump: 0.75, hype: 0.5, flex: 0.1, spell: 0.15, combo: 0.2 };

export function cameraFor(view: View, asm: Assembly | null, aspect: number, pose: CharacterConfig["pose"] = "stand"): CamPose {
  const headY = asm?.headY ?? 1.62;
  const height = (asm?.height ?? TARGET_HEIGHT) + (view === "full" ? (POSE_HEADROOM[pose] ?? 0) : 0);
  if (view === "face") {
    // Close-up muka (tab Wajah & Rambut): kepala utuh di tengah layar.
    const fov = 26;
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const drop = asm?.headDrop ?? 0;
    const hx = asm?.headX ?? 0;
    const topY = asm?.topY ?? TARGET_HEIGHT;
    const neckY = asm?.neckY ?? headY - 0.12;
    const bottom = neckY - 0.06 - drop;
    const top = topY + 0.08 - drop;
    const center = (bottom + top) / 2;
    const d = Math.max((top - bottom) / 2 / tan / 0.8, 0.2 / (tan * aspect));
    return { pos: new THREE.Vector3(hx, center + 0.02, d), target: new THREE.Vector3(hx, center, 0), fov };
  }
  if (view === "portrait") {
    // Bahu sampai puncak kepala (termasuk topi/helm) masuk utuh, dengan ruang kosong di atas kepala.
    const fov = 30;
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const neckY = asm?.neckY ?? headY - 0.12;
    const topY = asm?.topY ?? TARGET_HEIGHT;
    // Kepala turun/bergeser (jongkok, kuda-kuda) — bingkai ikut, dihaluskan di loop.
    const drop = asm?.headDrop ?? 0;
    const hx = asm?.headX ?? 0;
    const bottom = neckY - 0.17 - drop;
    const top = topY + 0.1 - drop;
    const center = (bottom + top) / 2;
    // Cukup jauh untuk tinggi bingkai, dan untuk lebar bahu (±0,27 m) di layar tegak.
    const d = Math.max((top - bottom) / 2 / tan, 0.27 / (tan * aspect));
    return { pos: new THREE.Vector3(hx, center + 0.04, d), target: new THREE.Vector3(hx, center, 0), fov };
  }
  const d = 5.1 * (height / TARGET_HEIGHT) * Math.max(1, 0.62 / aspect);
  return { pos: new THREE.Vector3(0, height * 0.6, d), target: new THREE.Vector3(0, height * 0.5, 0), fov: 28 };
}


export function createStage(canvas: HTMLCanvasElement, initial: CharacterConfig, initialView: View, options: StageOptions = {}): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  let config = initial;
  let view: View = initialView;
  let current: Assembly | null = null;
  let loadingKey: string | null = null;
  let active = true;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const lookAt = new THREE.Vector3();
  {
    const c = cameraFor(view, null, 1);
    camera.position.copy(c.pos);
    lookAt.copy(c.target);
    camera.fov = c.fov;
    camera.lookAt(lookAt);
  }

  const hemi = new THREE.HemisphereLight(0xffffff, 0x222233, 0.55);
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(2.2, 3.5, 3);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2);
  rim.position.set(-2.4, 2.6, -2.8);
  const rim2 = new THREE.DirectionalLight(0xffffff, 1.2);
  rim2.position.set(2.6, 1.8, -2.4);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(-2, 1, 2.5);
  scene.add(hemi, key, rim, rim2, fill);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  scene.add(shadow);

  let particles = makeParticles(LOOKS[config.scene].particles);
  if (particles.obj) scene.add(particles.obj);

  const applyLook = () => {
    const look = LOOKS[config.scene];
    scene.fog = new THREE.Fog(look.fog, look.fogNear, look.fogFar);
    scene.environmentIntensity = look.env;
    renderer.toneMappingExposure = look.exposure;
    key.color.setHex(look.key);
    key.intensity = look.keyIntensity;
    fill.color.setHex(look.fill);
    const glow = new THREE.Color(GLOW[config.glow]);
    rim.color.copy(glow);
    rim2.color.copy(glow).lerp(new THREE.Color(0xffffff), 0.5);
    hemi.groundColor.setHex(look.fog);
  };
  applyLook();

  // Senjata kelas di tangan (pedang / busur / tongkat + buku) — dipasang ulang bila model atau kelas berganti.
  let weapons: Weapon[] = [];
  let dresses: GearDress[] = [];
  let weaponKey = "";
  let gear: GearLook | null = null;
  const aura = createWeaponAura(scene, false);
  const auraBody = new THREE.Vector3();
  const auraHand = new THREE.Vector3();
  const dropWeapons = () => {
    weapons.forEach((w) => w.dispose());
    dresses.forEach((d) => d.dispose());
    weapons = [];
    dresses = [];
    weaponKey = "";
  };
  const syncWeapons = (t: number, dt: number) => {
    if (!current) return;
    const k = `${current.key}|${config.role}|${gearLookKey(gear)}`;
    if (k !== weaponKey) {
      dropWeapons();
      weaponKey = k;
      aura.set(weaponVfx(gear?.weapon));
      for (const inst of current.instances) {
        // Gear tubuh dulu (menyembunyikan penutup kepala lemari), lalu senjata bertema.
        dresses.push(dressGear(inst.model, gear, { lights: true }));
        const w = skinWeapon(styleWeapon(equipWeapon(inst.model, config.role), gear?.weapon, { lights: true }), gear?.costume?.weaponSkin);
        if (w) weapons.push(w);
      }
    }
    for (const w of weapons) w.update(t);
    for (const d of dresses) d.update(t);
    const inst = current.instances[0];
    if (inst) {
      inst.model.getWorldPosition(auraBody);
      if (weapons[0]) weapons[0].obj.getWorldPosition(auraHand);
      else auraHand.copy(auraBody).setY(auraBody.y + 0.9);
      aura.update(dt, t, auraBody, auraHand, true);
    }
  };

  const showAssembly = (cfg: CharacterConfig) => {
    const k = lookKey(cfg);
    if (current?.key === k || loadingKey === k) return;
    loadingKey = k;
    if (!current) options.onLoading?.(0);
    loadCharacter(cfg, (p) => {
      if (loadingKey === k && p < 1) options.onLoading?.(p);
    })
      .then((source) => {
        if (loadingKey !== k) return;
        loadingKey = null;
        const next = buildAssembly(source, k);
        if (current) {
          dropWeapons();
          scene.remove(current.root);
          releaseAssembly(current);
        }
        current = next;
        current.root.rotation.y = yaw;
        applyPose(current, config.pose);
        scene.add(current.root);
        options.onLoading?.(null);
        if (!active) renderer.render(scene, camera);
      })
      .catch((err) => {
        console.error("[karakter] gagal merakit karakter", err);
        if (loadingKey === k) loadingKey = null;
        options.onLoading?.(null);
        options.onError?.();
      });
  };
  showAssembly(config);
  // Data mocap dimuat sekali; gaya yang memakainya diterapkan ulang begitu siap.
  loadMocap().then((data) => {
    if (data && active !== undefined && current && MOTIONS[config.pose === "walk" || config.pose === "run" ? "stand" : config.pose]?.mocap) applyPose(current, config.pose);
  });

  // ---- Interaksi: kepala mengikuti kursor, seret untuk memutar badan.
  let lookX = 0;
  let lookY = 0;
  let yaw = -0.2;
  let yawVel = 0;
  let dragging = false;
  let lastX = 0;
  let lastInput = 0;

  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    lookX = ((e.clientX - r.left) / r.width) * 2 - 1;
    lookY = ((e.clientY - r.top) / r.height) * 2 - 1;
    lastInput = performance.now();
    if (dragging) {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yawVel = dx * 0.008;
      yaw += yawVel;
    }
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    yawVel = 0;
    canvas.setPointerCapture(e.pointerId);
  };
  const onUp = (e: PointerEvent) => {
    dragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  // Di layar sentuh: geser horizontal memutar, geser vertikal tetap scroll halaman.
  canvas.style.touchAction = "pan-y";

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);
  let raf = 0;
  let lastAz = NaN;
  let headYaw = 0;
  let headPitch = 0;
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const qDelta = new THREE.Quaternion();
  const qRoot = new THREE.Quaternion();
  const qRootInv = new THREE.Quaternion();
  const qParent = new THREE.Quaternion();
  const qWork = new THREE.Quaternion();
  const headPos = new THREE.Vector3();

  /** Tambahkan putaran (relatif terhadap arah badan) ke tulang, dihitung dari pose istirahatnya. */
  const turnBone = (bone: THREE.Bone | undefined, rest: THREE.Quaternion | undefined, yawA: number, pitchA: number) => {
    if (!bone || !rest || !bone.parent || !current) return;
    bone.quaternion.copy(rest);
    bone.parent.updateWorldMatrix(true, false);
    current.root.getWorldQuaternion(qRoot);
    qRootInv.copy(qRoot).invert();
    euler.set(pitchA, yawA, 0);
    qDelta.setFromEuler(euler);
    // delta di ruang dunia = root · delta · root⁻¹
    const deltaWorld = qWork.copy(qRoot).multiply(qDelta).multiply(qRootInv);
    bone.parent.getWorldQuaternion(qParent);
    const nextWorld = deltaWorld.multiply(qParent.clone().multiply(rest));
    bone.quaternion.copy(qParent.invert().multiply(nextWorld));
  };

  const step = (dt: number, t: number) => {
    const idle = performance.now() - lastInput > 2500;
    const tx = idle ? Math.sin(t * 0.45) * 0.4 : lookX;
    const ty = idle ? Math.sin(t * 0.31) * 0.2 : lookY;
    const k = 1 - Math.exp(-dt * 5);
    headYaw += (tx * 0.6 - headYaw) * k;
    headPitch += (ty * 0.3 - headPitch) * k;
    if (!dragging) {
      yawVel *= Math.exp(-dt * 3);
      yaw += yawVel;
      if (Math.abs(yawVel) < 0.002) yaw += (-0.2 - yaw) * (1 - Math.exp(-dt * 0.8));
    }
    if (current) {
      current.root.rotation.y = yaw;
      current.root.updateMatrixWorld(true);
      const breath = Math.sin(t * 1.5);
      for (const inst of current.instances) {
        const { rig } = inst;
        poseFrame(inst, dt, t);
        // Napas & tolehan kepala ditambahkan di atas gaya yang sedang berjalan.
        const spineRest = rig.spine?.quaternion.clone();
        const neckRest = rig.neck?.quaternion.clone();
        const headRest = rig.head?.quaternion.clone();
        turnBone(rig.spine, spineRest, 0, breath * 0.012);
        // Leher & kepala berbagi putaran supaya tidak patah.
        // Saat mocap (angguk, geleng, ngobrol) kepala sudah bergerak sendiri — tolehan dikecilkan.
        const look = inst.mocap ? 0.35 : 1;
        turnBone(rig.neck, neckRest, headYaw * 0.4 * look, headPitch * 0.4 * look);
        turnBone(rig.head, headRest, headYaw * 0.6 * look, headPitch * 0.6 * look);
      }
      current.root.updateMatrixWorld(true);
      syncWeapons(t, dt);
      // Ikuti kepala untuk bingkai Portrait (pelan, supaya angguk/joget tidak bikin kamera goyang).
      const head = current.instances[0]?.rig.head;
      if (head) {
        head.getWorldPosition(headPos);
        const kh = 1 - Math.exp(-dt * 3);
        current.headDrop += (Math.max(0, current.headY - headPos.y) - current.headDrop) * kh;
        current.headX += (headPos.x - current.headX) * kh;
      }
    }

    const cam = cameraFor(view, current, camera.aspect, config.pose);
    const kc = 1 - Math.exp(-dt * 3.2);
    camera.position.lerp(cam.pos, kc);
    lookAt.lerp(cam.target, kc);
    camera.fov += (cam.fov - camera.fov) * kc;
    camera.updateProjectionMatrix();
    camera.lookAt(lookAt);
    particles.update(dt);

    const az = Math.round((yaw * 180) / Math.PI) % 360;
    if (az !== lastAz) {
      lastAz = az;
      options.onAzimuth?.(az);
    }
  };

  const loop = () => {
    raf = requestAnimationFrame(loop);
    timer.update();
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.05);
    step(dt, timer.getElapsed());
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    setConfig(next) {
      const prev = config;
      config = next;
      if (lookKey(next) !== lookKey(prev)) showAssembly(next);
      else if (current) {
        if (next.pose !== prev.pose) applyPose(current, next.pose);
      }
      if (next.scene !== prev.scene) {
        if (particles.obj) {
          scene.remove(particles.obj);
          disposeObject(particles.obj);
        }
        particles = makeParticles(LOOKS[config.scene].particles);
        if (particles.obj) scene.add(particles.obj);
      }
      applyLook();
      if (!active) renderer.render(scene, camera);
    },
    setView(next) {
      view = next;
    },
    capture(width, height, captureView) {
      const prevPos = camera.position.clone();
      const prevLook = lookAt.clone();
      const prevFov = camera.fov;
      const prevRatio = renderer.getPixelRatio();
      const cam = cameraFor(captureView, current, width / height, config.pose);
      camera.position.copy(cam.pos);
      lookAt.copy(cam.target);
      camera.fov = cam.fov;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.lookAt(lookAt);
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/png");
      renderer.setPixelRatio(prevRatio);
      camera.position.copy(prevPos);
      lookAt.copy(prevLook);
      camera.fov = prevFov;
      resize();
      camera.lookAt(lookAt);
      renderer.render(scene, camera);
      return url;
    },
    setActive(next) {
      if (next === active) return;
      active = next;
      cancelAnimationFrame(raf);
      if (active) {
        timer.update();
        raf = requestAnimationFrame(loop);
      }
    },
    setGear(next) {
      gear = next;
    },
    dispose() {
      dropWeapons();
      aura.dispose();
      cancelAnimationFrame(raf);
      timer.dispose();
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      loadingKey = null;
      if (current) releaseAssembly(current);
      if (particles.obj) disposeObject(particles.obj);
      shadow.geometry.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
