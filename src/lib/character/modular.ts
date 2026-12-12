/**
 * Perakit karakter modular (Quaternius, CC0).
 *
 * Satu "kit" per gender (male.glb / female.glb) berisi: badan Superhero (sumber kepala, mata, alis)
 * + potongan baju Petualang & Ranger, semuanya memakai rangka yang sama (nama tulang gaya UE).
 * Rambut ada di hair.glb. Karakter dirakit dengan memasang semua mesh terpilih ke SATU rangka
 * (dicocokkan lewat nama tulang), lalu diberi warna kulit/rambut/mata/kain.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { eyeColors, fabricColors, hairColors, hexOf, lookKey, skins, type CharacterConfig } from "./config";
import { HAIR_BASE, HEADWEAR_COLOR, hairPieces, headwearPieces, type Cap, type Piece, type SkullInfo } from "./headwear";

const BASE = "/characters/modular";

interface Kit {
  /** Semua SkinnedMesh per scene file asal (urutan sama dengan file sumber). */
  scenes: THREE.Group[];
  clips: THREE.AnimationClip[];
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const kitCache = new Map<string, Promise<Kit>>();

function loadKit(file: string, onProgress?: (p: number) => void): Promise<Kit> {
  let p = kitCache.get(file);
  if (!p) {
    p = new Promise<Kit>((resolve, reject) => {
      loader.load(
        `${BASE}/${file}`,
        (gltf) => {
          // GLTFLoader membuat nama unik di seluruh file (upperarm_l → upperarm_l_3 di scene lain).
          // Kit berisi banyak scene dengan rangka bernama sama → kembalikan nama asli dari file.
          const original = new Set(((gltf.parser.json.nodes ?? []) as { name?: string }[]).map((n) => n.name ?? ""));
          for (const scene of gltf.scenes) {
            scene.traverse((o) => {
              if (original.has(o.name)) return;
              const base = o.name.replace(/_\d+$/, "");
              if (original.has(base)) o.name = base;
            });
          }
          resolve({ scenes: gltf.scenes, clips: gltf.animations });
        },
        (e) => {
          if (e.total) onProgress?.(e.loaded / e.total);
        },
        reject,
      );
    });
    kitCache.set(file, p);
    p.catch(() => kitCache.delete(file));
  } else {
    onProgress?.(1);
  }
  return p;
}

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, Promise<THREE.Texture>>();
function loadTexture(file: string): Promise<THREE.Texture> {
  let p = texCache.get(file);
  if (!p) {
    p = texLoader.loadAsync(`${BASE}/${file}`).then((t) => {
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    });
    texCache.set(file, p);
    p.catch(() => texCache.delete(file));
  }
  return p;
}

// ------------------------------------------------------------ Helper mesh
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Semua SkinnedMesh di scene + nama "bagian" (nama node, atau nama induk bila mesh multi-material). */
function skinnedOf(scene: THREE.Object3D): { mesh: THREE.SkinnedMesh; part: string }[] {
  const out: { mesh: THREE.SkinnedMesh; part: string }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const parent = m.parent;
    const grouped = parent && !(parent as THREE.Bone).isBone && parent.type === "Group" && parent.children.every((c) => (c as THREE.Mesh).isMesh);
    out.push({ mesh: m, part: grouped ? parent.name : m.name });
  });
  return out;
}

function matName(mesh: THREE.Mesh): string {
  return (mesh.material as THREE.Material).name ?? "";
}

/** Tulang dominan tiap titik (bobot terbesar). */
function dominantBones(geo: THREE.BufferGeometry, names: string[]): string[] {
  const J = geo.attributes.skinIndex;
  const W = geo.attributes.skinWeight;
  const out: string[] = new Array(J.count);
  for (let v = 0; v < J.count; v++) {
    let best = 0;
    let w = -1;
    for (let k = 0; k < 4; k++) {
      const ww = W.getComponent(v, k);
      if (ww > w) {
        w = ww;
        best = J.getComponent(v, k);
      }
    }
    out[v] = names[best] ?? "";
  }
  return out;
}

const subsetCache = new WeakMap<THREE.BufferGeometry, Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>>();

/** Pecah geometri jadi [segitiga yang SEMUA titiknya dominan ke tulang `keep`, sisanya]. Hasil di-cache. */
function splitByBones(mesh: THREE.SkinnedMesh, keep: (bone: string) => boolean, tag: string): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const geo = mesh.geometry;
  let byTag = subsetCache.get(geo);
  if (!byTag) subsetCache.set(geo, (byTag = new Map()));
  const hit = byTag.get(tag);
  if (hit) return hit;
  const dom = dominantBones(
    geo,
    mesh.skeleton.bones.map((b) => b.name),
  );
  const idx = geo.index;
  const inside: number[] = [];
  const outside: number[] = [];
  const count = idx ? idx.count : geo.attributes.position.count;
  for (let t = 0; t < count; t += 3) {
    const a = idx ? idx.getX(t) : t;
    const b = idx ? idx.getX(t + 1) : t + 1;
    const c = idx ? idx.getX(t + 2) : t + 2;
    (keep(dom[a]) && keep(dom[b]) && keep(dom[c]) ? inside : outside).push(a, b, c);
  }
  const make = (list: number[]) => {
    const g = geo.clone();
    g.setIndex(list);
    return g;
  };
  const res: [THREE.BufferGeometry, THREE.BufferGeometry] = [make(inside), make(outside)];
  byTag.set(tag, res);
  return res;
}

/** Pasang SkinnedMesh ke rangka target (tulang dicocokkan lewat nama). Material disalin. */
function rebind(mesh: THREE.SkinnedMesh, target: THREE.Object3D, geometry = mesh.geometry, material?: THREE.Material): THREE.SkinnedMesh {
  const byName = new Map<string, THREE.Bone>();
  target.traverse((o) => {
    if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone);
  });
  // Tulang yang tidak ada di rangka target → pakai induk terdekat yang ada (mis. tulang wajah → Head).
  const fallback = [...byName.values()][0];
  const bones = mesh.skeleton.bones.map((b) => {
    for (let o: THREE.Object3D | null = b; o; o = o.parent) {
      const hit = byName.get(o.name);
      if (hit) return hit;
    }
    return fallback;
  });
  const skel = new THREE.Skeleton(
    bones,
    mesh.skeleton.boneInverses.map((m) => m.clone()),
  );
  const mat = material ?? (mesh.material as THREE.MeshStandardMaterial).clone();
  // Warna titik (COLOR_0) di kit ini adalah masker internal, bukan warna — jangan dikalikan.
  mat.vertexColors = false;
  const m = new THREE.SkinnedMesh(geometry, mat);
  m.name = mesh.name;
  m.bind(skel, mesh.bindMatrix.clone());
  m.frustumCulled = false;
  return m;
}

// ------------------------------------------------------------ Warna
/**
 * Ganti tekstur warna dengan tetap memakai transform UV tekstur lama: UV kit dikuantisasi
 * (meshopt) dan dikembalikan lewat KHR_texture_transform → offset/repeat wajib ikut.
 */
function swapMap(mat: THREE.MeshStandardMaterial, tex: THREE.Texture) {
  const old = mat.map;
  if (!old) {
    mat.map = tex;
    return;
  }
  const t = tex.clone();
  t.offset.copy(old.offset);
  t.repeat.copy(old.repeat);
  t.center.copy(old.center);
  t.rotation = old.rotation;
  t.channel = old.channel;
  t.updateMatrix();
  t.matrixAutoUpdate = old.matrixAutoUpdate;
  t.matrix.copy(old.matrix);
  mat.map = t;
}

const imageCanvas = (img: CanvasImageSource & { width: number; height: number }, size?: number) => {
  const w = size ?? img.width;
  const h = size ?? img.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { c, ctx, w, h };
};

const avgCache = new WeakMap<THREE.BufferGeometry, THREE.Color>();

/** Rata-rata warna tekstur di titik-titik UV geometri (linear) — patokan untuk mengganti warna kulit. */
function averageAtUVs(geo: THREE.BufferGeometry, map: THREE.Texture | null): THREE.Color {
  const hit = avgCache.get(geo);
  if (hit) return hit;
  const color = new THREE.Color(1, 1, 1);
  const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const uv = geo.attributes.uv;
  if (img && uv && geo.index) {
    const { ctx, w, h } = imageCanvas(img, 128);
    const data = ctx.getImageData(0, 0, w, h).data;
    const used = new Set<number>();
    const idx = geo.index;
    for (let i = 0; i < idx.count; i++) used.add(idx.getX(i));
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    // UV kit dikuantisasi → terapkan transform tekstur (KHR_texture_transform) dulu.
    if (map!.matrixAutoUpdate) map!.updateMatrix();
    const p = new THREE.Vector2();
    for (const v of used) {
      p.set(uv.getX(v), uv.getY(v)).applyMatrix3(map!.matrix);
      const x = Math.min(w - 1, Math.max(0, Math.floor((((p.x % 1) + 1) % 1) * w)));
      const y = Math.min(h - 1, Math.max(0, Math.floor((((p.y % 1) + 1) % 1) * h)));
      const o = (y * w + x) * 4;
      r += data[o];
      g += data[o + 1];
      b += data[o + 2];
      n++;
    }
    if (n) color.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  }
  avgCache.set(geo, color);
  return color;
}

const skinTexCache = new Map<string, THREE.Texture>();

/**
 * Warnai kulit: tekstur diwarnai ulang (canvas) — terang-gelap tiap piksel relatif rata-rata kulit
 * dipakai sebagai detail, warnanya dari pilihan kulit. Sedikit rona asli (bibir, pipi) tetap ada.
 */
/** Piksel "mirip kulit" (oranye-kecokelatan, cukup terang) — dipakai di tekstur baju yang juga berisi tangan. */
function skinLike(r: number, g: number, b: number): boolean {
  const l = (r + g + b) / 3;
  if (l < 0.3 || l > 0.92 || !(r > g && g > b) || r - b < 0.12) return false;
  const hue = (r - g) / (r - b);
  return hue > 0.15 && hue < 0.8;
}

function tintSkin(mesh: THREE.Mesh, hex: string, opts: { ref?: THREE.Color; masked?: boolean } = {}) {
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const map = mat.map;
  const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!map || !img) {
    mat.color.set(hex);
    return;
  }
  const avg = opts.ref ?? averageAtUVs(mesh.geometry, map);
  const key = `${map.uuid}|${avg.getHexString()}|${hex}|${opts.masked ? 1 : 0}`;
  let tex = skinTexCache.get(key);
  if (!tex) {
    const size = Math.min(1024, img.width);
    const { c, ctx, w, h } = imageCanvas(img, size);
    const im = ctx.getImageData(0, 0, w, h);
    const d = im.data;
    const a = { r: 0, g: 0, b: 0 };
    avg.getRGB(a, THREE.SRGBColorSpace);
    const avgL = Math.max(0.02, 0.2126 * a.r + 0.7152 * a.g + 0.0722 * a.b);
    const t = { r: 0, g: 0, b: 0 };
    new THREE.Color(hex).getRGB(t, THREE.SRGBColorSpace);
    const KEEP = 0.3; // seberapa banyak rona asli dipertahankan
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255;
      const g = d[i + 1] / 255;
      const b = d[i + 2] / 255;
      if (opts.masked && !skinLike(r, g, b)) continue;
      const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / avgL;
      const Ls = Math.max(L, 0.02);
      // Kontras diredam: detail tetap ada, tapi bagian terang tidak mentok putih.
      const k = THREE.MathUtils.clamp(1 + (L - 1) * 0.45, 0.35, 1.15);
      d[i] = Math.min(255, t.r * k * (1 - KEEP + Math.min(1.5, (KEEP * r) / Math.max(a.r, 0.02) / Ls)) * 255);
      d[i + 1] = Math.min(255, t.g * k * (1 - KEEP + Math.min(1.5, (KEEP * g) / Math.max(a.g, 0.02) / Ls)) * 255);
      d[i + 2] = Math.min(255, t.b * k * (1 - KEEP + Math.min(1.5, (KEEP * b) / Math.max(a.b, 0.02) / Ls)) * 255);
    }
    ctx.putImageData(im, 0, 0);
    tex = new THREE.CanvasTexture(c);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    skinTexCache.set(key, tex);
  }
  swapMap(mat, tex);
  mat.color.set(0xffffff);
  if (!opts.masked) {
    // Kulit tidak pernah logam (tekstur roughness kit ikut terbaca sebagai metalness).
    mat.metalness = 0;
    mat.metalnessMap = null;
  }
}

const eyeTexCache = new Map<string, THREE.Texture>();

/** Ganti warna iris: piksel yang berwarna (bukan putih/hitam) diberi hue & saturasi baru, terang-gelap tetap. */
function eyeTexture(base: THREE.Texture, hex: string): THREE.Texture {
  const hit = eyeTexCache.get(hex);
  if (hit) return hit;
  const img = base.image as CanvasImageSource & { width: number; height: number };
  const { c, ctx, w, h } = imageCanvas(img);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const target = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  target.getHSL(hsl, THREE.SRGBColorSpace);
  const tmp = new THREE.Color();
  const px = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < d.length; i += 4) {
    tmp.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
    tmp.getHSL(px, THREE.SRGBColorSpace);
    if (px.s < 0.18 || px.l > 0.85) continue;
    // Pertahankan terang relatif iris, geser ke terang warna target.
    const l = THREE.MathUtils.clamp(px.l * (hsl.l / 0.3), 0.02, 0.85);
    tmp.setHSL(hsl.h, Math.min(1, hsl.s * 0.9 + 0.1), l, THREE.SRGBColorSpace);
    const out = { r: 0, g: 0, b: 0 };
    tmp.getRGB(out, THREE.SRGBColorSpace);
    d[i] = out.r * 255;
    d[i + 1] = out.g * 255;
    d[i + 2] = out.b * 255;
  }
  ctx.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  eyeTexCache.set(hex, tex);
  return tex;
}

// ------------------------------------------------------------ Rakit
const HAIR_NODES: Record<string, string[]> = {
  short: ["Hair_SimpleParted", "Plane.002"],
  buzz: ["Hair_Buzzed", "Cylinder.002"],
  buzzsoft: ["Hair_BuzzedFemale"],
  long: ["Hair_Long"],
  buns: ["Hair_Buns"],
};

type OutfitSet = "Peasant" | "Ranger";
/** Atasan = badan + lengan (boleh beda set) + sabuk ranger. arms null = lengan telanjang. */
const TOP_PARTS: Record<CharacterConfig["top"], { body: OutfitSet; arms: OutfitSet | null; belts: boolean }> = {
  peasant: { body: "Peasant", arms: "Peasant", belts: false },
  ranger: { body: "Ranger", arms: "Ranger", belts: true },
  vest: { body: "Peasant", arms: "Ranger", belts: false },
  tunic: { body: "Ranger", arms: "Peasant", belts: false },
  belted: { body: "Peasant", arms: "Peasant", belts: true },
  plain: { body: "Ranger", arms: "Ranger", belts: false },
  sleeveless: { body: "Peasant", arms: null, belts: false },
  rangersl: { body: "Ranger", arms: null, belts: true },
};
const BOTTOM_PARTS: Record<CharacterConfig["bottom"], { set: OutfitSet; short: boolean }> = {
  peasant: { set: "Peasant", short: false },
  ranger: { set: "Ranger", short: false },
  shorts: { set: "Peasant", short: true },
  rshorts: { set: "Ranger", short: true },
};
const isArmBone = (n: string) => /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(n);
const isShinBone = (n: string) => /^calf_/.test(n);
const isThighBone = (n: string) => /^thigh_/.test(n);

const isFootBone = (n: string) => /^(foot|ball)_/.test(n);
const BEARD_NODES = ["Hair_Beard", "Plane.006"];

const ALT_TEXTURE: Record<"peasant" | "ranger", string> = {
  peasant: "T_Peasant_2_BaseColor.jpg",
  ranger: "T_Ranger_3_BaseColor.jpg",
};

/** Nama tulang UE → gaya Mixamo, supaya pose & animasi yang ada (LeftArm, Spine2, …) langsung jalan. */
const RENAME: Record<string, string> = {
  pelvis: "Hips",
  spine_01: "Spine",
  spine_02: "Spine1",
  spine_03: "Spine2",
  neck_01: "Neck",
  clavicle_l: "LeftShoulder",
  upperarm_l: "LeftArm",
  lowerarm_l: "LeftForeArm",
  hand_l: "LeftHand",
  clavicle_r: "RightShoulder",
  upperarm_r: "RightArm",
  lowerarm_r: "RightForeArm",
  hand_r: "RightHand",
  thigh_l: "LeftUpLeg",
  calf_l: "LeftLeg",
  foot_l: "LeftFoot",
  ball_l: "LeftToeBase",
  thigh_r: "RightUpLeg",
  calf_r: "RightLeg",
  foot_r: "RightFoot",
  ball_r: "RightToeBase",
};

const isHandBone = (n: string) => /^(hand|thumb|index|middle|ring|pinky)_/.test(n);
const isHeadBone = (n: string) => n === "Head" || n === "neck_01";

type Slot = "skin" | "hands" | "hair" | "eyes" | "top" | "bottom" | "shoes" | "extra";

/**
 * Rakit model sumber untuk satu tampilan. Hasil belum dinormalkan (dipanggil lewat prepareSource
 * di scene.ts). Kit & potongan geometri di-cache; material selalu salinan baru.
 */
export async function assembleCharacter(config: CharacterConfig, onProgress?: (p: number) => void): Promise<{ model: THREE.Group; clips: THREE.AnimationClip[] }> {
  let pk = 0;
  let ph = 0;
  const report = () => onProgress?.(pk * 0.8 + ph * 0.2);
  const [kit, hairKit] = await Promise.all([
    loadKit(config.gender === "f" ? "female.glb" : "male.glb", (p) => {
      pk = p;
      report();
    }),
    loadKit("hair.glb", (p) => {
      ph = p;
      report();
    }),
  ]);
  const G = config.gender === "f" ? "Female" : "Male";

  // Rangka target: salinan scene BAJU (bukan badan dasar — skala rangkanya beda); mesh bawaannya dibuang.
  const skeletonScene =
    kit.scenes.find((s) => skinnedOf(s).some(({ part }) => /_Body$/i.test(part) && !/superhero/i.test(part))) ??
    kit.scenes.find((s) => !skinnedOf(s).some(({ mesh }) => matName(mesh).startsWith("MI_Superhero"))) ??
    kit.scenes[0];
  const model = cloneSkinned(skeletonScene) as THREE.Group;
  const drop: THREE.Object3D[] = [];
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();
  model.updateMatrixWorld(true);

  const parts: Part[] = [];
  const add = (mesh: THREE.SkinnedMesh, slot: Slot, set?: OutfitSet) => {
    // Slot dipakai lapisan kostum (gearVisuals.ts) untuk mewarnai ulang baju tanpa membangun ulang model.
    mesh.userData.slot = slot;
    model.add(mesh);
    parts.push({ mesh, slot, set: set === "Ranger" ? "ranger" : "peasant" });
  };

  const top = TOP_PARTS[config.top] ?? TOP_PARTS.peasant;
  const bottom = BOTTOM_PARTS[config.bottom] ?? BOTTOM_PARTS.peasant;
  const barefoot = config.shoes === "barefoot";
  const starts = (part: string, prefix: string) => norm(part).startsWith(norm(prefix));
  /** Potongan kit → slot (+ set asal & perlu dipotong jadi celana pendek), atau null bila tidak dipakai. */
  const classify = (part: string): { slot: Slot; set: OutfitSet; short?: boolean } | null => {
    const belt = /belt/i.test(part);
    if (belt) return top.belts && starts(part, `${G}_Ranger_Body`) ? { slot: "top", set: "Ranger" } : null;
    if (starts(part, `${G}_${top.body}_Body`)) return { slot: "top", set: top.body };
    if (top.arms && starts(part, `${G}_${top.arms}_Arms`)) return { slot: "top", set: top.arms };
    if (starts(part, `${G}_${bottom.set}_Legs`)) return { slot: "bottom", set: bottom.set, short: bottom.short };
    if (!barefoot && starts(part, `${G}_${config.shoes === "ranger" ? "Ranger" : "Peasant"}_Feet`)) return { slot: "shoes", set: config.shoes === "ranger" ? "Ranger" : "Peasant" };
    if (config.extra === "hood" && starts(part, `${G}_Ranger_Head_Hood`)) return { slot: "extra", set: "Ranger" };
    if (config.extra === "pauldron" && starts(part, `${G}_Ranger_Acc_Pauldron`)) return { slot: "extra", set: "Ranger" };
    return null;
  };
  // Kulit dari badan dasar: kepala selalu; lengan/betis/kaki bila tidak tertutup baju.
  const bare = { arms: !top.arms, shins: bottom.short || barefoot, feet: barefoot };
  // Tangan SELALU dari badan dasar (kulit asli) — tangan di tekstur baju bercampur sarung tangan → belang.
  const skinTag = `skin:h${+bare.arms}${+bare.shins}${+bare.feet}`;
  const isSkinBone = (n: string) => isHeadBone(n) || isHandBone(n) || (bare.arms && isArmBone(n)) || (bare.shins && isShinBone(n)) || (bare.feet && isFootBone(n));

  for (const scene of kit.scenes) {
    const list = skinnedOf(scene);
    const isBase = list.some(({ mesh }) => matName(mesh).startsWith("MI_Superhero"));
    if (isBase) {
      for (const { mesh } of list) {
        const mat = matName(mesh);
        if (mat.startsWith("MI_Superhero")) {
          const [head] = splitByBones(mesh, isSkinBone, skinTag);
          // Celana pendek: paha telanjang dari lutut sampai sedikit di atas kelim (tertutup celana di atasnya).
          add(rebind(mesh, model, bottom.short ? withThighBand(mesh, head, HEM + 0.02) : head), "skin");
        } else if (mat === "MI_Eyes") add(rebind(mesh, model), "eyes");
        else add(rebind(mesh, model), "hair"); // alis bawaan badan
      }
      continue;
    }
    for (const { mesh, part } of list) {
      const hit = classify(part);
      if (!hit) continue;
      const { slot, set } = hit;
      const mat = matName(mesh);
      if (mat.startsWith("MI_Regular")) {
        if (hit.short || (slot === "shoes" && bare.feet)) continue;
        add(rebind(mesh, model), "skin");
      } else if (/belt/i.test(part) && top.body !== "Ranger") {
        // Sabuk ranger di atas badan petualang (lebih tebal): geser keluar sedikit supaya tidak tenggelam.
        add(rebind(mesh, model, inflate(mesh.geometry, 0.06)), slot, set);
      } else if (hit.short) {
        // Celana pendek: hanya bagian paha & pinggul; betis dari kulit badan dasar.
        add(rebind(mesh, model, hemCut(mesh, HEM)), slot, set);
      } else if (slot === "top" && /arms/i.test(part) && !/bracer/i.test(part)) {
        // Tangan bawaan baju dibuang; tangan diambil dari badan dasar (warna kulit seragam).
        const [, rest] = splitByBones(mesh, isHandBone, "hands");
        add(rebind(mesh, model, rest), slot, set);
      } else add(rebind(mesh, model), slot, set);
    }
  }

  // Rambut & brewok (bila bertudung/bertopi, rambut diselipkan ke dalamnya — lihat tuckUnderShell).
  const hairWanted: string[] = [];
  const baseHair = config.hair in HAIR_BASE ? HAIR_BASE[config.hair] : config.hair;
  if (baseHair && baseHair !== "none") hairWanted.push(...(HAIR_NODES[baseHair] ?? []));
  if (config.beard === "full") hairWanted.push(...BEARD_NODES);
  if (hairWanted.length) {
    for (const scene of hairKit.scenes) {
      for (const { mesh, part } of skinnedOf(scene)) {
        if (hairWanted.some((n) => norm(n) === norm(part) || norm(n) === norm(mesh.name))) add(rebind(mesh, model), "hair");
      }
    }
  }

  // Rambut & penutup kepala procedural (anak tulang Head).
  const frame = skullFrame(model, parts);
  // Dipakai gearVisuals.ts (helm di ruang tengkorak).
  if (frame) model.userData.skull = { m: frame.m, eyeY: frame.info.eyeY };
  const extras: { mesh: THREE.Mesh; kind: Piece["kind"] }[] = [];
  let cap: Cap | null = null;
  if (frame) {
    const head = model.getObjectByName("Head") as THREE.Bone;
    const attach = (list: Piece[]) => {
      for (const p of list) {
        const mesh = new THREE.Mesh(p.geo, new THREE.MeshStandardMaterial({ roughness: p.kind === "gold" ? 0.35 : 0.8, metalness: p.kind === "gold" ? 0.85 : 0 }));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(frame.m);
        mesh.userData.accessory = true;
        if (p.gloss) mesh.userData.gloss = true;
        if (p.sway) mesh.userData.sway = { ...p.sway };
        mesh.name = `acc:${p.kind}`;
        head.add(mesh);
        extras.push({ mesh, kind: p.kind });
      }
    };
    attach(hairPieces(config.hair, frame.info));
    const hw = headwearPieces(config.extra, frame.info);
    attach(hw.pieces);
    cap = hw.cap;
  }
  const procHair = extras.filter((e) => e.kind === "hair").map((e) => e.mesh);
  if (config.extra === "hood") tuckUnderShell(model, parts, procHair);
  else if (cap && frame) tuckUnderCap(model, parts, procHair, frame.m, cap);
  sculpt(model, parts, config);

  // ---- Warna
  const skinHex = hexOf(skins, config.skin);
  const hairColor = new THREE.Color(hexOf(hairColors, config.hairColor));
  const fabric = { top: config.topColor, bottom: config.bottomColor, shoes: config.shoeColor, extra: config.topColor } as const;

  // Patokan warna kulit bawaan (kepala) — untuk tangan yang dilukis di tekstur baju.
  const head = parts.find((p) => p.slot === "skin" && matName(p.mesh).startsWith("MI_Superhero"))?.mesh;
  const skinRef = head ? averageAtUVs(head.geometry, (head.material as THREE.MeshStandardMaterial).map).clone() : undefined;
  const altNeeded = new Set<string>();
  for (const { slot, set } of parts) {
    if ((slot === "top" || slot === "bottom" || slot === "shoes" || slot === "extra") && fabric[slot] === "varian") {
      altNeeded.add(ALT_TEXTURE[set]);
    }
  }
  const alt = new Map<string, THREE.Texture>();
  await Promise.all(
    [...altNeeded].map((f) =>
      loadTexture(f)
        .then((t) => alt.set(f, t))
        .catch(() => undefined),
    ),
  );

  for (const { mesh, slot, set } of parts) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (slot === "skin") tintSkin(mesh, skinHex);
    else if (slot === "hands") tintSkin(mesh, skinHex, { ref: skinRef, masked: true });
    else if (slot === "hair") mat.color.copy(hairColor);
    else if (slot === "eyes") {
      if (mat.map && config.eyes !== "brown") swapMap(mat, eyeTexture(mat.map, hexOf(eyeColors, config.eyes)));
    } else {
      const color = fabric[slot];
      if (color === "varian") {
        const t = alt.get(ALT_TEXTURE[set]);
        if (t) swapMap(mat, t);
      } else if (color !== "asli") mat.color.set(hexOf(fabricColors, color));
    }
    mat.needsUpdate = true;
  }

  // Warna rambut/topi procedural.
  const hatColor = config.topColor === "asli" || config.topColor === "varian" ? (HEADWEAR_COLOR[config.extra] ?? "#888888") : hexOf(fabricColors, config.topColor);
  for (const { mesh, kind } of extras) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    // Rambut kit memakai tekstur (lebih gelap) — warna polos diredupkan supaya senada.
    if (kind === "hair") mat.color.copy(hairColor).multiplyScalar(0.42);
    else if (kind === "cloth") mat.color.set(hatColor);
    else if (kind === "gold") mat.color.set("#e2b64c");
    else if (kind === "gem") mat.color.set("#d0304a");
    else mat.color.set(config.extra === "beanie" ? "#f1e6d4" : "#2a2420");
    if (kind === "hair") mat.roughness = 0.7;
    // Rambut pita berlapis (Monarch/Empress): gelap dengan kilau lembut.
    if (kind === "hair" && mesh.userData.gloss) {
      mat.color.copy(hairColor).multiplyScalar(0.72);
      mat.roughness = 0.35;
      mat.metalness = 0.15;
    }
  }

  // Nama tulang → gaya Mixamo (setelah semua mesh terpasang; mesh mengacu ke objek tulang, bukan nama).
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone && RENAME[o.name]) o.name = RENAME[o.name];
  });
  model.name = `modular:${lookKey(config)}`;
  return { model, clips: [] };
}

// ------------------------------------------------------------ Bentuk wajah & badan
/**
 * Slider wajah tanpa morph target: titik-titik geometri digeser langsung di ruang tulang Head
 * (sama untuk semua mesh, walau skala file asalnya beda). Bobot ke tulang Head dipakai sebagai
 * pengali supaya leher menyambung mulus. Kepala diskalakan lewat tulang, tinggi lewat prepareSource.
 */
function sculpt(model: THREE.Group, parts: Part[], config: CharacterConfig) {
  const head = model.getObjectByName("Head") as THREE.Bone | undefined;
  model.userData.heightScale = 1 + config.height * 0.025;
  model.userData.headScale = 1 + config.headSize * 0.04;
  if (head && config.headSize) head.scale.setScalar(model.userData.headScale);
  if (!head || (!config.eyeSize && !config.eyeGap && !config.faceWidth)) return;

  const v = new THREE.Vector3();
  /** Matriks geometri → ruang tulang Head untuk satu mesh (null bila mesh tidak terikat ke Head). */
  const toHead = (mesh: THREE.SkinnedMesh) => {
    const i = mesh.skeleton.bones.indexOf(head);
    return i < 0 ? null : { i, m: mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix) };
  };

  // Pusat & jari-jari tiap bola mata (ruang Head).
  const eyes = parts.find((p) => p.slot === "eyes")?.mesh;
  const eyeT = eyes && toHead(eyes);
  let centers: THREE.Vector3[] = [];
  let radius = 0;
  let lat = new THREE.Vector3(1, 0, 0);
  if (eyes && eyeT) {
    const pos = eyes.geometry.attributes.position;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < pos.count; k++) pts.push(v.fromBufferAttribute(pos, k).applyMatrix4(eyeT.m).clone());
    const box = new THREE.Box3().setFromPoints(pts);
    const size = box.getSize(new THREE.Vector3());
    // Sumbu kiri-kanan = sumbu dengan sebaran titik mata terlebar.
    const axis = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
    const mid = box.getCenter(new THREE.Vector3()).getComponent(axis);
    const sides = [pts.filter((p) => p.getComponent(axis) < mid), pts.filter((p) => p.getComponent(axis) >= mid)];
    if (sides[0].length && sides[1].length) {
      centers = sides.map((list) => list.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(list.length));
      lat = centers[1].clone().sub(centers[0]).normalize();
      radius = Math.max(...sides.map((list) => new THREE.Box3().setFromPoints(list).getSize(new THREE.Vector3()).getComponent(axis) / 2));
    }
  }
  const midPoint = centers.length ? centers[0].clone().add(centers[1]).multiplyScalar(0.5) : new THREE.Vector3();
  const eyeScale = 1 + config.eyeSize * 0.055;
  const eyeShift = config.eyeGap * radius * 0.08;
  const widen = config.faceWidth * 0.03;
  const inner = radius * 1.15;
  const outer = radius * 2.6;

  const d = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  for (const { mesh, slot } of parts) {
    const t = toHead(mesh);
    if (!t) continue;
    const g = mesh.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    inv.copy(t.m).invert();
    const out = new Float32Array(pos.count * 3);
    let touched = false;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      let w = 0;
      for (let c = 0; c < 4; c++) if (si.getComponent(k, c) === t.i) w += sw.getComponent(k, c);
      if (w > 0.001) {
        touched = true;
        v.applyMatrix4(t.m);
        // Mata: skala di sekitar pusat mata + geser ke samping, memudar ke kulit sekitarnya.
        if (centers.length && radius > 0) {
          for (const [side, c] of centers.entries()) {
            const dist = v.distanceTo(c);
            const f = slot === "eyes" ? (v.clone().sub(midPoint).dot(lat) < 0 === (side === 0) ? 1 : 0) : dist <= inner ? 1 : dist >= outer ? 0 : 1 - THREE.MathUtils.smoothstep(dist, inner, outer);
            if (!f) continue;
            const k2 = f * w;
            d.copy(v).sub(c).multiplyScalar((eyeScale - 1) * k2);
            v.add(d).addScaledVector(lat, (side === 0 ? -1 : 1) * eyeShift * k2);
          }
        }
        // Lebar wajah: rentangkan arah kiri-kanan dari garis tengah.
        if (widen) v.addScaledVector(lat, v.clone().sub(midPoint).dot(lat) * widen * w);
        v.applyMatrix4(inv);
      }
      out.set([v.x, v.y, v.z], k * 3);
    }
    if (!touched) continue;
    // Geometri kit dipakai bersama (cache) → salin dulu; posisi jadi float (kit memakai posisi terkuantisasi).
    const copy = g.clone();
    copy.setAttribute("position", new THREE.BufferAttribute(out, 3));
    // Normal asli dipertahankan: menghitung ulang membuat garis di sambungan UV.
    copy.computeBoundingSphere();
    mesh.geometry = copy;
  }
}

type Part = { mesh: THREE.SkinnedMesh; slot: Slot; set: "peasant" | "ranger" };

/** Tinggi kelim celana pendek: bagian dari lutut (0) ke pangkal paha (1). */
const HEM = 0.3;

/** Ukur "tinggi kaki" tiap titik: 0 = lutut, 1 = pangkal paha (searah tulang, tidak bergantung sumbu). */
function legHeight(mesh: THREE.SkinnedMesh): ((v: THREE.Vector3) => number) | null {
  const avg = (prefix: string) => {
    const list = mesh.skeleton.bones.flatMap((b, i) => (b.name.startsWith(prefix) ? [new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())] : []));
    return list.length ? list.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(list.length) : null;
  };
  const knee = avg("calf_");
  const hip = avg("thigh_");
  if (!knee || !hip) return null;
  const dir = hip.clone().sub(knee);
  const len2 = dir.lengthSq();
  const tmp = new THREE.Vector3();
  // Posisi geometri → ruang bind (sama dengan ruang tulang) lewat bindMatrix.
  return (v) => tmp.copy(v).applyMatrix4(mesh.bindMatrix).sub(knee).dot(dir) / len2;
}

/** Vektor lutut → pangkal paha di ruang geometri (untuk menggeser titik searah "tinggi kaki"). */
function legAxis(mesh: THREE.SkinnedMesh): THREE.Vector3 | null {
  const h = legHeight(mesh);
  if (!h) return null;
  // Cari vektor geometri d dengan h(p + d) − h(p) = 1: h linear → pakai turunan per sumbu.
  const o = new THREE.Vector3();
  const g = new THREE.Vector3(h(new THREE.Vector3(1, 0, 0)) - h(o), h(new THREE.Vector3(0, 1, 0)) - h(o), h(new THREE.Vector3(0, 0, 1)) - h(o));
  return g.lengthSq() ? g.divideScalar(g.lengthSq()) : null;
}

const thighBands = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
/** Tambahkan segitiga paha & lutut (badan dasar) yang seluruhnya di bawah `top` ke subset kulit. */
function withThighBand(mesh: THREE.SkinnedMesh, subset: THREE.BufferGeometry, top: number): THREE.BufferGeometry {
  let bySub = thighBands.get(subset);
  if (!bySub) thighBands.set(subset, (bySub = new Map()));
  const key = String(top);
  const hit = bySub.get(key);
  if (hit) return hit;
  const geo = mesh.geometry;
  const h = legHeight(mesh);
  if (!h) return subset;
  const dom = dominantBones(geo, mesh.skeleton.bones.map((b) => b.name));
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const idx = geo.index;
  const count = idx ? idx.count : pos.count;
  const extra: number[] = [];
  for (let t = 0; t < count; t += 3) {
    const tri = [0, 1, 2].map((o) => (idx ? idx.getX(t + o) : t + o));
    // Termasuk segitiga perbatasan paha–betis (lutut), supaya tidak ada celah.
    if (!tri.every((k) => isThighBone(dom[k]) || isShinBone(dom[k])) || tri.every((k) => isShinBone(dom[k]))) continue;
    if (tri.every((k) => h(v.fromBufferAttribute(pos, k)) < top)) extra.push(...tri);
  }
  const base = subset.index ? Array.from(subset.index.array as ArrayLike<number>) : [];
  const out = subset.clone();
  out.setIndex([...base, ...extra]);
  bySub.set(key, out);
  return out;
}

const hemmed = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/**
 * Celana pendek dengan kelim rata: tinggi potong = lutut + frac × (pangkal paha − lutut). Segitiga
 * di bawah garis dibuang; titik segitiga yang menyeberang garis dipipihkan ke garis itu, jadi ujungnya
 * lurus (bukan bergerigi mengikuti segitiga).
 */
function hemCut(mesh: THREE.SkinnedMesh, frac: number): THREE.BufferGeometry {
  const geo = mesh.geometry;
  let byFrac = hemmed.get(geo);
  if (!byFrac) hemmed.set(geo, (byFrac = new Map()));
  const hit = byFrac.get(frac);
  if (hit) return hit;
  const h = legHeight(mesh);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const hs = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) hs[k] = h ? h(v.fromBufferAttribute(pos, k)) : 1;
  const cut = frac;
  const axis = h ? legAxis(mesh) : null;
  const idx = geo.index;
  const count = idx ? idx.count : pos.count;
  const keep: number[] = [];
  const flatten = new Set<number>();
  for (let t = 0; t < count; t += 3) {
    const tri = [0, 1, 2].map((o) => (idx ? idx.getX(t + o) : t + o));
    const above = tri.filter((k) => hs[k] >= cut).length;
    if (!above) continue;
    keep.push(...tri);
    for (const k of tri) if (hs[k] < cut) flatten.add(k);
  }
  const out = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    // Titik di bawah garis digeser naik searah tulang paha sampai tepat di garis kelim.
    if (flatten.has(k) && h) v.addScaledVector(axis!, cut - hs[k]);
    out.set([v.x, v.y, v.z], k * 3);
  }
  const copy = geo.clone();
  copy.setAttribute("position", new THREE.BufferAttribute(out, 3));
  copy.setIndex(keep);
  copy.computeBoundingSphere();
  byFrac.set(frac, copy);
  return copy;
}

const inflated = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/** Salinan geometri yang digembungkan searah normal (amount = bagian dari lebar kotak pembatas). */
function inflate(geo: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  let byAmount = inflated.get(geo);
  if (!byAmount) inflated.set(geo, (byAmount = new Map()));
  const hit = byAmount.get(amount);
  if (hit) return hit;
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  const push = Math.max(size.x, size.z) * amount;
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    if (nor) v.addScaledVector(n.fromBufferAttribute(nor, k).normalize(), push);
    out.set([v.x, v.y, v.z], k * 3);
  }
  const copy = geo.clone();
  copy.setAttribute("position", new THREE.BufferAttribute(out, 3));
  copy.computeBoundingSphere();
  byAmount.set(amount, copy);
  return copy;
}

/** Matriks ruang tulang Head untuk satu mesh (null bila tidak terikat ke Head). */
function headSpace(mesh: THREE.SkinnedMesh, head: THREE.Bone): THREE.Matrix4 | null {
  const i = mesh.skeleton.bones.indexOf(head);
  return i < 0 ? null : mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix);
}

/** Titik-titik mesh (yang dipakai index) di ruang tulang Head. */
function pointsInHead(mesh: THREE.SkinnedMesh, head: THREE.Bone): THREE.Vector3[] {
  const m = headSpace(mesh, head);
  if (!m) return [];
  const pos = mesh.geometry.attributes.position;
  const used = new Set<number>();
  const idx = mesh.geometry.index;
  if (idx) for (let k = 0; k < idx.count; k++) used.add(idx.getX(k));
  else for (let k = 0; k < pos.count; k++) used.add(k);
  return [...used].map((k) => new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m));
}

/**
 * "Ruang tengkorak" (lihat headwear.ts): pusat & jari-jari tengkorak + arah samping/atas/depan,
 * diukur dari titik kepala badan dasar & bola mata. Hasil: matriks ruang tengkorak → ruang Head.
 */
function skullFrame(model: THREE.Group, parts: Part[]): { m: THREE.Matrix4; info: SkullInfo } | null {
  const head = model.getObjectByName("Head") as THREE.Bone | undefined;
  const skull = parts.find((p) => p.slot === "skin" && matName(p.mesh).startsWith("MI_Superhero"))?.mesh;
  const eyes = parts.find((p) => p.slot === "eyes")?.mesh;
  if (!head || !skull || !eyes) return null;
  // Hanya titik yang dominan ke Head (badan dasar bisa membawa lengan/kaki telanjang).
  const sm = headSpace(skull, head);
  const hi = skull.skeleton.bones.indexOf(head);
  if (!sm || hi < 0) return null;
  const g = skull.geometry;
  const J = g.attributes.skinIndex;
  const W = g.attributes.skinWeight;
  const pos = g.attributes.position;
  const S: THREE.Vector3[] = [];
  const used = new Set<number>();
  if (g.index) for (let k = 0; k < g.index.count; k++) used.add(g.index.getX(k));
  for (const k of used) {
    let w = 0;
    for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === hi) w += W.getComponent(k, c);
    if (w > 0.5) S.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(sm));
  }
  const E = pointsInHead(eyes, head);
  if (S.length < 20 || E.length < 4) return null;
  const centroid = S.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(S.length);
  const mid = new THREE.Box3().setFromPoints(E).getCenter(new THREE.Vector3());
  // Pose bind berdiri tegak, menghadap +Z (ruang dunia glTF) → ubah ke ruang tulang Head.
  const lin = new THREE.Matrix3().setFromMatrix4(sm);
  const up = new THREE.Vector3(0, 1, 0).applyMatrix3(lin).normalize();
  const fwd = new THREE.Vector3(0, 0, 1).applyMatrix3(lin);
  fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  if (fwd.dot(mid.clone().sub(centroid)) < 0) fwd.negate();
  const lat = new THREE.Vector3().crossVectors(up, fwd).normalize(); // x = y × z
  let top = -Infinity;
  let back = Infinity;
  let half = 0;
  const d = new THREE.Vector3();
  for (const p of S) {
    d.subVectors(p, mid);
    top = Math.max(top, d.dot(up));
    back = Math.min(back, d.dot(fwd));
    if (d.dot(up) > 0) half = Math.max(half, Math.abs(d.dot(lat)));
  }
  const r = half * 0.97;
  const origin = mid.clone().addScaledVector(up, top - r).addScaledVector(fwd, back + r);
  const m = new THREE.Matrix4().makeBasis(lat.clone().multiplyScalar(r), up.clone().multiplyScalar(r), fwd.clone().multiplyScalar(r)).setPosition(origin);
  const local = mid.clone().sub(origin);
  // Permukaan kepala (segitiga yang seluruh titiknya dominan ke Head) di ruang tengkorak.
  const toSkull = m.clone().invert().multiply(sm);
  const nm = new THREE.Matrix3().getNormalMatrix(toSkull);
  const nor = g.attributes.normal;
  const map = new Map<number, number>();
  const sp: number[] = [];
  const sn: number[] = [];
  const index: number[] = [];
  const headW = (k: number) => {
    let w = 0;
    for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === hi) w += W.getComponent(k, c);
    return w;
  };
  const gi = g.index;
  if (gi && nor) {
    const tv = new THREE.Vector3();
    for (let t = 0; t < gi.count; t += 3) {
      const tri = [gi.getX(t), gi.getX(t + 1), gi.getX(t + 2)];
      if (!tri.every((k) => headW(k) > 0.5)) continue;
      for (const k of tri) {
        let j = map.get(k);
        if (j === undefined) {
          j = sp.length / 3;
          map.set(k, j);
          tv.fromBufferAttribute(pos, k).applyMatrix4(toSkull);
          sp.push(tv.x, tv.y, tv.z);
          tv.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize();
          sn.push(tv.x, tv.y, tv.z);
        }
        index.push(j);
      }
    }
  }
  const surface = index.length ? { pos: new Float32Array(sp), nor: new Float32Array(sn), index } : undefined;
  return { m, info: { eyeY: local.dot(up) / r, eyeZ: local.dot(fwd) / r, surface } };
}

/**
 * Rambut di bawah tudung/topi: titik rambut yang menembus ditarik masuk ke sisi dalam penutup
 * (bukan dihapus), jadi poni tetap terlihat & cepol/rambut panjang tidak nongol. Dihitung di ruang
 * tulang Head; penutup dipetakan sebagai "jari-jari dalam" per arah (bin bola) dari pusat tengkorak.
 * shell null = pakai mesh tudung (slot extra).
 */
function tuckUnderShell(model: THREE.Group, parts: Part[], extraHair: THREE.Mesh[]) {
  const head = model.getObjectByName("Head") as THREE.Bone | undefined;
  const hood = parts.find((p) => p.slot === "extra")?.mesh;
  const skull = parts.find((p) => p.slot === "skin" && matName(p.mesh).startsWith("MI_Superhero"))?.mesh;
  if (!head || !skull) return;
  const cover = hood ? pointsInHead(hood, head) : [];
  if (!cover.length) return;
  // Pusat tengkorak = rata-rata titik kepala badan dasar.
  const center = pointsInHead(skull, head)
    .filter((p) => p.lengthSq() > 0)
    .reduce((a, p, _, l) => a.add(p.divideScalar(l.length)), new THREE.Vector3());
  const U = 28;
  const V = 14;
  const bin = (d: THREE.Vector3) => {
    const u = Math.floor(((Math.atan2(d.z, d.x) + Math.PI) / (2 * Math.PI)) * U) % U;
    const w = Math.min(V - 1, Math.floor((Math.acos(THREE.MathUtils.clamp(d.y, -1, 1)) / Math.PI) * V));
    return w * U + u;
  };
  const inner = new Float32Array(U * V).fill(Infinity);
  const d = new THREE.Vector3();
  for (const p of cover) {
    d.subVectors(p, center);
    const r = d.length();
    if (r < 1e-6) continue;
    const b = bin(d.divideScalar(r));
    if (r < inner[b]) inner[b] = r;
  }
  // Tambal bin kosong yang dikelilingi tudung (celah antar-titik). Lubang wajah tetap kosong karena
  // tetangganya kebanyakan kosong juga.
  for (let pass = 0; pass < 2; pass++) {
    const prev = inner.slice();
    for (let w = 0; w < V; w++) {
      for (let u = 0; u < U; u++) {
        if (prev[w * U + u] !== Infinity) continue;
        let n = 0;
        let lo = Infinity;
        for (let dw = -1; dw <= 1; dw++) {
          for (let du = -1; du <= 1; du++) {
            const ww = w + dw;
            if ((!dw && !du) || ww < 0 || ww >= V) continue;
            const r = prev[ww * U + ((u + du + U) % U)];
            if (r === Infinity) continue;
            n++;
            lo = Math.min(lo, r);
          }
        }
        if (n >= 5) inner[w * U + u] = lo;
      }
    }
  }
  const inv = new THREE.Matrix4();
  for (const { mesh, m } of hairTargets(parts, extraHair, head)) {
    inv.copy(m).invert();
    reshape(mesh, (p) => {
      p.applyMatrix4(m);
      d.subVectors(p, center);
      const r = d.length();
      const lim = r > 1e-6 ? inner[bin(d.clone().divideScalar(r))] * 0.93 : Infinity;
      if (r <= lim) return false;
      p.copy(center).addScaledVector(d, lim / r).applyMatrix4(inv);
      return true;
    });
  }
}

/** Rambut yang perlu diselipkan: rambut kit (skinned, ruang Head) + rambut procedural (matriksnya). */
function hairTargets(parts: Part[], extraHair: THREE.Mesh[], head: THREE.Bone): { mesh: THREE.Mesh; m: THREE.Matrix4 }[] {
  const out: { mesh: THREE.Mesh; m: THREE.Matrix4 }[] = [];
  for (const p of parts) {
    if (p.slot !== "hair" || /eyebrow/i.test(p.mesh.name)) continue;
    const m = headSpace(p.mesh, head);
    if (m) out.push({ mesh: p.mesh, m });
  }
  for (const mesh of extraHair) out.push({ mesh, m: mesh.matrix });
  return out;
}

/** Ubah posisi titik (fn mengembalikan true bila titik diubah); geometri disalin bila ada perubahan. */
function reshape(mesh: THREE.Mesh, fn: (p: THREE.Vector3) => boolean) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  let touched = false;
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    const before = v.clone();
    if (fn(v)) touched = true;
    else v.copy(before);
    out.set([v.x, v.y, v.z], k * 3);
  }
  if (!touched) return;
  const copy = g.clone(); // geometri kit dipakai bersama (cache)
  copy.setAttribute("position", new THREE.BufferAttribute(out, 3));
  copy.computeBoundingSphere();
  mesh.geometry = copy;
}

/** Rambut di bawah topi berbentuk tudung bola (ruang tengkorak, lihat headwear.ts Cap). */
function tuckUnderCap(model: THREE.Group, parts: Part[], extraHair: THREE.Mesh[], frame: THREE.Matrix4, cap: Cap) {
  const head = model.getObjectByName("Head") as THREE.Bone | undefined;
  if (!head) return;
  const toSkull = frame.clone().invert();
  const untilt = new THREE.Matrix4().makeRotationX(cap.tilt); // topi dimiringkan rotateX(-tilt)
  const retilt = new THREE.Matrix4().makeRotationX(-cap.tilt);
  for (const { mesh, m } of hairTargets(parts, extraHair, head)) {
    const fwd = toSkull.clone().multiply(m); // geometri → ruang tengkorak
    const back = fwd.clone().invert();
    reshape(mesh, (p) => {
      p.applyMatrix4(fwd).applyMatrix4(untilt);
      const r = p.length();
      if (r <= cap.r || Math.acos(THREE.MathUtils.clamp(p.y / r, -1, 1)) > cap.polar) return false;
      p.multiplyScalar(cap.r / r).applyMatrix4(retilt).applyMatrix4(back);
      return true;
    });
  }
}

/** Muat ulang kit lebih awal (mis. saat halaman pembuat karakter dibuka). */
export function preloadKits(gender?: CharacterConfig["gender"]) {
  if (!gender || gender === "m") void loadKit("male.glb").catch(() => undefined);
  if (!gender || gender === "f") void loadKit("female.glb").catch(() => undefined);
  void loadKit("hair.glb").catch(() => undefined);
}
