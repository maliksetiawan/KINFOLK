/**
 * Tampilan gear yang terpasang di tubuh karakter (profil & dunia) — geometri procedural, tanpa aset luar.
 *
 * - Bentuk dibangun dari LatheGeometry (plat melengkung berlapis), ExtrudeGeometry ber-bevel (bilah, sayap
 *   crossguard, sirip) & Shape (bulu energi), bukan tabung polos.
 * - Material PBR per rarity: Common kulit/besi, R baja, SR obsidian + aksen kristal, SSR obsidian #18181b +
 *   trim emas #f59e0b + kristal ungu emissive. Bagian bercahaya memakai emissive tinggi (toneMapped: false)
 *   + halo sprite aditif (pengganti bloom: kanvas profil transparan, UnrealBloomPass akan merusak alpha).
 * - Ukuran diambil dari tubuh (titik mesh yang sudah di-skin, ruang model: atas = +Y, depan = +Z) lalu
 *   tiap potongan dijadikan anak tulang (matriks ruang model → tulang) → ikut semua animasi.
 */
import * as THREE from "three";
import { GEAR_SLOTS, weaponVfx, type GearDef, type GearLook, type Rarity } from "./gear";
import { softTexture } from "./vfx";
import type { Weapon } from "./weapons";

export type { GearLook };
export interface GearDress {
  update(t: number): void;
  dispose(): void;
}
export interface GearVisualOptions {
  /** PointLight kecil di senjata/sayap/kristal (profil). Di dunia dimatikan supaya shader tidak dikompilasi ulang. */
  lights?: boolean;
}

/** Kunci perubahan tampilan gear (id per slot). */
export const gearLookKey = (g: GearLook | null | undefined) => (g ? GEAR_SLOTS.map((s) => g[s]?.id ?? "").join("|") : "");

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TIER: Record<Rarity, number> = { Common: 0, R: 1, SR: 2, SSR: 3 };

// ------------------------------------------------------------------ Material per rarity
interface Kit {
  tier: number;
  /** Plat utama. */
  base: THREE.MeshStandardMaterial;
  /** Trim / aksen logam. */
  trim: THREE.MeshStandardMaterial;
  /** Rune & kristal menyala (null = Common, tanpa cahaya). */
  glow: THREE.MeshStandardMaterial | null;
  /** Kristal bening (permata). */
  crystal: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  glowColor: string;
  trimColor: string;
  mats: THREE.Material[];
}

function std(color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  // Dua sisi: plat lathe/extrude tipis tetap tergambar dari arah mana pun (tidak "hilang" lalu baju terlihat).
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...extra });
}
function emissive(color: string, intensity = 2.5, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, metalness: 0.1, roughness: 0.3, toneMapped: false, ...extra });
}

function kitFor(def: GearDef): Kit {
  const tier = TIER[def.rarity];
  const id = def.id;
  const crimson = /crimson|blood|ember|hellfire/.test(id);
  const frost = /frost|azure|sapphire|glacier/.test(id);
  const leather = /scout|leather|padded|copper|traveler|tattered/.test(id);
  let base: THREE.MeshStandardMaterial;
  let trim: THREE.MeshStandardMaterial;
  let glowColor = "#a855f7";
  let trimColor = "#f59e0b";
  let cloth = "#1e1b4b";
  if (tier === 0) {
    base = leather ? std("#5a3e28", 0.15, 0.72) : std("#5b5f66", 0.7, 0.42);
    trimColor = "#a16207";
    trim = std(trimColor, 0.85, 0.35);
    cloth = leather ? "#3f4a32" : "#4b3a2a";
    glowColor = "#fbbf24";
  } else if (tier === 1) {
    base = std("#9aa6b8", 0.85, 0.25);
    trimColor = "#e2e8f0";
    trim = std(trimColor, 0.9, 0.2);
    glowColor = crimson ? "#ef4444" : "#38bdf8";
    cloth = "#1e3a8a";
  } else if (tier === 2) {
    base = std(crimson ? "#2a0f12" : "#27272a", 0.85, 0.25);
    trimColor = crimson ? "#b91c1c" : "#a78bfa";
    trim = std(trimColor, 0.9, 0.25);
    glowColor = crimson ? "#ef4444" : frost ? "#38bdf8" : "#a855f7";
    cloth = crimson ? "#450a0a" : "#4c1d95";
  } else {
    // SSR: obsidian; seri Celestial/Astral/Sovereign indigo gelap seperti ikonnya.
    base = std(/celestial|astral|sovereign/.test(id) ? "#1f1c45" : "#18181b", 0.85, 0.25);
    trimColor = "#f59e0b";
    trim = std(trimColor, 0.9, 0.28);
    glowColor = "#a855f7";
    cloth = "#1e1b4b";
  }
  const glow = tier === 0 ? null : emissive(glowColor, tier === 3 ? 2.5 : tier === 2 ? 2 : 1.6);
  const crystal = emissive(tier === 0 ? "#fbbf24" : glowColor, tier === 0 ? 0.6 : 2.5, { transparent: true, opacity: 0.88, roughness: 0.05, metalness: 0 });
  const clothMat = std(cloth, 0, 0.85, { side: THREE.DoubleSide });
  const mats: THREE.Material[] = [base, trim, crystal, clothMat];
  if (glow) mats.push(glow);
  return { tier, base, trim, glow, crystal, cloth: clothMat, glowColor, trimColor, mats };
}

const spriteMat = (c: string, opacity = 0.9) =>
  new THREE.SpriteMaterial({ map: softTexture(), color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
function halo(color: string, size: number, opacity = 0.6) {
  const s = new THREE.Sprite(spriteMat(color, opacity));
  s.scale.setScalar(size);
  return s;
}

// ------------------------------------------------------------------ Pembentuk geometri
/** Profil (r, y) → LatheGeometry. Sudut phi 0 = +Z (depan), π/2 = +X. */
function lathe(profile: [number, number][], phiStart = 0, phiLen = Math.PI * 2, segs = 28) {
  // Lathe menghadap keluar bila profil naik (y bertambah) → balik profil yang ditulis dari atas ke bawah.
  const pts = profile[0][1] > profile[profile.length - 1][1] ? [...profile].reverse() : profile;
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
    phiStart,
    phiLen,
  );
}
/** Busur horizontal (torus) di sekitar sumbu Y, berpusat di arah phi (konvensi lathe). */
function arcRing(R: number, tube: number, len: number, phiCenter: number, y = 0) {
  const a = Math.PI / 2 - phiCenter; // arah phi → sudut torus (dari +X ke +Z)
  return new THREE.TorusGeometry(R, tube, 6, Math.max(8, Math.round(len * 14)), len)
    .rotateX(Math.PI / 2)
    .rotateY(len / 2 - a)
    .translate(0, y, 0);
}
/** Duri berlian (4 sisi) yang menunjuk ke `dir`, alasnya di `at`. */
function spikeGeo(radius: number, length: number, dir: THREE.Vector3, at: THREE.Vector3) {
  const g = new THREE.ConeGeometry(radius, length, 4).translate(0, length / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
  return g.translate(at.x, at.y, at.z);
}
/** Grup dengan sumbu lokal: Y = yDir, Z = zHint (diortogonalkan). */
function framed(origin: THREE.Vector3, yDir: THREE.Vector3, zHint: THREE.Vector3) {
  const y = yDir.clone().normalize();
  const z = zHint.clone().sub(y.clone().multiplyScalar(zHint.dot(y)));
  if (z.lengthSq() < 1e-8) z.crossVectors(V(1, 0, 0), y);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const g = new THREE.Group();
  g.position.copy(origin);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
};
const ext = (s: THREE.Shape, depth: number, bevel: number, curveSegments = 6) =>
  new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments }).translate(0, 0, -depth / 2);

// ------------------------------------------------------------------ Ukuran tubuh (ruang model, pose saat dipasang)
interface BoneRef {
  bone: THREE.Bone;
  /** Ruang model → ruang lokal tulang (saat dipasang). */
  inv: THREE.Matrix4;
  pos: THREE.Vector3;
}
function bodyOf(model: THREE.Object3D) {
  model.updateMatrixWorld(true);
  const byName0 = new Map<string, THREE.Bone>();
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone && !byName0.has(o.name)) byName0.set(o.name, o as THREE.Bone);
  });
  // "Ruang badan" diambil dari tulang, bukan dari sumbu model: atas = pinggul → leher, kiri = paha kanan → paha kiri,
  // depan = kiri × atas. Dengan begitu gear tetap benar walau saat dipasang model belum menghadap +Z / sedang berpose.
  const mInv0 = model.matrixWorld.clone().invert();
  const posM = (n: string) => {
    const b = byName0.get(n);
    return b ? b.getWorldPosition(new THREE.Vector3()).applyMatrix4(mInv0) : null;
  };
  const hipsP = posM("Hips");
  const neckP = posM("Neck") ?? posM("Head");
  const lL = posM("LeftUpLeg") ?? posM("LeftArm");
  const lR = posM("RightUpLeg") ?? posM("RightArm");
  const basis = new THREE.Matrix4();
  if (hipsP && neckP && lL && lR) {
    const up = neckP.clone().sub(hipsP).normalize();
    const left = lL.clone().sub(lR);
    left.addScaledVector(up, -left.dot(up)).normalize();
    const front = new THREE.Vector3().crossVectors(left, up).normalize();
    // Badan dianggap tegak: ruang badan = model diputar agar Y = atas, Z = depan (asal tetap di asal model).
    basis.makeBasis(left, up, front);
  }
  const bodyToWorld = model.matrixWorld.clone().multiply(basis);
  const modelInv = bodyToWorld.clone().invert();
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.visible && m.skeleton) meshes.push(m);
  });
  for (const m of meshes) m.skeleton.update();
  const byName = new Map<string, THREE.Bone>();
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone && !byName.has(o.name)) byName.set(o.name, o as THREE.Bone);
  });
  const cache = new Map<string, BoneRef | null>();
  const bone = (name: string): BoneRef | null => {
    if (cache.has(name)) return cache.get(name)!;
    const b = byName.get(name);
    const out = b
      ? {
          bone: b,
          inv: b.matrixWorld.clone().invert().multiply(bodyToWorld),
          pos: b.getWorldPosition(new THREE.Vector3()).applyMatrix4(modelInv),
        }
      : null;
    cache.set(name, out);
    return out;
  };
  /** Titik mesh (sudah di-skin) yang dominan ke tulang `names`, di ruang model. */
  const points = (names: string[], limit = 2500) => {
    const out: THREE.Vector3[] = [];
    for (const m of meshes) {
      const ids = names.map((n) => m.skeleton.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0);
      if (!ids.length) continue;
      const g = m.geometry;
      const J = g.attributes.skinIndex;
      const W = g.attributes.skinWeight;
      const P = g.attributes.position;
      if (!J || !W || !P) continue;
      const toModel = modelInv.clone().multiply(m.matrixWorld);
      const step = Math.max(1, Math.floor(P.count / 5000));
      for (let k = 0; k < P.count; k += step) {
        let w = 0;
        for (let c = 0; c < 4; c++) if (ids.includes(J.getComponent(k, c))) w += W.getComponent(k, c);
        if (w > 0.5) out.push(m.getVertexPosition(k, new THREE.Vector3()).applyMatrix4(toModel));
      }
    }
    if (out.length > limit) {
      const s = out.length / limit;
      return Array.from({ length: limit }, (_, i) => out[Math.floor(i * s)]);
    }
    return out;
  };
  return { bone, points };
}

/** Jari-jari anggota badan (persentil 85) di sekitar sumbu a→b. */
function limbRadius(pts: THREE.Vector3[], a: THREE.Vector3, b: THREE.Vector3, fallback: number) {
  if (pts.length < 10) return fallback;
  const d = b.clone().sub(a).normalize();
  const r = pts
    .map((p) => {
      const v = p.clone().sub(a);
      return v.sub(d.clone().multiplyScalar(v.dot(d))).length();
    })
    .sort((x, y) => x - y);
  return r[Math.floor(r.length * 0.85)] || fallback;
}

type Anims = ((t: number) => void)[];

// ------------------------------------------------------------------ Potongan armor
/** Sabaton: pelindung punggung kaki bersegmen (lokal: Y = ke ujung jari, +Z = atas punggung kaki). */
function buildSabaton(k: Kit, R: number, L: number) {
  const g = new THREE.Group();
  const n = k.tier === 0 ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = Math.min(1, (i + 1) / n + 0.06);
    g.add(mesh(lathe([[R * (1.0 - a * 0.35) * 1.06, a * L], [R * (1.0 - b * 0.35), b * L]], -1.5, 3.0, 16), i % 2 && k.tier >= 2 ? k.trim : k.base));
  }
  g.add(mesh(spikeGeo(R * 0.45, R * (k.tier === 3 ? 1.4 : 0.8), V(0, 1, 0.15), V(0, L, R * 0.2)).scale(1, 1, 0.55), k.tier >= 2 ? k.trim : k.base));
  return g;
}

// ------------------------------------------------------------------ Gerak tubuh (untuk kain & sayap)
interface Motion {
  t: number;
  /** Detik sejak frame sebelumnya (0 di frame pertama). */
  dt: number;
  /** Kecepatan badan dalam "tinggi badan per detik" (jalan ±0,8, lari ±3). */
  speed: number;
}

// ------------------------------------------------------------------ Sayap Seraphim (sesuai ikon)
/**
 * Sayap malaikat berbulu indigo gelap dengan tepi bercahaya ungu muda. Tulang sayap dua ruas
 * (bahu → pergelangan) sehingga sayap menekuk saat mengepak; kepakan asimetris (turun cepat, naik pelan),
 * bulu primer mengembang/menutup dengan jeda, dan sayap terlipat ke belakang saat berlari.
 */
function buildWings(u: number, motion: Motion, anims: Anims, mats: THREE.Material[]) {
  const root = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.08, roughness: 0.62, emissive: "#2e1065", emissiveIntensity: 0.5, side: THREE.DoubleSide });
  // Tepi bercahaya: sebidang dengan bulu tapi kedalamannya didorong ke belakang (polygonOffset) → hanya
  // pinggiran di luar siluet bulu yang terlihat, dari depan maupun belakang.
  const rimMat = new THREE.MeshBasicMaterial({
    color: "#d8b4fe",
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 8,
  });
  const boneMat = emissive("#c084fc", 1.6);
  mats.push(featherMat, rimMat, boneMat);
  const cRoot = new THREE.Color("#0c0a24");
  const cMid = new THREE.Color("#28236b");
  const cTip = new THREE.Color("#6b5bd6");
  /** Bulu membulat sepanjang +Y (akar di 0). `rim` = siluet sedikit lebih besar untuk tepi bercahaya. */
  const featherShape = (len: number, w: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.bezierCurveTo(w * 0.95, len * 0.12, w * 0.8, len * 0.82, w * 0.05, len);
    sh.bezierCurveTo(-w * 0.35, len * 0.9, -w * 0.6, len * 0.25, 0, 0);
    return sh;
  };
  const featherGeo = (len: number, w: number, s: number) => {
    const geo = new THREE.ShapeGeometry(featherShape(len, w), 8);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / len));
      if (t < 0.55) c.copy(cRoot).lerp(cMid, t / 0.55);
      else c.copy(cMid).lerp(cTip, (t - 0.55) / 0.45);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (s < 0) geo.scale(-1, 1, 1);
    return geo;
  };
  const rimGeo = (len: number, w: number, s: number) => {
    const geo = new THREE.ShapeGeometry(featherShape(len * 1.07, w * 1.22), 8).translate(0, -len * 0.02, 0);
    if (s < 0) geo.scale(-1, 1, 1);
    return geo;
  };
  const sparkles: THREE.Sprite[] = [];
  root.scale.setScalar(1.35); // sebesar ikon: menjulang di atas bahu
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    root.add(shoulder);
    const E = V(s * 0.16 * u, 0.2 * u, -0.02 * u); // pergelangan (lokal bahu)
    const T = V(s * 0.27 * u, 0.07 * u, -0.03 * u); // ujung (lokal pergelangan)
    const hand = new THREE.Group();
    hand.position.copy(E);
    shoulder.add(hand);
    shoulder.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(), V(s * 0.05 * u, 0.15 * u, -0.01 * u), E), 12, 0.009 * u, 6, false), boneMat));
    hand.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(), V(s * 0.14 * u, 0.08 * u, -0.015 * u), T), 12, 0.007 * u, 6, false), boneMat));
    const feathers: { pivot: THREE.Group; rest: number; f: number; spread: number; i: number }[] = [];
    const add = (parent: THREE.Group, at: THREE.Vector3, deg: number, len: number, w: number, z: number, f: number, spread: number, order: number) => {
      const th = THREE.MathUtils.degToRad(deg);
      const pivot = new THREE.Group();
      pivot.position.copy(at).add(V(0, 0, z));
      const rest = Math.atan2(-s * Math.cos(th), Math.sin(th));
      pivot.rotation.z = rest;
      const m = new THREE.Mesh(featherGeo(len, w, s), featherMat);
      m.renderOrder = order;
      const r = new THREE.Mesh(rimGeo(len, w, s), rimMat);
      r.renderOrder = order - 1;
      pivot.add(r, m);
      parent.add(pivot);
      feathers.push({ pivot, rest, f, spread, i: feathers.length });
    };
    // Primer: menjuntai dari ruas luar, makin ke ujung makin panjang & mengarah ke luar.
    for (let i = 0; i < 8; i++) {
      const f = i / 7;
      add(hand, T.clone().multiplyScalar(0.12 + 0.88 * f), -78 + 64 * f, (0.29 + 0.17 * f) * u, 0.058 * u, 0, f, 0.09, 4);
    }
    // Sekunder: menjuntai ke bawah dari ruas dalam.
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      add(shoulder, E.clone().multiplyScalar(0.22 + 0.78 * f), -100 + 18 * f, (0.19 + 0.08 * f) * u, 0.05 * u, 0.005 * u, f * 0.5, 0.05, 5);
    }
    // Bulu penutup (covert) dua baris + bulu kecil di tepi atas.
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      add(shoulder, E.clone().multiplyScalar(0.2 + 0.8 * f).add(V(0, -0.02 * u, 0)), -96 + 14 * f, 0.12 * u, 0.045 * u, 0.01 * u, f * 0.5, 0.03, 6);
      add(hand, T.clone().multiplyScalar(0.05 + 0.75 * f).add(V(0, -0.02 * u, 0)), -72 + 46 * f, (0.13 + 0.03 * f) * u, 0.045 * u, 0.01 * u, 0.5 + f * 0.5, 0.04, 6);
    }
    for (let i = 0; i < 7; i++) {
      const f = i / 6;
      const at = f < 0.5 ? E.clone().multiplyScalar(0.3 + f * 1.4) : E.clone().add(T.clone().multiplyScalar((f - 0.5) * 1.4));
      add(f < 0.5 ? shoulder : hand, f < 0.5 ? at : at.sub(E), -90 + 55 * f, 0.07 * u, 0.04 * u, 0.015 * u, f, 0.02, 7);
    }
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(spriteMat(i % 2 ? "#ffffff" : "#e9d5ff", 0));
      sp.userData.s = s;
      sp.userData.seed = Math.random() * 10;
      root.add(sp);
      sparkles.push(sp);
      mats.push(sp.material);
    }
    let phase = s > 0 ? 0 : 0;
    let k = 0;
    anims.push((t) => {
      const dt = motion.dt;
      // Lari → sayap terlipat ke belakang, kepakan lebih cepat & kecil.
      k += (Math.min(1, motion.speed / 2.5) - k) * Math.min(1, dt * 3);
      phase += dt * (1.6 + k * 1.8);
      const flap = Math.sin(phase) + 0.25 * Math.sin(phase * 2); // turun cepat, naik pelan
      const amp = 1 - 0.55 * k;
      const lag = Math.sin(phase - 0.9);
      shoulder.rotation.set(0.06 * flap * amp, s * (0.32 + k * 0.75 + 0.12 * flap * amp), s * (0.2 * flap * amp - k * 0.12));
      hand.rotation.set(0, s * (0.18 * lag * amp + k * 0.35), s * (0.3 * lag * amp - k * 0.25));
      for (const fe of feathers) fe.pivot.rotation.z = fe.rest + s * fe.spread * Math.sin(phase - 1.1 - fe.f * 0.8) * amp + Math.sin(t * 10 + fe.i * 1.7) * 0.01;
    });
  }
  anims.push((t) => {
    rimMat.opacity = 0.75 + Math.sin(t * 2.2) * 0.18;
    for (const sp of sparkles) {
      const seed = sp.userData.seed as number;
      const cyc = (t * 0.5 + seed) % 1;
      if (cyc < 0.02) sp.position.set((sp.userData.s as number) * (0.1 + Math.random() * 0.35) * u, (Math.random() * 0.45 - 0.15) * u, -0.04 * u);
      sp.scale.setScalar(0.035 * u * Math.sin(cyc * Math.PI));
      (sp.material as THREE.SpriteMaterial).opacity = Math.sin(cyc * Math.PI);
    }
  });
  return root;
}

// ------------------------------------------------------------------ Kain (jubah & tabard) — simulasi Verlet
/** Tekstur kain dengan lipatan, tepi emas & bordir api (seperti ikon cloak). */
function clothTexture(base: string, gold: string, emblem: boolean) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 512);
  // Lipatan vertikal.
  for (let i = 0; i < 7; i++) {
    const x = 18 + i * 37;
    const gr = g.createLinearGradient(x - 18, 0, x + 18, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(0.5, "rgba(0,0,0,0.28)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(x - 18, 0, 36, 512);
  }
  const shade = g.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "rgba(0,0,0,0.35)");
  shade.addColorStop(0.3, "rgba(0,0,0,0)");
  g.fillStyle = shade;
  g.fillRect(0, 0, 256, 512);
  // Tepi emas.
  g.strokeStyle = gold;
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(9, 0);
  g.lineTo(9, 503);
  g.lineTo(247, 503);
  g.lineTo(247, 0);
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(20, 0);
  g.lineTo(20, 490);
  g.lineTo(236, 490);
  g.lineTo(236, 0);
  g.stroke();
  // Bordir api di bawah & sulur di sisi.
  g.fillStyle = gold;
  for (let i = 0; i < 6; i++) {
    const x = 34 + i * 38;
    const h = 46 + ((i * 37) % 30);
    g.beginPath();
    g.moveTo(x - 13, 486);
    g.quadraticCurveTo(x - 16, 486 - h * 0.5, x - 2, 486 - h);
    g.quadraticCurveTo(x + 2, 486 - h * 0.55, x + 13, 486);
    g.closePath();
    g.fill();
    g.fillStyle = base;
    g.beginPath();
    g.moveTo(x - 6, 486);
    g.quadraticCurveTo(x - 7, 486 - h * 0.3, x - 1, 486 - h * 0.55);
    g.quadraticCurveTo(x + 1, 486 - h * 0.3, x + 6, 486);
    g.closePath();
    g.fill();
    g.fillStyle = gold;
  }
  g.lineWidth = 3;
  for (const x of [30, 226]) {
    for (let y = 60; y < 440; y += 75) {
      g.beginPath();
      g.arc(x + (x < 128 ? 8 : -8), y, 10, x < 128 ? Math.PI * 0.5 : -Math.PI * 0.5, x < 128 ? Math.PI * 1.9 : Math.PI * 0.9);
      g.stroke();
    }
  }
  if (emblem) {
    // Lambang berlian di tengah (tabard).
    g.beginPath();
    g.moveTo(128, 120);
    g.lineTo(158, 170);
    g.lineTo(128, 220);
    g.lineTo(98, 170);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(128, 140);
    g.lineTo(146, 170);
    g.lineTo(128, 200);
    g.lineTo(110, 170);
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Kain tergantung dari baris atas (dipin ke grup induk), disimulasikan di ruang dunia: gravitasi, angin
 * berembus, inersia saat badan bergerak/berputar, dan tidak menembus badan (bidang batas di lokal grup).
 * `side` −1 = di belakang badan (jubah), +1 = di depan (tabard).
 */
function buildCloth(
  o: { W: number; L: number; cols: number; rows: number; side: 1 | -1; u: number; flare: number; outer: THREE.Material; lining: THREE.Material; limit?: (yLocal: number) => number },
  motion: Motion,
  anims: Anims,
) {
  const { W, L, cols, rows, side, u } = o;
  const geo = new THREE.PlaneGeometry(W, L, cols, rows).translate(0, -L / 2, 0);
  const pos = geo.attributes.position;
  const n = pos.count;
  const rest = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.min(1, Math.max(0, -y / L));
    rest[i * 3] = x * (1 + t * 0.22);
    rest[i * 3 + 1] = y;
    rest[i * 3 + 2] = side * (0.008 * u + t * t * o.flare * u + Math.abs(x / W) * 0.02 * u * side * -1);
  }
  pos.array.set(rest);
  geo.computeVertexNormals();
  const row = (i: number) => Math.floor(i / (cols + 1));
  // Pegas: struktural, geser (diagonal) & lentur (lompat 2 baris).
  const edges: number[] = [];
  const idx = (r: number, c: number) => r * (cols + 1) + c;
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      if (c < cols) edges.push(idx(r, c), idx(r, c + 1));
      if (r < rows) edges.push(idx(r, c), idx(r + 1, c));
      if (r < rows && c < cols) edges.push(idx(r, c), idx(r + 1, c + 1), idx(r, c + 1), idx(r + 1, c));
      if (r < rows - 1) edges.push(idx(r, c), idx(r + 2, c));
    }
  const restLen = new Float32Array(edges.length / 2);
  for (let e = 0; e < restLen.length; e++) {
    const a = edges[e * 2] * 3;
    const b = edges[e * 2 + 1] * 3;
    restLen[e] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]);
  }
  const P = new Float32Array(n * 3);
  const Q = new Float32Array(n * 3);
  let ready = false;
  const g = new THREE.Group();
  const m1 = mesh(geo, o.outer);
  const m2 = mesh(geo, o.lining);
  m1.frustumCulled = false;
  m2.frustumCulled = false;
  g.add(m1, m2);
  const M = new THREE.Matrix4();
  const Mi = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const wind = new THREE.Vector3();
  const pin = (i: number) => {
    v.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(M);
    P[i * 3] = Q[i * 3] = v.x;
    P[i * 3 + 1] = Q[i * 3 + 1] = v.y;
    P[i * 3 + 2] = Q[i * 3 + 2] = v.z;
  };
  anims.push((t) => {
    const dt = Math.min(motion.dt, 1 / 30);
    g.updateWorldMatrix(true, false);
    M.copy(g.matrixWorld);
    Mi.copy(M).invert();
    const s = M.getMaxScaleOnAxis();
    // Awal atau teleport → kembali ke bentuk diam.
    v.set(rest[0], rest[1], rest[2]).applyMatrix4(M);
    if (!ready || Math.hypot(v.x - P[0], v.y - P[1], v.z - P[2]) > L * s * 1.5) {
      for (let i = 0; i < n; i++) pin(i);
      ready = true;
    }
    if (dt <= 0) return;
    // Gravitasi + angin berembus (arah keluar dari badan, sedikit menyamping).
    const gy = -9.8 * s * 0.9;
    wind.set(Math.sin(t * 0.5) * 0.35, 0.05, side).transformDirection(M);
    const ws = s * (1.3 + Math.sin(t * 1.3) * 0.9);
    // Redaman udara + tarikan lemah ke bentuk jatuh alami → berayun hidup tapi tidak terlempar jauh.
    const damp = Math.pow(0.9, dt * 60 * 0.35);
    const dt2 = dt * dt;
    const maxStep = L * s * 0.08;
    for (let i = 0; i < n; i++) {
      const r = row(i);
      if (r === 0) {
        pin(i);
        continue;
      }
      const c = i % (cols + 1);
      const tt = r / rows;
      const gust = ws * tt * (0.55 + 0.45 * Math.sin(t * 2.4 + r * 0.45 + c * 0.7));
      const a = i * 3;
      const x = P[a];
      const y = P[a + 1];
      const z = P[a + 2];
      v.set(rest[a], rest[a + 1], rest[a + 2]).applyMatrix4(M);
      const kr = 7 * (0.35 + 0.65 * tt);
      let vx = (x - Q[a]) * damp + (wind.x * gust + (v.x - x) * kr) * dt2;
      let vy = (y - Q[a + 1]) * damp + (gy + wind.y * gust + (v.y - y) * kr) * dt2;
      let vz = (z - Q[a + 2]) * damp + (wind.z * gust + (v.z - z) * kr) * dt2;
      const step = Math.hypot(vx, vy, vz);
      if (step > maxStep) {
        const f = maxStep / step;
        vx *= f;
        vy *= f;
        vz *= f;
      }
      P[a] = x + vx;
      P[a + 1] = y + vy;
      P[a + 2] = z + vz;
      Q[a] = x;
      Q[a + 1] = y;
      Q[a + 2] = z;
    }
    // Pegas.
    for (let it = 0; it < 4; it++) {
      for (let e = 0; e < restLen.length; e++) {
        const ia = edges[e * 2];
        const ib = edges[e * 2 + 1];
        const a = ia * 3;
        const b = ib * 3;
        const dx = P[b] - P[a];
        const dy = P[b + 1] - P[a + 1];
        const dz = P[b + 2] - P[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = (d - restLen[e] * s) / d;
        const wa = row(ia) === 0 ? 0 : 1;
        const wb = row(ib) === 0 ? 0 : 1;
        const sum = wa + wb;
        if (!sum) continue;
        const ka = (wa / sum) * diff;
        const kb = (wb / sum) * diff;
        P[a] += dx * ka;
        P[a + 1] += dy * ka;
        P[a + 2] += dz * ka;
        P[b] -= dx * kb;
        P[b + 1] -= dy * kb;
        P[b + 2] -= dz * kb;
      }
    }
    // Tidak menembus badan & tulis ke geometri (lokal).
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      v.set(P[a], P[a + 1], P[a + 2]).applyMatrix4(Mi);
      const tt = row(i) / rows;
      let lim = side * (0.004 * u + tt * (side < 0 ? 0.035 : 0.02) * u);
      // Lekuk badan (pinggul, bokong, paha) → kain tetap di luar permukaan.
      const body = o.limit ? o.limit(v.y) : NaN;
      if (!Number.isNaN(body)) lim = side < 0 ? Math.min(lim, body) : Math.max(lim, body);
      if (row(i) > 0 && (side < 0 ? v.z > lim : v.z < lim)) {
        v.z = lim;
        if (v.y > 0) v.y = 0;
        const w = v.clone().applyMatrix4(M);
        P[a] = w.x;
        P[a + 1] = w.y;
        P[a + 2] = w.z;
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return g;
}

// ------------------------------------------------------------------ Pemasang gear tubuh
export function dressGear(model: THREE.Object3D, look: GearLook | null | undefined, opts: GearVisualOptions = {}): GearDress {
  const mounts: THREE.Object3D[] = [];
  const anims: Anims = [];
  const hidden: THREE.Object3D[] = [];
  const mats: THREE.Material[] = [];
  const disposables: { dispose(): void }[] = [];
  const motion: Motion = { t: 0, dt: 0, speed: 0 };
  const empty: GearDress = { update: () => undefined, dispose: () => undefined };
  if (!look) return empty;
  const body = bodyOf(model);
  const spine2 = body.bone("Spine2");
  const head = body.bone("Head");
  if (!spine2 || !head) return empty;

  // Skala & ukuran badan.
  const neck = body.bone("Neck")?.pos ?? head.pos;
  const footL = body.bone("LeftFoot")?.pos;
  const H = Math.max(0.5, head.pos.y - (footL?.y ?? head.pos.y - 1.5)) * 1.08;
  const u = H / 1.75;
  const torsoPts = body.points(["Spine1", "Spine2"]);
  const tb = new THREE.Box3().setFromPoints(torsoPts.length ? torsoPts : [spine2.pos]);
  const cx = (tb.min.x + tb.max.x) / 2;
  const cz = (tb.min.z + tb.max.z) / 2;
  const halfW = Math.max(0.12 * u, (tb.max.x - tb.min.x) / 2);
  const halfD = Math.max(0.09 * u, (tb.max.z - tb.min.z) / 2);
  const back = tb.min.z;
  const spine1 = body.bone("Spine1")?.pos ?? spine2.pos.clone().setY(spine2.pos.y - 0.12 * u);
  const spine = body.bone("Spine")?.pos ?? spine1.clone().setY(spine1.y - 0.1 * u);
  const knee = body.bone("LeftLeg")?.pos ?? spine.clone().setY(spine.y - 0.5 * u);
  const chestY = spine1.y + (neck.y - spine1.y) * 0.55;

  // ---- Irisan badan + baju per ketinggian → gear dipasang presisi di luar permukaan (tidak menembus).
  const gap = 0.012 * u;
  // Kaus/tunik di perut sering terikat ke Hips atau paha (UpLeg) → ikut diukur.
  const torsoAll = body.points(["Hips", "Spine", "Spine1", "Spine2", "LeftUpLeg", "RightUpLeg"], 9000);
  const yLo = spine.y - 0.14 * u;
  const yHi = neck.y + 0.03 * u;
  const BINS = 28;
  const binH = (yHi - yLo) / BINS;
  const bx = new Float32Array(BINS).fill(-1);
  const bzf = new Float32Array(BINS).fill(-1);
  const bzb = new Float32Array(BINS).fill(-1);
  for (const p of torsoAll) {
    const i = Math.floor((p.y - yLo) / binH);
    if (i < 0 || i >= BINS) continue;
    bx[i] = Math.max(bx[i], Math.abs(p.x - cx));
    bzf[i] = Math.max(bzf[i], p.z - cz);
    bzb[i] = Math.max(bzb[i], cz - p.z);
  }
  /** Isi irisan kosong dari tetangga terdekat lalu ambil maksimum 3 irisan (aman ke atas & bawah). */
  const settle = (arr: Float32Array, fallback: number) => {
    for (let i = 0; i < BINS; i++)
      if (arr[i] < 0) {
        let best = fallback;
        for (let d = 1; d < BINS; d++) {
          if (i - d >= 0 && arr[i - d] >= 0) {
            best = arr[i - d];
            break;
          }
          if (i + d < BINS && arr[i + d] >= 0) {
            best = arr[i + d];
            break;
          }
        }
        arr[i] = best;
      }
    const src = Float32Array.from(arr);
    for (let i = 0; i < BINS; i++) arr[i] = Math.max(src[Math.max(0, i - 1)], src[i], src[Math.min(BINS - 1, i + 1)]);
  };
  settle(bx, halfW);
  settle(bzf, halfD);
  settle(bzb, halfD);
  const slice = (arr: Float32Array, y: number) => arr[Math.min(BINS - 1, Math.max(0, Math.floor((y - yLo) / binH)))];
  const rx = (y: number) => slice(bx, y) + gap;
  const rzF = (y: number) => slice(bzf, y) + gap;
  const rzB = (y: number) => slice(bzb, y) + gap;
  /** Bentuk lathe satuan (r ≈ 1) → menempel di luar badan pada tiap ketinggian (yBase + y lokal). */
  const fitTorso = (geo: THREE.BufferGeometry, yBase: number) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const yy = p.getY(i) + yBase;
      const z = p.getZ(i);
      p.setXYZ(i, cx + p.getX(i) * rx(yy), yy, cz + z * (z >= 0 ? rzF(yy) : rzB(yy)));
    }
    geo.computeVertexNormals();
    return geo;
  };
  /** Jari-jari anggota badan (persentil 97 per irisan) dari `a` (t = 0) ke `b` (t = 1), + celah. */
  const limbFit = (bones: string[], a: THREE.Vector3, b: THREE.Vector3, fallback: number) => {
    const pts = body.points(bones, 4000);
    const L = a.distanceTo(b) || 1;
    const d = b.clone().sub(a).divideScalar(L);
    const N = 10;
    const lists: number[][] = Array.from({ length: N }, () => []);
    const v = new THREE.Vector3();
    for (const p of pts) {
      v.subVectors(p, a);
      const along = v.dot(d);
      const t = along / L;
      if (t < -0.05 || t > 1.05) continue;
      lists[Math.min(N - 1, Math.max(0, Math.floor(t * N)))].push(v.addScaledVector(d, -along).length());
    }
    const r = lists.map((l) => (l.length ? l.sort((x, y) => x - y)[Math.floor(l.length * 0.97)] : -1));
    for (let i = 0; i < N; i++) if (r[i] < 0) r[i] = fallback;
    const sm = r.map((_, i) => Math.max(r[Math.max(0, i - 1)], r[i], r[Math.min(N - 1, i + 1)]));
    return (t: number) => {
      const f = Math.min(N - 1, Math.max(0, t * N - 0.5));
      const i = Math.floor(f);
      const j = Math.min(N - 1, i + 1);
      return sm[i] + (sm[j] - sm[i]) * (f - i) + gap * 0.7;
    };
  };
  /** Batas z kain per ketinggian (ruang model): belakang = z minimum badan, depan = z maksimum. */
  const surfaceZ = (bones: string[], xHalf: number, front: boolean) => {
    const pts = body.points(bones, 6000);
    const lo = (knee.y - 0.1 * u);
    const hi = neck.y + 0.05 * u;
    const N = 30;
    const h = (hi - lo) / N;
    const arr = new Float32Array(N).fill(NaN);
    for (const p of pts) {
      if (Math.abs(p.x - cx) > xHalf) continue;
      const i = Math.floor((p.y - lo) / h);
      if (i < 0 || i >= N) continue;
      arr[i] = Number.isNaN(arr[i]) ? p.z : front ? Math.max(arr[i], p.z) : Math.min(arr[i], p.z);
    }
    return (y: number) => {
      const i = Math.min(N - 1, Math.max(0, Math.floor((y - lo) / h)));
      let z = NaN;
      for (let d = -1; d <= 1; d++) {
        const q = arr[Math.min(N - 1, Math.max(0, i + d))];
        if (!Number.isNaN(q)) z = Number.isNaN(z) ? q : front ? Math.max(z, q) : Math.min(z, q);
      }
      return z;
    };
  };

  /** Pasang objek (koordinat ruang model) ke tulang. */
  const mount = (ref: BoneRef | null, ...objs: THREE.Object3D[]) => {
    if (!ref || !objs.length) return null;
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.copy(ref.inv);
    g.name = "gear:mount";
    g.add(...objs);
    ref.bone.add(g);
    mounts.push(g);
    return g;
  };
  const light = (color: string, intensity: number, dist: number, at: THREE.Vector3) => {
    if (!opts.lights) return null;
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.copy(at);
    return l;
  };

  // ---- Shrink-wrap: permukaan badan+baju diukur per (panjang × sudut) di sekitar sumbu tulang, lalu
  // plat dibentuk tepat di luar permukaan itu (+ celah tipis) → bentuk gear mengikuti karakter persis.
  interface WrapFrame {
    o: THREE.Vector3;
    ax: THREE.Vector3;
    ref: THREE.Vector3;
    side: THREE.Vector3;
    len: number;
  }
  interface WrapGrid {
    f: WrapFrame;
    t0: number;
    t1: number;
    a0: number;
    a1: number;
    nT: number;
    nA: number;
    r: Float32Array;
  }
  const frameOf = (o: THREE.Vector3, end: THREE.Vector3, refHint: THREE.Vector3): WrapFrame => {
    const ax = end.clone().sub(o);
    const len = ax.length() || 1e-3;
    ax.divideScalar(len);
    const ref = refHint.clone().addScaledVector(ax, -refHint.dot(ax));
    if (ref.lengthSq() < 1e-8) ref.set(1, 0, 0).addScaledVector(ax, -ax.x);
    ref.normalize();
    return { o: o.clone(), ax, ref, side: new THREE.Vector3().crossVectors(ax, ref), len };
  };
  /** Sudut arah dunia `d` di bidang tegak lurus sumbu. */
  const angleOf = (f: WrapFrame, d: THREE.Vector3) => Math.atan2(d.dot(f.side), d.dot(f.ref));
  const wrapGrid = (pts: THREE.Vector3[], f: WrapFrame, t0: number, t1: number, a0: number, a1: number, nT: number, nA: number, maxR: number, fallback: number): WrapGrid => {
    const r = new Float32Array(nT * nA).fill(-1);
    const mid = (a0 + a1) / 2;
    const dT = (t1 - t0) / nT;
    const dA = (a1 - a0) / nA;
    const v = new THREE.Vector3();
    for (const p of pts) {
      v.subVectors(p, f.o);
      const t = v.dot(f.ax) / f.len;
      if (t < t0 - dT || t > t1 + dT) continue;
      const x = v.dot(f.ref);
      const y = v.dot(f.side);
      const rad = Math.hypot(x, y);
      if (rad > maxR) continue;
      let d = Math.atan2(y, x) - mid;
      d = ((((d + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      const a = mid + d;
      if (a < a0 - dA || a > a1 + dA) continue;
      const i = Math.min(nT - 1, Math.max(0, Math.floor((t - t0) / dT)));
      const j = Math.min(nA - 1, Math.max(0, Math.floor((a - a0) / dA)));
      r[i * nA + j] = Math.max(r[i * nA + j], rad);
    }
    // Sel kosong → isi dari tetangga (maksimum), sisanya fallback.
    for (let pass = 0; pass < 24; pass++) {
      let left = 0;
      const src = Float32Array.from(r);
      for (let i = 0; i < nT; i++)
        for (let j = 0; j < nA; j++) {
          if (src[i * nA + j] >= 0) continue;
          let best = -1;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ii = i + di;
            const jj = j + dj;
            if (ii >= 0 && ii < nT && jj >= 0 && jj < nA) best = Math.max(best, src[ii * nA + jj]);
          }
          if (best >= 0) r[i * nA + j] = best;
          else left++;
        }
      if (!left) break;
    }
    for (let k = 0; k < r.length; k++) if (r[k] < 0) r[k] = fallback;
    // Halus tapi tidak pernah masuk ke dalam: maksimum 3×3 lalu rata-rata, tetap ≥ nilai asli.
    const mx = new Float32Array(r.length);
    for (let i = 0; i < nT; i++)
      for (let j = 0; j < nA; j++) {
        let m = 0;
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const ii = Math.min(nT - 1, Math.max(0, i + di));
            const jj = Math.min(nA - 1, Math.max(0, j + dj));
            m = Math.max(m, r[ii * nA + jj]);
          }
        mx[i * nA + j] = m;
      }
    const out = new Float32Array(r.length);
    for (let i = 0; i < nT; i++)
      for (let j = 0; j < nA; j++) {
        let s = 0;
        let c = 0;
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const ii = i + di;
            const jj = j + dj;
            if (ii < 0 || ii >= nT || jj < 0 || jj >= nA) continue;
            s += mx[ii * nA + jj];
            c++;
          }
        out[i * nA + j] = Math.max(r[i * nA + j], (mx[i * nA + j] + s / c) / 2);
      }
    return { f, t0, t1, a0, a1, nT, nA, r: out };
  };
  /** Jari-jari permukaan (bilinear di pusat sel). */
  const radiusAt = (g: WrapGrid, t: number, a: number) => {
    const fi = Math.min(g.nT - 1, Math.max(0, ((t - g.t0) / (g.t1 - g.t0)) * g.nT - 0.5));
    const fj = Math.min(g.nA - 1, Math.max(0, ((a - g.a0) / (g.a1 - g.a0)) * g.nA - 0.5));
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const i2 = Math.min(g.nT - 1, i + 1);
    const j2 = Math.min(g.nA - 1, j + 1);
    const u1 = fi - i;
    const v1 = fj - j;
    const r00 = g.r[i * g.nA + j];
    const r01 = g.r[i * g.nA + j2];
    const r10 = g.r[i2 * g.nA + j];
    const r11 = g.r[i2 * g.nA + j2];
    return (r00 * (1 - v1) + r01 * v1) * (1 - u1) + (r10 * (1 - v1) + r11 * v1) * u1;
  };
  const radial = (f: WrapFrame, a: number) => f.ref.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a));
  const surf = (g: WrapGrid, t: number, a: number, off: number) =>
    g.f.o
      .clone()
      .addScaledVector(g.f.ax, t * g.f.len)
      .addScaledVector(radial(g.f, a), radiusAt(g, t, a) + off);
  /** Cangkang plat di antara (t0..t1, a0..a1); `off(s)` = jarak dari permukaan, s = 0 (tepi t0) … 1 (tepi t1). */
  const shellGeo = (g: WrapGrid, t0: number, t1: number, a0: number, a1: number, off: (s: number) => number, segT = 8, segA = 22) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segT; i++) {
      const s = i / segT;
      const t = t0 + (t1 - t0) * s;
      for (let j = 0; j <= segA; j++) {
        const p = surf(g, t, a0 + ((a1 - a0) * j) / segA, off(s));
        pos.push(p.x, p.y, p.z);
      }
    }
    for (let i = 0; i < segT; i++)
      for (let j = 0; j < segA; j++) {
        const a = i * (segA + 1) + j;
        const b = a + segA + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  /** Pinggiran (trim/rune) berbentuk tabung mengikuti permukaan di panjang t. */
  const rimGeo = (g: WrapGrid, t: number, a0: number, a1: number, off: number, tube: number) => {
    const n = 18;
    const pts = Array.from({ length: n + 1 }, (_, j) => surf(g, t, a0 + ((a1 - a0) * j) / n, off));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, tube, 5, false);
  };
  /** Garis memanjang (rune) di sudut a dari t0 ke t1. */
  const lineGeo = (g: WrapGrid, a: number, t0: number, t1: number, off: number, tube: number) => {
    const n = 12;
    const pts = Array.from({ length: n + 1 }, (_, i) => surf(g, t0 + ((t1 - t0) * i) / n, a, off));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, tube, 5, false);
  };

  /** Pauldron shrink-wrap: kubah + lames bertingkat mengikuti bahu & lengan atas karakter. */
  const wrapPauldron = (k: Kit, side: "Left" | "Right") => {
    const arm = body.bone(`${side}Arm`);
    const fore = body.bone(`${side}ForeArm`);
    if (!arm || !fore) return;
    const f = frameOf(arm.pos, fore.pos, V(0, 1, 0)); // a = 0 → sisi atas bahu
    const fb = limbRadius(body.points([`${side}Arm`]), arm.pos, fore.pos, 0.05 * u);
    const g = wrapGrid(body.points([`${side}Arm`, `${side}Shoulder`], 5000), f, -0.34, 0.46, -2.15, 2.15, 12, 18, 0.24 * u, fb);
    const outDir = V(arm.pos.x - cx, 0, 0).normalize();
    const aOut = angleOf(f, outDir);
    const A0 = -2.05;
    const A1 = 2.05;
    const lames = k.tier === 0 ? [[-0.3, 0.14]] : k.tier === 1 ? [[-0.3, 0.12], [0.08, 0.26]] : [[-0.3, 0.1], [0.06, 0.22], [0.18, 0.36]];
    const objs: THREE.Object3D[] = [];
    lames.forEach(([t0, t1], i) => {
      const base = gap + i * 0.007 * u;
      const off = (s: number) => base + s * 0.008 * u; // tepi bawah sedikit melebar
      objs.push(mesh(shellGeo(g, t0, t1, A0 + i * 0.12, A1 - i * 0.12, off), i % 2 && k.tier >= 2 ? k.trim : k.base));
      if (k.tier >= 1) objs.push(mesh(rimGeo(g, t1, A0 + i * 0.12, A1 - i * 0.12, base + 0.009 * u, 0.0045 * u), k.trim));
    });
    objs.push(mesh(rimGeo(g, -0.3, A0, A1, gap + 0.001 * u, 0.004 * u), k.trim));
    if (k.glow) objs.push(mesh(rimGeo(g, -0.1, A0 + 0.5, A1 - 0.5, gap + 0.004 * u, 0.0022 * u), k.glow));
    if (k.tier >= 2) {
      const n = k.tier === 3 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const t = -0.18 + i * 0.12;
        const a = (aOut > 0 ? 1 : -1) * 0.35 * i;
        const p = surf(g, t, a, gap + 0.006 * u);
        const dir = radial(f, a).add(outDir.clone().multiplyScalar(0.45)).add(V(0, 0.5, 0));
        objs.push(mesh(spikeGeo(0.009 * u, (k.tier === 3 ? 0.075 - i * 0.012 : 0.045) * u, dir, p), k.tier === 3 ? k.trim : k.base));
      }
    }
    if (k.tier >= 2) {
      // Medali bundar di sisi luar bahu (seperti ikon).
      const p = surf(g, 0.02, aOut, gap + 0.012 * u);
      const n = radial(f, aOut);
      const medal = mesh(new THREE.TorusGeometry(0.018 * u, 0.005 * u, 8, 24), k.trim);
      medal.position.copy(p);
      medal.lookAt(p.clone().add(n));
      const gem = mesh(new THREE.OctahedronGeometry(0.013 * u).scale(1, 1, 0.6), k.crystal);
      gem.position.copy(p).addScaledVector(n, 0.003 * u);
      gem.lookAt(p.clone().add(n.clone().multiplyScalar(2)));
      objs.push(medal, gem);
    }
    mount(arm, ...objs);
  };

  /**
   * Greave / vambrace shrink-wrap dari `a` (t = 0, pergelangan) ke `b` (t = 1, sendi), plat bertumpuk,
   * pelindung sendi berlapis (poleyn/couter) di arah `jointDir`, celah tali di arah `gapDir`.
   */
  const wrapLimb = (
    k: Kit,
    o: { bones: string[]; jointBones: string[]; a: THREE.Vector3; b: THREE.Vector3; front: THREE.Vector3; gapDir: THREE.Vector3; jointDir: THREE.Vector3; mountTo: BoneRef; spikes: boolean; heavy?: number },
  ) => {
    const f = frameOf(o.a, o.b, o.front);
    const fb = limbRadius(body.points(o.bones), o.a, o.b, 0.05 * u);
    const gapA = angleOf(f, o.gapDir);
    const A0 = gapA + 0.32;
    const A1 = gapA + Math.PI * 2 - 0.32;
    const pts = body.points([...o.bones, ...o.jointBones], 6000);
    const g = wrapGrid(pts, f, -0.04, 1.14, A0, A1, 14, 22, 0.3 * u, fb);
    const heavy = o.heavy ?? 0;
    const plates = k.tier === 0 ? [[0.05, 0.9]] : [[0.04, 0.38], [0.34, 0.68], [0.64, 0.93]];
    const objs: THREE.Object3D[] = [];
    plates.forEach(([t0, t1], i) => {
      const base = gap * 0.8 + heavy + i * 0.004 * u;
      const off = (s: number) => base + (1 - s) * 0.007 * u; // tepi bawah melebar menimpa plat di bawahnya
      objs.push(mesh(shellGeo(g, t0, t1, A0, A1, off, 8, 24), i === 1 && k.tier === 3 ? k.trim : k.base));
      if (k.tier >= 1) objs.push(mesh(rimGeo(g, t0, A0, A1, base + 0.008 * u, 0.004 * u), k.trim));
    });
    const aFront = angleOf(f, o.front);
    if (k.glow) {
      objs.push(mesh(lineGeo(g, aFront, 0.1, 0.88, gap + heavy + 0.016 * u, 0.0022 * u), k.glow));
      for (const t of [0.25, 0.5, 0.75].slice(0, k.tier >= 2 ? 3 : 2)) {
        const p = surf(g, t, aFront, gap + heavy + 0.018 * u);
        const d = mesh(new THREE.OctahedronGeometry(0.008 * u).scale(1, 1.5, 0.5), k.glow);
        d.position.copy(p);
        d.lookAt(p.clone().add(radial(f, aFront)));
        objs.push(d);
      }
    }
    // Pelindung sendi berlapis (lutut/siku).
    const aJ = angleOf(f, o.jointDir);
    objs.push(mesh(shellGeo(g, 0.88, 1.1, aJ - 1.25, aJ + 1.25, (s) => gap + heavy + 0.012 * u + Math.sin(s * Math.PI) * 0.006 * u, 6, 16), k.base));
    objs.push(mesh(shellGeo(g, 0.94, 1.05, aJ - 0.85, aJ + 0.85, (s) => gap + heavy + 0.02 * u + Math.sin(s * Math.PI) * 0.008 * u, 5, 12), k.tier >= 1 ? k.trim : k.base));
    if (k.tier >= 2) {
      const p = surf(g, 1.0, aJ, gap + heavy + 0.028 * u);
      objs.push(mesh(spikeGeo(0.009 * u, (k.tier === 3 ? 0.06 : 0.04) * u, radial(f, aJ).add(f.ax.clone().multiplyScalar(0.5)), p), k.tier === 3 ? k.trim : k.base));
    }
    if (k.glow && k.tier >= 2) {
      const p = surf(g, 0.97, aJ, gap + heavy + 0.03 * u);
      const gem = mesh(new THREE.OctahedronGeometry(0.009 * u).scale(1, 1.3, 0.6), k.crystal);
      gem.position.copy(p);
      gem.lookAt(p.clone().add(radial(f, aJ)));
      objs.push(gem);
    }
    // Duri di sisi luar.
    if (k.tier >= 2 && o.spikes) {
      const aOut = angleOf(f, V(o.a.x - cx, 0, 0).normalize());
      for (let i = 0; i < (k.tier === 3 ? 3 : 2); i++) {
        const t = 0.3 + i * 0.2;
        const p = surf(g, t, aOut, gap + heavy + 0.006 * u);
        objs.push(mesh(spikeGeo(0.007 * u, (k.tier === 3 ? 0.05 : 0.035) * u, radial(f, aOut).add(f.ax.clone().multiplyScalar(0.6)), p), k.tier === 3 ? k.trim : k.base));
      }
    }
    // Manset pergelangan melebar.
    objs.push(mesh(shellGeo(g, -0.02, 0.06, A0, A1, (s) => gap + heavy + (1 - s) * 0.012 * u + 0.004 * u, 3, 24), k.tier >= 1 ? k.trim : k.base));
    mount(o.mountTo, ...objs);
  };

  // ---------------------------------------------------------------- Helmet (ruang tengkorak: satuan = jari-jari tengkorak)
  const helmet = look.helmet;
  const skull = model.userData.skull as { m: { elements: number[] }; eyeY: number } | undefined;
  if (helmet && skull) {
    const k = kitFor(helmet);
    mats.push(...k.mats);
    const eyeY = skull.eyeY;
    const rim = eyeY + 0.3;
    const g = new THREE.Group();
    const closed = k.tier === 3;
    // Penutup kepala lemari disembunyikan; helm tertutup juga menyembunyikan rambut procedural.
    model.traverse((o) => {
      if (o.name.startsWith("acc:") && (closed || o.name !== "acc:hair") && o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    });
    /** Kubah ogive meruncing ke atas. */
    const ogive = (r: number, h: number, mat: THREE.Material) => {
      const prof: [number, number][] = [];
      for (let i = 0; i <= 12; i++) {
        const a = i / 12;
        prof.push([Math.max(0.001, r * Math.cos(Math.pow(a, 1.15) * (Math.PI / 2)) * (1 + 0.04 * Math.sin(a * Math.PI))), rim + h * Math.sin(a * (Math.PI / 2))]);
      }
      return mesh(lathe(prof, 0, Math.PI * 2, 32).scale(1, 1, 1.08), mat);
    };
    if (k.tier === 0) {
      // Scout Hood: tudung kain, wajah terbuka, menjuntai ke tengkuk, pinggiran berlapis.
      const prof: [number, number][] = [
        [1.18, eyeY - 1.45],
        [1.3, eyeY - 0.9],
        [1.34, rim],
        [1.25, rim + 0.6],
        [0.95, rim + 1.05],
        [0.35, rim + 1.32],
        [0.001, rim + 1.36],
      ];
      g.add(mesh(lathe(prof, Math.PI - 2.2, 4.4, 30).scale(1, 1, 1.08), k.cloth));
      g.add(mesh(lathe([[1.36, rim - 0.05], [1.4, rim + 0.25], [1.28, rim + 0.75]], -1.2, 2.4, 20).scale(1, 1, 1.1), k.cloth));
      g.add(mesh(arcRing(1.38, 0.05, 2.4, 0, rim - 0.05).scale(1, 1, 1.1), k.trim));
    } else if (k.tier === 1) {
      // Runic Knight Helm: ogive baja, pelindung hidung, pipi berlapis, aventail belakang, pita rune.
      g.add(ogive(1.25, 1.45, k.base));
      g.add(mesh(arcRing(1.27, 0.05, Math.PI * 2, 0, rim).scale(1, 1, 1.08), k.trim));
      g.add(mesh(arcRing(1.26, 0.03, Math.PI * 2, 0, rim + 0.22).scale(1, 1, 1.08), k.glow!));
      g.add(mesh(new THREE.BoxGeometry(0.16, 0.78, 0.09).translate(0, rim - 0.32, 1.37), k.trim));
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const top = rim - i * 0.38;
          g.add(mesh(lathe([[1.2 + i * 0.04, top], [1.24 + i * 0.05, top - 0.5]], side * 1.35 - 0.55, 1.1, 12).scale(1, 1, 1.08), i ? k.trim : k.base));
        }
      }
      for (let i = 0; i < 3; i++) g.add(mesh(lathe([[1.2 + i * 0.04, rim - i * 0.35], [1.26 + i * 0.05, rim - 0.42 - i * 0.35]], Math.PI - 1.4, 2.8, 18).scale(1, 1, 1.08), i === 1 ? k.trim : k.base));
    } else if (k.tier === 2) {
      // Amethyst Arcane Crown: lingkar berlapis, kristal tajam menyala, permata melayang.
      const y = rim + 0.28;
      g.add(mesh(lathe([[1.1, y - 0.14], [1.14, y], [1.1, y + 0.16]], 0, Math.PI * 2, 36).scale(1, 1, 1.1), k.trim));
      g.add(mesh(arcRing(1.15, 0.04, Math.PI * 2, 0, y - 0.14).scale(1, 1, 1.1), k.base));
      for (let i = 0; i < 9; i++) {
        const a = -1.6 + (i / 8) * 3.2;
        const hgt = 0.4 + (1 - Math.abs(a) / 1.6) * 0.75;
        const cr = mesh(new THREE.OctahedronGeometry(0.13).scale(0.7, hgt / 0.26, 0.5), k.crystal);
        cr.position.set(Math.sin(a) * 1.12, y + 0.1 + hgt * 0.45, Math.cos(a) * 1.22);
        cr.rotation.y = a;
        cr.rotation.z = -Math.sin(a) * 0.15;
        g.add(cr);
      }
      const gem = mesh(new THREE.OctahedronGeometry(0.2).scale(1, 1.7, 1), k.crystal);
      gem.position.set(0, y + 1.5, 0.3);
      const h = halo(k.glowColor, 1.2, 0.5);
      h.position.copy(gem.position);
      g.add(gem, h);
      anims.push((t) => {
        gem.rotation.y = t * 1.5;
        gem.position.y = y + 1.5 + Math.sin(t * 2) * 0.1;
        h.position.y = gem.position.y;
      });
    } else {
      // Shadow Monarch Helm: helm kesatria tertutup, ogive obsidian, mahkota duri runcing, trim emas, celah mata ungu.
      g.add(ogive(1.27, 1.55, k.base));
      // Pelindung wajah atas & bawah celah mata.
      g.add(mesh(lathe([[1.25, eyeY + 0.08], [1.27, rim + 0.02]], -1.5, 3.0, 24).scale(1, 1, 1.08), k.base));
      g.add(
        mesh(
          lathe(
            [
              [0.98, eyeY - 1.3],
              [1.14, eyeY - 0.95],
              [1.24, eyeY - 0.45],
              [1.25, eyeY - 0.08],
            ],
            -1.5,
            3.0,
            24,
          ).scale(1, 1, 1.08),
          k.base,
        ),
      );
      // Sisi & belakang sampai tengkuk.
      g.add(mesh(lathe([[1.15, eyeY - 1.3], [1.24, eyeY - 0.6], [1.27, rim + 0.02]], 1.5, Math.PI * 2 - 3.0, 24).scale(1, 1, 1.08), k.base));
      // Celah mata menyala (sedikit masuk ke dalam).
      g.add(mesh(lathe([[1.2, eyeY - 0.08], [1.2, eyeY + 0.08]], -1.05, 2.1, 20).scale(1, 1, 1.08), k.glow!));
      const slitHalo = halo(k.glowColor, 1.6, 0.45);
      slitHalo.position.set(0, eyeY, 1.4);
      g.add(slitHalo);
      // Crest tengah (sirip emas dari depan ke belakang).
      const crest = new THREE.Shape();
      crest.moveTo(-1.25, 0);
      crest.quadraticCurveTo(-0.9, 1.4, 0.05, 1.72);
      crest.quadraticCurveTo(0.9, 1.45, 1.25, 0);
      crest.lineTo(1.05, 0);
      crest.quadraticCurveTo(0.75, 1.2, 0.05, 1.5);
      crest.quadraticCurveTo(-0.75, 1.2, -1.05, 0);
      crest.lineTo(-1.25, 0);
      g.add(mesh(ext(crest, 0.08, 0.025).translate(0, rim, 0).rotateY(-Math.PI / 2), k.trim));
      g.add(mesh(arcRing(1.29, 0.06, Math.PI * 2, 0, rim).scale(1, 1, 1.08), k.trim));
      g.add(mesh(arcRing(1.0, 0.04, 3.0, 0, eyeY - 1.28).scale(1, 1, 1.08), k.trim));
      g.add(mesh(new THREE.BoxGeometry(0.1, 0.9, 0.06).translate(0, eyeY - 0.6, 1.36), k.trim));
      // Mahkota duri: tujuh duri runcing, yang depan paling tinggi.
      for (let i = 0; i < 7; i++) {
        const a = -1.5 + (i / 6) * 3.0;
        const hgt = 0.55 + (1 - Math.abs(a) / 1.5) * 1.0;
        g.add(mesh(spikeGeo(0.13, hgt, V(Math.sin(a) * 0.25, 1, Math.cos(a) * 0.25), V(Math.sin(a) * 0.98, rim + 0.85, Math.cos(a) * 1.02)), i % 2 ? k.trim : k.base));
      }
      g.add(mesh(arcRing(1.02, 0.05, 3.2, 0, rim + 0.85).scale(1, 1, 1.05), k.trim));
      const gem = mesh(new THREE.OctahedronGeometry(0.2).scale(1, 1.5, 0.6), k.crystal);
      gem.position.set(0, rim + 0.5, 1.33);
      g.add(gem);
    }
    // Muat rambut & kepala: ukur titik kepala (termasuk rambut) di ruang tengkorak, lalu lebarkan helm
    // (horizontal) & tinggikan kubahnya secukupnya supaya rambut tidak menembus.
    {
      const toSkull = new THREE.Matrix4().fromArray(skull.m.elements).invert().multiply(head.inv);
      const rs: number[] = [];
      let top = -Infinity;
      const q = new THREE.Vector3();
      for (const p of body.points(["Head"], 6000)) {
        q.copy(p).applyMatrix4(toSkull);
        if (q.y < eyeY - 0.25 || q.y > rim + 3) continue;
        rs.push(Math.hypot(q.x, q.z / 1.08));
        if (Math.hypot(q.x, q.z) < 0.9) top = Math.max(top, q.y);
      }
      rs.sort((x, y) => x - y);
      const r95 = rs.length ? rs[Math.floor(rs.length * 0.95)] : 1;
      const hsH = Math.min(1.45, Math.max(1, (r95 + 0.06) / 1.22));
      const hsV = Math.min(1.5, Math.max(1, (top + 0.1 - rim) / 1.45));
      if (hsH > 1 || hsV > 1) {
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            const pa = m.geometry.attributes.position;
            for (let i = 0; i < pa.count; i++) {
              const y = pa.getY(i);
              pa.setXYZ(i, pa.getX(i) * hsH, y > rim ? rim + (y - rim) * hsV : y, pa.getZ(i) * hsH);
            }
            m.geometry.computeVertexNormals();
            m.position.x *= hsH;
            m.position.z *= hsH;
            if (m.position.y > rim) m.position.y = rim + (m.position.y - rim) * hsV;
          } else if ((o as THREE.Sprite).isSprite) {
            o.position.x *= hsH;
            o.position.z *= hsH;
          }
        });
      }
    }
    const hm = new THREE.Group();
    hm.matrixAutoUpdate = false;
    hm.matrix.fromArray(skull.m.elements);
    hm.name = "gear:mount";
    hm.add(g);
    head.bone.add(hm);
    mounts.push(hm);
  }

  // ---------------------------------------------------------------- Armor: pelindung dada berlapis, sabuk, pauldron
  const armor = look.armor;
  let capeKit: Kit | null = null;
  if (armor) {
    const k = kitFor(armor);
    mats.push(...k.mats);
    const plateTop = neck.y - 0.04 * u;
    const plateBot = spine1.y - 0.03 * u;
    const ph = Math.max(0.1 * u, plateTop - plateBot);
    const tubeK = 1 / Math.min(rx(chestY), rzF(chestY));
    // Profil dada satuan: bentuk sesungguhnya diambil dari irisan badan (fitTorso) → pas & tidak menembus.
    const chestProf = (grow: number): [number, number][] => [
      [0.99 * grow, 0],
      [1.0 * grow, ph * 0.3],
      [1.03 * grow, ph * 0.55],
      [1.0 * grow, ph * 0.8],
      [0.98 * grow, ph],
    ];
    const frontAt = (y: number, k2 = 1) => cz + rzF(y) * k2;
    // Tiap pita ditempel ke tulang yang menggerakkan kulit di ketinggian itu (dada atas → Spine2,
    // dada bawah → Spine1, perut → Spine) supaya saat punggung menekuk plat tidak masuk ke badan.
    const chest: THREE.Object3D[] = [];
    const lower: THREE.Object3D[] = [];
    const abdomen: THREE.Object3D[] = [];
    const place = fitTorso;
    const upperProf = (grow: number) => chestProf(grow).filter(([, y]) => y >= ph * 0.3);
    const lowerProf = (grow: number) => chestProf(grow).filter(([, y]) => y <= ph * 0.55);
    if (k.tier === 0) {
      chest.push(mesh(place(lathe(upperProf(1.0), -1.05, 2.1, 28), plateBot), k.base));
      lower.push(mesh(place(lathe(lowerProf(1.0), -1.05, 2.1, 28), plateBot), k.base));
      lower.push(mesh(place(lathe([[1.01, ph * 0.3], [1.03, ph * 0.36]], -1.05, 2.1, 20), plateBot), k.trim));
    } else {
      // Plat dada utama, plat punggung & plat dada atas kedua (berlapis).
      chest.push(mesh(place(lathe(upperProf(1.02), -1.25, 2.5, 28), plateBot), k.base));
      chest.push(mesh(place(lathe(upperProf(1.02), Math.PI - 1.05, 2.1, 20), plateBot), k.base));
      lower.push(mesh(place(lathe(lowerProf(1.03), -1.25, 2.5, 28), plateBot), k.base));
      lower.push(mesh(place(lathe(lowerProf(1.03), Math.PI - 1.05, 2.1, 20), plateBot), k.base));
      chest.push(mesh(place(lathe(chestProf(1.06).slice(2), -0.95, 1.9, 24), plateBot), k.tier >= 2 ? k.base : k.trim));
      // Lames perut.
      for (let i = 0; i < 3; i++) {
        const top = plateBot - i * 0.045 * u + 0.01 * u;
        const r = 1.0 + i * 0.012;
        abdomen.push(mesh(place(lathe([[r * 1.05, -0.05 * u], [r * 1.01, 0]], -1.1, 2.2, 22), top), i === 1 && k.tier >= 2 ? k.trim : k.base));
        abdomen.push(mesh(place(arcRing(r * 1.06, 0.006 * u * tubeK, 2.2, 0, -0.05 * u), top), k.trim));
      }
      // Tepi logam di leher & bawah plat.
      chest.push(mesh(place(arcRing(1.0, 0.01 * u * tubeK, 2.4, 0, ph), plateBot), k.trim));
      lower.push(mesh(place(arcRing(1.04, 0.009 * u * tubeK, 2.5, 0, 0.002), plateBot), k.trim));
      // Rusuk tengah berbentuk berlian.
      chest.push(mesh(new THREE.BoxGeometry(0.018 * u, ph * 0.8, 0.018 * u).rotateY(Math.PI / 4).translate(cx, plateBot + ph * 0.45, frontAt(plateBot + ph * 0.45, 1.06)), k.trim));
      // Garis rune diagonal.
      if (k.glow) {
        for (const s of [-1, 1]) {
          chest.push(mesh(new THREE.BoxGeometry(0.006 * u, ph * 0.5, 0.006 * u).rotateZ(s * 0.5).translate(cx + s * rx(plateBot + ph * 0.48) * 0.42, plateBot + ph * 0.48, frontAt(plateBot + ph * 0.48, 1.0)), k.glow));
        }
      }
      // Permata kristal di tengah dada (SR/SSR).
      if (k.tier >= 2) {
        const at = V(cx, plateBot + ph * 0.58, frontAt(plateBot + ph * 0.58, 1.07));
        const setting = mesh(new THREE.TorusGeometry(0.03 * u, 0.007 * u, 6, 20), k.trim);
        setting.position.copy(at);
        const gem = mesh(new THREE.OctahedronGeometry(0.028 * u).scale(1, 1.45, 0.65), k.crystal);
        gem.position.copy(at).z += 0.006 * u;
        const h = halo(k.glowColor, 0.2 * u, 0.6);
        h.position.copy(at).z += 0.02 * u;
        chest.push(setting, gem, h);
        anims.push((t) => {
          const p = 0.5 + 0.5 * Math.sin(t * 2.4);
          k.crystal.emissiveIntensity = 1.8 + p * 1.2;
          (h.material as THREE.SpriteMaterial).opacity = 0.35 + p * 0.3;
        });
        const l = light(k.glowColor, 0.5, 0.6 * u, at.clone().setZ(at.z + 0.08 * u));
        if (l) chest.push(l);
      }
    }
    mount(spine2, ...chest);
    mount(body.bone("Spine1") ?? spine2, ...lower);
    mount(body.bone("Spine") ?? spine2, ...abdomen);
    // Sabuk berlapis, gesper & tasset.
    const waist = body.points(["Spine"]);
    const wb = new THREE.Box3().setFromPoints(waist.length ? waist : [spine]);
    const wx = Math.max(halfW * 0.8, (wb.max.x - wb.min.x) / 2 + gap, rx(spine.y));
    const wz = Math.max(halfD * 0.8, (wb.max.z - wb.min.z) / 2 + gap, (rzF(spine.y) + rzB(spine.y)) / 2);
    const wcx = (wb.min.x + wb.max.x) / 2;
    const wcz = (wb.min.z + wb.max.z) / 2;
    const atWaist = (geo: THREE.BufferGeometry) => geo.scale(wx, 1, wz).translate(wcx, spine.y, wcz);
    const belt: THREE.Object3D[] = [mesh(atWaist(lathe([[1.0, -0.022 * u], [1.03, 0], [1.0, 0.022 * u]], 0, Math.PI * 2, 36)), k.tier === 0 ? k.base : k.trim)];
    const buckle = mesh(new THREE.OctahedronGeometry(0.03 * u).scale(1.2, 1, 0.4), k.tier >= 2 ? k.crystal : k.trim);
    buckle.position.set(wcx, spine.y, wcz + wz * 1.06);
    belt.push(buckle);
    if (k.tier >= 1)
      for (const s of [-1, 1]) {
        belt.push(mesh(atWaist(lathe([[1.04, -0.02 * u], [1.12, -0.13 * u]], s > 0 ? 0.2 : -1.25, 1.05, 12)), k.base));
        belt.push(mesh(atWaist(arcRing(1.13, (0.006 * u) / wx, 1.05, s > 0 ? 0.725 : -0.725, -0.13 * u)), k.trim));
      }
    mount(body.bone("Spine") ?? spine2, ...belt);
    // Pauldron shrink-wrap mengikuti bahu (anak tulang lengan atas).
    wrapPauldron(k, "Left");
    wrapPauldron(k, "Right");
    if (/cloak|robe/.test(armor.id)) capeKit = k;
    else if (k.tier >= 2) {
      // Tabard kain ungu bersulam emas menggantung di depan sabuk (seperti ikon Celestial Eclipse Plate).
      const tex = clothTexture(k.tier === 3 ? "#4c1d95" : k.cloth.color.getStyle(), k.trimColor, true);
      disposables.push(tex);
      const outer = std("#ffffff", 0.05, 0.8, { map: tex, side: THREE.FrontSide });
      const lining = std("#1e1b4b", 0, 0.9, { side: THREE.BackSide });
      mats.push(outer, lining);
      const pivot = new THREE.Group();
      pivot.position.set(wcx, spine.y - 0.025 * u, wcz + wz * 1.05);
      const TW = halfW * 0.72;
      const frontZ = surfaceZ(["Hips", "Spine", "LeftUpLeg", "RightUpLeg"], TW * 0.6, true);
      const tabLimit = (y: number) => {
        const z = frontZ(pivot.position.y + y);
        return Number.isNaN(z) ? NaN : z - pivot.position.z + gap * 1.2;
      };
      pivot.add(buildCloth({ W: TW, L: Math.max(0.15 * u, (spine.y - knee.y) * 0.8), cols: 6, rows: 10, side: 1, u, flare: 0.02, outer, lining, limit: tabLimit }, motion, anims));
      mount(body.bone("Spine") ?? spine2, pivot);
    }
  }

  // ---------------------------------------------------------------- Gloves / Boots
  const gloves = look.gloves;
  if (gloves) {
    const k = kitFor(gloves);
    mats.push(...k.mats);
    const boots = /greaves|boots/.test(gloves.id);
    for (const side of ["Left", "Right"] as const) {
      if (boots) {
        const kneeB = body.bone(`${side}Leg`);
        const foot = body.bone(`${side}Foot`);
        if (!kneeB || !foot) continue;
        const R = limbRadius(body.points([`${side}Leg`]), kneeB.pos, foot.pos, 0.055 * u);
        wrapLimb(k, {
          bones: [`${side}Leg`],
          jointBones: [`${side}UpLeg`],
          a: foot.pos.clone().add(V(0, 0.02 * u, 0)),
          b: kneeB.pos,
          front: V(0, 0, 1),
          gapDir: V(0, 0, -1),
          jointDir: V(0, 0, 1),
          mountTo: kneeB,
          spikes: true,
        });
        const toe = body.bone(`${side}ToeBase`);
        if (toe) {
          const sg = framed(foot.pos.clone().add(V(0, -0.01 * u, 0)), toe.pos.clone().sub(foot.pos), V(0, 1, 0));
          sg.add(buildSabaton(k, R * 0.95, toe.pos.distanceTo(foot.pos) * 1.25));
          mount(foot, sg);
        }
      } else {
        const elbow = body.bone(`${side}ForeArm`);
        const hand = body.bone(`${side}Hand`);
        if (!elbow || !hand) continue;
        wrapLimb(k, {
          bones: [`${side}ForeArm`],
          jointBones: [`${side}Arm`],
          a: hand.pos.clone().lerp(elbow.pos, 0.04),
          b: elbow.pos,
          front: V(elbow.pos.x - cx, 0, 0).normalize(),
          gapDir: V(cx - elbow.pos.x, 0, 0).normalize(),
          jointDir: V(0, 0, -1),
          mountTo: elbow,
          spikes: true,
        });
      }
    }
  }

  // ---------------------------------------------------------------- Sub-Weapon
  const sub = look.subWeapon;
  if (sub) {
    const k = kitFor(sub);
    mats.push(...k.mats);
    if (/cloak/.test(sub.id)) capeKit = capeKit ?? k;
    else if (/shield/.test(sub.id)) {
      // Perisai bulat berlapis di punggung, pusaran rune berputar.
      const r = halfW * 0.95;
      const g = new THREE.Group();
      g.position.set(cx, chestY, back - 0.07 * u);
      g.rotation.y = Math.PI;
      const prof: [number, number][] = [
        [0.001, 0.03 * u],
        [r * 0.35, 0.028 * u],
        [r * 0.8, 0.015 * u],
        [r, 0],
        [r * 1.02, -0.008 * u],
      ];
      g.add(mesh(lathe(prof, 0, Math.PI * 2, 40).rotateX(Math.PI / 2), k.base));
      g.add(mesh(new THREE.TorusGeometry(r, 0.012 * u, 8, 48), k.trim));
      g.add(mesh(new THREE.TorusGeometry(r * 0.62, 0.007 * u, 6, 40), k.trim));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(mesh(spikeGeo(0.012 * u, 0.06 * u, V(Math.cos(a), Math.sin(a), 0.3), V(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, 0)), k.trim));
      }
      const swirl = mesh(new THREE.TorusGeometry(r * 0.42, 0.006 * u, 5, 40, Math.PI * 1.5), k.glow ?? k.trim);
      swirl.position.z = 0.032 * u;
      const swirl2 = mesh(new THREE.TorusGeometry(r * 0.25, 0.005 * u, 5, 30, Math.PI * 1.3), k.glow ?? k.trim);
      swirl2.position.z = 0.034 * u;
      const core = mesh(new THREE.OctahedronGeometry(0.03 * u).scale(1, 1, 0.5), k.crystal);
      core.position.z = 0.04 * u;
      g.add(swirl, swirl2, core);
      anims.push((t) => {
        swirl.rotation.z = -t * 1.4;
        swirl2.rotation.z = t * 2.1;
      });
      mount(spine2, g);
    } else if (/gauntlet/.test(sub.id)) {
      const elbow = body.bone("LeftForeArm");
      const hand = body.bone("LeftHand");
      if (elbow && hand) {
        wrapLimb(k, {
          bones: ["LeftForeArm"],
          jointBones: ["LeftArm"],
          a: hand.pos.clone().lerp(elbow.pos, 0.04),
          b: elbow.pos,
          front: V(elbow.pos.x - cx, 0, 0).normalize(),
          gapDir: V(cx - elbow.pos.x, 0, 0).normalize(),
          jointDir: V(0, 0, -1),
          mountTo: elbow,
          spikes: true,
          heavy: look.gloves ? 0.02 * u : 0,
        });
      }
    } else if (/crown/.test(sub.id)) {
      // Lingkaran mahkota astral melayang di atas kepala.
      const ringY = head.pos.y + 0.22 * u;
      const ring = new THREE.Group();
      ring.position.set(head.pos.x, ringY, head.pos.z);
      ring.add(mesh(lathe([[0.12 * u, -0.006 * u], [0.125 * u, 0], [0.12 * u, 0.006 * u]], 0, Math.PI * 2, 40), k.trim));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ring.add(mesh(spikeGeo(0.008 * u, (i % 2 ? 0.035 : 0.06) * u, V(Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2), V(Math.cos(a) * 0.122 * u, 0.004 * u, Math.sin(a) * 0.122 * u)), i % 2 ? k.trim : k.crystal));
      }
      ring.add(halo(k.glowColor, 0.35 * u, 0.35));
      anims.push((t) => {
        ring.rotation.y = t * 0.8;
        ring.position.y = ringY + Math.sin(t * 1.8) * 0.01 * u;
      });
      mount(head, ring);
    }
  }

  // ---------------------------------------------------------------- Accessory
  const acc = look.accessory;
  if (acc) {
    const k = kitFor(acc);
    mats.push(...k.mats);
    if (/wings/.test(acc.id)) {
      const wings = buildWings(u, motion, anims, mats);
      wings.position.set(cx, chestY + 0.02 * u, back - 0.035 * u);
      const parts: THREE.Object3D[] = [wings];
      const h = halo("#c084fc", 0.5 * u, 0.25);
      h.position.set(cx, chestY + 0.15 * u, back - 0.15 * u);
      parts.push(h);
      const l = light("#c084fc", 0.9, 1.4 * u, V(cx, chestY + 0.2 * u, back - 0.25 * u));
      if (l) parts.push(l);
      mount(spine2, ...parts);
    } else if (/core|gyroscope/.test(acc.id)) {
      // Inti melayang yang mengorbit badan (cincin giroskop berputar).
      const orbit = new THREE.Group();
      orbit.position.set(cx, chestY, cz);
      const orb = new THREE.Group();
      orb.add(mesh(new THREE.IcosahedronGeometry(0.03 * u, 1), k.crystal), halo(k.glowColor, 0.14 * u, 0.75));
      const rings = [0, 1, 2].map((i) => {
        const r = mesh(new THREE.TorusGeometry((0.045 + i * 0.012) * u, 0.0035 * u, 5, 32), i === 1 ? (k.glow ?? k.trim) : k.trim);
        orb.add(r);
        return r;
      });
      orbit.add(orb);
      const R = Math.max(halfW, halfD) + 0.17 * u;
      anims.push((t) => {
        const a = t * 1.1;
        orb.position.set(Math.cos(a) * R, Math.sin(t * 1.7) * 0.06 * u, Math.sin(a) * R);
        rings[0].rotation.set(t * 2, t * 1.3, 0);
        rings[1].rotation.set(0, t * 1.7, t * 2.2);
        rings[2].rotation.set(t * 1.1, 0, t * 1.5);
      });
      mount(body.bone("Spine") ?? spine2, orbit);
    } else if (/pendant|amulet/.test(acc.id)) {
      const y = neck.y - 0.17 * u;
      const chain = mesh(
        new THREE.TorusGeometry(1, 0.05, 4, 30)
          .rotateX(Math.PI / 2 - 0.9)
          .scale(halfW * 0.55, halfD * 0.9, halfD * 0.9)
          .translate(cx, neck.y - 0.07 * u, cz + halfD * 0.25),
        k.trim,
      );
      const frame = mesh(new THREE.TorusGeometry(0.026 * u, 0.006 * u, 6, 20), k.trim);
      frame.position.set(cx, y, cz + halfD + 0.02 * u);
      const gem = mesh(new THREE.OctahedronGeometry(0.024 * u).scale(1, 1.4, 0.6), k.crystal);
      gem.position.copy(frame.position).z += 0.004 * u;
      const h = halo(k.glowColor, 0.1 * u, 0.6);
      h.position.copy(gem.position);
      anims.push((t) => ((h.material as THREE.SpriteMaterial).opacity = 0.4 + Math.sin(t * 2.5) * 0.2));
      mount(spine2, chain, frame, gem, h);
    } else if (/shard/.test(acc.id)) {
      const shardMat = emissive("#a3e635", 1.6);
      mats.push(shardMat);
      const shard = mesh(new THREE.OctahedronGeometry(0.035 * u).scale(0.7, 1.6, 0.7), shardMat);
      const base = V(cx + halfW + 0.12 * u, neck.y + 0.02 * u, cz);
      shard.position.copy(base);
      anims.push((t) => {
        shard.rotation.y = t * 1.4;
        shard.position.y = base.y + Math.sin(t * 2) * 0.02 * u;
      });
      mount(spine2, shard);
    } else {
      // Cincin / gelang: pita berukir di pergelangan kanan.
      const elbow = body.bone("RightForeArm");
      const hand = body.bone("RightHand");
      if (elbow && hand) {
        const R = limbFit(["RightForeArm"], hand.pos, elbow.pos, 0.04 * u)(0.12) / 1.15;
        const g = framed(hand.pos.clone().lerp(elbow.pos, 0.12), elbow.pos.clone().sub(hand.pos), V(0, 0, 1));
        g.add(mesh(lathe([[R * 1.2, 0], [R * 1.28, R * 0.25], [R * 1.2, R * 0.5]], 0, Math.PI * 2, 24), k.trim));
        if (k.glow) g.add(mesh(new THREE.TorusGeometry(R * 1.29, R * 0.05, 5, 28).rotateX(Math.PI / 2).translate(0, R * 0.25, 0), k.glow));
        mount(elbow, g);
      }
    }
  }

  // ---------------------------------------------------------------- Jubah bertudung (cloak / robe): kain fisika + mantel bahu + tudung terlipat + bros
  if (capeKit) {
    const k = capeKit;
    const clothHex = k.tier === 0 ? "#3f4a32" : k.tier === 1 ? "#1e3a8a" : k.tier === 2 ? "#5b21b6" : "#2e1065";
    const gold = k.tier === 0 ? "#a16207" : "#d4a64a";
    const tex = clothTexture(clothHex, gold, false);
    disposables.push(tex);
    const outer = std("#ffffff", 0.05, 0.82, { map: tex, side: THREE.BackSide });
    const lining = std(k.tier === 0 ? "#2b2f24" : "#1e1033", 0, 0.9, { side: THREE.FrontSide });
    const plain = std(clothHex, 0.05, 0.85, { side: THREE.DoubleSide });
    const goldMat = std(gold, 0.9, 0.3);
    mats.push(outer, lining, plain, goldMat);
    const W = halfW * 2.1;
    const L = Math.max(0.3 * u, neck.y - knee.y) * 1.35; // sampai betis, seperti ikon
    const pivot = new THREE.Group();
    pivot.position.set(cx, neck.y - 0.035 * u, back - 0.01 * u);
    const backZ = surfaceZ(["Hips", "Spine", "Spine1", "Spine2", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"], W * 0.55, false);
    const capeLimit = (y: number) => {
      const z = backZ(pivot.position.y + y);
      return Number.isNaN(z) ? NaN : z - pivot.position.z - gap * 1.4;
    };
    pivot.add(buildCloth({ W, L, cols: 10, rows: 18, side: -1, u, flare: 0.07, outer, lining, limit: capeLimit }, motion, anims));
    // Mantel bahu (capelet) — terbuka di depan, tepi emas.
    // Mantel bahu dipasang di luar badan + armor (irisan badan + tebal pauldron/plat bila ada).
    const over = look.armor ? 0.035 * u : 0.006 * u;
    const my = neck.y - 0.07 * u;
    const sxM = rx(my) + over;
    const szM = (rzF(my) + rzB(my)) / 2 + over;
    const mantleProf: [number, number][] = [
      [1.04, -0.14 * u],
      [1.0, -0.1 * u],
      [0.84, -0.04 * u],
      [0.6, 0],
    ];
    const mantle = mesh(lathe(mantleProf, 0.75, Math.PI * 2 - 1.5, 30).scale(sxM, 1, szM).translate(cx, neck.y + 0.01 * u, cz), plain);
    const hem = mesh(arcRing(1.05, (0.008 * u) / sxM, Math.PI * 2 - 1.5, Math.PI, -0.14 * u).scale(sxM, 1, szM).translate(cx, neck.y + 0.01 * u, cz), goldMat);
    // Tudung terlipat di tengkuk.
    const hood = mesh(new THREE.SphereGeometry(0.1 * u, 18, 10, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.62).scale(1.25, 0.75, 0.85), plain);
    hood.position.set(cx, neck.y - 0.01 * u, back - 0.035 * u);
    // Bros emas di depan leher.
    const brooch = mesh(new THREE.TorusGeometry(0.022 * u, 0.007 * u, 8, 24), goldMat);
    brooch.position.set(cx, neck.y - 0.07 * u, cz + halfD * 1.15);
    const gem = mesh(new THREE.OctahedronGeometry(0.016 * u).scale(1, 1.2, 0.6), k.tier === 0 ? goldMat : emissive("#fbbf24", 1.4));
    if (k.tier > 0) mats.push(gem.material as THREE.Material);
    gem.position.copy(brooch.position).z += 0.005 * u;
    mount(spine2, pivot, mantle, hem, hood, brooch, gem);
  }

    // Gerak badan untuk kain & sayap.
  const lastPos = new THREE.Vector3();
  const curPos = new THREE.Vector3();
  let lastT = -1;
  return {
    update(t) {
      spine2.bone.getWorldPosition(curPos);
      const dt = lastT < 0 ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      if (dt > 0) {
        const hWorld = H * model.matrixWorld.getMaxScaleOnAxis();
        const sp = curPos.distanceTo(lastPos) / dt / Math.max(1e-4, hWorld);
        motion.speed += (Math.min(6, sp) - motion.speed) * Math.min(1, dt * 6);
      }
      lastPos.copy(curPos);
      lastT = t;
      motion.t = t;
      motion.dt = dt;
      for (const a of anims) a(t);
    },
    dispose() {
      for (const g of mounts) {
        g.parent?.remove(g);
        g.traverse((o) => {
          if ((o as THREE.Sprite).isSprite) {
            (o as THREE.Sprite).material.dispose();
            return;
          }
          if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
          if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).dispose();
        });
      }
      for (const m of mats) m.dispose();
      for (const d of disposables) d.dispose();
      disposables.length = 0;
      mounts.length = 0;
      mats.length = 0;
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    },
  };
}

// ------------------------------------------------------------------ Senjata procedural bertema
interface WeaponBuild {
  group: THREE.Group;
  update(t: number): void;
  mats: THREE.Material[];
  /** Busur: ditempatkan ulang mengikuti ujung tali. */
  fitBow?: (top: THREE.Vector3, bot: THREE.Vector3) => void;
}

/** Pedang / claymore: bilah berlian double-edged ber-bevel berlapis. Gagang di 0, bilah sepanjang +Y. */
function buildSword(tier: number, primary: string, secondary: string, lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const steel = std(tier >= 2 ? "#18181b" : tier === 1 ? "#c7d2de" : "#9ca3af", 0.9, tier >= 2 ? 0.22 : 0.3);
  const edge = std(tier === 3 ? "#f59e0b" : "#e5e7eb", 0.95, 0.18);
  const gold = std(tier >= 2 ? "#f59e0b" : tier === 1 ? "#cbd5e1" : "#8b5a2b", 0.9, 0.3);
  const grip = std(tier >= 2 ? "#1c1917" : "#3f2a1d", 0.2, 0.7);
  const fuller = std("#4b5563", 0.8, 0.4);
  const core = emissive(primary, tier === 3 ? 2.5 : 2, { transparent: true, opacity: 0.92, roughness: 0.05 });
  const mats: THREE.Material[] = [steel, edge, gold, grip, fuller, core];
  const L = [0.72, 0.84, 0.95, 1.06][tier];
  const W = [0.032, 0.04, 0.05, 0.062][tier];
  const y0 = 0.115;
  const outline = (w: number, len: number) => {
    const s = new THREE.Shape();
    const belly = tier === 3 ? 1.08 : 0.95;
    s.moveTo(-w * 0.85, 0);
    s.lineTo(-w, len * 0.12);
    s.lineTo(-w * belly, len * 0.55);
    s.lineTo(-w * 0.82, len * 0.8);
    s.lineTo(0, len);
    s.lineTo(w * 0.82, len * 0.8);
    s.lineTo(w * belly, len * 0.55);
    s.lineTo(w, len * 0.12);
    s.lineTo(w * 0.85, 0);
    s.lineTo(-w * 0.85, 0);
    return s;
  };
  // Tepi tajam tipis (lapisan luar) + badan bilah lebih tebal (lapisan dalam) → bevel berlapis.
  g.add(mesh(ext(outline(W, L), 0.004, 0.006).translate(0, y0, 0), edge));
  g.add(mesh(ext(outline(W * 0.72, L * 0.9), 0.01, 0.006).translate(0, y0 + 0.01, 0), steel));
  if (tier >= 1) {
    // Inti kristal (SR/SSR) atau garis rune (R) di tengah bilah, menonjol di kedua sisi.
    const cs = new THREE.Shape();
    const cw = W * (tier === 3 ? 0.32 : tier === 2 ? 0.26 : 0.1);
    cs.moveTo(0, 0);
    cs.lineTo(cw, L * 0.12);
    cs.lineTo(cw * 0.7, L * 0.62);
    cs.lineTo(0, L * 0.72);
    cs.lineTo(-cw * 0.7, L * 0.62);
    cs.lineTo(-cw, L * 0.12);
    cs.lineTo(0, 0);
    g.add(mesh(ext(cs, 0.016, 0.004).translate(0, y0 + L * 0.08, 0), core));
  } else {
    g.add(mesh(new THREE.BoxGeometry(W * 0.12, L * 0.6, 0.016).translate(0, y0 + L * 0.35, 0), fuller));
  }
  // Crossguard: Common batang lurus; R melengkung; SR/SSR bersayap tajam.
  if (tier === 0) g.add(mesh(new THREE.BoxGeometry(0.16, 0.022, 0.03).translate(0, y0 - 0.012, 0), gold));
  else {
    const span = tier === 1 ? 0.1 : tier === 2 ? 0.13 : 0.17;
    const lift = tier >= 2 ? 0.06 : 0.02;
    const cg = new THREE.Shape();
    cg.moveTo(0, -0.018);
    cg.quadraticCurveTo(span * 0.5, -0.022, span, lift);
    cg.lineTo(span * 0.82, lift + 0.01);
    cg.quadraticCurveTo(span * 0.45, 0.005, 0.02, 0.022);
    cg.lineTo(-0.02, 0.022);
    cg.quadraticCurveTo(-span * 0.45, 0.005, -span * 0.82, lift + 0.01);
    cg.lineTo(-span, lift);
    cg.quadraticCurveTo(-span * 0.5, -0.022, 0, -0.018);
    g.add(mesh(ext(cg, 0.022, 0.006).translate(0, y0 - 0.005, 0), gold));
    if (tier === 3) {
      g.add(mesh(ext(cg, 0.012, 0.004).scale(0.7, 1.2, 1).translate(0, y0 + 0.012, 0), steel));
      g.add(mesh(spikeGeo(0.012, 0.05, V(0, -1, 0), V(0, y0 - 0.02, 0)), gold));
    }
    for (const z of [0.014, -0.014]) {
      const gem = mesh(new THREE.OctahedronGeometry(tier >= 2 ? 0.02 : 0.013).scale(1, 1.3, 0.6), core);
      gem.position.set(0, y0 + 0.002, z);
      g.add(gem);
    }
  }
  // Gagang berukir: lilitan cincin & pommel.
  g.add(mesh(lathe([[0.016, -0.1], [0.018, -0.05], [0.016, 0], [0.018, 0.05], [0.016, 0.1]], 0, Math.PI * 2, 12), grip));
  const wraps = tier >= 2 ? 5 : 3;
  for (let i = 0; i < wraps; i++) g.add(mesh(new THREE.TorusGeometry(0.018, 0.0035, 5, 16).rotateX(Math.PI / 2).translate(0, -0.08 + (i * 0.16) / (wraps - 1), 0), gold));
  g.add(mesh(lathe([[0.001, -0.15], [0.022, -0.135], [0.026, -0.118], [0.014, -0.1]], 0, Math.PI * 2, 12), gold));
  if (tier >= 1) {
    const pg = mesh(new THREE.OctahedronGeometry(0.014), core);
    pg.position.y = -0.155;
    g.add(pg);
  }
  // Partikel cahaya naik di sepanjang bilah + halo + petir kecil (SSR).
  const sprites: THREE.Sprite[] = [];
  const nSpr = tier === 3 ? 9 : tier === 2 ? 5 : 0;
  for (let i = 0; i < nSpr; i++) {
    const s = new THREE.Sprite(spriteMat(i % 3 === 0 ? "#ffffff" : i % 2 ? primary : secondary, 0.9));
    s.userData.k = i / nSpr;
    g.add(s);
    sprites.push(s);
    mats.push(s.material);
  }
  const glowHalo = tier >= 1 ? halo(primary, 1, 0.25 + tier * 0.06) : null;
  if (glowHalo) {
    glowHalo.position.y = y0 + L * 0.45;
    glowHalo.scale.set(L * 0.22 * (1 + tier * 0.2), L * 1.05, 1);
    g.add(glowHalo);
    mats.push(glowHalo.material);
  }
  let boltGeo: THREE.BufferGeometry | null = null;
  let boltMat: THREE.LineBasicMaterial | null = null;
  if (tier === 3) {
    boltGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => V()));
    boltMat = new THREE.LineBasicMaterial({ color: "#e9d5ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const bolt = new THREE.Line(boltGeo, boltMat);
    bolt.frustumCulled = false;
    g.add(bolt);
    mats.push(boltMat);
  }
  if (lights && tier >= 2) {
    const l = new THREE.PointLight(primary, tier === 3 ? 0.8 : 0.5, 1.4, 2);
    l.position.y = y0 + L * 0.5;
    g.add(l);
  }
  let nextBolt = 0;
  const coreI = tier === 3 ? 2.5 : 2;
  return {
    group: g,
    mats,
    update(t) {
      core.emissiveIntensity = coreI * (0.82 + Math.sin(t * 3.2) * 0.18);
      for (const s of sprites) {
        const k = ((s.userData.k as number) + t * 0.35) % 1;
        s.position.set(Math.sin(t * 3 + k * 20) * W * 0.6, y0 + L * (0.05 + k * 0.95), Math.cos(t * 2 + k * 13) * 0.012);
        s.scale.setScalar(L * 0.045 * Math.sin(k * Math.PI) + 0.001);
        (s.material as THREE.SpriteMaterial).opacity = 0.9 * Math.sin(k * Math.PI);
      }
      if (glowHalo) (glowHalo.material as THREE.SpriteMaterial).opacity = (0.22 + tier * 0.06) * (0.8 + Math.sin(t * 2.5) * 0.2);
      if (boltGeo && boltMat) {
        if (t > nextBolt) {
          nextBolt = t + 0.6 + Math.random() * 1.2;
          const p = boltGeo.attributes.position;
          const a = 0.15 + Math.random() * 0.3;
          for (let i = 0; i < p.count; i++) p.setXYZ(i, (Math.random() - 0.5) * W * 1.6, y0 + L * (a + (i / (p.count - 1)) * 0.45), (Math.random() - 0.5) * 0.03);
          p.needsUpdate = true;
          boltMat.opacity = 1;
        }
        boltMat.opacity = Math.max(0, boltMat.opacity - 0.08);
      }
    },
  };
}

/** Tongkat kristal / sabit (Arcanist). Pegangan di 0, kepala di +Y. */
function buildStaff(tier: number, primary: string, secondary: string, lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const shaftMat = tier === 0 ? std("#5b3a22", 0.05, 0.7) : tier === 1 ? std("#cbd5e1", 0.85, 0.25) : std("#18181b", 0.85, 0.25);
  const gold = std(tier >= 2 ? "#f59e0b" : tier === 1 ? "#e2e8f0" : "#a16207", 0.9, 0.3);
  const coreI = tier === 0 ? 1 : 2.5;
  const core = emissive(primary, coreI, { transparent: true, opacity: 0.9, roughness: 0.05 });
  const mats: THREE.Material[] = [shaftMat, gold, core];
  const top = [0.62, 0.72, 0.8, 0.88][tier];
  const bottom = -[0.3, 0.38, 0.45, 0.5][tier];
  // Batang meruncing (Common: berbonggol kayu).
  const prof: [number, number][] = [];
  for (let i = 0; i <= 10; i++) prof.push([0.013 + (tier === 0 ? Math.sin(i * 1.7) * 0.003 : 0) - (i === 0 ? 0.006 : 0), bottom + ((top - bottom) * i) / 10]);
  g.add(mesh(lathe(prof, 0, Math.PI * 2, 10), shaftMat));
  const nRings = 2 + tier;
  for (let i = 0; i < nRings; i++) g.add(mesh(new THREE.TorusGeometry(0.016, 0.004, 5, 14).rotateX(Math.PI / 2).translate(0, bottom + 0.05 + i * ((top - bottom) / (nRings + 1)), 0), gold));
  g.add(mesh(spikeGeo(0.014, 0.06, V(0, -1, 0), V(0, bottom, 0)), gold));
  const head = new THREE.Group();
  head.position.y = top;
  g.add(head);
  const animated: Anims = [];
  if (tier === 0) {
    // Cakar kayu memegang permata amber.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      head.add(mesh(spikeGeo(0.008, 0.08, V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5), V()), shaftMat));
    }
    const gem = mesh(new THREE.OctahedronGeometry(0.03).scale(1, 1.3, 1), core);
    gem.position.y = 0.05;
    head.add(gem);
  } else if (tier === 1) {
    // Kluster kristal es.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = mesh(new THREE.OctahedronGeometry(0.025).scale(0.6, 2.4, 0.6), core);
      c.position.set(Math.cos(a) * 0.022, 0.05, Math.sin(a) * 0.022);
      c.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
      head.add(c);
    }
    const big = mesh(new THREE.OctahedronGeometry(0.035).scale(0.7, 2.6, 0.7), core);
    big.position.y = 0.09;
    head.add(big);
  } else {
    // SR: cakar bulan sabit menjepit bola energi berputar. SSR: + bilah sabit melengkung panjang.
    const claw = new THREE.Shape();
    claw.absarc(0, 0, 0.09, -0.4, Math.PI + 0.4, false);
    claw.absarc(0, 0, 0.072, Math.PI + 0.4, -0.4, true);
    const cg = ext(claw, 0.012, 0.004, 18).translate(0, 0.09, 0);
    head.add(mesh(cg, gold));
    head.add(mesh(cg.clone().rotateY(Math.PI / 2), shaftMat));
    if (tier === 3) {
      const blade = new THREE.Shape();
      blade.moveTo(0, 0);
      blade.quadraticCurveTo(-0.18, 0.2, -0.46, 0.08);
      blade.quadraticCurveTo(-0.3, 0.1, -0.16, 0.02);
      blade.quadraticCurveTo(-0.08, -0.01, 0, -0.035);
      blade.lineTo(0, 0);
      const bg = ext(blade, 0.006, 0.006, 16).translate(0, 0.19, 0);
      head.add(mesh(bg, shaftMat));
      head.add(mesh(bg.clone().scale(1.02, 1.04, 0.3).translate(0, -0.006, 0), gold));
      head.add(mesh(new THREE.TorusGeometry(0.28, 0.003, 4, 30, 1.0).rotateZ(Math.PI * 0.55).translate(0.02, 0.1, 0), core));
    }
    const orb = new THREE.Group();
    orb.position.y = 0.09;
    orb.add(mesh(new THREE.IcosahedronGeometry(0.035, 2), core));
    const h = halo(primary, 0.22, 0.7);
    orb.add(h);
    mats.push(h.material);
    const ringMat = emissive(secondary, 2);
    mats.push(ringMat);
    const ringA = mesh(new THREE.TorusGeometry(0.06, 0.0025, 4, 30), ringMat);
    const ringB = mesh(new THREE.TorusGeometry(0.075, 0.002, 4, 30), core);
    orb.add(ringA, ringB);
    head.add(orb);
    const motes: THREE.Sprite[] = [];
    for (let i = 0; i < (tier === 3 ? 6 : 3); i++) {
      const s = new THREE.Sprite(spriteMat(i % 2 ? "#ffffff" : primary, 0.9));
      s.scale.setScalar(0.03);
      orb.add(s);
      motes.push(s);
      mats.push(s.material);
    }
    animated.push((t) => {
      ringA.rotation.set(t * 1.8, t * 1.2, 0);
      ringB.rotation.set(0, t * 2.2, t * 1.4);
      motes.forEach((s, i) => {
        const a = t * 3 + (i / motes.length) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.09, Math.sin(a * 1.3) * 0.04, Math.sin(a) * 0.09);
      });
      orb.position.y = 0.09 + Math.sin(t * 2) * 0.008;
    });
  }
  if (lights && tier >= 2) {
    const l = new THREE.PointLight(primary, tier === 3 ? 0.9 : 0.6, 1.4, 2);
    l.position.y = top + 0.1;
    g.add(l);
  }
  return {
    group: g,
    mats,
    update(t) {
      core.emissiveIntensity = coreI * (0.8 + Math.sin(t * 3) * 0.2);
      for (const a of animated) a(t);
    },
  };
}

/**
 * Busur / railgun bertingkat (Ranger). Dibangun dengan ujung di y = ±H, z ≈ 0 (sisi tali), lengkung ke −Z,
 * lalu diskalakan supaya ujungnya tepat di ujung tali (tali digambar & ditarik oleh weapons.ts).
 */
function buildBow(tier: number, primary: string, lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const limbMat = tier === 0 ? std("#5b3a22", 0.05, 0.65) : tier === 1 ? std("#cbd5e1", 0.85, 0.25) : std("#18181b", 0.85, 0.25);
  const trim = std(tier >= 2 ? "#f59e0b" : tier === 1 ? "#e2e8f0" : "#a16207", 0.9, 0.3);
  const coreI = tier === 0 ? 0.8 : 2.4;
  const core = emissive(primary, coreI, { transparent: true, opacity: 0.92, roughness: 0.05 });
  const mats: THREE.Material[] = [limbMat, trim, core];
  const H = 0.58;
  const zc = (y: number) => -0.18 + 0.18 * Math.pow(Math.abs(y) / H, 1.7);
  // Lengan busur: profil samping (z, y) yang ditebalkan → diekstrusi ke X.
  const limb = (sign: number, layer: number) => {
    const s = new THREE.Shape();
    const steps = 14;
    const th = (y: number) => (0.026 - 0.016 * (y / H)) * (1 - layer * 0.3);
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const y = 0.06 + ((H - 0.06) * i) / steps;
      pts.push([zc(y) - th(y) - layer * 0.012, y]);
    }
    for (let i = steps; i >= 0; i--) {
      const y = 0.06 + ((H - 0.06) * i) / steps;
      pts.push([zc(y) + th(y) * 0.4 - layer * 0.012, y]);
    }
    s.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
    const width = (tier >= 2 ? 0.036 : 0.028) * (1 - layer * 0.35);
    const geo = ext(s, width, 0.003).rotateY(-Math.PI / 2); // bentuk x → z
    if (sign < 0) geo.scale(1, -1, 1);
    return geo;
  };
  for (const sign of [-1, 1]) {
    inner.add(mesh(limb(sign, 0), limbMat));
    if (tier >= 1) inner.add(mesh(limb(sign, 1), trim));
    if (tier >= 2) {
      // Sirip bilah di punggung lengan + garis energi.
      for (let i = 0; i < (tier === 3 ? 3 : 2); i++) {
        const y = 0.2 + i * 0.12;
        inner.add(mesh(spikeGeo(0.008, tier === 3 ? 0.075 : 0.05, V(0, sign * 0.4, -1), V(0, sign * y, zc(y) - 0.02)), tier === 3 ? trim : limbMat));
      }
      inner.add(mesh(new THREE.BoxGeometry(0.006, 0.28, 0.006).translate(0, sign * 0.3, zc(0.3) - 0.03), core));
    }
    const tip = mesh(new THREE.OctahedronGeometry(tier >= 1 ? 0.018 : 0.012).scale(0.7, 1.6, 0.7), tier >= 1 ? core : trim);
    tip.position.set(0, sign * (H + 0.012), 0.004);
    inner.add(tip);
  }
  // Riser bertingkat; SR/SSR jadi "railgun" dengan kumparan energi.
  inner.add(mesh(new THREE.BoxGeometry(0.035, 0.2, 0.05).translate(0, 0, -0.18), limbMat));
  inner.add(mesh(new THREE.BoxGeometry(0.04, 0.05, 0.06).translate(0, 0.08, -0.19), trim));
  inner.add(mesh(new THREE.BoxGeometry(0.04, 0.05, 0.06).translate(0, -0.08, -0.19), trim));
  const coils: THREE.Mesh[] = [];
  if (tier >= 2) {
    for (let i = 0; i < 3; i++) {
      const c = mesh(new THREE.TorusGeometry(0.03, 0.004, 5, 20), core);
      c.position.set(0, 0, -0.235 - i * 0.025);
      coils.push(c);
      inner.add(c);
    }
    inner.add(mesh(new THREE.BoxGeometry(0.014, 0.014, 0.12).translate(0, 0, -0.26), trim));
    const gem = mesh(new THREE.OctahedronGeometry(0.022).scale(1, 1.3, 0.7), core);
    gem.position.set(0, 0, -0.215);
    const h = halo(primary, 0.2, 0.6);
    h.position.set(0, 0, -0.24);
    inner.add(gem, h);
    mats.push(h.material);
  }
  if (lights && tier >= 2) {
    const l = new THREE.PointLight(primary, tier === 3 ? 0.8 : 0.5, 1.4, 2);
    l.position.set(0, 0, -0.2);
    inner.add(l);
  }
  return {
    group: g,
    mats,
    update(t) {
      core.emissiveIntensity = coreI * (0.8 + Math.sin(t * 3.4) * 0.2);
      coils.forEach((c, i) => c.scale.setScalar(1 + Math.sin(t * 6 - i * 0.9) * 0.12));
    },
    fitBow(top, bot) {
      const half = Math.max(0.1, (top.y - bot.y) / 2);
      inner.scale.setScalar(half / H);
      inner.position.set((top.x + bot.x) / 2, (top.y + bot.y) / 2, (top.z + bot.z) / 2);
    },
  };
}

/**
 * Ganti senjata di tangan dengan model procedural bertema senjata utama (bentuk sesuai role & rarity).
 * Model bawaan (KayKit / procedural lama) disembunyikan; tali busur tetap dari weapons.ts, diwarnai neon.
 */
export function styleWeapon(w: Weapon | null, def: GearDef | null | undefined, opts: GearVisualOptions = {}): Weapon | null {
  const v = weaponVfx(def);
  if (!w || !v) return w;
  const sec = v.colorSecondary === "#1E1B4B" ? "#e9d5ff" : v.colorSecondary;
  const lights = !!opts.lights;
  // Claymore SSR: inti kristal ungu menyala (emas jadi warna trim & partikel).
  const build = v.trailType === "slash" ? buildSword(v.tier, v.tier === 3 ? "#a855f7" : v.colorPrimary, v.tier === 3 ? "#fbbf24" : sec, lights) : v.trailType === "orb" ? buildStaff(v.tier, v.tier === 3 ? "#a855f7" : v.colorPrimary, v.tier === 3 ? "#fbbf24" : sec, lights) : buildBow(v.tier, v.colorPrimary, lights);
  build.group.name = "gear:weapon";
  w.obj.add(build.group);
  const own = new Set<THREE.Object3D>();
  build.group.traverse((o) => own.add(o));
  const stringMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const neon = new THREE.MeshBasicMaterial({ color: v.tier === 0 ? "#f1ece0" : v.colorPrimary, toneMapped: false });
  const top = V();
  const bot = V();
  const axis = V();
  const tmp = V();
  let seen = -1;
  /** Sembunyikan mesh senjata bawaan (termasuk model KayKit yang dimuat belakangan); tali → neon. */
  const hideOriginal = () => {
    let n = 0;
    w.obj.traverse(() => n++);
    if (n === seen) return;
    seen = n;
    w.obj.traverse((o) => {
      if (own.has(o) || o === w.obj) return;
      if (o.name === "bow:string") {
        const m = o as THREE.Mesh;
        if (!stringMats.has(m)) {
          stringMats.set(m, m.material);
          m.material = neon;
        }
        return;
      }
      if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) o.visible = false;
    });
  };
  return {
    obj: w.obj,
    update(t, draw) {
      w.update(t, draw);
      hideOriginal();
      if (build.fitBow && stringMats.size) {
        let hiY = -Infinity;
        let loY = Infinity;
        for (const m of stringMats.keys()) {
          axis.set(0, 1, 0).applyQuaternion(m.quaternion).multiplyScalar(m.scale.y / 2);
          for (const sgn of [-1, 1]) {
            tmp.copy(m.position).addScaledVector(axis, sgn);
            if (tmp.y > hiY) {
              hiY = tmp.y;
              top.copy(tmp);
            }
            if (tmp.y < loY) {
              loY = tmp.y;
              bot.copy(tmp);
            }
          }
        }
        build.fitBow(top, bot);
      }
      build.update(t);
    },
    dispose() {
      w.obj.remove(build.group);
      build.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
        if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).dispose();
      });
      for (const m of build.mats) m.dispose();
      for (const [m, mat] of stringMats) m.material = mat;
      neon.dispose();
      w.obj.traverse((o) => {
        o.visible = true;
      });
      w.dispose();
    },
  };
}
