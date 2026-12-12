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
import { GEAR_SLOTS, weaponKind, weaponVfx, type GearDef, type GearLook, type Rarity } from "./gear";
import { softTexture } from "./vfx";
import { mountInHand, type Weapon } from "./weapons";

export type { GearLook };
export interface GearDress {
  update(t: number): void;
  dispose(): void;
  /** Ada sayap (kostum/aksesori) yang terpasang. */
  hasWings?: boolean;
  /** Mode terbang: on 0..1, flap = pengali ritme kepakan (take-off/naik), spread 0..1 = bentang lebar (glide cepat). */
  setFlight?(f: { on: number; flap: number; spread: number }): void;
}
export interface GearVisualOptions {
  /** PointLight kecil di senjata/sayap/kristal (profil). Di dunia dimatikan supaya shader tidak dikompilasi ulang. */
  lights?: boolean;
}

/** Kunci perubahan tampilan gear (id per slot). */
export const gearLookKey = (g: GearLook | null | undefined) =>
  g ? [...GEAR_SLOTS.map((s) => g[s]?.id ?? ""), g.costume ? JSON.stringify(g.costume) + (g.costumeFem ? "f" : "m") : ""].join("|") : "";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TIER: Record<Rarity, number> = { Common: 0, R: 1, SR: 2, SSR: 3, MYTHIC: 3 };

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
  // Ukur di pose dasar (bind pose), bukan pose saat ini (duduk, jalan, animasi setengah jalan) → ukuran
  // gear selalu sama di layar Pilih Karakter, profil & dunia. Pose disimpan lalu dikembalikan (restore()).
  const savedPose: { b: THREE.Bone; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }[] = [];
  model.traverse((o) => {
    const b = o as THREE.Bone;
    if (b.isBone) savedPose.push({ b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() });
  });
  const posed = new Set<THREE.Skeleton>();
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.skeleton && !posed.has(m.skeleton)) {
      posed.add(m.skeleton);
      m.skeleton.pose();
    }
  });
  model.updateMatrixWorld(true);
  const restore = () => {
    for (const { b, p, q, s } of savedPose) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    model.updateMatrixWorld(true);
    for (const sk of posed) sk.update();
  };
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
  /** Arah depan badan di ruang model (dari tulang), dipakai kain untuk arah hadap. */
  const frontM = new THREE.Vector3(0, 0, 1);
  if (hipsP && neckP && lL && lR) {
    const up = neckP.clone().sub(hipsP).normalize();
    const left = lL.clone().sub(lR);
    left.addScaledVector(up, -left.dot(up)).normalize();
    const front = new THREE.Vector3().crossVectors(left, up).normalize();
    frontM.copy(front);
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
  /** Telusuri titik mesh ber-skin yang dominan ke tulang `names` (posisi di ruang badan, pose dasar). */
  const each = (names: string[], cb: (m: THREE.SkinnedMesh, k: number, p: THREE.Vector3) => void) => {
    const v = new THREE.Vector3();
    for (const m of meshes) {
      const ids = new Set(names.map((n) => m.skeleton.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0));
      const { skinIndex: J, skinWeight: W, position: P } = m.geometry.attributes;
      if (!ids.size || !J || !W || !P) continue;
      const toModel = modelInv.clone().multiply(m.matrixWorld);
      const step = Math.max(1, Math.floor(P.count / 12000));
      for (let k = 0; k < P.count; k += step) {
        let w = 0;
        for (let c = 0; c < 4; c++) if (ids.has(J.getComponent(k, c))) w += W.getComponent(k, c);
        if (w > 0.5) cb(m, k, m.getVertexPosition(k, v).applyMatrix4(toModel));
      }
    }
  };
  return { bone, points, each, restore, front: frontM, toWorld: bodyToWorld, toBody: modelInv };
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
  /** Terbang (lihat GearDress.setFlight): sayap tidak dilipat karena kecepatan, kepakan & bentang diatur dari sini. */
  fly: { on: number; flap: number; spread: number };
}
/** Seberapa "berlari" (0..1) untuk melipat sayap — saat terbang sayap tetap terbentang. */
const wingRun = (m: Motion) => Math.min(1, m.speed / 2.5) * (1 - m.fly.on);

// ------------------------------------------------------------------ Sayap Seraphim (sesuai ikon)
/**
 * Sayap malaikat berbulu indigo gelap dengan tepi bercahaya ungu muda. Tulang sayap dua ruas
 * (bahu → pergelangan) sehingga sayap menekuk saat mengepak; kepakan asimetris (turun cepat, naik pelan),
 * bulu primer mengembang/menutup dengan jeda, dan sayap terlipat ke belakang saat berlari.
 */
interface WingPalette {
  root: string;
  mid: string;
  tip: string;
  emissive: string;
  emissiveIntensity: number;
  rim: string;
  bone: string;
  sparkle: [string, string];
  /** Bulu putih yang jatuh pelan (kostum Seraphim). */
  falling: boolean;
}
const SHADOW_WINGS: WingPalette = { root: "#0c0a24", mid: "#28236b", tip: "#6b5bd6", emissive: "#2e1065", emissiveIntensity: 0.5, rim: "#d8b4fe", bone: "#c084fc", sparkle: ["#ffffff", "#e9d5ff"], falling: false };
/** Kostum "Seraphim Pure White Wings": putih mutiara, pancaran biru-putih lembut. */
const PURE_WINGS: WingPalette = { root: "#dbe7f3", mid: "#f4f8fc", tip: "#ffffff", emissive: "#e0f2fe", emissiveIntensity: 0.4, rim: "#bae6fd", bone: "#fde68a", sparkle: ["#ffffff", "#fde68a"], falling: true };

/** Kepak sayap kostum (bentuk non-bulu): rotasi bahu sayap + lipat saat berlari. */
function flapper(motion: Motion, anims: Anims, pivots: { g: THREE.Group; s: number }[], speed = 1.6, amp = 0.22, fold = 0.7) {
  let phase = 0;
  let k = 0;
  anims.push(() => {
    const dt = motion.dt;
    k += (wingRun(motion) - k) * Math.min(1, dt * 3);
    phase += dt * (speed + k * 1.6) * motion.fly.flap;
    const f = Math.sin(phase) + 0.25 * Math.sin(phase * 2);
    const sp = motion.fly.spread;
    const a = amp * (1 + motion.fly.on * 0.4) * (1 - 0.7 * sp);
    for (const { g, s } of pivots) g.rotation.set(0.05 * f, s * (0.3 - sp * 0.22 + k * fold + a * f * (1 - 0.5 * k)), s * (0.12 * f - k * 0.1));
  });
}

/** Sayap iblis bermembran: tulang hitam tajam (3 jari) + selaput merah gelap menyala. */
function buildDemonWings(u: number, motion: Motion, anims: Anims, mats: THREE.Material[]) {
  const root = new THREE.Group();
  const boneMat = std("#0a0507", 0.5, 0.35);
  const membrane = new THREE.MeshStandardMaterial({ color: "#5b0a12", emissive: "#dc2626", emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.93 });
  const claw = std("#1a0a0c", 0.6, 0.3);
  mats.push(boneMat, membrane, claw);
  const pivots: { g: THREE.Group; s: number }[] = [];
  root.scale.setScalar(1.3);
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    root.add(g);
    pivots.push({ g, s });
    const wrist = V(s * 0.2 * u, 0.24 * u, -0.03 * u);
    g.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(), V(s * 0.06 * u, 0.2 * u, -0.01 * u), wrist), 10, 0.012 * u, 6, false), boneMat));
    const tips = [V(s * 0.46 * u, 0.3 * u, -0.05 * u), V(s * 0.44 * u, 0.06 * u, -0.05 * u), V(s * 0.32 * u, -0.14 * u, -0.04 * u)];
    for (const t of tips) g.add(mesh(new THREE.TubeGeometry(new THREE.LineCurve3(wrist, t), 4, 0.007 * u, 5, false), boneMat));
    g.add(mesh(spikeGeo(0.012 * u, 0.06 * u, V(s * 0.3, 1, 0), wrist.clone()), claw));
    // Selaput: segitiga antar-jari dengan tepi bawah melengkung (scallop) ke badan.
    const pts = [V(0, -0.02 * u, 0), wrist, ...tips, V(s * 0.12 * u, -0.2 * u, -0.02 * u)];
    const pos: number[] = [];
    const fan = [wrist, tips[0], tips[1], tips[2], pts[5], pts[0]];
    for (let i = 1; i < fan.length - 1; i++) {
      const a = fan[0];
      const b = fan[i];
      const c = fan[i + 1];
      // Lengkung ke dalam pada tepi luar (b→c).
      const mid = b.clone().add(c).multiplyScalar(0.5).lerp(a, 0.18);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, mid.x, mid.y, mid.z, a.x, a.y, a.z, mid.x, mid.y, mid.z, c.x, c.y, c.z);
    }
    pos.push(pts[0].x, pts[0].y, pts[0].z, wrist.x, wrist.y, wrist.z, pts[5].x, pts[5].y, pts[5].z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    g.add(mesh(geo, membrane));
  }
  flapper(motion, anims, pivots, 1.4, 0.26, 0.8);
  anims.push((t) => {
    membrane.emissiveIntensity = 0.45 + Math.sin(t * 2.4) * 0.15;
  });
  return root;
}

/** Sayap mekanik: rumah thruster + 5 bilah energi hologram cyan yang mengembang. */
function buildMechaWings(u: number, motion: Motion, anims: Anims, mats: THREE.Material[]) {
  const root = new THREE.Group();
  const metal = std("#2a2f3a", 0.85, 0.3);
  const blade = new THREE.MeshBasicMaterial({ color: "#22d3ee", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const core = emissive("#06b6d4", 2.4, { toneMapped: false });
  mats.push(metal, blade, core);
  root.scale.setScalar(1.7);
  root.add(mesh(new THREE.BoxGeometry(0.16 * u, 0.12 * u, 0.05 * u), metal));
  const c = mesh(new THREE.CylinderGeometry(0.025 * u, 0.025 * u, 0.02 * u, 16).rotateX(Math.PI / 2), core);
  c.position.z = -0.03 * u;
  root.add(c);
  const blades: { g: THREE.Group; s: number; i: number }[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      g.position.set(s * 0.07 * u, 0.02 * u, -0.01 * u);
      const len = (0.34 - i * 0.04) * u;
      const b = mesh(new THREE.BoxGeometry(len, 0.03 * u, 0.004 * u).translate((s * len) / 2, 0, 0), blade);
      const arm = mesh(new THREE.BoxGeometry(0.06 * u, 0.012 * u, 0.012 * u).translate(s * 0.03 * u, 0, 0), metal);
      g.add(b, arm);
      root.add(g);
      blades.push({ g, s, i });
    }
  }
  let open = 0;
  anims.push((t) => {
    const run = wingRun(motion);
    open += (1 - run * 0.6 + motion.fly.spread * 0.25 - open) * Math.min(1, motion.dt * 3);
    for (const { g, s, i } of blades) g.rotation.set(0, s * 0.25, s * (0.9 - i * 0.42) * open + Math.sin(t * 2 + i) * 0.03);
    blade.opacity = 0.45 + Math.sin(t * 5) * 0.1;
  });
  return root;
}

/** Sayap kupu-kupu kristal: 2 cuping per sisi, tembus pandang ungu-biru dengan tepi bercahaya. */
function buildButterflyWings(u: number, motion: Motion, anims: Anims, mats: THREE.Material[]) {
  const root = new THREE.Group();
  const fill = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const rim = new THREE.LineBasicMaterial({ color: "#e9d5ff", transparent: true, opacity: 0.9, toneMapped: false });
  mats.push(fill, rim);
  const pivots: { g: THREE.Group; s: number }[] = [];
  root.scale.setScalar(1.5);
  const lobe = (s: number, w: number, h: number, up: boolean) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    if (up) sh.bezierCurveTo(s * w * 0.3, h * 1.1, s * w * 1.1, h * 1.05, s * w, h * 0.45).bezierCurveTo(s * w * 0.9, h * 0.1, s * w * 0.4, 0, 0, 0);
    else sh.bezierCurveTo(s * w * 0.6, -h * 0.1, s * w * 0.95, -h * 0.7, s * w * 0.55, -h).bezierCurveTo(s * w * 0.3, -h * 0.9, s * w * 0.1, -h * 0.4, 0, 0);
    const geo = new THREE.ShapeGeometry(sh, 12);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const d = Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / Math.max(w, h));
      c.set("#7c3aed").lerp(new THREE.Color("#38bdf8"), d);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(sh.getPoints(24).map((v) => V(v.x, v.y, 0.001))), rim);
    return [mesh(geo, fill), line];
  };
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.add(...lobe(s, 0.36 * u, 0.36 * u, true), ...lobe(s, 0.24 * u, 0.26 * u, false));
    root.add(g);
    pivots.push({ g, s });
  }
  flapper(motion, anims, pivots, 2.2, 0.35, 0.9);
  anims.push((t) => {
    fill.opacity = 0.5 + Math.sin(t * 3) * 0.08;
  });
  return root;
}

function buildWings(u: number, motion: Motion, anims: Anims, mats: THREE.Material[], pal: WingPalette = SHADOW_WINGS) {
  const root = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.08, roughness: 0.62, emissive: pal.emissive, emissiveIntensity: pal.emissiveIntensity, side: THREE.DoubleSide });
  // Tepi bercahaya: sebidang dengan bulu tapi kedalamannya didorong ke belakang (polygonOffset) → hanya
  // pinggiran di luar siluet bulu yang terlihat, dari depan maupun belakang.
  const rimMat = new THREE.MeshBasicMaterial({
    color: pal.rim,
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
  const boneMat = emissive(pal.bone, 1.6);
  mats.push(featherMat, rimMat, boneMat);
  const cRoot = new THREE.Color(pal.root);
  const cMid = new THREE.Color(pal.mid);
  const cTip = new THREE.Color(pal.tip);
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
      const sp = new THREE.Sprite(spriteMat(i % 2 ? pal.sparkle[0] : pal.sparkle[1], 0));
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
      k += (wingRun(motion) - k) * Math.min(1, dt * 3);
      phase += dt * (1.6 + k * 1.8) * motion.fly.flap;
      const flap = Math.sin(phase) + 0.25 * Math.sin(phase * 2); // turun cepat, naik pelan
      // Terbang: kepakan lebih lebar; glide cepat = sayap dibentangkan lebar & hampir diam.
      const amp = (1 - 0.55 * k) * (1 + motion.fly.on * 0.35) * (1 - 0.75 * motion.fly.spread);
      const lag = Math.sin(phase - 0.9);
      shoulder.rotation.set(0.06 * flap * amp, s * (0.32 - motion.fly.spread * 0.26 + k * 0.75 + 0.12 * flap * amp), s * (0.2 * flap * amp - k * 0.12 - motion.fly.spread * 0.08));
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
  if (pal.falling) {
    // Bulu putih kecil yang lepas & jatuh pelan sambil bergoyang (satu geometri dipakai bersama).
    const geo = new THREE.ShapeGeometry(
      (() => {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.bezierCurveTo(0.5, 0.15, 0.45, 0.8, 0.03, 1);
        sh.bezierCurveTo(-0.25, 0.85, -0.35, 0.25, 0, 0);
        return sh;
      })(),
      4,
    ).scale(0.05 * u, 0.09 * u, 1);
    const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    mats.push(mat);
    const drops = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(geo, mat);
      m.userData.seed = i / 6 + Math.random() * 0.1;
      m.userData.side = i % 2 ? 1 : -1;
      root.add(m);
      return m;
    });
    anims.push((t) => {
      for (const m of drops) {
        const cyc = (t * 0.16 + (m.userData.seed as number)) % 1;
        const s = m.userData.side as number;
        m.position.set(s * (0.18 + 0.12 * Math.sin(cyc * 9)) * u, (0.35 - cyc * 1.1) * u, (-0.05 - cyc * 0.15) * u);
        m.rotation.set(Math.sin(t * 2 + cyc * 12) * 0.6, cyc * 6, Math.sin(t * 1.4 + cyc * 8) * 0.8);
        m.scale.setScalar(cyc < 0.08 ? cyc / 0.08 : cyc > 0.85 ? (1 - cyc) / 0.15 : 1);
      }
    });
  }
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
  o: {
    W: number;
    L: number;
    cols: number;
    rows: number;
    side: 1 | -1;
    u: number;
    flare: number;
    outer: THREE.Material;
    lining: THREE.Material;
    limit?: (yLocal: number) => number;
    /** Permukaan badan & kostum yang DIUKUR TIAP FRAME (pose sebenarnya) → kain tidak pernah lebih dalam dari ini. */
    surface?: () => SurfacePoint[];
    margin?: number;
    /** Tepi kain membungkus ke depan mengikuti lengkung punggung/bahu (satuan u). */
    wrap?: number;
    /** Kedalaman lipatan vertikal (satuan u). */
    folds?: number;
    /** Root model: arah hadap kain = `yawFwd` (arah depan badan di ruang model) diputar rotasi root → tidak ikut tulang dada. */
    yawRef?: THREE.Object3D;
    yawFwd?: THREE.Vector3;
  },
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
    const e = Math.min(1, Math.abs(x / (W / 2)));
    const wrap = (o.wrap ?? 0) * u * e * e * (1 - 0.55 * t);
    const fold = (o.folds ?? 0) * u * Math.sin((x / W) * Math.PI * 7) * (0.3 + 0.7 * t);
    rest[i * 3 + 2] = side * (0.008 * u + t * t * o.flare * u + Math.abs(x / W) * 0.02 * u * side * -1 - wrap + fold);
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
  const tPos = new THREE.Vector3();
  const tQuat = new THREE.Quaternion();
  const tScale = new THREE.Vector3();
  const tFwd = new THREE.Vector3();
  const tYaw = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const AX = new THREE.Vector3(1, 0, 0);
  const tPitch = new THREE.Quaternion();
  /** Angkatan kain ke belakang saat berlari (dihaluskan): 0 = menjuntai, 1 = berkibar penuh. */
  let lift = 0;
  /** Condong badan (dari tulang tambatan) saat diam = acuan; selisihnya saat berlari dipakai untuk sudut kain. */
  let leanBase = NaN;
  let leanNow = 0;
  const gUp = new THREE.Vector3();
  /** Ruang lokal ASLI grup (untuk menulis geometri yang dirender lewat matrixWorld grup). */
  const Gi = new THREE.Matrix4();
  const w2 = new THREE.Vector3();
  /** Bingkai frame sebelumnya: kain dibawa ikut berpindah/berputar bersama badan (tidak tertinggal saat lari). */
  const Mprev = new THREE.Matrix4();
  const D = new THREE.Matrix4();
  let hasPrev = false;
  const pin = (i: number) => {
    v.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(M);
    P[i * 3] = Q[i * 3] = v.x;
    P[i * 3 + 1] = Q[i * 3 + 1] = v.y;
    P[i * 3 + 2] = Q[i * 3 + 2] = v.z;
  };
  // Peta kedalaman permukaan badan di bingkai kain (x × y), diisi ulang tiap frame dari titik hidup.
  const GX = 14;
  const GY = 26;
  const depth = new Float32Array(GX * GY);
  const halfX = W * 0.8;
  const sv = new THREE.Vector3();
  const fillDepth = () => {
    depth.fill(Infinity);
    for (const { m, i } of o.surface!()) {
      m.getVertexPosition(i, sv).applyMatrix4(m.matrixWorld).applyMatrix4(Mi);
      const gx = Math.round(((sv.x + halfX) / (2 * halfX)) * (GX - 1));
      const gy = Math.round((-sv.y / L) * (GY - 1));
      const z = sv.z * -side; // makin kecil = makin ke sisi kain
      for (let a = gy - 1; a <= gy + 1; a++)
        for (let b = gx - 1; b <= gx + 1; b++) if (a >= 0 && a < GY && b >= 0 && b < GX) depth[a * GX + b] = Math.min(depth[a * GX + b], z);
    }
  };
  anims.push((t) => {
    const dt = Math.min(motion.dt, 1 / 30);
    g.updateWorldMatrix(true, false);
    // Bingkai kain: POSISI ikut tambatan (tengkuk di Spine2), tapi ARAH hanya yaw badan → kain selalu
    // menjuntai tegak walau tulang dada rig mocap condong/berputar jauh dari pose dasarnya.
    g.matrixWorld.decompose(tPos, tQuat, tScale);
    gUp.set(0, 1, 0).applyQuaternion(tQuat); // sumbu atas tulang tambatan (ikut condong badan)
    // Arah hadap dari root model (bukan tulang dada: di animasi lari mocap, dada berputar jauh dari pose dasar).
    if (o.yawRef) {
      o.yawRef.getWorldQuaternion(tQuat);
      tFwd.copy(o.yawFwd ?? UP.clone().set(0, 0, 1)).applyQuaternion(tQuat);
    } else tFwd.set(0, 0, 1).applyQuaternion(tQuat);
    tFwd.y = 0;
    if (tFwd.lengthSq() < 1e-6) tFwd.set(0, 0, 1);
    tFwd.normalize();
    gUp.normalize();
    tYaw.setFromAxisAngle(UP, Math.atan2(tFwd.x, tFwd.z));
    // Berlari → bentuk diam kain ikut terangkat ke belakang (jubah mengalir, bukan papan tegak).
    lift += (Math.min(1, motion.speed / 2.6) - lift) * Math.min(1, Math.max(0, motion.dt) * 4);
    // Condong ke depan relatif terhadap acuan diam → kain menjuntai di luar punggung yang condong (tidak menumpuk di leher).
    const lean = Math.atan2(gUp.dot(tFwd), Math.max(1e-3, gUp.y));
    if (Number.isNaN(leanBase)) leanBase = lean;
    if (motion.speed < 0.3) leanBase += (lean - leanBase) * Math.min(1, Math.max(0, motion.dt) * 2);
    leanNow += (THREE.MathUtils.clamp(lean - leanBase, 0, 1.1) - leanNow) * Math.min(1, Math.max(0, motion.dt) * 8);
    // Sudut positif = ujung kain ke belakang badan (terukur): condong badan + kibaran kecil sesuai kecepatan.
    if (side < 0) tYaw.multiply(tPitch.setFromAxisAngle(AX, leanNow * 0.85 + lift * 0.3 + Math.sin(t * 7) * 0.05 * lift));
    M.compose(tPos, tYaw, tScale);
    Mi.copy(M).invert();
    Gi.copy(g.matrixWorld).invert();
    const s = M.getMaxScaleOnAxis();
    // Awal atau teleport → kembali ke bentuk diam.
    v.set(rest[0], rest[1], rest[2]).applyMatrix4(M);
    if (!ready || Math.hypot(v.x - P[0], v.y - P[1], v.z - P[2]) > L * s * 1.5) {
      for (let i = 0; i < n; i++) pin(i);
      ready = true;
    } else if (hasPrev) {
      // Bawa semua titik (posisi kini & sebelumnya) mengikuti perpindahan badan sejak frame lalu.
      D.copy(M).multiply(Mprev.clone().invert());
      for (let i = 0; i < n; i++) {
        const a = i * 3;
        v.set(P[a], P[a + 1], P[a + 2]).applyMatrix4(D);
        P[a] = v.x;
        P[a + 1] = v.y;
        P[a + 2] = v.z;
        v.set(Q[a], Q[a + 1], Q[a + 2]).applyMatrix4(D);
        Q[a] = v.x;
        Q[a + 1] = v.y;
        Q[a + 2] = v.z;
      }
    }
    Mprev.copy(M);
    hasPrev = true;
    if (dt <= 0) return;
    // Gravitasi + angin berembus (arah keluar dari badan, sedikit menyamping).
    const gy = -9.8 * s * 0.9;
    wind.set(Math.sin(t * 0.5) * 0.35, 0.05, side).transformDirection(M);
    // Angin relatif: makin cepat berlari, kain makin terdorong ke belakang & berkibar.
    // Dorongan angin saat lari dibatasi kecil: terlalu kuat → kain tertiup melewati kepala & terbalik ke depan.
    const ws = s * (1.3 + Math.sin(t * 1.3) * 0.9 + Math.min(4, motion.speed) * 0.3);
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
    if (o.surface) fillDepth();
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      v.set(P[a], P[a + 1], P[a + 2]).applyMatrix4(Mi);
      const tt = row(i) / rows;
      let lim = side * (0.004 * u + tt * (side < 0 ? 0.035 : 0.02) * u);
      // Lekuk badan (pinggul, bokong, paha) → kain tetap di luar permukaan.
      const body = o.limit ? o.limit(v.y) : NaN;
      if (!Number.isNaN(body)) lim = side < 0 ? Math.min(lim, body) : Math.max(lim, body);
      if (o.surface) {
        const gx = Math.round(((v.x + halfX) / (2 * halfX)) * (GX - 1));
        const gy = Math.round((-v.y / L) * (GY - 1));
        const d = gx >= 0 && gx < GX && gy >= 0 && gy < GY ? depth[gy * GX + gx] : Infinity;
        if (d < Infinity) lim = side < 0 ? Math.min(lim, d - (o.margin ?? 0)) : Math.max(lim, -d + (o.margin ?? 0));
        if (row(i) === 0 && d === Infinity) lim = v.z;
      }
      if ((row(i) > 0 || o.surface) && (side < 0 ? v.z > lim : v.z < lim)) {
        v.z = lim;
        if (v.y > 0 && row(i) > 0) v.y = 0;
        const w = v.clone().applyMatrix4(M);
        P[a] = w.x;
        P[a + 1] = w.y;
        P[a + 2] = w.z;
      }
      w2.set(P[a], P[a + 1], P[a + 2]).applyMatrix4(Gi);
      pos.setXYZ(i, w2.x, w2.y, w2.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return g;
}

/** Satu titik permukaan (mesh + nomor verteks) yang posisinya dibaca di pose saat ini. */
interface SurfacePoint {
  m: THREE.Mesh;
  i: number;
}

// ------------------------------------------------------------------ Pemasang gear tubuh
export function dressGear(model: THREE.Object3D, look: GearLook | null | undefined, opts: GearVisualOptions = {}): GearDress {
  const mounts: THREE.Object3D[] = [];
  const anims: Anims = [];
  const hidden: THREE.Object3D[] = [];
  const mats: THREE.Material[] = [];
  const disposables: { dispose(): void }[] = [];
  /** Material baju asli yang diganti sementara oleh kostum (dikembalikan saat dispose). */
  const swapped: [THREE.Mesh, THREE.Material][] = [];
  const motion: Motion = { t: 0, dt: 0, speed: 0, fly: { on: 0, flap: 1, spread: 0 } };
  let hasWings = false;
  const empty: GearDress = { update: () => undefined, dispose: () => undefined };
  if (!look) return empty;
  const body = bodyOf(model);
  const spine2 = body.bone("Spine2");
  const head = body.bone("Head");
  if (!spine2 || !head) {
    body.restore();
    return empty;
  }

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

  /** Dijalankan setelah SEMUA gear terpasang, masih di pose dasar. */
  const late: (() => void)[] = [];
  const isUnder = (obj: THREE.Object3D, skip: Set<THREE.Object3D>) => {
    for (let q: THREE.Object3D | null = obj; q; q = q.parent) if (skip.has(q) || q.userData.noCollide) return true;
    return false;
  };
  /**
   * Pilih titik permukaan terluar: `key` membagi badan jadi petak (−1 = abaikan), `score` terbesar menang.
   * Termasuk gear/kostum yang terpasang di tulang itu. Titiknya sedikit (≤ jumlah petak) → murah dibaca tiap frame.
   */
  const pickSurface = (bones: string[], key: (p: THREE.Vector3) => number, score: (p: THREE.Vector3) => number, skip: Set<THREE.Object3D>): SurfacePoint[] => {
    const best = new Map<number, { s: number; pt: SurfacePoint }>();
    const take = (m: THREE.Mesh, i: number, p: THREE.Vector3) => {
      const k = key(p);
      if (k < 0) return;
      const sc = score(p);
      const cur = best.get(k);
      if (!cur || sc > cur.s) best.set(k, { s: sc, pt: { m, i } });
    };
    body.each(bones, take);
    const v = new THREE.Vector3();
    for (const g of mounts) {
      if (!g.parent || !bones.includes(g.parent.name)) continue;
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || isUnder(m, skip)) return;
        const mat = m.material as THREE.Material;
        if (Array.isArray(m.material) || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.opacity < 0.6)) return;
        const pa = m.geometry.getAttribute("position");
        for (let i = 0; i < pa.count; i++) take(m, i, v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).applyMatrix4(body.toBody));
      });
    }
    return [...best.values()].map((b) => b.pt);
  };
  const TORSO_LEGS = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "LeftShoulder", "RightShoulder", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"];
  /** Permukaan belakang badan (untuk jubah selebar W dari `top` sepanjang L). */
  const backSurface = (W: number, top: number, L: number, skip: THREE.Object3D[]) => {
    let pts: SurfacePoint[] = [];
    late.push(() => {
      const far = back - 0.14 * u; // sayap & hiasan yang menjorok jauh bukan penghalang
      pts = pickSurface(
        TORSO_LEGS,
        (p) => {
          const gx = Math.floor(((p.x - cx) / (W * 1.5) + 0.5) * 12);
          const gy = Math.floor(((top + 0.04 * u - p.y) / L) * 24);
          return p.z > cz || p.z < far || gx < 0 || gx > 11 || gy < 0 || gy > 24 ? -1 : gy * 12 + gx;
        },
        (p) => -p.z,
        new Set(skip),
      );
    });
    return () => pts;
  };

  /**
   * Ubah potongan (koordinat ruang badan) jadi ikut rangka seperti baju di bawahnya: bobot tulang disalin dari titik
   * badan terdekat. `perVertex` = kain melentur; bila tidak, potongan kecil (kancing) tetap kaku tapi ikut kulitnya.
   */
  type SkinPt = { m: THREE.SkinnedMesh; k: number; p: THREE.Vector3 };
  let skinPts: SkinPt[] | null = null;
  const skinToBody = (geo: THREE.BufferGeometry, mat: THREE.Material, perVertex: boolean) => {
    if (!skinPts) {
      const list: SkinPt[] = [];
      body.each(["Hips", "Spine", "Spine1", "Spine2", "Neck", "LeftShoulder", "RightShoulder"], (m, k, p) => list.push({ m, k, p: p.clone() }));
      skinPts = list;
    }
    const pa = geo.attributes.position;
    const nearest = (p: THREE.Vector3, only?: THREE.SkinnedMesh): SkinPt | null => {
      let best: SkinPt | null = null;
      let bd = Infinity;
      for (const q of skinPts!) {
        if (only && q.m !== only) continue;
        const d = q.p.distanceToSquared(p);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      return best;
    };
    geo.computeBoundingBox();
    const first = nearest(geo.boundingBox!.getCenter(new THREE.Vector3()));
    if (!first) return null;
    const src = first.m;
    const J = src.geometry.attributes.skinIndex;
    const W = src.geometry.attributes.skinWeight;
    const si = new Uint16Array(pa.count * 4);
    const sw = new Float32Array(pa.count * 4);
    const p = new THREE.Vector3();
    const S = new THREE.Matrix4();
    const B = new THREE.Matrix4();
    const bindInv = src.bindMatrix.clone().invert();
    for (let i = 0; i < pa.count; i++) {
      p.fromBufferAttribute(pa, i);
      const k = (perVertex ? nearest(p, src) : first)!.k;
      S.elements.fill(0);
      let sum = 0;
      for (let c = 0; c < 4; c++) sum += W.getComponent(k, c);
      for (let c = 0; c < 4; c++) {
        const w = W.getComponent(k, c) / (sum || 1);
        const j = J.getComponent(k, c);
        si[i * 4 + c] = j;
        sw[i * 4 + c] = w;
        if (!w) continue;
        B.multiplyMatrices(src.skeleton.bones[j].matrixWorld, src.skeleton.boneInverses[j]);
        for (let e = 0; e < 16; e++) S.elements[e] += B.elements[e] * w;
      }
      // Kebalikan skinning → setelah di-skin, titik kembali tepat ke posisi yang dirancang.
      p.applyMatrix4(body.toWorld).applyMatrix4(S.invert()).applyMatrix4(bindInv);
      pa.setXYZ(i, p.x, p.y, p.z);
    }
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    geo.computeVertexNormals();
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.castShadow = true;
    sm.frustumCulled = false;
    sm.name = "gear:skin";
    sm.position.copy(src.position);
    sm.quaternion.copy(src.quaternion);
    sm.scale.copy(src.scale);
    (src.parent ?? model).add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(src.skeleton, src.bindMatrix);
    mounts.push(sm);
    return sm;
  };
  /** Jarak permukaan torso sebenarnya dari sumbu badan per (tinggi, sudut) — mengikuti lekuk dada, bukan elips. */
  const SA = 48;
  const SY = 44;
  let torsoMap: Float32Array | null = null;
  const torsoR = (y: number, ph: number) => {
    const hY = (neck.y + 0.1 * u - yLo) / SY;
    if (!torsoMap) {
      const raw = new Float32Array(SA * SY);
      body.each(["Hips", "Spine", "Spine1", "Spine2", "Neck", "LeftShoulder", "RightShoulder", "LeftUpLeg", "RightUpLeg"], (_m, _k, q) => {
        const r = Math.floor((q.y - yLo) / hY);
        if (r < 0 || r >= SY) return;
        const a = Math.floor(((Math.atan2(q.x - cx, q.z - cz) / (Math.PI * 2) + 1) % 1) * SA);
        raw[r * SA + a] = Math.max(raw[r * SA + a], Math.hypot(q.x - cx, q.z - cz));
      });
      const blur = (src: Float32Array, max: boolean) => {
        const out = new Float32Array(src.length);
        for (let r = 0; r < SY; r++)
          for (let a = 0; a < SA; a++) {
            let acc = 0;
            let cnt = 0;
            for (let dr = -1; dr <= 1; dr++)
              for (let da = -1; da <= 1; da++) {
                const val = src[Math.min(SY - 1, Math.max(0, r + dr)) * SA + ((a + da + SA) % SA)];
                if (!val) continue;
                if (max) acc = Math.max(acc, val);
                else acc += val;
                cnt++;
              }
            out[r * SA + a] = cnt ? (max ? acc : acc / cnt) : 0;
          }
        return out;
      };
      torsoMap = blur(blur(raw, true), false);
    }
    const r = Math.min(SY - 1, Math.max(0, Math.floor((y - yLo) / hY)));
    const f = (((ph / (Math.PI * 2) + 1) % 1) * SA - 0.5 + SA) % SA;
    const a0 = Math.floor(f);
    const sx = Math.sin(ph) / rx(y);
    const sz = Math.cos(ph) / (Math.cos(ph) >= 0 ? rzF(y) : rzB(y));
    const ell = 1 / Math.hypot(sx, sz);
    const v0 = torsoMap[r * SA + a0] || ell;
    const v1 = torsoMap[r * SA + ((a0 + 1) % SA)] || ell;
    return v0 + (v1 - v0) * (f - a0);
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
  if (helmet && skull && !look.costume?.headwear) {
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
  /** Sayap terpasang (kostum atau gear aksesori) → jubah panjang di punggung ditiadakan supaya tidak bertabrakan. */
  const wingsOn = !!look.costume?.wings || /wings/.test(look.accessory?.id ?? "");
  let capeKit: Kit | null = null;
  if (armor && !look.costume?.outfit) {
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
      pivot.add(buildCloth({ W: TW, L: Math.max(0.15 * u, (spine.y - knee.y) * 0.8), cols: 6, rows: 10, side: 1, u, flare: 0.02, outer, lining, limit: tabLimit, yawRef: model, yawFwd: body.front }, motion, anims));
      mount(body.bone("Spine") ?? spine2, pivot);
    }
  }

  // ---------------------------------------------------------------- Gloves / Boots
  const gloves = look.gloves;
  if (gloves && !look.costume?.outfit) {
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

  // ---------------------------------------------------------------- Costume (vanity): siluet & detail procedural
  // Baju dasar sudah diganti lewat costumeConfig (costumes.ts) & diwarnai ulang di sini; lalu dibangun lapisan
  // pakaian terpisah di luar badan (jas berekor, mantel terbelah, hakama berlipat, jubah, syal, epaulet…).
  // Semua geometri ringan (box/lathe/plane beberapa segmen) & material dibagi per kostum → tetap 60 FPS.
  const outfit = look.costume?.outfit;
  /** Pemakai perempuan → potongan pakaian versi cewek (rok, gaun, pita). */
  const fem = !!look.costumeFem;
  if (outfit) {
    const zF = (y: number) => cz + rzF(y) + 0.003 * u;
    const zB = (y: number) => cz - rzB(y) - 0.003 * u;
    const chest: THREE.Object3D[] = [];
    const hips: THREE.Object3D[] = [];
    /** Jubah panjang: ditambat ke Hips (stabil); dada condong saat idle → jubah dari Spine2 ikut miring jauh. */
    const capes: THREE.Object3D[] = [];
    const box = (to: THREE.Object3D[], w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rz = 0, rx = 0, ry = 0) => {
      const m = mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.userData.stick = "dot";
      to.push(m);
      return m;
    };
    const dot = (to: THREE.Object3D[], r: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = mesh(new THREE.SphereGeometry(r, 8, 6), mat);
      // Kancing di depan dada duduk tepat di permukaan sebenarnya.
      m.position.set(x, y, to === chest && Math.abs(x - cx) < 0.02 * u && z > cz ? cz + torsoR(y, 0) + 0.009 * u : z);
      m.userData.stick = "dot";
      to.push(m);
      return m;
    };
    const collarY = neck.y - 0.035 * u;
    const waistY = spine.y + 0.02 * u;
    const ankleY = (footL?.y ?? knee.y - 0.42 * u) + 0.1 * u;
    const armL = body.bone("LeftArm")?.pos ?? V(cx + halfW, neck.y - 0.05 * u, cz);
    const armR = body.bone("RightArm")?.pos ?? V(cx - halfW, neck.y - 0.05 * u, cz);
    /** Kain menjuntai di punggung (jubah/ekor jas/syal): pivot di atas, berkibar & terangkat saat berlari. */
    const cape = (to: THREE.Object3D[], top: number, bot: number, w: number, mat: THREE.Material, opts: { x?: number; flare?: number; z?: number; trim?: THREE.Material; lift?: number } = {}) => {
      const h = Math.max(0.05 * u, top - bot);
      const flare = opts.flare ?? 0.45;
      const geo = new THREE.PlaneGeometry(w, h, 4, 10).translate(0, -h / 2, 0);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = -p.getY(i) / h;
        const x = p.getX(i) * (1 + flare * t);
        p.setXYZ(i, x, p.getY(i), -t * t * 0.05 * u + (Math.abs(x) / w) * 0.035 * u);
      }
      geo.computeVertexNormals();
      const pivot = new THREE.Group();
      pivot.position.set(cx + (opts.x ?? 0), top, opts.z ?? zB(top) - 0.012 * u);
      pivot.add(mesh(geo, mat));
      if (opts.trim) {
        const hem = mesh(new THREE.BoxGeometry(w * (1 + flare), 0.012 * u, 0.006 * u), opts.trim);
        hem.position.set(0, -h + 0.006 * u, -0.05 * u + 0.004 * u);
        pivot.add(hem);
      }
      to.push(pivot);
      const seed = Math.random() * 6;
      const lift = opts.lift ?? 1;
      anims.push((t) => {
        const run = Math.min(1, motion.speed / 2.5);
        pivot.rotation.x = (0.05 + run * 0.6 * lift + Math.sin(t * 1.8 + seed) * (0.03 + run * 0.06)) * lift;
        pivot.rotation.z = Math.sin(t * 1.15 + seed) * 0.025;
      });
      return pivot;
    };
    const skirts: { bot: number; geo: THREE.BufferGeometry; pivot: THREE.Group; offset: THREE.Vector3; rows: number }[] = [];
    const legLx = body.bone("LeftUpLeg")?.pos.x ?? cx + halfW * 0.5;
    const legRx = body.bone("RightUpLeg")?.pos.x ?? cx - halfW * 0.5;
    /** Versi kain doff (tidak mengilap seperti plastik) dari material rok, dibagi per material. */
    const clothOf = new Map<THREE.Material, THREE.Material>();
    const matte = (mat: THREE.Material) => {
      let m = clothOf.get(mat);
      if (!m) {
        const c = (mat as THREE.MeshStandardMaterial).clone();
        if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          c.roughness = Math.max(0.72, c.roughness);
          c.metalness = Math.min(0.05, c.metalness);
        }
        c.side = THREE.DoubleSide;
        mats.push(c);
        clothOf.set(mat, c);
        m = c;
      }
      return m;
    };
    /**
     * Rok/gaun/hakama/ekor mantel: profil mengikuti pinggul lalu mengembang lembut, lipatan kain makin dalam
     * ke bawah, ujung bergelombang, bahan doff, dan berayun/terseret ke belakang mengikuti gerak.
     */
    const skirt = (to: THREE.Object3D[], top: number, bot: number, mat: THREE.Material, opts: { flare?: number; pleats?: number; open?: number; grow?: number } = {}) => {
      const r0 = rx(top) * (opts.grow ?? 1.06);
      const zs = Math.min(1, Math.max(0.6, (rzF(top) + rzB(top)) / 2 / Math.max(1e-4, rx(top))));
      const flare = opts.flare ?? 0.35;
      const open = opts.open ?? 0;
      const ROWS = 12;
      const prof: [number, number][] = [];
      for (let i = 0; i <= ROWS; i++) {
        // Baris terakhir tipis = pita list di ujung rok.
        const t = i < ROWS ? (i / (ROWS - 1)) * (1 - 0.014 * u / Math.max(0.1 * u, Math.abs(bot - top))) : 1;
        // Pinggul sedikit menggembung di atas, lalu mengembang halus (ease) ke ujung.
        const hip = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.05;
        prof.push([r0 * (1 + hip + flare * Math.pow(t, 1.35)), top + (bot - top) * t]);
      }
      const geo = lathe(prof, open / 2, Math.PI * 2 - open, 72);
      const pl = opts.pleats ?? 8;
      const p = geo.attributes.position;
      const len = Math.abs(bot - top);
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getX(i), p.getZ(i));
        const t = Math.min(1, Math.max(0, (top - p.getY(i)) / Math.max(1e-4, len)));
        // Lipatan: halus di pinggang, dalam di bawah (gelombang kain), plus ujung bergelombang.
        const fold = Math.sin(a * pl) * (0.012 + 0.07 * t) + Math.sin(a * pl * 2.3 + 1.7) * 0.02 * t;
        const k = 1 + fold;
        const hemWave = t > 0.97 ? Math.sin(a * pl * 0.5) * 0.012 * u : 0;
        p.setXYZ(i, cx + p.getX(i) * k, p.getY(i) + hemWave, cz + p.getZ(i) * k * zs);
      }
      geo.computeVertexNormals();
      const m = mesh(geo, matte(mat));
      m.frustumCulled = false;
      // Pivot di pinggang: berayun pelan & terseret ke belakang saat bergerak (geometri tetap di koordinat badan).
      const pivot = new THREE.Group();
      pivot.position.set(cx, top, cz);
      m.position.set(-cx, -top, -cz);
      pivot.add(m);
      to.push(pivot);
      const seed = Math.random() * 6;
      // Kaki yang melangkah MENDORONG kain (diukur tiap frame), lalu kain jatuh lurus dari titik yang terdorong.
      const A = 36;
      const R = 14;
      let legs: SurfacePoint[] = [];
      late.push(() => {
        legs = pickSurface(
          ["Hips", "Spine", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"],
          (q) => {
            const side = q.x > cx ? 1 : 0;
            const c = side ? legLx : legRx;
            const inLeg = q.y < spine.y - 0.12 * u;
            const ang = Math.floor(((Math.atan2(q.x - (inLeg ? c : cx), q.z - cz) / (Math.PI * 2) + 1) % 1) * 10);
            const row = Math.floor(((top - q.y) / (len + 0.1 * u)) * R);
            return row < 0 || row >= R ? -1 : (row * 2 + side) * 10 + ang;
          },
          (q) => Math.hypot(q.x - (q.y < spine.y - 0.12 * u ? (q.x > cx ? legLx : legRx) : cx), q.z - cz),
          new Set(hips),
        );
      });
      const need = new Float32Array(A * (R + 1));
      const push = new Float32Array(A * (R + 1));
      let rest: Float32Array | null = null;
      const inv = new THREE.Matrix4();
      const q = new THREE.Vector3();
      anims.push((tt) => {
        const run = Math.min(1, motion.speed / 2.5);
        pivot.rotation.x = run * 0.12 + Math.sin(tt * 1.7 + seed) * 0.015;
        pivot.rotation.z = Math.sin(tt * 1.3 + seed) * 0.014;
        if (!legs.length) return;
        pivot.updateWorldMatrix(true, true);
        inv.copy(m.matrixWorld).invert();
        rest ??= Float32Array.from(p.array);
        need.fill(0);
        for (const { m: lm, i } of legs) {
          lm.getVertexPosition(i, q).applyMatrix4(lm.matrixWorld).applyMatrix4(inv);
          const row = Math.round(((top - q.y) / len) * R);
          if (row < 0 || row > R + 1) continue;
          const z = (q.z - cz) / zs;
          const rad = Math.hypot(q.x - cx, z) + gap * 1.6;
          const a = Math.round(((Math.atan2(q.x - cx, z) / (Math.PI * 2) + 1) % 1) * A);
          // Kain tegang: dari titik kaki lurus menyinggung lingkar badan di kiri & kanannya (bukan menggembung).
          const core = r0 * 0.8;
          const reach = rad > core ? Math.acos(core / rad) : 0;
          const span = Math.min(A / 2 - 1, Math.floor((reach / (Math.PI * 2)) * A) + 1);
          for (let dr = -1; dr <= 1; dr++)
            for (let d = -span; d <= span; d++) {
              const rr = Math.min(R, Math.max(0, row + dr));
              const j = rr * A + ((a + d + A) % A);
              const off = (Math.max(0, Math.abs(d) - 0.7) / A) * Math.PI * 2;
              need[j] = Math.max(need[j], off >= reach ? Math.min(rad, core) : core / Math.cos(reach - off));
            }
        }
        for (let j = A; j < need.length; j++) need[j] = Math.max(need[j], need[j - A] * 0.95);
        const ease = motion.dt > 0 ? Math.min(1, motion.dt * 14) : 1;
        for (let j = 0; j < need.length; j++) push[j] = need[j] > push[j] ? need[j] : push[j] + (need[j] - push[j]) * ease;
        for (let i = 0; i < p.count; i++) {
          const x = rest[i * 3] - cx;
          const y = rest[i * 3 + 1];
          const z = (rest[i * 3 + 2] - cz) / zs;
          const r = Math.hypot(x, z) || 1e-4;
          const rf = Math.min(R, Math.max(0, ((top - y) / len) * R));
          const r1 = Math.floor(rf);
          const r2 = Math.min(R, r1 + 1);
          const af = ((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1) * A;
          const a1 = Math.floor(af) % A;
          const a2 = (a1 + 1) % A;
          const fa = af - Math.floor(af);
          const n1 = push[r1 * A + a1] + (push[r1 * A + a2] - push[r1 * A + a1]) * fa;
          const n2 = push[r2 * A + a1] + (push[r2 * A + a2] - push[r2 * A + a1]) * fa;
          // Lipatan tetap terlihat di bagian yang terdorong kaki.
          const want = (n1 + (n2 - n1) * (rf - r1)) * (1 + 0.03 * (rf / R) * (1 + Math.sin(Math.atan2(x, z) * pl)));
          const k = want > r ? want / r : 1;
          p.setXYZ(i, cx + x * k, y, cz + z * k * zs);
        }
        p.needsUpdate = true;
        geo.computeVertexNormals();
      });
      skirts.push({ bot, geo, pivot, offset: m.position, rows: ROWS + 1 });
      return { mesh: m, r: r0 * (1 + flare), zs };
    };
    /**
     * Panel kain yang MENEMPEL melengkung di permukaan torso (bukan kotak datar): untuk tiap ketinggian,
     * busur dari sudut span(t)[0]..[1] (0 = depan, radian) di luar badan + `lift`. t = 0 bawah, 1 atas.
     */
    const wrapPanel = (to: THREE.Object3D[], yBot: number, yTop: number, span: (t: number) => [number, number], mat: THREE.Material, lift = 0.006) => {
      const rows = 16;
      const cols = 12;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let r = 0; r <= rows; r++) {
        const t = r / rows;
        const y = yBot + (yTop - yBot) * t;
        const [a0, a1] = span(t);
        for (let c = 0; c <= cols; c++) {
          const ph = a0 + ((a1 - a0) * c) / cols;
          const rr = torsoR(y, ph) + lift * u;
          pos.push(cx + Math.sin(ph) * rr, y, cz + Math.cos(ph) * rr);
        }
      }
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const i = r * (cols + 1) + c;
          idx.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = mesh(geo, mat);
      m.userData.stick = "panel";
      to.push(m);
      return m;
    };
    /** Bagian permukaan rok (pita ujung / panel tengah) berwarna lain: berbagi titik dengan roknya → ikut melambai. */
    const skirtPart = (bot: number, pick: (row: number, angle: number) => boolean, mat: THREE.Material) => {
      const sk = skirts.find((q) => q.bot === bot);
      if (!sk) return false;
      const src = sk.geo.index!;
      const p = sk.geo.attributes.position;
      const keep: number[] = [];
      for (let i = 0; i < src.count; i += 3) {
        const tri = [src.getX(i), src.getX(i + 1), src.getX(i + 2)];
        if (tri.every((k) => pick(k % sk.rows, Math.atan2(p.getX(k) - cx, p.getZ(k) - cz)))) keep.push(...tri);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", p);
      g.setAttribute("normal", sk.geo.attributes.normal);
      g.setIndex(keep);
      const band = matte(mat).clone() as THREE.MeshStandardMaterial;
      band.polygonOffset = true;
      band.polygonOffsetFactor = -2;
      band.polygonOffsetUnits = -2;
      mats.push(band);
      const b = mesh(g, band);
      b.frustumCulled = false;
      b.position.copy(sk.offset);
      sk.pivot.add(b);
      return true;
    };
    /** Hem emas di bawah rok (busur torus mengikuti elips). */
    const hem = (to: THREE.Object3D[], r: number, zs: number, y: number, mat: THREE.Material, open = 0) => {
      // List = pita terbawah rok itu sendiri (berbagi titik) → ikut melambai bersama kainnya.
      if (skirtPart(y, (row) => row <= 1, mat)) return;
      const g = arcRing(r, 0.007 * u, Math.PI * 2 - open, Math.PI, y);
      g.scale(1, 1, zs).translate(cx, 0, cz);
      to.push(mesh(g, mat));
    };
    /** Sabuk kain/logam yang melingkar penuh mengikuti pinggang (ikut melentur), bukan balok di depan perut. */
    const waistBand = (h: number, mat: THREE.Material, lift = 0.012) => {
      const N = 40;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c <= N; c++) {
          const ph = -Math.PI + (c / N) * Math.PI * 2;
          const y = waistY + (r - 1) * (h / 2);
          const rr = Math.max(torsoR(y, ph), 0) + (lift + (r === 1 ? 0.004 : 0)) * u;
          pos.push(cx + Math.sin(ph) * rr, y, cz + Math.cos(ph) * rr);
          if (r < 2 && c < N) {
            const i = r * (N + 1) + c;
            idx.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1);
          }
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      mat.side = THREE.DoubleSide;
      const m = mesh(geo, mat);
      m.userData.stick = "panel";
      chest.push(m);
    };
    /** Kerah tinggi terbuka di depan (lathe) + list atas. */
    const highCollar = (to: THREE.Object3D[], mat: THREE.Material, trim: THREE.Material, h = 0.09) => {
      const r = Math.max(rx(collarY), rzF(collarY), rzB(collarY)) * 0.82;
      to.push(mesh(lathe([[r, collarY - 0.02 * u], [r * 1.14, collarY + h * u]], 0.55, Math.PI * 2 - 1.1, 24).translate(cx, 0, cz), mat));
      to.push(mesh(lathe([[r * 1.15, collarY + (h - 0.006) * u], [r * 1.17, collarY + (h + 0.008) * u]], 0.55, Math.PI * 2 - 1.1, 24).translate(cx, 0, cz), trim));
    };
    /** Epaulet: bantalan bahu + rumbai. */
    const epaulettes = (to: THREE.Object3D[], mat: THREE.Material, fringe: THREE.Material) => {
      for (const a of [armL, armR]) {
        const pad = mesh(new THREE.CylinderGeometry(0.055 * u, 0.06 * u, 0.018 * u, 14).scale(1, 1, 0.75), mat);
        pad.position.set(a.x, a.y + 0.045 * u, a.z);
        pad.rotation.z = Math.sign(a.x - cx) * -0.35;
        to.push(pad);
        for (let i = 0; i < 7; i++) {
          const f = mesh(new THREE.CylinderGeometry(0.003 * u, 0.003 * u, 0.04 * u, 4), fringe);
          const ang = (i / 6 - 0.5) * 2.2;
          f.position.set(a.x + Math.sign(a.x - cx) * 0.05 * u * Math.cos(ang * 0.4), a.y + 0.02 * u, a.z + Math.sin(ang) * 0.04 * u);
          to.push(f);
        }
      }
    };
    /** Bantalan bahu zirah (lempeng melengkung). */
    const pauldron = (to: THREE.Object3D[], a: THREE.Vector3, mat: THREE.Material, size = 1) => {
      const s = Math.sign(a.x - cx);
      const g = new THREE.SphereGeometry(0.075 * u * size, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.1, 0.7, 0.95);
      const m = mesh(g, mat);
      m.position.set(a.x + s * 0.012 * u, a.y + 0.03 * u, a.z);
      m.rotation.z = -s * 0.45;
      to.push(m);
      return m;
    };
    const sparkleRing = (to: THREE.Object3D[], n: number, colors: [string, string], y0: number, y1: number, rr: number) => {
      const list = Array.from({ length: n }, (_, i) => {
        const sp = new THREE.Sprite(spriteMat(i % 3 ? colors[0] : colors[1], 0));
        const a = (i / n) * Math.PI * 2;
        sp.position.set(cx + Math.sin(a) * rr, y0 + (y1 - y0) * ((i * 0.37) % 1), cz + Math.cos(a) * rr);
        sp.userData.seed = i * 0.61;
        mats.push(sp.material);
        to.push(sp);
        return sp;
      });
      anims.push((t) => {
        for (const sp of list) {
          const k = Math.max(0, Math.sin(t * 2.2 + (sp.userData.seed as number) * 6));
          sp.scale.setScalar(0.04 * u * k);
          (sp.material as THREE.SpriteMaterial).opacity = k;
        }
      });
    };

    /**
     * Jubah kain fisika (Verlet, sama dengan jubah gear): dipin di tengkuk, menjuntai oleh gravitasi, berkibar
     * tertiup angin & inersia saat bergerak, tidak menembus punggung. + mantel bahu (capelet) bertepi list.
     */
    const clothCape = (o: { base: string; trim: string; lining: string; bottom: number; map?: THREE.Texture; mantle?: boolean }) => {
      const tex = o.map ?? clothTexture(o.base, o.trim, false);
      if (!o.map) disposables.push(tex);
      const outer = std("#ffffff", 0.05, 0.8, { map: tex, side: THREE.BackSide });
      const lining = std(o.lining, 0, 0.9, { side: THREE.FrontSide });
      const plain = std(o.base, 0.08, 0.7, { side: THREE.DoubleSide });
      const trimMat = std(o.trim, 0.85, 0.3);
      mats.push(outer, lining, plain, trimMat);
      const W = halfW * 2.1;
      const L = Math.max(0.3 * u, neck.y - 0.035 * u - o.bottom);
      const pivot = new THREE.Group();
      pivot.position.set(cx, neck.y - 0.035 * u, back - 0.01 * u);
      const surface = backSurface(W, pivot.position.y, L, [pivot]);
      // Dengan sayap: kain panjang ditiadakan (sayap & jubah berebut punggung → saling tembus); mantel bahu tetap.
      if (!wingsOn) pivot.add(buildCloth({ W, L, cols: 14, rows: 18, side: -1, u, flare: 0.07, outer, lining, surface, margin: gap * 1.5, wrap: 0.14, folds: 0.012, yawRef: model, yawFwd: body.front }, motion, anims));
      // Pangkal kain ikut tengkuk (Spine2); arah gantung dibuat tegak di buildCloth (hanya yaw badan).
      const parts: THREE.Object3D[] = wingsOn ? [] : [pivot];
      if (o.mantle !== false) {
        const my = neck.y - 0.07 * u;
        const sxM = rx(my) + 0.006 * u;
        const szM = (rzF(my) + rzB(my)) / 2 + 0.006 * u;
        const prof: [number, number][] = [
          [1.04, -0.14 * u],
          [1.0, -0.1 * u],
          [0.84, -0.04 * u],
          [0.6, 0],
        ];
        parts.push(mesh(lathe(prof, 0.75, Math.PI * 2 - 1.5, 30).scale(sxM, 1, szM).translate(cx, neck.y + 0.01 * u, cz), plain));
        parts.push(mesh(arcRing(1.05, (0.008 * u) / sxM, Math.PI * 2 - 1.5, Math.PI, -0.14 * u).scale(sxM, 1, szM).translate(cx, neck.y + 0.01 * u, cz), trimMat));
      }
      for (const q of parts) q.userData.noCollide = true;
      mount(spine2, ...parts);
    };

    // Warna kain dasar (dikalikan tekstur baju modular).
    const RECOLOR: Record<string, Partial<Record<string, string>>> = {
      noble_tuxedo: { top: "#16171d", bottom: "#141519", shoes: "#0b0c0f" },
      seraphim_commander: { top: "#f4f1e8", bottom: "#ece7da", shoes: "#f5f0e4" },
      cyber_phantom: { top: "#1b1726", bottom: "#17181f", shoes: "#111216" },
      crimson_aristocrat: { top: "#300711", bottom: "#140d0f", shoes: "#0e0909" },
      astral_robe: { top: "#3d2c8f", bottom: "#2b2070", shoes: "#251a5a" },
      shadow_ronin: { top: "#17131f", bottom: "#2a1840", shoes: "#111016" },
      frost_valkyrie: { top: "#9cc7e8", bottom: "#e6eef6", shoes: "#dfe9f3" },
      sun_emperor: { top: "#15120c", bottom: "#17130b", shoes: "#120f08" },
      umbral_coat: { top: "#0b0b0e", bottom: "#0c0c10", shoes: "#09090b" },
    };
    const tint = RECOLOR[outfit];
    if (tint) {
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        const col = m.isMesh ? tint[m.userData.slot as string] : undefined;
        if (!col || Array.isArray(m.material)) return;
        const orig = m.material;
        const next = (orig as THREE.MeshStandardMaterial).clone();
        next.color.set(col);
        // Tekstur warna asli baju dibuang (relief normal map tetap) → kain kostum benar-benar putih/biru/hitam.
        next.map = null;
        next.roughness = Math.min(next.roughness ?? 0.8, 0.7);
        next.needsUpdate = true;
        mats.push(next);
        swapped.push([m, orig]);
        m.material = next;
      });
    }
    const goldM = () => {
      const g = std("#d4a531", 0.9, 0.28);
      mats.push(g);
      return g;
    };

    if (outfit === "noble_tuxedo") {
      const satin = std("#0d0f16", 0.2, 0.45);
      const lapel = std("#07080c", 0.3, 0.32, { side: THREE.DoubleSide });
      const shirt = std("#f4f6f9", 0, 0.6, { side: THREE.DoubleSide });
      const bow = std("#05060a", 0.3, 0.3);
      const gold = goldM();
      mats.push(satin, lapel, shirt, bow);
      const yTop = neck.y + 0.03 * u;
      const bowY = neck.y + 0.012 * u;
      const bowZ = cz + torsoR(bowY, 0) + 0.022 * u;
      const yBot = chestY - 0.17 * u;
      // Dada kemeja putih berbentuk V yang menempel melengkung di dada + kerah satin mengikuti sisi V.
      const vw = (t: number) => 0.05 + 0.4 * Math.pow(t, 1.2);
      wrapPanel(chest, yBot, yTop, (t) => [-vw(t) - 0.04, vw(t) + 0.04], shirt, 0.01);
      wrapPanel(chest, yBot, yTop, (t) => [-vw(t) - 0.06 - 0.26 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)), -vw(t)], lapel, 0.015);
      wrapPanel(chest, yBot, yTop, (t) => [vw(t), vw(t) + 0.06 + 0.26 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8))], lapel, 0.015);
      for (let i = 0; i < 3; i++) dot(chest, 0.005 * u, bow, cx, chestY - 0.02 * u - i * 0.045 * u, zF(chestY - i * 0.045 * u) + 0.007 * u);
      if (!fem) {
        // Dasi kupu-kupu.
        for (const sd of [-1, 1]) {
          const w = mesh(new THREE.ConeGeometry(0.018 * u, 0.04 * u, 4).rotateZ((-sd * Math.PI) / 2), bow);
          w.position.set(cx + sd * 0.021 * u, bowY, bowZ);
          chest.push(w);
        }
        dot(chest, 0.009 * u, bow, cx, bowY, bowZ);
      } else {
        // Versi cewek: pita bros emas di leher + rok satin selutut mengembang.
        const brooch = mesh(new THREE.OctahedronGeometry(0.014 * u).scale(1, 1.2, 0.5), gold);
        brooch.position.set(cx, bowY, bowZ + 0.004 * u);
        chest.push(brooch);
        for (const sd of [-1, 1]) {
          const tail = mesh(new THREE.BoxGeometry(0.012 * u, 0.05 * u, 0.004 * u), satin);
          tail.position.set(cx + sd * 0.012 * u, bowY - 0.028 * u, bowZ);
          tail.rotation.z = sd * 0.25;
          chest.push(tail);
        }
        skirt(hips, waistY, knee.y + 0.02 * u, satin, { flare: 0.55, pleats: 10, grow: 1.08 });
      }
      // Kancing jas emas (2) di bawah kerah.
      for (let i = 0; i < 2; i++) dot(chest, 0.008 * u, gold, cx + 0.03 * u, chestY - 0.17 * u - i * 0.05 * u, zF(chestY - 0.17 * u) + 0.006 * u);
      // Lencana di kerah kiri + rantai saku emas melengkung.
      const pin = mesh(new THREE.OctahedronGeometry(0.012 * u).scale(1, 1, 0.4), gold);
      pin.position.set(cx + 0.075 * u, chestY + 0.04 * u, zF(chestY) + 0.012 * u);
      chest.push(pin);
      const c0 = V(cx + 0.03 * u, chestY - 0.17 * u, zF(chestY - 0.17 * u) + 0.008 * u);
      const c1 = V(cx + 0.1 * u, chestY - 0.12 * u, zF(chestY - 0.12 * u) + 0.008 * u);
      chest.push(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(c0, V((c0.x + c1.x) / 2, c0.y - 0.04 * u, c0.z + 0.01 * u), c1), 12, 0.0022 * u, 4, false), gold));
      // Saputangan saku.
      box(chest, 0.035 * u, 0.018 * u, 0.006 * u, shirt, cx + 0.1 * u, chestY + 0.02 * u, zF(chestY) + 0.006 * u, 0.15);
      // Ekor jas (tailcoat): dua panel meruncing dari pinggang ke belakang lutut, ikut berayun.
      for (const sd of [-1, 1]) cape(hips, waistY + 0.02 * u, knee.y + 0.04 * u, 0.09 * u, satin, { x: sd * 0.05 * u, flare: -0.35, lift: 0.6 });
    } else if (outfit === "seraphim_commander") {
      const white = std("#f8f5ec", 0.1, 0.45);
      const gold = goldM();
      const fringe = emissive("#fcd34d", 1.2);
      mats.push(white, fringe);
      highCollar(chest, white, gold, 0.1);
      epaulettes(chest, gold, fringe);
      // Dua baris kancing emas + tali aiguillette melengkung di dada kanan.
      for (let i = 0; i < 4; i++) {
        const y = chestY + 0.02 * u - i * 0.05 * u;
        for (const sd of [-1, 1]) dot(chest, 0.008 * u, gold, cx + sd * 0.05 * u, y, zF(y) + 0.006 * u);
      }
      const a0 = V(armR.x + 0.02 * u, armR.y - 0.02 * u, zF(chestY + 0.06 * u));
      const a1 = V(cx - 0.02 * u, chestY - 0.06 * u, zF(chestY - 0.06 * u) + 0.006 * u);
      chest.push(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a0, V(cx - 0.08 * u, chestY - 0.1 * u, zF(chestY) + 0.02 * u), a1), 14, 0.004 * u, 5, false), gold));
      // Mantel panjang terbelah di depan + list emas; berkibar lewat jubah belakang.
      const coatBot = fem ? ankleY + 0.04 * u : knee.y - 0.12 * u;
      const sk = skirt(hips, waistY, coatBot, white, { flare: fem ? 0.55 : 0.4, open: 1.1, grow: 1.08 });
      hem(hips, sk.r, sk.zs, coatBot, gold, 1.1);
      waistBand(0.02 * u, gold, 0.02);
      clothCape({ base: "#f3efe4", trim: "#d4a531", lining: "#e8e1cf", bottom: knee.y - 0.1 * u });
      const h = halo("#fde68a", 0.35 * u, 0.25);
      h.position.set(cx, chestY, zF(chestY) + 0.03 * u);
      chest.push(h);
    } else if (outfit === "cyber_phantom") {
      const neon = emissive("#06b6d4", 1.8, { toneMapped: false });
      const violet = emissive("#a855f7", 1.6, { toneMapped: false });
      const strap = std("#0a0a0f", 0.4, 0.4);
      const hood = std("#14121c", 0.05, 0.8);
      mats.push(neon, violet, strap, hood);
      // Tudung tebal terlipat di belakang leher.
      const hr = Math.max(rx(collarY), rzB(collarY)) * 0.95;
      chest.push(mesh(new THREE.TorusGeometry(hr, 0.032 * u, 8, 20, Math.PI * 1.3).rotateX(Math.PI / 2).rotateY(Math.PI * 0.85).scale(1, 1, 0.85).translate(cx, collarY + 0.01 * u, cz - 0.01 * u), hood));
      // Chest harness menyilang + gesper bertrim neon.
      for (const sd of [-1, 1]) {
        box(chest, 0.016 * u, 0.3 * u, 0.008 * u, strap, cx + sd * 0.01 * u, chestY - 0.04 * u, zF(chestY) + 0.006 * u, sd * 0.62);
        box(chest, 0.016 * u, 0.3 * u, 0.008 * u, strap, cx + sd * 0.01 * u, chestY - 0.04 * u, zB(chestY) - 0.006 * u, sd * 0.62);
        box(chest, 0.004 * u, 0.28 * u, 0.004 * u, neon, cx + sd * 0.01 * u, chestY - 0.04 * u, zF(chestY) + 0.012 * u, sd * 0.62);
      }
      const buckle = mesh(new THREE.TorusGeometry(0.018 * u, 0.005 * u, 6, 16), neon);
      buckle.position.set(cx, chestY - 0.04 * u, zF(chestY) + 0.014 * u);
      chest.push(buckle);
      // Garis neon bahu & lengan atas, garis ungu pinggang.
      for (const a of [armL, armR]) box(chest, 0.006 * u, 0.006 * u, rzF(chestY) + rzB(chestY), neon, a.x, a.y + 0.03 * u, cz);
      waistBand(0.008 * u, violet, 0.02);
      // Kantong cargo di paha (kotak) + sol/cincin sneakers cyan di pergelangan kaki.
      for (const legName of ["LeftUpLeg", "RightUpLeg"] as const) {
        const lg = body.bone(legName);
        if (!lg) continue;
        const kneeB = body.bone(legName === "LeftUpLeg" ? "LeftLeg" : "RightLeg");
        const y = kneeB ? (lg.pos.y + kneeB.pos.y) / 2 : lg.pos.y - 0.18 * u;
        const pocket = mesh(new THREE.BoxGeometry(0.05 * u, 0.06 * u, 0.025 * u), strap);
        pocket.position.set(lg.pos.x + Math.sign(lg.pos.x - cx) * 0.055 * u, y, lg.pos.z + 0.01 * u);
        mount(lg, pocket);
      }
      for (const footName of ["LeftFoot", "RightFoot"] as const) {
        const f = body.bone(footName);
        if (!f) continue;
        const ring = mesh(new THREE.TorusGeometry(0.045 * u, 0.006 * u, 6, 18).rotateX(Math.PI / 2), neon);
        ring.position.copy(f.pos).add(V(0, 0.015 * u, 0));
        mount(f, ring);
      }
      if (fem) {
        // Versi cewek: rok mini lipit hitam bertrim neon.
        const mini = skirt(hips, waistY, waistY - 0.2 * u, strap, { flare: 0.55, pleats: 12, grow: 1.08 });
        hem(hips, mini.r, mini.zs, waistY - 0.2 * u, neon);
      }
      const h = halo("#06b6d4", 0.25 * u, 0.25);
      h.position.set(cx, chestY, zF(chestY) + 0.03 * u);
      chest.push(h);
      anims.push((t) => {
        neon.emissiveIntensity = 1.5 + Math.sin(t * 3.2) * 0.5;
      });
    } else if (outfit === "crimson_aristocrat") {
      const maroon = std("#5b0f1a", 0.25, 0.35);
      const dark = std("#120709", 0.2, 0.55, { side: THREE.DoubleSide });
      const lace = std("#f8fafc", 0, 0.8);
      const gold = goldM();
      mats.push(maroon, dark, lace);
      highCollar(chest, maroon, gold, 0.12);
      // Ujung kerah lancip.
      for (const sd of [-1, 1]) {
        const tip = mesh(new THREE.ConeGeometry(0.02 * u, 0.06 * u, 4), maroon);
        tip.position.set(cx + sd * 0.07 * u, collarY + 0.12 * u, cz + rzF(collarY) * 0.3);
        tip.rotation.z = -sd * 0.35;
        chest.push(tip);
      }
      // Rompi dalam hitam berkancing emas + list tengah.
      wrapPanel(chest, chestY - 0.19 * u, chestY + 0.07 * u, () => [-0.3, 0.3], dark, 0.005);
      for (let i = 0; i < 5; i++) {
        const y = chestY + 0.03 * u - i * 0.045 * u;
        dot(chest, 0.0075 * u, gold, cx, y, zF(y) + 0.008 * u);
      }
      // Renda putih di pergelangan.
      for (const hn of ["LeftHand", "RightHand"] as const) {
        const hb = body.bone(hn);
        if (!hb) continue;
        const ruff = mesh(new THREE.TorusGeometry(0.035 * u, 0.012 * u, 6, 16), lace);
        ruff.position.copy(hb.pos);
        ruff.lookAt(hb.pos.clone().add(V(Math.sign(hb.pos.x - cx), 0, 0)));
        mount(hb, ruff);
      }
      // Ekor jubah panjang merah tua berpinggiran emas.
      clothCape({ base: "#4a0a14", trim: "#d4a531", lining: "#0d0507", bottom: ankleY + 0.06 * u });
      if (fem) {
        // Versi cewek: gaun panjang berlipit merah marun bertepi emas.
        const gown = skirt(hips, waistY, ankleY, maroon, { flare: 0.75, pleats: 14, grow: 1.08 });
        hem(hips, gown.r, gown.zs, ankleY, gold);
      }
    } else if (outfit === "astral_robe") {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d")!;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, "#1e1b4b");
      gr.addColorStop(1, "#4c1d95");
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 140; i++) {
        const a = Math.random();
        g.fillStyle = `rgba(${200 + Math.random() * 55},${200 + Math.random() * 55},255,${0.35 + a * 0.65})`;
        g.beginPath();
        g.arc(Math.random() * 256, Math.random() * 256, a < 0.9 ? 0.8 : 1.8, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 1);
      disposables.push(tex);
      const robe = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.35, roughness: 0.7, side: THREE.DoubleSide });
      const gold = goldM();
      mats.push(robe);
      // Dua lapis: jubah panjang + lapisan luar terbuka di depan, keduanya bertrim emas.
      const inner = skirt(hips, waistY, ankleY, robe, { flare: 0.32, pleats: 8 });
      hem(hips, inner.r, inner.zs, ankleY, gold);
      const outer = skirt(hips, waistY + 0.01 * u, knee.y - 0.02 * u, robe, { flare: 0.4, open: 1.3, grow: 1.12 });
      hem(hips, outer.r, outer.zs, knee.y - 0.02 * u, gold, 1.3);
      waistBand(0.018 * u, gold, 0.022);
      clothCape({ base: "#2e1f73", trim: "#d4a531", lining: "#1a1240", bottom: knee.y - 0.02 * u, map: tex });
      sparkleRing(hips, 10, ["#e0e7ff", "#c4b5fd"], waistY, ankleY, inner.r * 0.9);
      anims.push((t) => {
        robe.emissiveIntensity = 0.3 + Math.sin(t * 1.3) * 0.08;
      });
    } else if (outfit === "shadow_ronin") {
      const hakama = std("#2b1745", 0.05, 0.75, { side: THREE.DoubleSide });
      const scarf = std("#b91c1c", 0.05, 0.7, { side: THREE.DoubleSide });
      const lacquer = std("#16121f", 0.5, 0.3);
      const obi = std("#6d28d9", 0.2, 0.5);
      mats.push(hakama, scarf, lacquer, obi);
      // Hakama lebar berlipat dari pinggang ke mata kaki + obi.
      skirt(hips, waistY, ankleY, hakama, { flare: 0.55, pleats: 14, grow: 1.08 });
      const or = Math.max(rx(waistY), rzF(waistY)) * 1.1;
      hips.push(mesh(new THREE.CylinderGeometry(or, or, 0.05 * u, 24, 1, true).scale(1, 1, 0.85).translate(cx, waistY + 0.01 * u, cz), obi));
      // Syal merah melingkar di leher + dua ujung berkibar di punggung.
      const sr = Math.max(rx(collarY), rzF(collarY), rzB(collarY)) * 1.02;
      chest.push(mesh(new THREE.TorusGeometry(sr, 0.025 * u, 8, 22).rotateX(Math.PI / 2).scale(1, 1, 0.85).translate(cx, collarY, cz), scarf));
      for (const sd of [-1, 1]) cape(capes, collarY, chestY - 0.22 * u, 0.06 * u, scarf, { x: sd * 0.04 * u, flare: 0.2, lift: 1.6 });
      // Pelindung bahu ringan (kiri lebih besar, asimetris ala samurai).
      pauldron(chest, armL, lacquer, 1.15);
      pauldron(chest, armR, lacquer, 0.8);
    } else if (outfit === "frost_valkyrie") {
      const crystal = new THREE.MeshPhysicalMaterial({ color: "#bfe3ff", emissive: "#38bdf8", emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.85 });
      const silver = std("#cfd8e3", 0.9, 0.25);
      const snow = std("#f8fafc", 0, 0.85, { side: THREE.DoubleSide });
      const iceTrim = emissive("#7dd3fc", 1.2);
      mats.push(crystal, silver, snow, iceTrim);
      // Bahu kristal (gugus oktahedron) + pelat perak.
      for (const a of [armL, armR]) {
        const s = Math.sign(a.x - cx);
        const pd = pauldron(chest, a, silver, 1.05);
        pd.position.y += 0.005 * u;
        for (let i = 0; i < 3; i++) {
          const k = mesh(new THREE.OctahedronGeometry(0.02 * u * (1.4 - i * 0.25)).scale(0.6, 1.6, 0.6), crystal);
          k.position.set(a.x + s * (0.03 + i * 0.022) * u, a.y + (0.075 - i * 0.012) * u, a.z + (i - 1) * 0.02 * u);
          k.rotation.z = -s * (0.4 + i * 0.25);
          chest.push(k);
        }
      }
      // Permata kristal di dada + garis perak.
      const gem = mesh(new THREE.OctahedronGeometry(0.03 * u).scale(1, 1.3, 0.5), crystal);
      gem.position.set(cx, chestY + 0.01 * u, zF(chestY) + 0.014 * u);
      chest.push(gem);
      iceTrim.side = THREE.DoubleSide;
      for (const sd of [-1, 1])
        wrapPanel(chest, waistY + 0.03 * u, chestY + 0.06 * u, (t) => {
          const c = sd * (0.16 + 0.42 * t * t);
          return [c - 0.022, c + 0.022];
        }, iceTrim, 0.012);
      // Rok pelat (tasset) perak di pinggang; versi cewek: rok tempur lipit putih-perak.
      {
        const open = fem ? 0 : 1.1;
        const bs = skirt(hips, waistY, waistY - (fem ? 0.26 : 0.3) * u, snow, { flare: fem ? 0.6 : 0.3, pleats: fem ? 12 : 8, grow: 1.08, open });
        hem(hips, bs.r, bs.zs, waistY - (fem ? 0.26 : 0.3) * u, iceTrim, open);
      }
      waistBand(0.026 * u, silver, 0.022);
      // Jubah putih salju di punggung.
      clothCape({ base: "#eef4fa", trim: "#7dd3fc", lining: "#cfe3f3", bottom: ankleY + 0.08 * u });
      sparkleRing(chest, 8, ["#e0f2fe", "#7dd3fc"], chestY - 0.1 * u, neck.y + 0.05 * u, halfW * 1.6);
    } else if (outfit === "umbral_coat") {
      // Umbral Sovereign Trench Coat (MYTHIC): mantel hitam panjang terbuka + aura bayangan hitam-ungu elektrik.
      const coat = std("#09090b", 0.25, 0.38, { side: THREE.DoubleSide });
      const satin = std("#121216", 0.4, 0.25);
      const silver = std("#a1a1aa", 0.9, 0.25);
      mats.push(coat, satin, silver);
      // Kerah tinggi tegak + lapel terbuka lebar di atas turtleneck hitam.
      highCollar(chest, coat, satin, 0.14);
      const uw = (t: number) => 0.12 + 0.3 * t;
      wrapPanel(chest, chestY - 0.18 * u, collarY, (t) => [-uw(t) - 0.28, -uw(t)], coat, 0.01);
      wrapPanel(chest, chestY - 0.18 * u, collarY, (t) => [uw(t), uw(t) + 0.28], coat, 0.01);
      // Sabuk tipis + gesper perak.
      waistBand(0.024 * u, satin, 0.022);
      box(chest, 0.04 * u, 0.03 * u, 0.01 * u, silver, cx, waistY, cz + torsoR(waistY, 0) + 0.03 * u);
      // Mantel panjang terbuka di depan sampai pertengahan betis, ujung koyak bergerigi.
      const bot = knee.y - 0.2 * u;
      const sk = skirt(hips, waistY + 0.02 * u, bot, coat, { flare: 0.5, open: 1.0, grow: 1.1 });
      {
        const p = (sk.mesh.geometry as THREE.BufferGeometry).attributes.position;
        for (let i = 0; i < p.count; i++) {
          if (p.getY(i) > bot + 0.02 * u) continue;
          const a = Math.atan2(p.getX(i) - cx, p.getZ(i) - cz);
          p.setY(i, p.getY(i) + (Math.sin(a * 11) > 0.35 ? 0.09 * u * Math.abs(Math.sin(a * 23)) : 0));
        }
        p.needsUpdate = true;
        sk.mesh.geometry.computeVertexNormals();
      }
      // Ekor mantel kain fisika di punggung (berkibar mengikuti gerak).
      clothCape({ base: "#0b0b0f", trim: "#3b0764", lining: "#120a1d", bottom: bot - 0.02 * u, mantle: false });
      // Manset di pergelangan.
      for (const hn of ["LeftHand", "RightHand"] as const) {
        const hb = body.bone(hn);
        if (!hb) continue;
        const cuff = mesh(new THREE.TorusGeometry(0.035 * u, 0.014 * u, 6, 16), satin);
        cuff.position.copy(hb.pos);
        cuff.lookAt(hb.pos.clone().add(V(Math.sign(hb.pos.x - cx), 0, 0)));
        mount(hb, cuff);
      }
      // ---- Aura bayangan: asap hitam-ungu naik meliuk, percikan mana, petir mikro, cincin rune di lantai.
      const footY = (footL?.y ?? knee.y - 0.45 * u) - 0.07 * u;
      const smokeMats = ["#09090b", "#581c87", "#1e0b33"].map((c) => new THREE.SpriteMaterial({ map: softTexture(), color: c, transparent: true, opacity: 0, depthWrite: false }));
      mats.push(...smokeMats);
      const smoke = Array.from({ length: 56 }, (_, i) => {
        const sp = new THREE.Sprite(smokeMats[i % 3]);
        sp.userData.seed = Math.random();
        sp.userData.ang = Math.random() * Math.PI * 2;
        hips.push(sp);
        return sp;
      });
      const sparkMat = new THREE.SpriteMaterial({ map: softTexture(), color: "#c084fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      mats.push(sparkMat);
      const sparkles = Array.from({ length: 18 }, () => {
        const sp = new THREE.Sprite(sparkMat);
        sp.userData.seed = Math.random();
        hips.push(sp);
        return sp;
      });
      const boltMat = new THREE.LineBasicMaterial({ color: "#d8b4fe", transparent: true, opacity: 0, toneMapped: false });
      mats.push(boltMat);
      const boltGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 7 }, () => V()));
      const bolt = new THREE.Line(boltGeo, boltMat);
      bolt.frustumCulled = false;
      hips.push(bolt);
      const runeTex = (() => {
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const g = c.getContext("2d")!;
        g.translate(128, 128);
        g.strokeStyle = "#ffffff";
        g.lineWidth = 3;
        for (const r of [120, 100]) {
          g.beginPath();
          g.arc(0, 0, r, 0, Math.PI * 2);
          g.stroke();
        }
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 5; i++) {
          const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
          g[i ? "lineTo" : "moveTo"](Math.cos(a) * 100, Math.sin(a) * 100);
        }
        g.stroke();
        g.font = "18px serif";
        g.fillStyle = "#ffffff";
        g.textAlign = "center";
        for (let i = 0; i < 16; i++) {
          g.save();
          g.rotate((i / 16) * Math.PI * 2);
          g.fillText("ᛟᛞᛉᛋᚦᚱᚷᛇ"[i % 8], 0, -106);
          g.restore();
        }
        const t = new THREE.CanvasTexture(c);
        disposables.push(t);
        return t;
      })();
      const runeMat = new THREE.MeshBasicMaterial({ map: runeTex, color: "#a855f7", transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      mats.push(runeMat);
      const runeRing = mesh(new THREE.PlaneGeometry(0.95 * u, 0.95 * u).rotateX(-Math.PI / 2), runeMat);
      runeRing.castShadow = false;
      runeRing.position.set(cx, footY, cz);
      hips.push(runeRing);
      const top = neck.y + 0.1 * u;
      let nextBolt = 0;
      anims.push((t) => {
        const idle = 1 - Math.min(1, motion.speed / 1.2);
        // Asap: muncul dari bawah kaki, balik mantel & bahu, meliuk naik lalu memudar.
        for (const sp of smoke) {
          const seed = sp.userData.seed as number;
          const c = (t * 0.22 + seed) % 1;
          const a = (sp.userData.ang as number) + c * 2.4;
          // 45% dari ujung mantel, 35% dari bahu, sisanya dari bawah kaki.
          const zone = seed < 0.45 ? 0 : seed < 0.8 ? 1 : 2;
          const y0 = zone === 0 ? bot : zone === 1 ? chestY + 0.05 * u : footY;
          const span = zone === 1 ? 0.45 : 0.6;
          const r = (zone === 1 ? halfW * 1.1 : sk.r * 1.05) + 0.06 * u * Math.sin(seed * 20 + c * 6);
          const y = y0 + c * span * (top - footY) * 0.6;
          sp.position.set(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r - 0.04 * u);
          sp.scale.setScalar((0.16 + 0.26 * Math.sin(c * Math.PI)) * u);
        }
        for (let i = 0; i < 3; i++) smokeMats[i].opacity = i === 0 ? 0.62 : 0.5;
        for (const sp of sparkles) {
          const seed = sp.userData.seed as number;
          const c = (t * 0.5 + seed) % 1;
          const a = seed * 40 + c * 3;
          sp.position.set(cx + Math.sin(a) * 0.3 * u, footY + c * (top - footY), cz + Math.cos(a) * 0.3 * u);
          sp.scale.setScalar(0.03 * u * Math.sin(c * Math.PI));
        }
        sparkMat.opacity = 0.9;
        // Petir mikro ungu sesekali di ujung mantel / pergelangan.
        if (t > nextBolt) {
          nextBolt = t + 0.5 + Math.random() * 1.3;
          const p = boltGeo.attributes.position;
          const a0 = Math.random() * Math.PI * 2;
          const y0 = Math.random() < 0.6 ? bot + 0.05 * u : chestY - 0.2 * u;
          for (let i = 0; i < p.count; i++) {
            const f = i / (p.count - 1);
            const a = a0 + f * 0.9;
            const r = sk.r * (1.05 + (Math.random() - 0.5) * 0.25);
            p.setXYZ(i, cx + Math.sin(a) * r, y0 + (Math.random() - 0.5) * 0.12 * u + f * 0.1 * u, cz + Math.cos(a) * r * sk.zs);
          }
          p.needsUpdate = true;
          boltMat.opacity = 1;
        }
        boltMat.opacity = Math.max(0, boltMat.opacity - 0.09);
        // Cincin rune hanya saat diam (memudar ketika bergerak).
        runeRing.rotation.y = t * 0.35;
        runeMat.opacity = 0.75 * idle * (0.8 + Math.sin(t * 2) * 0.2);
      });
    } else if (outfit === "sun_emperor") {
      const black = std("#0d0b07", 0.35, 0.35, { side: THREE.DoubleSide });
      const gold = goldM();
      const sun = emissive("#fbbf24", 1.6, { toneMapped: false });
      mats.push(black, sun);
      highCollar(chest, black, gold, 0.08);
      // Jubah kekaisaran panjang + panel emas di tengah depan + hem emas.
      const sk = skirt(hips, waistY, ankleY, black, { flare: 0.42, pleats: 6, grow: 1.08 });
      hem(hips, sk.r, sk.zs, ankleY, gold);
      skirtPart(ankleY, (_row, a) => Math.abs(a) < 0.13, gold);
      gold.side = THREE.DoubleSide;
      wrapPanel(chest, waistY, chestY + 0.07 * u, () => [-0.17, 0.17], gold, 0.01);
      // Ornamen bahu matahari: bulan sabit emas + sinar runcing.
      for (const a of [armL, armR]) {
        const s = Math.sign(a.x - cx);
        const cres = mesh(new THREE.TorusGeometry(0.06 * u, 0.012 * u, 6, 18, Math.PI * 1.2).rotateY(Math.PI / 2), gold);
        cres.position.set(a.x + s * 0.01 * u, a.y + 0.04 * u, a.z);
        cres.rotation.x = -Math.PI * 0.1;
        chest.push(cres);
        for (let i = 0; i < 5; i++) {
          const ang = (i / 4 - 0.5) * 1.8;
          chest.push(mesh(spikeGeo(0.007 * u, 0.05 * u, V(s * Math.cos(ang) * 0.6, Math.cos(ang), Math.sin(ang)), V(a.x + s * 0.01 * u, a.y + 0.07 * u, a.z + Math.sin(ang) * 0.03 * u)), sun));
        }
      }
      // Cakram surya di punggung (berputar pelan).
      const disc = new THREE.Group();
      disc.position.set(cx, chestY + 0.02 * u, zB(chestY) - 0.05 * u);
      disc.add(mesh(new THREE.TorusGeometry(0.11 * u, 0.008 * u, 6, 32), sun));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        disc.add(mesh(spikeGeo(0.008 * u, (i % 2 ? 0.04 : 0.07) * u, V(Math.cos(a), Math.sin(a), 0), V(Math.cos(a) * 0.115 * u, Math.sin(a) * 0.115 * u, 0)), i % 2 ? gold : sun));
      }
      const dh = halo("#fbbf24", 0.4 * u, 0.3);
      disc.add(dh);
      chest.push(disc);
      anims.push((t) => {
        disc.rotation.z = t * 0.4;
        sun.emissiveIntensity = 1.4 + Math.sin(t * 2) * 0.3;
      });
    }
    // Panel kain & kancing di dada ikut rangka (melentur bersama baju), bukan menempel kaku di satu tulang.
    for (let i = chest.length - 1; i >= 0; i--) {
      const m = chest[i] as THREE.Mesh;
      const stick = m.userData.stick as "panel" | "dot" | undefined;
      if (!stick || m.children.length) continue;
      m.updateMatrix();
      if (skinToBody(m.geometry.applyMatrix4(m.matrix), m.material as THREE.Material, stick === "panel")) chest.splice(i, 1);
    }
    // Napas halus: dada naik-turun sangat kecil (ikut semua aksen dada).
    if (chest.length) {
      const g = mount(spine2, ...chest);
      if (g) {
        const base = g.matrix.clone();
        const tmpM = new THREE.Matrix4();
        anims.push((t) => {
          const k = 1 + Math.sin(t * 1.6) * 0.008;
          g.matrix.copy(base).multiply(tmpM.makeScale(k, 1 + (k - 1) * 0.5, k));
        });
      }
    }
    if (hips.length || capes.length) mount(body.bone("Hips") ?? body.bone("Spine") ?? spine2, ...hips, ...capes);
  }

  // ---------------------------------------------------------------- Costume headwear (ruang tengkorak, seperti helm)
  const headwear = look.costume?.headwear;
  if (headwear && skull) {
    const eyeY = skull.eyeY;
    const g = new THREE.Group();
    if (headwear === "cyber_visor") {
      const glass = new THREE.MeshBasicMaterial({ color: "#67e8f9", transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const edge = emissive("#22d3ee", 3, { toneMapped: false });
      mats.push(glass, edge);
      g.add(mesh(lathe([[1.26, eyeY - 0.2], [1.28, eyeY + 0.16]], -1.25, 2.5, 24).scale(1, 1, 1.1), glass));
      g.add(mesh(arcRing(1.285, 0.025, 2.5, 0, eyeY + 0.16).scale(1, 1, 1.1), edge));
      g.add(mesh(arcRing(1.265, 0.02, 2.5, 0, eyeY - 0.2).scale(1, 1, 1.1), edge));
      anims.push((t) => {
        glass.opacity = 0.3 + Math.sin(t * 4) * 0.08;
      });
    } else if (headwear === "umbral_hair") {
      // Rambut hitam spiky berlapis (34 helai lancip pipih melengkung) + mata ungu elektrik berjejak cahaya.
      const hair = std("#09090b", 0.15, 0.45, { side: THREE.DoubleSide });
      // Mata ungu elektrik pekat (unlit → tidak pucat/merah muda di bawah cahaya).
      const eyeMat = new THREE.MeshBasicMaterial({ color: "#a855f7", toneMapped: false });
      mats.push(hair, eyeMat);
      // Dasar rambut = rambut modular hitam (cowok spiky, cewek panjang berponi; lihat costumes.ts) → kepala tertutup penuh.
      // Di atasnya ditumpuk helai lancip berantakan supaya siluetnya tajam & dinamis.
      /**
       * Satu helai tebal (lock): bilah segitiga pipih yang lebar di pangkal, meruncing & melengkung, diekstrusi tipis.
       * Pangkal di `at`, menjulur ke `dir`; `curl` = lengkung ke arah `bend` (mis. ke depan untuk poni).
       */
      const lock = (at: THREE.Vector3, dir: THREE.Vector3, len: number, w: number, bend: THREE.Vector3, curl = 0.3) => {
        const sh = new THREE.Shape();
        sh.moveTo(-w / 2, 0);
        sh.quadraticCurveTo(-w * 0.45, len * 0.55, w * 0.05, len);
        sh.quadraticCurveTo(w * 0.3, len * 0.5, w / 2, 0);
        sh.lineTo(-w / 2, 0);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: w * 0.22, bevelEnabled: true, bevelThickness: w * 0.06, bevelSize: w * 0.05, bevelSegments: 1, curveSegments: 6, steps: 1 }).translate(0, 0, -w * 0.11);
        // Lengkungkan sepanjang panjang helai (makin ke ujung makin melengkung).
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const k = Math.max(0, p.getY(i) / len);
          p.setZ(i, p.getZ(i) + k * k * len * curl);
        }
        geo.computeVertexNormals();
        const m = mesh(geo, hair);
        // Sumbu Y helai → dir; sumbu Z helai (arah lengkung) → bend.
        const y = dir.clone().normalize();
        const z = bend.clone().addScaledVector(y, -bend.dot(y)).normalize();
        const x = new THREE.Vector3().crossVectors(y, z);
        m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
        m.position.copy(at);
        g.add(m);
      };
      // Ruang tengkorak: pusat di 0, kulit kepala ±1,12; kepala sedikit lonjong ke depan.
      const R = 1.16;
      const onHead = (theta: number, phi: number) => V(Math.sin(phi) * Math.sin(theta) * R, Math.cos(phi) * R, Math.sin(phi) * Math.cos(theta) * R * 1.12);
      // Poni depan tebal: 6 bilah lebar bertumpuk, tersapu miring ke kanan menjuntai sampai tepat di atas alis.
      for (let i = 0; i < 6; i++) {
        const sx = (i / 5 - 0.5) * 1.6;
        const base = onHead(sx * 0.7, 0.5).add(V(0, 0, 0.05));
        lock(base, V(0.35 + sx * 0.1, -1, 0.25), 1.05 - Math.abs(sx) * 0.12, 0.55, V(0, 0, 1), 0.28);
      }
      // Jambul atas & belakang: 7 helai besar menyatu, tersapu ke belakang-samping (bukan duri tegak).
      for (let i = 0; i < (look.costumeFem ? 0 : 7); i++) {
        const theta = Math.PI + (i / 6 - 0.5) * 2.4;
        const base = onHead(theta, 0.42 + (i % 2) * 0.12);
        const out = V(Math.sin(theta) * 0.85, -0.12, Math.cos(theta)).normalize();
        lock(base, out, 0.8 + (i % 3) * 0.14, 0.6, V(0, 1, 0), 0.14);
      }
      // Helai samping menutupi atas telinga.
      for (const sd of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const base = onHead(sd * (1.35 + j * 0.3), 0.85);
          lock(base, V(sd * 0.3, -1, -0.2 - j * 0.3), 0.85, 0.5, V(sd, 0, 0), 0.2);
        }
      }
      // Mata menyala + jejak cahaya ungu dari sudut luar mata.
      for (const sd of [-1, 1]) {
        const e = mesh(new THREE.SphereGeometry(0.085, 10, 8).scale(1.3, 0.7, 0.5), eyeMat);
        e.position.set(sd * 0.36, eyeY + 0.02, 1.08);
        g.add(e);
        const h = halo("#7e22ce", 0.5, 0.55);
        h.position.copy(e.position).z += 0.05;
        g.add(h);
      }
      const trail = Array.from({ length: 6 }, (_, i) => {
        const sp = new THREE.Sprite(spriteMat(i < 2 ? "#c084fc" : "#7e22ce", 0.7));
        mats.push(sp.material);
        g.add(sp);
        return sp;
      });
      anims.push((t) => {
        const run = Math.min(1, motion.speed / 2.2);
        eyeMat.color.setHSL(0.76, 0.9, 0.55 + Math.sin(t * 5) * 0.06);
        trail.forEach((sp, i) => {
          const f = (i + 1) / trail.length;
          const wob = Math.sin(t * 6 - i * 0.9) * 0.06;
          sp.position.set(0.5 + f * (0.35 + run * 0.35), eyeY + 0.05 + f * 0.25 + wob, 1.0 - f * (0.6 + run * 0.6));
          sp.scale.setScalar(0.22 * (1 - f * 0.6));
          (sp.material as THREE.SpriteMaterial).opacity = (0.75 - f * 0.55) * (0.75 + Math.sin(t * 9 + i) * 0.25);
        });
      });
    } else if (headwear === "celestial_halo") {
      const gold = emissive("#fcd34d", 2.2, { toneMapped: false });
      mats.push(gold);
      const ring = new THREE.Group();
      ring.position.y = eyeY + 1.75;
      ring.add(mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 40).rotateX(Math.PI / 2), gold));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ring.add(mesh(spikeGeo(0.06, i % 2 ? 0.2 : 0.35, V(0, 1, 0), V(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85)), gold));
      }
      const glow = halo("#fde68a", 2.6, 0.35);
      ring.add(glow);
      g.add(ring);
      anims.push((t) => {
        ring.rotation.y = t * 0.6;
        ring.position.y = eyeY + 1.75 + Math.sin(t * 1.5) * 0.06;
      });
    } else if (headwear === "silver_wolf_hair") {
      // Kilau biru muda di rambut perak.
      const sheen = halo("#bae6fd", 2.4, 0.18);
      sheen.position.set(0, eyeY + 1.1, 0.3);
      g.add(sheen);
    }
    if (g.children.length) {
      const hv = new THREE.Group();
      hv.matrixAutoUpdate = false;
      hv.matrix.fromArray(skull.m.elements);
      hv.name = "gear:mount";
      hv.add(g);
      head.bone.add(hv);
      mounts.push(hv);
    }
  }

  // ---------------------------------------------------------------- Accessory
  const acc = look.accessory;
  // Kostum sayap (vanity) menggantikan tampilan sayap gear; aksesori lain tetap tampil.
  const wingId = look.costume?.wings;
  const costumeWings = !!wingId;
  if (wingId) {
    const glow = wingId === "abyssal_demon_wings" ? "#ef4444" : wingId === "mecha_thruster_wings" ? "#22d3ee" : wingId === "astral_butterfly_wings" ? "#c4b5fd" : "#e0f2fe";
    const wings =
      wingId === "abyssal_demon_wings"
        ? buildDemonWings(u, motion, anims, mats)
        : wingId === "mecha_thruster_wings"
          ? buildMechaWings(u, motion, anims, mats)
          : wingId === "astral_butterfly_wings"
            ? buildButterflyWings(u, motion, anims, mats)
            : buildWings(u, motion, anims, mats, PURE_WINGS);
    hasWings = true;
    wings.position.set(cx, chestY + 0.02 * u, back - 0.07 * u);
    const parts: THREE.Object3D[] = [wings];
    const h = halo(glow, 0.55 * u, 0.3);
    h.position.set(cx, chestY + 0.15 * u, back - 0.15 * u);
    parts.push(h);
    const l = light(glow, 0.9, 1.4 * u, V(cx, chestY + 0.2 * u, back - 0.25 * u));
    if (l) parts.push(l);
    mount(spine2, ...parts);
  }
  if (acc && !(costumeWings && /wings/.test(acc.id))) {
    const k = kitFor(acc);
    mats.push(...k.mats);
    if (/wings/.test(acc.id)) {
      const wings = buildWings(u, motion, anims, mats);
      hasWings = true;
      wings.position.set(cx, chestY + 0.02 * u, back - 0.07 * u);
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
  if (capeKit && !hasWings) {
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
    const surface = backSurface(W, pivot.position.y, L, [pivot]);
    pivot.add(buildCloth({ W, L, cols: 10, rows: 18, side: -1, u, flare: 0.07, outer, lining, surface, margin: gap * 1.5, yawRef: model, yawFwd: body.front }, motion, anims));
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
    for (const q of [mantle, hem, hood]) q.userData.noCollide = true;
    mount(spine2, pivot, mantle, hem, hood, brooch, gem);
  }

  // Semua ukuran sudah diambil → kembalikan pose animasi semula.
  if (late.length) {
    model.updateMatrixWorld(true);
    for (const f of late) f();
  }
  body.restore();

  // Gerak badan untuk kain & sayap.
  const lastPos = new THREE.Vector3();
  const curPos = new THREE.Vector3();
  let lastT = -1;
  return {
    hasWings,
    setFlight(f) {
      motion.fly.on = f.on;
      motion.fly.flap = f.flap;
      motion.fly.spread = f.spread;
    },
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
      // Kain membaca permukaan badan di pose frame ini (bukan frame lalu).
      if (late.length) model.updateMatrixWorld(true);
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
          if ((o as THREE.Mesh).isMesh || (o as THREE.Line).isLine) (o as THREE.Mesh).geometry.dispose();
          if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).dispose();
        });
      }
      for (const [m, orig] of swapped) m.material = orig;
      swapped.length = 0;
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
  /** Crossbow: tali busur bawaan (KayKit) disembunyikan. */
  hideString?: boolean;
}

/**
 * Crimson Sovereign Dagger (MYTHIC): bilah melengkung bergerigi obsidian dengan urat rune merah-emas menyala,
 * pelindung tangan sayap naga emas berpermata rubi, gagang lilit kulit & pommel rubi, bara api yang menguap.
 * Pegangan di 0, bilah sepanjang +Y (ujung melengkung ke +X).
 */
function buildDagger(lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const obsidian = std("#26262c", 0.92, 0.2);
  const edge = std("#9ca3af", 0.95, 0.12);
  const gold = std("#c9973a", 0.95, 0.28);
  const leather = std("#3b2416", 0.1, 0.75);
  const ruby = new THREE.MeshPhysicalMaterial({ color: "#be123c", emissive: "#f43f5e", emissiveIntensity: 1.2, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.92 });
  const rune = emissive("#f43f5e", 2.0, { toneMapped: false, side: THREE.DoubleSide });
  const mats: THREE.Material[] = [obsidian, edge, gold, leather, ruby, rune];
  g.scale.setScalar(1.3);
  const L = 0.34;
  const y0 = 0.085;
  // Bilah: punggung bergerigi (sisi −X), mata melengkung ke +X sampai ujung runcing.
  const blade = new THREE.Shape();
  blade.moveTo(-0.022, 0);
  const teeth = 5;
  for (let i = 0; i < teeth; i++) {
    const a = (i + 0.2) / (teeth + 1);
    const b = (i + 0.75) / (teeth + 1);
    blade.lineTo(-0.024 + a * 0.02, L * a);
    blade.lineTo(-0.04 + b * 0.025, L * b - 0.012);
    blade.lineTo(-0.022 + b * 0.02, L * b);
  }
  blade.quadraticCurveTo(0.0, L * 0.9, 0.055, L);
  blade.quadraticCurveTo(0.05, L * 0.55, 0.026, 0);
  blade.lineTo(-0.022, 0);
  g.add(mesh(ext(blade, 0.007, 0.0025, 12).translate(0, y0, 0), obsidian));
  // Mata pisau terang di tepi lengkung.
  const edgeShape = new THREE.Shape();
  edgeShape.moveTo(0.026, 0);
  edgeShape.quadraticCurveTo(0.05, L * 0.55, 0.055, L);
  edgeShape.quadraticCurveTo(0.04, L * 0.6, 0.017, 0.01);
  edgeShape.lineTo(0.026, 0);
  g.add(mesh(ext(edgeShape, 0.004, 0.001, 10).translate(0, y0, 0), edge));
  // Urat rune bercabang di kedua sisi bilah.
  const vein = new THREE.Shape();
  const pts: [number, number][] = [
    [0.0, 0.02],
    [0.01, 0.07],
    [-0.004, 0.12],
    [0.014, 0.17],
    [0.002, 0.22],
    [0.022, 0.27],
    [0.032, 0.31],
  ];
  vein.moveTo(pts[0][0] - 0.003, pts[0][1]);
  for (const [x, y] of pts) vein.lineTo(x - 0.003, y);
  for (const [x, y] of [...pts].reverse()) vein.lineTo(x + 0.003, y);
  const branch = new THREE.Shape();
  branch.moveTo(0.008, 0.1);
  branch.lineTo(0.03, 0.14);
  branch.lineTo(0.026, 0.142);
  branch.lineTo(0.005, 0.104);
  for (const sz of [-1, 1]) {
    const z = sz * 0.0062;
    g.add(mesh(new THREE.ShapeGeometry(vein).translate(0, y0, z), rune));
    g.add(mesh(new THREE.ShapeGeometry(branch).translate(0, y0, z), rune));
    g.add(mesh(new THREE.ShapeGeometry(branch).translate(0, y0 + 0.09, z), rune));
  }
  // Pelindung tangan: sepasang sayap naga emas melengkung + rubi di tengah.
  for (const sx of [-1, 1]) {
    const wing = new THREE.Shape();
    wing.moveTo(0, 0);
    wing.quadraticCurveTo(0.05, 0.005, 0.1, 0.05);
    wing.lineTo(0.085, 0.025);
    wing.lineTo(0.07, 0.035);
    wing.lineTo(0.06, 0.012);
    wing.quadraticCurveTo(0.03, -0.012, 0, -0.018);
    const geo = ext(wing, 0.014, 0.003, 8);
    if (sx < 0) geo.scale(-1, 1, 1);
    g.add(mesh(geo.translate(0, y0 - 0.008, 0), gold));
  }
  g.add(mesh(new THREE.OctahedronGeometry(0.016).scale(0.8, 1.2, 0.6).translate(0, y0 - 0.006, 0.009), ruby));
  g.add(mesh(new THREE.OctahedronGeometry(0.016).scale(0.8, 1.2, 0.6).translate(0, y0 - 0.006, -0.009), ruby));
  // Gagang lilit kulit + cincin emas + pommel rubi.
  g.add(mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.15, 10).translate(0, 0.0, 0), leather));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.TorusGeometry(0.0175, 0.0025, 5, 12).rotateX(Math.PI / 2).rotateZ(0.25).translate(0, -0.055 + i * 0.027, 0), leather));
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.018, 10).translate(0, -0.082, 0), gold));
  g.add(mesh(new THREE.OctahedronGeometry(0.022).scale(0.9, 1.5, 0.9).translate(0, -0.112, 0), ruby));
  // Pendar & bara api merah-emas yang menguap dari bilah.
  const glow = halo("#f43f5e", 0.32, 0.3);
  glow.position.y = y0 + L * 0.5;
  g.add(glow);
  const embers = Array.from({ length: 7 }, (_, i) => {
    const sp = new THREE.Sprite(spriteMat(i % 3 ? "#f43f5e" : "#fbbf24", 0));
    sp.userData.seed = Math.random();
    g.add(sp);
    mats.push(sp.material);
    return sp;
  });
  const l = lights ? new THREE.PointLight("#f43f5e", 0.7, 1.0, 2) : null;
  if (l) {
    l.position.y = y0 + L * 0.5;
    g.add(l);
  }
  return {
    group: g,
    mats,
    update(t) {
      rune.emissiveIntensity = 1.7 + Math.sin(t * 4.2) * 0.5;
      (glow.material as THREE.SpriteMaterial).opacity = 0.24 + Math.sin(t * 3) * 0.08;
      for (const sp of embers) {
        const seed = sp.userData.seed as number;
        const c = (t * 0.7 + seed) % 1;
        sp.position.set(Math.sin(seed * 40 + c * 6) * 0.02 + 0.012, y0 + 0.04 + seed * L * 0.85 + c * 0.12, Math.cos(seed * 30) * 0.015);
        sp.scale.setScalar(0.022 * Math.sin(c * Math.PI));
        (sp.material as THREE.SpriteMaterial).opacity = Math.sin(c * Math.PI) * 0.9;
      }
    },
  };
}

/** Palu perang: gagang panjang (pegangan di 0) & kepala oktagonal berukir rune menyala di +Y. */
function buildHammer(tier: number, primary: string, secondary: string): WeaponBuild {
  const g = new THREE.Group();
  const metal = std(tier >= 2 ? "#1f1f24" : tier === 1 ? "#b8c2cf" : "#7c7f86", 0.9, 0.3);
  const wood = std(tier >= 2 ? "#17120e" : "#4a3020", 0.1, 0.7);
  const trim = std(tier >= 2 ? "#f59e0b" : tier === 1 ? "#e2e8f0" : "#8b5a2b", 0.9, 0.3);
  const rune = emissive(primary, tier === 0 ? 0.8 : 2.2);
  const mats: THREE.Material[] = [metal, wood, trim, rune];
  const top = 0.62 + tier * 0.05;
  g.add(mesh(new THREE.CylinderGeometry(0.016, 0.019, top + 0.22, 10).translate(0, (top - 0.22) / 2, 0), wood));
  for (const y of [-0.18, 0.08]) g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10).translate(0, y, 0), trim));
  const head = new THREE.Group();
  head.position.y = top;
  const hw = 0.13 + tier * 0.02;
  head.add(mesh(new THREE.CylinderGeometry(0.075 + tier * 0.01, 0.075 + tier * 0.01, hw * 2, 8).rotateZ(Math.PI / 2), metal));
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.CylinderGeometry(0.083 + tier * 0.01, 0.083 + tier * 0.01, 0.02, 8).rotateZ(Math.PI / 2).translate(sx * (hw - 0.01), 0, 0), trim));
    head.add(mesh(new THREE.TorusGeometry(0.05, 0.006, 6, 18).rotateY(Math.PI / 2).translate(sx * (hw + 0.002), 0, 0), rune));
  }
  // Pita rune di tengah kepala.
  head.add(mesh(new THREE.CylinderGeometry(0.079 + tier * 0.01, 0.079 + tier * 0.01, 0.028, 8, 1, true).rotateZ(Math.PI / 2), rune));
  if (tier >= 2) head.add(mesh(spikeGeo(0.022, 0.09, V(0, 1, 0), V(0, 0.07, 0)), trim));
  g.add(head);
  const h = tier >= 1 ? halo(secondary, 0.35, 0.25) : null;
  if (h) {
    h.position.y = top;
    g.add(h);
  }
  return {
    group: g,
    mats,
    update(t) {
      rune.emissiveIntensity = (tier === 0 ? 0.8 : 2.2) * (0.75 + Math.sin(t * 3) * 0.25);
    },
  };
}

/** Kapak perang bilah ganda: gagang (pegangan di 0), dua bilah bulan sabit lebar di +Y. */
function buildAxe(tier: number, primary: string, secondary: string): WeaponBuild {
  const g = new THREE.Group();
  const metal = std(tier >= 2 ? "#202027" : tier === 1 ? "#c7d2de" : "#8a8f98", 0.92, 0.22);
  const wood = std(tier >= 2 ? "#17120e" : "#4a3020", 0.1, 0.7);
  const trim = std(tier >= 2 ? "#f59e0b" : tier === 1 ? "#e2e8f0" : "#8b5a2b", 0.9, 0.3);
  const edgeGlow = emissive(primary, tier === 0 ? 0.6 : 2);
  const mats: THREE.Material[] = [metal, wood, trim, edgeGlow];
  const top = 0.6 + tier * 0.06;
  g.add(mesh(new THREE.CylinderGeometry(0.015, 0.018, top + 0.25, 10).translate(0, (top - 0.25) / 2 + 0.03, 0), wood));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8).translate(0, top - 0.02, 0), trim));
  const r = 0.17 + tier * 0.025;
  for (const sx of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(0.02, -0.06);
    sh.quadraticCurveTo(r * 0.55, -0.08, r, -r * 0.9);
    sh.quadraticCurveTo(r * 1.25, 0, r, r * 0.9);
    sh.quadraticCurveTo(r * 0.55, 0.08, 0.02, 0.06);
    sh.lineTo(0.02, -0.06);
    const geo = ext(sh, 0.016, 0.004, 10);
    if (sx < 0) geo.scale(-1, 1, 1);
    g.add(mesh(geo.translate(0, top, 0), metal));
    // Garis tepi menyala.
    const edge = new THREE.TorusGeometry(r * 1.06, 0.005, 5, 20, Math.PI * 0.62).rotateZ(-Math.PI * 0.31);
    if (sx < 0) edge.scale(-1, 1, 1);
    g.add(mesh(edge.translate(sx * -0.0, top, 0), edgeGlow));
  }
  if (tier >= 1) g.add(mesh(spikeGeo(0.016, 0.08, V(0, 1, 0), V(0, top + 0.03, 0)), trim));
  const h = tier >= 2 ? halo(secondary, 0.4, 0.22) : null;
  if (h) {
    h.position.y = top;
    g.add(h);
  }
  return {
    group: g,
    mats,
    update(t) {
      edgeGlow.emissiveIntensity = (tier === 0 ? 0.6 : 2) * (0.8 + Math.sin(t * 2.6) * 0.2);
    },
  };
}

/** Sabit: gagang panjang melengkung (pegangan di 0) & bilah bulan sabit besar menyala ungu-hitam di puncak. */
function buildScythe(tier: number, primary: string, secondary: string, lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const shaft = std("#121016", 0.6, 0.35);
  const blade = std("#0c0a12", 0.85, 0.2);
  const core = emissive(primary, 2.4, { transparent: true, opacity: 0.95 });
  const trim = std(tier >= 2 ? "#a78bfa" : "#9ca3af", 0.9, 0.3);
  const mats: THREE.Material[] = [shaft, blade, core, trim];
  const top = 0.95;
  const curve = new THREE.QuadraticBezierCurve3(V(0, -0.45, 0), V(0.04, 0.25, 0), V(0, top, 0));
  g.add(mesh(new THREE.TubeGeometry(curve, 16, 0.016, 8, false), shaft));
  for (const y of [-0.1, 0.35]) g.add(mesh(new THREE.TorusGeometry(0.02, 0.005, 5, 12).rotateX(Math.PI / 2).translate(0.01, y, 0), trim));
  const R = 0.42;
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.02);
  sh.quadraticCurveTo(-R * 0.5, 0.16, -R, -0.12);
  sh.quadraticCurveTo(-R * 0.55, 0.02, 0, -0.05);
  sh.lineTo(0, 0.02);
  g.add(mesh(ext(sh, 0.01, 0.003, 16).translate(0, top - 0.02, 0), blade));
  const edge = new THREE.Shape();
  edge.moveTo(-0.02, 0.0);
  edge.quadraticCurveTo(-R * 0.52, 0.11, -R, -0.12);
  edge.quadraticCurveTo(-R * 0.52, 0.07, -0.02, -0.03);
  g.add(mesh(new THREE.ShapeGeometry(edge, 12).translate(0, top - 0.02, 0.009), core));
  g.add(mesh(new THREE.ShapeGeometry(edge, 12).translate(0, top - 0.02, -0.009), core));
  g.add(mesh(spikeGeo(0.014, 0.06, V(0, 1, 0), V(0, top, 0)), trim));
  const h = halo(primary, 0.55, 0.3);
  h.position.set(-R * 0.45, top, 0);
  g.add(h);
  const l = lights ? new THREE.PointLight(primary, 0.8, 1.2, 2) : null;
  if (l) {
    l.position.set(-R * 0.4, top, 0);
    g.add(l);
  }
  return {
    group: g,
    mats,
    update(t) {
      core.emissiveIntensity = 2.0 + Math.sin(t * 3.5) * 0.6;
      (h.material as THREE.SpriteMaterial).opacity = 0.25 + Math.sin(t * 2) * 0.08;
    },
  };
}

/** Crossbow / senapan energi (dipegang di bingkai busur: Y atas, −Z depan): popor sepanjang Z, laras energi cyan. */
function buildCrossbow(tier: number, primary: string): WeaponBuild {
  const g = new THREE.Group();
  const body = std(tier >= 2 ? "#18181b" : tier === 1 ? "#94a3b8" : "#5b3a22", 0.7, 0.35);
  const trim = std(tier >= 2 ? "#f59e0b" : "#e2e8f0", 0.9, 0.3);
  const rail = emissive(primary, 2.2, { toneMapped: false });
  const mats: THREE.Material[] = [body, trim, rail];
  // Popor & badan (pegangan di 0).
  g.add(mesh(new THREE.BoxGeometry(0.045, 0.06, 0.5).translate(0, 0.02, -0.08), body));
  g.add(mesh(new THREE.BoxGeometry(0.04, 0.1, 0.05).translate(0, -0.04, 0.03), body));
  g.add(mesh(new THREE.BoxGeometry(0.01, 0.012, 0.44).translate(0, 0.056, -0.1), rail));
  // Lengan busur horizontal di depan.
  for (const sx of [-1, 1]) {
    const limb = new THREE.QuadraticBezierCurve3(V(0, 0.03, -0.3), V(sx * 0.14, 0.03, -0.3), V(sx * 0.24, 0.03, -0.2));
    g.add(mesh(new THREE.TubeGeometry(limb, 10, 0.012, 6, false), tier >= 2 ? trim : body));
  }
  // Tali energi & baut menyala.
  const s = new THREE.BufferGeometry().setFromPoints([V(-0.24, 0.03, -0.2), V(0, 0.03, -0.05), V(0.24, 0.03, -0.2)]);
  const line = new THREE.Line(s, new THREE.LineBasicMaterial({ color: primary, toneMapped: false }));
  mats.push(line.material as THREE.Material);
  g.add(line);
  g.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 6).rotateX(Math.PI / 2).translate(0, 0.07, -0.18), rail));
  g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0.02, -0.34), trim));
  return {
    group: g,
    mats,
    hideString: true,
    update(t) {
      rail.emissiveIntensity = 1.8 + Math.sin(t * 5) * 0.5;
    },
  };
}

/** Orb / grimoire: bola kristal energi kosmik melayang di atas telapak (pegangan di 0), cincin berputar. */
function buildOrb(tier: number, primary: string, secondary: string, lights: boolean): WeaponBuild {
  const g = new THREE.Group();
  const crystal = new THREE.MeshPhysicalMaterial({ color: primary, emissive: primary, emissiveIntensity: 1.2, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 });
  const ring = emissive(secondary, 2, { toneMapped: false });
  const mats: THREE.Material[] = [crystal, ring];
  const orb = new THREE.Group();
  orb.position.y = 0.17;
  const r = 0.07 + tier * 0.01;
  orb.add(mesh(new THREE.IcosahedronGeometry(r, 2), crystal));
  const rings = [0, 1].map((i) => {
    const m = mesh(new THREE.TorusGeometry(r * (1.45 + i * 0.25), 0.004, 5, 32), ring);
    orb.add(m);
    return m;
  });
  const h = halo(primary, 0.4, 0.35);
  orb.add(h);
  const l = lights ? new THREE.PointLight(primary, 0.7, 1.2, 2) : null;
  if (l) orb.add(l);
  g.add(orb);
  return {
    group: g,
    mats,
    update(t) {
      orb.position.y = 0.17 + Math.sin(t * 2.2) * 0.015;
      orb.rotation.y = t * 0.8;
      rings[0].rotation.set(t * 1.6, t * 0.7, 0);
      rings[1].rotation.set(0, t * 1.2, t * 1.9);
      crystal.emissiveIntensity = 1.0 + Math.sin(t * 3) * 0.3;
    },
  };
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
  const pri = v.tier === 3 ? "#a855f7" : v.colorPrimary;
  const sec2 = v.tier === 3 ? "#fbbf24" : sec;
  // Bentuk 3D mengikuti tipe senjata (nama item); semua memakai konvensi pegangan di 0 → digenggam di tangan.
  const kind = weaponKind(def);
  const build =
    kind === "double_dagger"
      ? buildDagger(lights)
      : kind === "hammer"
      ? buildHammer(v.tier, pri, sec2)
      : kind === "axe"
        ? buildAxe(v.tier, pri, sec2)
        : kind === "scythe"
          ? buildScythe(v.tier, v.tier >= 2 ? "#a855f7" : pri, sec2, lights)
          : kind === "crossbow"
            ? buildCrossbow(v.tier, v.colorPrimary)
            : kind === "orb"
              ? buildOrb(v.tier, pri, sec2, lights)
              : v.trailType === "slash"
                ? buildSword(v.tier, pri, sec2, lights)
                : v.trailType === "orb"
                  ? buildStaff(v.tier, pri, sec2, lights)
                  : buildBow(v.tier, v.colorPrimary, lights);
  build.group.name = "gear:weapon";
  w.obj.add(build.group);
  // Dual-wield: belati kedua di tangan kiri, reverse-grip (bilah menjulur di sepanjang lengan bawah).
  let offhand: { build: WeaponBuild; hold: NonNullable<ReturnType<typeof mountInHand>> } | null = null;
  if (kind === "double_dagger") {
    let top: THREE.Object3D = w.obj;
    while (top.parent && top.parent.type !== "Scene") top = top.parent;
    const second = buildDagger(lights);
    second.group.name = "gear:weapon";
    const hold = mountInHand(top, "l", second.group, true);
    if (hold) offhand = { build: second, hold };
    else for (const m of second.mats) m.dispose();
  }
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
        if (build.hideString) {
          m.visible = false;
          return;
        }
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
      if (offhand) {
        offhand.hold.clench();
        offhand.build.update(t + 0.37);
      }
    },
    dispose() {
      if (offhand) {
        offhand.hold.dispose();
        offhand.build.group.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
          if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).dispose();
        });
        for (const m of offhand.build.mats) m.dispose();
      }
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

// ------------------------------------------------------------------ Weapon Skin (kostum, semua kelas senjata)
const WEAPON_SKINS: Record<string, { color: string; emissive: string; intensity: number; metalness: number; roughness: number; aura: string }> = {
  crystal_rapier: { color: "#dbeafe", emissive: "#7dd3fc", intensity: 0.7, metalness: 0.9, roughness: 0.12, aura: "#bae6fd" },
  excalibur_solar: { color: "#fbbf24", emissive: "#fbbf24", intensity: 1.5, metalness: 0.95, roughness: 0.22, aura: "#fde68a" },
  neon_katana: { color: "#0b0f19", emissive: "#06b6d4", intensity: 1.4, metalness: 0.6, roughness: 0.25, aura: "#22d3ee" },
  crimson_reaver: { color: "#0a0a0d", emissive: "#dc2626", intensity: 1.1, metalness: 0.7, roughness: 0.3, aura: "#ef4444" },
};

/**
 * Lapisi senjata (procedural/KayKit, hasil styleWeapon) dengan material skin + aura bercahaya.
 * Hanya tampilan; diperiksa ulang bila jumlah node berubah (model KayKit dimuat belakangan).
 */
export function skinWeapon(w: Weapon | null, skinId: string | null | undefined): Weapon | null {
  const skin = skinId ? WEAPON_SKINS[skinId] : undefined;
  if (!w || !skin) return w;
  const swappedW = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const made = new Map<THREE.Material, THREE.Material>();
  const skinMat = (orig: THREE.Material) => {
    let m = made.get(orig);
    if (!m) {
      const basic = (orig as THREE.MeshBasicMaterial).isMeshBasicMaterial;
      m = basic
        ? new THREE.MeshBasicMaterial({ color: skin.emissive, transparent: orig.transparent, opacity: (orig as THREE.MeshBasicMaterial).opacity, blending: orig.blending, depthWrite: orig.depthWrite, toneMapped: false })
        : new THREE.MeshStandardMaterial({ color: skin.color, emissive: skin.emissive, emissiveIntensity: skin.intensity, metalness: skin.metalness, roughness: skin.roughness, side: orig.side });
      made.set(orig, m);
    }
    return m;
  };
  const aura = new THREE.Sprite(spriteMat(skin.aura, 0.35));
  aura.name = "skin:aura";
  w.obj.add(aura);
  let seen = -1;
  const apply = () => {
    let n = 0;
    w.obj.traverse(() => n++);
    if (n === seen) return;
    seen = n;
    const box = new THREE.Box3();
    w.obj.updateMatrixWorld(true);
    const inv = w.obj.matrixWorld.clone().invert();
    w.obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.name === "bow:string" || swappedW.has(m)) return;
      swappedW.set(m, m.material);
      m.material = Array.isArray(m.material) ? m.material.map(skinMat) : skinMat(m.material);
    });
    w.obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.visible) {
        m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) box.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
      }
    });
    if (!box.isEmpty()) {
      const size = box.getSize(V());
      box.getCenter(aura.position);
      aura.scale.setScalar(Math.max(size.x, size.y, size.z) * 1.4);
    }
  };
  return {
    obj: w.obj,
    update(t, draw) {
      w.update(t, draw);
      apply();
      (aura.material as THREE.SpriteMaterial).opacity = 0.28 + Math.sin(t * 3) * 0.08;
      for (const m of made.values()) if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) (m as THREE.MeshStandardMaterial).emissiveIntensity = skin.intensity * (0.85 + Math.sin(t * 2.6) * 0.15);
    },
    dispose() {
      for (const [m, orig] of swappedW) m.material = orig;
      for (const m of made.values()) m.dispose();
      w.obj.remove(aura);
      aura.material.dispose();
      w.dispose();
    },
  };
}
