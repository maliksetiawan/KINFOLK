/**
 * Musuh Arena (model sementara buatan kode, atau .glb bila diisi di ENEMY_GLB).
 * Semua model dibuat menghadap +Z lalu dibungkus `root` (holder) — putar holder.rotation.y untuk mengarahkan.
 */
import * as THREE from "three";
import type { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

/**
 * Model .glb musuh (mis. dari Quaternius Ultimate Monsters / Bestiary). Kosong = model sementara.
 * Klip dicari dari namanya: /idle/, /attack|bite|punch/, /hit|hurt|react/, /death|die/.
 */
export const ENEMY_GLB: Partial<Record<string, string>> = {
  // slime: "/characters/monsters/slime.glb",
};

export const WHITE = new THREE.Color(1, 1, 1);
export const ENEMY_COLOR: Record<string, string> = {
  slime: "#a855f7",
  wolf: "#7dd3fc",
  golem: "#fb923c",
  mushroom: "#84cc16",
  bat: "#f43f5e",
  wisp: "#f97316",
  boar: "#d97706",
  treant: "#4ade80",
  skel_minion: "#e2e8f0",
  skel_warrior: "#cbd5e1",
  skel_rogue: "#a3e635",
  skel_mage: "#a78bfa",
};

/**
 * Monster per dunia = varian dari model yang ada (warna, cahaya & ukuran sendiri). Id varian dipakai untuk
 * hadiah server (game_field_loot), model & gaya serangan memakai `base`.
 */
export interface FoeVariant {
  base: string;
  /** Warna tubuh (dicampur `mix` ke warna asli). */
  tint: string;
  mix: number;
  /** Cahaya tubuh (emissive) — mata/rune/lava. */
  glow?: string;
  glowK?: number;
 scale?: number;
  /** Model khusus (BUILDERS) menggantikan model `base`; AI & sifat tetap dari `base`. */
  model?: string;
  element: "poison" | "shadow" | "wind" | "fire" | "earth" | "nature" | "arcane" | "ice";
}
export const VARIANTS: Record<string, FoeVariant> = {
  // Whispering Woods (Lv 5–15)
  forest_slime: { base: "slime", tint: "#4ade80", mix: 0.75, glow: "#16a34a", glowK: 0.3, scale: 0.95, element: "nature" },
  dire_wolf: { base: "wolf", tint: "#57534e", mix: 0.7, glow: "#fbbf24", glowK: 0.08, scale: 1.12, element: "wind" },
  goblin_scout: { base: "skel_rogue", tint: "#65a30d", mix: 0.65, scale: 0.82, element: "poison" },
  // Shattered Ruins (Lv 16–30)
  cursed_skeleton: { base: "skel_minion", tint: "#c4b5fd", mix: 0.35, glow: "#7c3aed", glowK: 0.35, element: "shadow" },
  stone_golem: { base: "golem", tint: "#a8a29e", mix: 0.65, glow: "#fbbf24", glowK: 0.25, scale: 1.12, element: "earth" },
  fallen_paladin: { base: "skel_warrior", tint: "#d4a017", mix: 0.45, glow: "#f59e0b", glowK: 0.25, scale: 1.1, element: "arcane" },
  // Frostpeak Glacier (Lv 31–45)
  frost_wolf: { base: "wolf", tint: "#e0f2fe", mix: 0.85, glow: "#67e8f9", glowK: 0.35, scale: 1.15, element: "ice" },
  ice_golem: { base: "golem", tint: "#7dd3fc", mix: 0.8, glow: "#22d3ee", glowK: 0.6, scale: 1.25, element: "ice" },
  glacier_valkyrie: { base: "skel_warrior", tint: "#bae6fd", mix: 0.75, glow: "#38bdf8", glowK: 0.7, scale: 1.35, element: "ice" },
  // Ignis Caldera (Lv 46–55)
  fire_salamander: { base: "boar", model: "salamander", tint: "#dc2626", mix: 0, scale: 1.2, element: "fire" },
  magma_brute: { base: "golem", tint: "#1c1917", mix: 0.85, glow: "#ea580c", glowK: 1.0, scale: 1.3, element: "fire" },
  inferno_drake: { base: "bat", model: "drake", tint: "#b91c1c", mix: 0, scale: 1.15, element: "fire" },
  // Abyssal Demon Realm (Lv 56–60+)
  shadow_fiend: { base: "wisp", model: "imp", tint: "#2e1065", mix: 0, element: "shadow" },
  demon_knight: { base: "skel_warrior", tint: "#450a0a", mix: 0.8, glow: "#dc2626", glowK: 0.8, scale: 1.22, element: "shadow" },
  demon_overlord: { base: "treant", model: "demon_lord", tint: "#1a0510", mix: 0, scale: 1.25, element: "shadow" },
};
/** Id model/AI dasar untuk id monster (varian → base). */
export const baseFoe = (id: string) => VARIANTS[id]?.base ?? id;
for (const [id, v] of Object.entries(VARIANTS)) ENEMY_COLOR[id] = v.glow ?? v.tint;

/** Terapkan warna, cahaya & ukuran varian ke model dasar. */
function applyVariant(model: EnemyModel, v: FoeVariant): EnemyModel {
  const tint = new THREE.Color(v.tint);
  for (const m of model.mats) {
    m.color.lerp(tint, v.mix);
    if (v.glow) {
      const base = (m.userData.baseEmissive as THREE.Color | undefined) ?? new THREE.Color(0);
      m.userData.baseEmissive = base.clone().lerp(new THREE.Color(v.glow), Math.min(1, v.glowK ?? 0.4));
      m.userData.baseIntensity = Math.max((m.userData.baseIntensity as number | undefined) ?? 1, 1);
      m.emissive.copy(m.userData.baseEmissive as THREE.Color);
    }
  }
  const k = v.scale ?? 1;
  if (k !== 1) {
    // root = holder (skalanya diatur arena tiap frame) → skala anak-anaknya.
    for (const c of model.root.children) {
      c.scale.multiplyScalar(k);
      c.position.multiplyScalar(k);
    }
    model.height *= k;
  }
  return model;
}


// ------------------------------------------------------------------ Model musuh sementara
export interface EnemyModel {
  root: THREE.Group;
  /** Bagian yang bergerak sendiri (idle). */
  idle(t: number): void;
  height: number;
  mats: THREE.MeshStandardMaterial[];
  mixer?: THREE.AnimationMixer;
  play?(kind: "idle" | "attack" | "hit" | "death" | "spawn"): void;
  /** Animasi khusus per frame (dipanggil setelah kilatan standar arena). */
  tick?(o: EnemyTick): void;
  dispose(): void;
}

function std(color: string, extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
  m.userData.baseEmissive = (extra.emissive ? new THREE.Color(extra.emissive as THREE.ColorRepresentation) : new THREE.Color(0)).clone();
  m.userData.baseIntensity = extra.emissiveIntensity ?? 1;
  return m;
}

function finish(root: THREE.Group, mats: THREE.MeshStandardMaterial[], geos: THREE.BufferGeometry[], height: number, idle: (t: number) => void): EnemyModel {
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  // Model menghadap +Z; arah hadap diatur lewat holder.rotation.y.
  const holder = new THREE.Group();
  holder.add(root);
  return {
    root: holder,
    idle,
    height,
    mats,
    dispose() {
      for (const m of mats) m.dispose();
      for (const g of geos) g.dispose();
    },
  };
}

/** Status yang dikirim arena tiap frame ke model (untuk animasi khusus per musuh). */
export interface EnemyTick {
  t: number;
  dt: number;
  state: string;
  /** 0..1 progres ancang-ancang (telegraph) saat state "windup". */
  windup: number;
  /** 1 → 0 sesudah terkena serangan. */
  flash: number;
  /** Sedang berpindah tempat (untuk animasi jalan/lari). */
  moving: boolean;
  /** Kecepatan datar (m/dtk). */
  speed: number;
}

const RED = new THREE.Color("#ff2d3d");

/**
 * Slime Bayangan — tubuh jeli void berdenyut, inti galaksi bercahaya, wajah menyala,
 * duri kristal ungu, dua lengan slime, genangan meleleh & tetesan melayang. Murni prosedural.
 */
function makeShadowSlime(low = false): EnemyModel {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const g = <T extends THREE.BufferGeometry>(x: T) => (geos.push(x), x);

  // --- Material
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: "#1e1035",
    roughness: 0.15,
    metalness: 0.1,
    emissive: "#4c1d95",
    emissiveIntensity: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    ...(low ? { transparent: true, opacity: 0.9 } : { transmission: 0.35, thickness: 0.8, ior: 1.3 }),
  });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: "#9333ea",
    emissive: "#7e22ce",
    emissiveIntensity: 0.8,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.85,
    flatShading: true,
  });
  // Inti & pusaran tampil "tembus" tubuh (depthTest mati, additive) supaya perut tampak berpendar.
  const coreMat = new THREE.MeshBasicMaterial({ color: "#a855f7", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
  const swirlMat = new THREE.MeshBasicMaterial({ color: "#d8b4fe", transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const faceMat = new THREE.MeshBasicMaterial({ color: "#f3e8ff", side: THREE.DoubleSide });
  const extraMats: THREE.Material[] = [];
  const dropMat = new THREE.MeshPhysicalMaterial({ color: "#2e1065", emissive: "#6d28d9", emissiveIntensity: 0.5, roughness: 0.1 });
  for (const m of [bodyMat, crystalMat, dropMat]) {
    m.userData.baseEmissive = m.emissive.clone();
    m.userData.baseIntensity = m.emissiveIntensity;
  }

  const rig = new THREE.Group(); // terdorong mundur saat kena hit
  const blob = new THREE.Group(); // squash & stretch
  root.add(rig);
  rig.add(blob);

  // --- Tubuh: icosahedron padat, dibentuk seperti tetesan (bawah melebar), lalu digoyang per-vertex.
  const R = 0.6;
  const bodyGeo = g(new THREE.IcosahedronGeometry(R, low ? 3 : 5));
  const pos = bodyGeo.attributes.position as THREE.BufferAttribute;
  const base = new Float32Array(pos.array.length);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const v = y / R; // -1..1
    const flare = v < 0 ? 1 + (-v) * 0.28 : 1 - v * 0.06; // bawah melebar
    x *= flare;
    z *= flare;
    y = y * 1.12;
    if (v < -0.7) y = -R * 0.78 + (y + R * 0.78) * 0.4; // dasar rata
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    pos.setXYZ(i, x, y, z);
  }
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.66;
  blob.add(body);

  // --- Genangan meleleh di dasar (silinder pipih dengan tepi bergelombang)
  const puddleGeo = g(new THREE.CylinderGeometry(0.82, 0.9, 0.08, low ? 24 : 48, 1));
  const pp = puddleGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), z = pp.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 5) * 0.09 + Math.sin(a * 9 + 1.3) * 0.05;
    pp.setXYZ(i, x * k, pp.getY(i), z * k);
  }
  puddleGeo.computeVertexNormals();
  const puddle = new THREE.Mesh(puddleGeo, bodyMat);
  puddle.position.y = 0.04;
  rig.add(puddle);

  // --- Inti galaksi berputar + cahaya dari dalam
  const core = new THREE.Group();
  core.position.set(0, 0.36, 0.34);
  core.scale.setScalar(0.62);
  const coreBall = new THREE.Mesh(g(new THREE.SphereGeometry(0.14, 16, 12)), coreMat);
  core.add(coreBall);
  const ringGeo = g(new THREE.TorusGeometry(0.22, 0.025, 6, 32, Math.PI * 1.4));
  const swirls: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(ringGeo, swirlMat);
    ring.rotation.set(Math.PI / 2 + (i - 1) * 0.5, i * 2.1, 0);
    ring.scale.setScalar(1 + i * 0.25);
    swirls.push(ring);
    core.add(ring);
  }
  // Pendar lembut di perut.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 64;
  const gc = glowCanvas.getContext("2d")!;
  const grad = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(216,180,254,1)");
  grad.addColorStop(0.35, "rgba(168,85,247,0.55)");
  grad.addColorStop(1, "rgba(88,28,135,0)");
  gc.fillStyle = grad;
  gc.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: "#a855f7", blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
  extraMats.push(glowMat);
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(1.1);
  glowMat.opacity = 0.6;
  core.add(glow);
  core.traverse((o) => (o.renderOrder = 5));
  blob.add(core);
  const light = low ? null : new THREE.PointLight("#a855f7", 3, 3.2, 1.6);
  if (light) {
    light.position.copy(core.position);
    blob.add(light);
  }

  // --- Wajah: mata menyipit miring + mulut bergerigi (menempel di depan tubuh)
  const face = new THREE.Group();
  face.position.set(0, 0.86, R * 1.02);
  face.rotation.x = -0.12;
  // Mata kanan: alis lurus miring (sudut dalam turun) + bawah melengkung. Kiri = cermin.
  const eyeShape = new THREE.Shape();
  eyeShape.moveTo(-0.1, -0.035);
  eyeShape.lineTo(0.12, 0.06);
  eyeShape.quadraticCurveTo(0.1, -0.09, -0.1, -0.035);
  const eyeGeo = g(new THREE.ShapeGeometry(eyeShape, 10));
  const haloMat = new THREE.MeshBasicMaterial({ color: "#c084fc", transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  extraMats.push(haloMat);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, faceMat);
    e.position.set(sx * 0.16, 0.07, 0.005);
    e.scale.set(sx, 1, 1);
    const halo = new THREE.Mesh(eyeGeo, haloMat);
    halo.position.set(sx * 0.16, 0.065, 0);
    halo.scale.set(sx * 1.6, 1.9, 1);
    face.add(halo, e);
  }
  const mouth = new THREE.Shape();
  const W = 0.24, teeth = 6;
  mouth.moveTo(-W, 0);
  for (let i = 0; i <= teeth; i++) mouth.lineTo(-W + (i / teeth) * W * 2, i % 2 ? -0.05 : 0.01 - Math.abs(i - teeth / 2) * 0.008);
  mouth.quadraticCurveTo(0, -0.24, -W, 0);
  const mouthMesh = new THREE.Mesh(g(new THREE.ShapeGeometry(mouth, 10)), faceMat);
  mouthMesh.position.set(0, -0.12, 0);
  face.add(mouthMesh);
  blob.add(face);

  // --- Duri kristal (9 buah) di kepala, bahu & punggung
  const crystalGeo = g(new THREE.ConeGeometry(0.07, 0.34, 5));
  crystalGeo.translate(0, 0.17, 0);
  const crystals: [number, number, number, number, number, number][] = [
    // x, y, z, tiltX, tiltZ, skala
    [0.08, 1.38, -0.05, -0.15, -0.2, 1.5],
    [-0.22, 1.32, -0.02, -0.1, 0.45, 1.25],
    [0.3, 1.28, 0.02, -0.05, -0.55, 1.05],
    [-0.05, 1.3, -0.3, -0.6, 0.1, 1.0],
    [-0.42, 1.08, 0.05, 0, 0.95, 0.75],
    [0.45, 1.05, 0.0, 0, -1.0, 0.8],
    [0.2, 1.05, -0.45, -1.0, -0.3, 0.7],
    [-0.25, 0.9, -0.52, -1.2, 0.35, 0.6],
    [0.0, 0.7, -0.6, -1.35, 0, 0.55],
  ];
  for (const [x, y, z, rx, rz, k] of crystals) {
    const c = new THREE.Mesh(crystalGeo, crystalMat);
    c.position.set(x, y - 0.05, z);
    c.rotation.set(rx, 0, rz);
    c.scale.setScalar(k);
    blob.add(c);
  }

  // --- Lengan slime pendek + cakar kristal
  const armGeo = g(new THREE.CapsuleGeometry(0.11, 0.36, 4, 10));
  const handGeo = g(new THREE.SphereGeometry(0.15, 12, 10));
  const clawGeo = g(new THREE.ConeGeometry(0.035, 0.14, 5));
  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.58, 0.88, 0.04);
    const upper = new THREE.Mesh(armGeo, bodyMat);
    upper.position.set(sx * 0.14, -0.2, 0.04);
    upper.rotation.z = sx * 0.75;
    const hand = new THREE.Mesh(handGeo, bodyMat);
    hand.position.set(sx * 0.32, -0.42, 0.1);
    hand.scale.set(1, 0.85, 1.1);
    arm.add(upper, hand);
    for (let i = 0; i < 3; i++) {
      const cl = new THREE.Mesh(clawGeo, crystalMat);
      cl.position.set(sx * 0.34 + (i - 1) * 0.07, -0.55, 0.2);
      cl.rotation.x = Math.PI * 0.85;
      arm.add(cl);
    }
    const spike = new THREE.Mesh(crystalGeo, crystalMat);
    spike.position.set(sx * 0.12, 0.02, -0.02);
    spike.rotation.z = -sx * 0.8;
    spike.scale.setScalar(0.6);
    arm.add(spike);
    arms.push(arm);
    blob.add(arm);
  }

  // --- Tetesan slime melayang
  const dropGeo = g(new THREE.SphereGeometry(0.035, 8, 6));
  const drops: { m: THREE.Mesh; a: number; r: number; y: number; sp: number; ph: number }[] = [];
  for (let i = 0; i < (low ? 8 : 13); i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    const d = { m, a: (i / 13) * Math.PI * 2 + Math.random() * 0.4, r: 0.75 + Math.random() * 0.35, y: 0.2 + Math.random() * 1.1, sp: 0.6 + Math.random() * 0.9, ph: Math.random() * 6 };
    m.scale.setScalar(0.6 + Math.random() * 0.9);
    drops.push(d);
    rig.add(m);
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.parent !== core) o.castShadow = true;
  });
  const holder = new THREE.Group();
  holder.add(root);

  const faceBase = new THREE.Color("#f3e8ff");
  const coreBase = new THREE.Color("#a855f7");
  const crystalBase = crystalMat.emissive.clone();
  const crystalColor = crystalMat.color.clone();
  const haloBase = haloMat.color.clone();
  let swingT = 0;

  return {
    root: holder,
    idle: () => undefined,
    height: 1.55,
    mats: [bodyMat, crystalMat, dropMat],
    tick({ t, dt, state, windup, flash }) {
      // Goyangan organik per-vertex (cairan kental hidup).
      const amp = state === "dead" ? 0.02 : 0.035 + (state === "windup" ? windup * 0.04 : 0);
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
        const w = Math.sin(bx * 7 + t * 3.1) * Math.sin(by * 6 - t * 2.4) + Math.sin(bz * 8 + t * 2.7) * 0.6;
        const k = 1 + w * amp * (by > -0.4 ? 1 : 0.4);
        pos.setXYZ(i, bx * k, by * (1 + w * amp * 0.5), bz * k);
      }
      pos.needsUpdate = true;
      bodyGeo.computeVertexNormals();

      // Squash & stretch memantul (idle / chase), lebih cepat saat mengejar.
      const moving = state === "chase";
      const sp = moving ? 5.2 : 3;
      const b = Math.abs(Math.sin(t * sp));
      const sq = state === "stun" || state === "dead" ? 1 : 1 - (1 - b) * (moving ? 0.14 : 0.08);
      blob.scale.set(1 + (1 - sq) * 0.8, sq, 1 + (1 - sq) * 0.8);
      blob.position.y = moving ? b * 0.1 : 0;

      // Lengan berayun; saat menyerang menyabet ke depan.
      if (state === "strike") swingT = Math.min(1, swingT + dt * 5);
      else swingT = Math.max(0, swingT - dt * 3);
      arms.forEach((a, i) => {
        const sx = i ? 1 : -1;
        const sway = Math.sin(t * sp + i * Math.PI) * (moving ? 0.35 : 0.12);
        a.rotation.x = sway - swingT * 1.5 - (state === "windup" ? windup * -0.6 : 0);
        a.rotation.z = sx * (0.1 + Math.sin(t * 2 + i) * 0.05) + (state === "windup" ? sx * windup * 0.5 : 0);
      });

      // Inti berputar & berdenyut.
      core.rotation.y += dt * 1.6;
      core.rotation.x = Math.sin(t * 0.7) * 0.4;
      swirls.forEach((s, i) => (s.rotation.z += dt * (1.2 + i * 0.7)));
      coreBall.scale.setScalar(1 + Math.sin(t * 6) * 0.14);
      if (light) light.intensity = 2.6 + Math.sin(t * 6) * 0.8;

      // Tetesan naik-turun mengitari tubuh.
      for (const d of drops) {
        const a = d.a + t * 0.35 * d.sp;
        d.m.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * d.sp * 2 + d.ph) * 0.18, Math.sin(a) * d.r);
      }

      // Telegraph: kristal & mata berkedip merah terang.
      const blink = state === "windup" ? (Math.sin(windup * Math.PI * 10) > -0.2 ? 1 : 0.35) * Math.min(1, windup * 3) : 0;
      crystalMat.emissive.copy(crystalBase).lerp(RED, blink);
      crystalMat.color.copy(crystalColor).lerp(RED, blink);
      haloMat.color.copy(haloBase).lerp(RED, blink);
      glowMat.color.copy(coreBase).lerp(RED, blink);
      crystalMat.emissiveIntensity = 0.8 + blink * 2.2 + flash * 1.5;
      faceMat.color.copy(faceBase).lerp(RED, blink);
      coreMat.color.copy(coreBase).lerp(RED, blink * 0.6);
      if (light) light.color.copy(coreBase).lerp(RED, blink);

      // Hit: semua berkedip putih sesaat + terdorong mundur sedikit.
      const white = flash > 0.5 ? 1 : 0; // ≈0.1 dtk pertama (flash turun 5/dtk)
      if (white) {
        for (const m of [bodyMat, crystalMat, dropMat]) {
          m.emissive.copy(WHITE);
          m.emissiveIntensity = 2.2;
        }
        faceMat.color.copy(WHITE);
        coreMat.color.copy(WHITE);
      }
      rig.position.z = -flash * flash * 0.22;
      rig.rotation.x = -flash * flash * 0.15;
    },
    dispose() {
      for (const m of [bodyMat, crystalMat, coreMat, swirlMat, faceMat, dropMat, ...extraMats]) m.dispose();
      for (const x of geos) x.dispose();
      glowTex.dispose();
    },
  };
}

function makeWolf(): EnemyModel {
  const root = new THREE.Group();
  const fur = std("#9aa3b2");
  const dark = std("#5b6473");
  const eye = std("#7dd3fc", { emissive: "#7dd3fc", emissiveIntensity: 3 });
  const geos: THREE.BufferGeometry[] = [];
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  const body = mesh(new THREE.CapsuleGeometry(0.28, 0.75, 6, 12), fur, 0, 0.78, 0);
  body.rotation.x = Math.PI / 2;
  const chest = mesh(new THREE.SphereGeometry(0.34, 12, 10), fur, 0, 0.84, 0.36);
  const head = new THREE.Group();
  head.position.set(0, 1.04, 0.66);
  const skull = mesh(new THREE.SphereGeometry(0.24, 12, 10), fur, 0, 0, 0);
  skull.scale.set(1, 0.9, 1.1);
  const snout = mesh(new THREE.BoxGeometry(0.17, 0.15, 0.32), fur, 0, -0.07, 0.26);
  const nose = mesh(new THREE.SphereGeometry(0.045, 8, 6), dark, 0, -0.03, 0.42);
  const earGeo = new THREE.ConeGeometry(0.08, 0.22, 4);
  geos.push(earGeo);
  head.add(skull, snout, nose);
  for (const sx of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(earGeo, dark);
    ear.position.set(sx, 0.22, -0.04);
    head.add(ear);
    head.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), eye, sx * 0.85, 0.05, 0.2));
  }
  const legGeo = new THREE.CylinderGeometry(0.065, 0.05, 0.62, 6);
  geos.push(legGeo);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [
    [-0.17, 0.36],
    [0.17, 0.36],
    [-0.17, -0.36],
    [0.17, -0.36],
  ]) {
    const leg = new THREE.Mesh(legGeo, dark);
    leg.position.set(lx, 0.31, lz);
    legs.push(leg);
    root.add(leg);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.9, -0.55);
  const tailMesh = mesh(new THREE.ConeGeometry(0.09, 0.55, 6), fur, 0, 0.25, 0);
  tail.add(tailMesh);
  tail.rotation.x = -2.1;
  root.add(body, chest, head, tail);
  return finish(root, [fur, dark, eye], geos, 1.4, (t) => {
    body.scale.set(1, 1 + Math.sin(t * 2.4) * 0.03, 1);
    head.rotation.x = Math.sin(t * 1.6) * 0.06 + 0.05;
    tail.rotation.z = Math.sin(t * 7) * 0.4;
    legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 2.4 + i) * 0.05));
  });
}

function makeGolem(): EnemyModel {
  const root = new THREE.Group();
  const rock = std("#b4aca4", { roughness: 0.95 });
  const rockDark = std("#8a8178", { roughness: 0.95 });
  const glow = std("#fb923c", { emissive: "#f97316", emissiveIntensity: 2.6 });
  const geos: THREE.BufferGeometry[] = [];
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  const upper = new THREE.Group();
  upper.position.y = 1.2;
  const torso = mesh(new THREE.DodecahedronGeometry(0.58), rock, 0, 0.3, 0);
  torso.scale.set(1.1, 1, 0.8);
  const core = mesh(new THREE.SphereGeometry(0.14, 12, 10), glow, 0, 0.32, 0.43);
  const head = mesh(new THREE.BoxGeometry(0.44, 0.36, 0.4), rockDark, 0, 0.98, 0.06);
  upper.add(torso, core, head);
  for (const sx of [-0.1, 0.1]) upper.add(mesh(new THREE.BoxGeometry(0.08, 0.05, 0.04), glow, sx, 1.0, 0.27));
  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.74, 0.58, 0);
    arm.add(mesh(new THREE.DodecahedronGeometry(0.28), rockDark, 0, 0, 0));
    arm.add(mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), rock, sx * 0.06, -0.5, 0.04));
    arm.add(mesh(new THREE.DodecahedronGeometry(0.25), rockDark, sx * 0.08, -1.0, 0.08));
    arms.push(arm);
    upper.add(arm);
  }
  for (const sx of [-0.3, 0.3]) root.add(mesh(new THREE.BoxGeometry(0.34, 0.78, 0.36), rockDark, sx, 0.39, 0));
  root.add(upper);
  return finish(root, [rock, rockDark, glow], geos, 2.45, (t) => {
    upper.rotation.z = Math.sin(t * 1.1) * 0.035;
    upper.position.y = 1.2 + Math.sin(t * 2.2) * 0.025;
    arms[0].rotation.x = Math.sin(t * 1.1) * 0.12;
    arms[1].rotation.x = -Math.sin(t * 1.1) * 0.12;
    core.scale.setScalar(1 + Math.sin(t * 4) * 0.15);
  });
}

/** Pembuat mesh kecil dengan daftar geometri (untuk dispose). */
function kit() {
  const geos: THREE.BufferGeometry[] = [];
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  return { geos, mesh };
}

/** Jamur Racun — topi bertotol, mata ngantuk, awan spora. */
function makeMushroom(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const stemM = std("#f5f0dc", { roughness: 0.9 });
  const capM = std("#65a30d", { emissive: "#365314", emissiveIntensity: 0.6, roughness: 0.6, flatShading: false });
  const spotM = std("#ecfccb", { emissive: "#d9f99d", emissiveIntensity: 0.8 });
  const eyeM = std("#1a2e05", { roughness: 0.4 });
  const body = new THREE.Group();
  root.add(body);
  const stem = mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.55, 12), stemM, 0, 0.28, 0);
  const cap = mesh(new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), capM, 0, 0.5, 0);
  cap.scale.set(1, 0.75, 1);
  body.add(stem, cap);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i % 2 ? 0.3 : 0.18;
    const spot = mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.015, 8, 6), spotM, Math.cos(a) * r, 0.5 + Math.sqrt(Math.max(0, 0.25 - r * r)) * 0.75, Math.sin(a) * r);
    spot.scale.y = 0.4;
    body.add(spot);
  }
  for (const sx of [-0.08, 0.08]) {
    const e = mesh(new THREE.SphereGeometry(0.04, 8, 6), eyeM, sx, 0.38, 0.22);
    e.scale.y = 0.55;
    body.add(e);
  }
  return finish(root, [stemM, capM, spotM, eyeM], geos, 0.95, (t) => {
    const b = Math.abs(Math.sin(t * 2.6));
    body.scale.set(1 + (1 - b) * 0.08, 0.92 + b * 0.08, 1 + (1 - b) * 0.08);
    cap.rotation.z = Math.sin(t * 1.7) * 0.06;
  });
}

/** Kelelawar Senja — melayang, sayap mengepak, mata merah. */
function makeBat(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const furM = std("#3f3346", { roughness: 0.85 });
  const wingM = std("#5b2140", { roughness: 0.7, side: THREE.DoubleSide, emissive: "#4c0519", emissiveIntensity: 0.4 });
  const eyeM = std("#fb7185", { emissive: "#f43f5e", emissiveIntensity: 3 });
  const fly = new THREE.Group();
  fly.position.y = 1.3;
  root.add(fly);
  const body = mesh(new THREE.SphereGeometry(0.26, 14, 10), furM);
  body.scale.set(1, 1.15, 0.9);
  const head = mesh(new THREE.SphereGeometry(0.19, 12, 10), furM, 0, 0.3, 0.06);
  fly.add(body, head);
  const earGeo = new THREE.ConeGeometry(0.06, 0.2, 4);
  geos.push(earGeo);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, furM);
    ear.position.set(sx * 0.1, 0.48, 0.03);
    ear.rotation.z = -sx * 0.25;
    fly.add(ear);
    fly.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeM, sx * 0.07, 0.33, 0.21));
  }
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.1);
  wingShape.lineTo(0.35, 0.22);
  wingShape.lineTo(0.75, 0.12);
  wingShape.lineTo(0.62, -0.05);
  wingShape.lineTo(0.48, 0.02);
  wingShape.lineTo(0.36, -0.12);
  wingShape.lineTo(0.22, -0.02);
  wingShape.lineTo(0, -0.14);
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  geos.push(wingGeo);
  const wings: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(sx * 0.18, 0.08, -0.02);
    const m = new THREE.Mesh(wingGeo, wingM);
    m.scale.x = sx;
    w.add(m);
    wings.push(w);
    fly.add(w);
  }
  return finish(root, [furM, wingM, eyeM], geos, 1.9, (t) => {
    const flap = Math.sin(t * 14);
    wings[0].rotation.y = flap * 0.7;
    wings[1].rotation.y = -flap * 0.7;
    fly.position.y = 1.3 + Math.sin(t * 3) * 0.12;
  });
}

/** Roh Api — inti menyala + lidah api berkedip, tanpa kaki. */
function makeWisp(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  // Inti bara (putih-kuning, sangat terang) + cangkang api berlapis.
  const coreM = std("#fff7ed", { emissive: "#fde68a", emissiveIntensity: 3.4, flatShading: false });
  const innerM = std("#fbbf24", { emissive: "#f59e0b", emissiveIntensity: 2.6, transparent: true, opacity: 0.85, flatShading: false });
  const flameM = std("#f97316", { emissive: "#ea580c", emissiveIntensity: 2.2, transparent: true, opacity: 0.8 });
  const outerM = std("#dc2626", { emissive: "#b91c1c", emissiveIntensity: 1.8, transparent: true, opacity: 0.55 });
  const eyeM = std("#1c1917", { roughness: 0.5 });
  const smokeM = new THREE.MeshBasicMaterial({ color: "#3f3a3a", transparent: true, opacity: 0.45, depthWrite: false });
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);
  const core = mesh(new THREE.IcosahedronGeometry(0.17, 2), coreM);
  const inner = mesh(new THREE.IcosahedronGeometry(0.27, 1), innerM);
  const shell = mesh(new THREE.IcosahedronGeometry(0.37, 1), flameM);
  body.add(core, inner, shell);
  // Lidah api berlapis: tiap lidah naik, memanjang, lalu menipis & mulai lagi dari bawah (fase berbeda).
  const tongueGeo = new THREE.ConeGeometry(0.11, 0.5, 6).translate(0, 0.25, 0);
  geos.push(tongueGeo);
  const tongues: { m: THREE.Mesh; a: number; r: number; ph: number; sp: number }[] = [];
  const layers: [THREE.MeshStandardMaterial, number, number][] = [
    [outerM, 7, 0.26],
    [flameM, 6, 0.17],
    [innerM, 4, 0.07],
  ];
  layers.forEach(([mat, n, r], li) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(tongueGeo, mat);
      body.add(m);
      tongues.push({ m, a: (i / n) * Math.PI * 2 + li * 0.4, r, ph: Math.random(), sp: 0.9 + li * 0.25 + Math.random() * 0.3 });
    }
  });
  // Ekor api ke bawah.
  const tail = mesh(new THREE.ConeGeometry(0.24, 0.65, 8), flameM, 0, -0.45, 0);
  tail.rotation.x = Math.PI;
  body.add(tail);
  for (const sx of [-0.09, 0.09]) {
    const e = mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM, sx, 0.05, 0.34);
    e.scale.set(1, 1.4, 0.6);
    body.add(e);
  }
  // Bara kecil yang terbang naik.
  const emberGeo = new THREE.OctahedronGeometry(0.035, 0);
  geos.push(emberGeo);
  const embers: { m: THREE.Mesh; ph: number; a: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(emberGeo, i % 2 ? innerM : flameM);
    root.add(m);
    embers.push({ m, ph: i / 6, a: Math.random() * Math.PI * 2 });
  }
  // Cincin asap di bawah (berputar & mengembang pelan).
  const smokeGeo = new THREE.TorusGeometry(0.42, 0.09, 6, 20);
  geos.push(smokeGeo);
  const smoke = new THREE.Mesh(smokeGeo, smokeM);
  smoke.rotation.x = Math.PI / 2;
  smoke.position.y = 0.18;
  const smoke2 = new THREE.Mesh(smokeGeo, smokeM);
  smoke2.rotation.x = Math.PI / 2;
  smoke2.position.y = 0.32;
  smoke2.scale.setScalar(0.7);
  root.add(smoke, smoke2);
  const model = finish(root, [coreM, innerM, flameM, outerM, eyeM], geos, 1.75, (t) => {
    body.position.y = 1.05 + Math.sin(t * 2.4) * 0.12;
    core.scale.setScalar(1 + Math.sin(t * 13) * 0.08);
    inner.rotation.y = -t * 2.1;
    inner.scale.setScalar(1 + Math.sin(t * 7 + 1) * 0.07);
    shell.rotation.y = t * 1.5;
    shell.scale.setScalar(1 + Math.sin(t * 9) * 0.06);
    for (const tg of tongues) {
      const k = (t * tg.sp + tg.ph) % 1; // 0 → 1: muncul di bawah, naik, menipis
      const a = tg.a + t * 0.6;
      tg.m.position.set(Math.cos(a) * tg.r * (1 - k * 0.5), -0.05 + k * 0.45, Math.sin(a) * tg.r * (1 - k * 0.5));
      tg.m.rotation.set(Math.sin(a) * 0.35 * (1 - k), 0, -Math.cos(a) * 0.35 * (1 - k));
      const grow = Math.sin(k * Math.PI);
      tg.m.scale.set(1 - k * 0.6, 0.4 + grow * 1.1, 1 - k * 0.6);
    }
    for (const e of embers) {
      const k = (t * 0.5 + e.ph) % 1;
      e.m.position.set(Math.cos(e.a + k * 3) * 0.25, 1.3 + k * 1.1 + Math.sin(t * 2.4) * 0.12, Math.sin(e.a + k * 3) * 0.25);
      e.m.scale.setScalar(1 - k);
    }
    tail.scale.x = tail.scale.z = 1 + Math.sin(t * 6) * 0.1;
    smoke.rotation.z = t * 0.6;
    smoke2.rotation.z = -t * 0.9;
    const s1 = 1 + ((t * 0.4) % 1) * 0.35;
    smoke.scale.setScalar(s1);
    smokeM.opacity = 0.32 + Math.sin(t * 1.3) * 0.1;
  });
  const baseDispose = model.dispose;
  model.dispose = () => {
    baseDispose();
    smokeM.dispose();
  };
  return model;
}

/** Babi Taring — badan gempal, taring putih, surai. */
function makeBoar(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const hide = std("#7c4a2d", { roughness: 0.9 });
  const dark = std("#3b2416", { roughness: 0.9 });
  const tusk = std("#fef3c7", { roughness: 0.4 });
  const eye = std("#fbbf24", { emissive: "#f59e0b", emissiveIntensity: 2.5 });
  const body = mesh(new THREE.SphereGeometry(0.48, 14, 10), hide, 0, 0.65, -0.05);
  body.scale.set(0.85, 0.8, 1.3);
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.62);
  head.add(mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), hide));
  const snout = mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 10), dark, 0, -0.06, 0.26);
  snout.rotation.x = Math.PI / 2;
  head.add(snout);
  const tuskGeo = new THREE.ConeGeometry(0.035, 0.22, 6);
  geos.push(tuskGeo);
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(tuskGeo, tusk);
    t.position.set(sx * 0.13, -0.08, 0.27);
    t.rotation.set(-0.5, 0, -sx * 0.5);
    head.add(t);
    head.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), eye, sx * 0.12, 0.08, 0.21));
    const ear = mesh(new THREE.ConeGeometry(0.07, 0.16, 4), dark, sx * 0.15, 0.22, -0.08);
    ear.rotation.z = -sx * 0.5;
    head.add(ear);
  }
  const mane: THREE.Mesh[] = [];
  const maneGeo = new THREE.ConeGeometry(0.05, 0.22, 4);
  geos.push(maneGeo);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(maneGeo, dark);
    m.position.set(0, 1.0 - i * 0.02, 0.35 - i * 0.14);
    m.rotation.x = -0.3;
    mane.push(m);
    root.add(m);
  }
  const legGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.4, 6);
  geos.push(legGeo);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [
    [-0.2, 0.35],
    [0.2, 0.35],
    [-0.2, -0.4],
    [0.2, -0.4],
  ]) {
    const l = new THREE.Mesh(legGeo, dark);
    l.position.set(lx, 0.2, lz);
    legs.push(l);
    root.add(l);
  }
  root.add(body, head);
  return finish(root, [hide, dark, tusk, eye], geos, 1.15, (t) => {
    head.rotation.x = Math.sin(t * 2) * 0.08;
    body.scale.y = 0.8 + Math.sin(t * 2.5) * 0.02;
    legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 2 + i) * 0.06));
  });
}

/** Treant Tua — batang kayu raksasa, mahkota daun, mata hijau menyala, lengan dahan. */
function makeTreant(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const bark = std("#5b4030", { roughness: 1 });
  const barkDark = std("#3f2c20", { roughness: 1 });
  const leaf = std("#3f7d32", { roughness: 0.9 });
  const leaf2 = std("#5aa442", { roughness: 0.9 });
  const glow = std("#bbf7d0", { emissive: "#4ade80", emissiveIntensity: 3 });
  const upper = new THREE.Group();
  root.add(upper);
  const trunk = mesh(new THREE.CylinderGeometry(0.42, 0.62, 2.0, 9), bark, 0, 1.1, 0);
  upper.add(trunk);
  for (const sx of [-0.15, 0.15]) upper.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), glow, sx, 1.65, 0.42));
  const mouth = mesh(new THREE.BoxGeometry(0.3, 0.08, 0.05), barkDark, 0, 1.35, 0.47);
  upper.add(mouth);
  const crown = new THREE.Group();
  crown.position.y = 2.35;
  upper.add(crown);
  const blobs: [number, number, number, number, THREE.Material][] = [
    [0, 0.2, 0, 0.75, leaf],
    [-0.5, 0, 0.1, 0.55, leaf2],
    [0.5, -0.05, 0.05, 0.55, leaf],
    [0, -0.05, -0.45, 0.55, leaf2],
    [0.1, 0.05, 0.45, 0.45, leaf2],
  ];
  for (const [x, y, z, r, m] of blobs) crown.add(mesh(new THREE.DodecahedronGeometry(r), m, x, y, z));
  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.5, 1.6, 0);
    const a1 = mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.9, 6), bark, sx * 0.3, -0.25, 0);
    a1.rotation.z = sx * 1.0;
    const a2 = mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.7, 6), barkDark, sx * 0.7, -0.75, 0.1);
    a2.rotation.z = sx * 0.2;
    const tuft = mesh(new THREE.DodecahedronGeometry(0.22), leaf2, sx * 0.75, -1.15, 0.12);
    arm.add(a1, a2, tuft);
    arms.push(arm);
    upper.add(arm);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const r = mesh(new THREE.ConeGeometry(0.16, 0.7, 5), barkDark, Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55);
    r.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
    root.add(r);
  }
  return finish(root, [bark, barkDark, leaf, leaf2, glow], geos, 3.2, (t) => {
    upper.rotation.z = Math.sin(t * 0.9) * 0.03;
    crown.rotation.y = Math.sin(t * 0.6) * 0.08;
    arms[0].rotation.z = Math.sin(t * 1.1) * 0.08;
    arms[1].rotation.z = -Math.sin(t * 1.1) * 0.08;
  });
}

// ------------------------------------------------------------------ Monster dunia (prosedural): iblis, imp, salamander, naga
/** Tabung meruncing mengikuti kurva (tanduk, ekor, cakar panjang). */
function taperTube(points: THREE.Vector3[], r0: number, r1: number, seg = 16, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const pos = g.getAttribute("position");
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (radial + 1)) / seg;
    curve.getPointAt(Math.min(1, t), c);
    v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(THREE.MathUtils.lerp(r0, r1, t));
    pos.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Sayap kelelawar/naga: 3 jari tulang dari pergelangan + selaput segitiga ber-scallop. Pivot di bahu (0,0,0),
 * terbentang ke sisi `s` (+1 kiri / −1 kanan), sedikit ke belakang (−Z).
 */
function batWing(s: number, span: number, membrane: THREE.Material, boneMat: THREE.Material, geos: THREE.BufferGeometry[]) {
  const g = new THREE.Group();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const wrist = V(s * span * 0.42, span * 0.38, -span * 0.08);
  const tips = [V(s * span, span * 0.5, -span * 0.16), V(s * span * 0.95, span * 0.02, -span * 0.18), V(s * span * 0.62, -span * 0.32, -span * 0.14)];
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    g.add(mesh);
    return mesh;
  };
  add(taperTube([V(0, 0, 0), V(s * span * 0.2, span * 0.28, -span * 0.04), wrist], span * 0.045, span * 0.03, 8, 6), boneMat);
  for (const t of tips) add(taperTube([wrist, wrist.clone().lerp(t, 0.5).add(V(0, span * 0.04, 0)), t], span * 0.025, span * 0.006, 8, 5), boneMat);
  // Cakar kecil di pergelangan.
  const claw = new THREE.ConeGeometry(span * 0.03, span * 0.12, 5).translate(0, span * 0.06, 0);
  const cm = add(claw, boneMat);
  cm.position.copy(wrist);
  cm.rotation.z = -s * 0.4;
  const fan = [wrist, tips[0], tips[1], tips[2], V(s * span * 0.16, -span * 0.3, -span * 0.04), V(0, -span * 0.05, 0)];
  const pos: number[] = [];
  for (let i = 1; i < fan.length - 1; i++) {
    const a = fan[0];
    const b = fan[i];
    const c = fan[i + 1];
    const mid = b.clone().add(c).multiplyScalar(0.5).lerp(a, 0.2);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, mid.x, mid.y, mid.z, a.x, a.y, a.z, mid.x, mid.y, mid.z, c.x, c.y, c.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  add(geo, membrane);
  return g;
}

/**
 * Demon Overlord — iblis raksasa: kaki digitigrade berkuku, badan kekar berkulit merah gelap dengan retakan lava,
 * pelindung bahu berduri, cakar, kepala bertanduk melengkung besar & mata menyala, sayap kelelawar, ekor berduri,
 * mahkota api. Idle: napas berat, kepak sayap pelan, ekor bergoyang; ancang-ancang: kedua lengan terangkat.
 */
function makeDemonLord(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const skin = std("#4a0d14", { roughness: 0.75 });
  const skinDark = std("#22060a", { roughness: 0.8 });
  const horn = std("#1a1012", { roughness: 0.45, metalness: 0.25 });
  const armor = std("#140c10", { roughness: 0.4, metalness: 0.6 });
  const lava = std("#ff6a1a", { emissive: "#ff3d00", emissiveIntensity: 2.6 });
  const eye = std("#fff1a8", { emissive: "#ff2a1a", emissiveIntensity: 4 });
  const membrane = std("#3a0610", { emissive: "#b91c1c", emissiveIntensity: 0.5, roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.94 });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // Kaki digitigrade.
  const legs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.32, 1.35, 0);
    const thigh = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.7, 8), skin, 0, -0.3, 0.1);
    thigh.rotation.x = -0.45;
    const shin = mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.62, 8), skinDark, 0, -0.78, -0.02);
    shin.rotation.x = 0.55;
    const hoof = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.14, 8), horn, 0, -1.26, 0.12);
    leg.add(thigh, shin, hoof);
    for (let i = 0; i < 2; i++) {
      const sp = mesh(new THREE.ConeGeometry(0.035, 0.18, 5), horn, sx * 0.08, -0.55 + i * 0.16, -0.16);
      sp.rotation.x = -1.9;
      leg.add(sp);
    }
    legs.push(leg);
    root.add(leg);
  }
  const upper = new THREE.Group();
  upper.position.y = 1.4;
  root.add(upper);
  // Panggul + kain cawat compang-camping.
  upper.add(mesh(new THREE.SphereGeometry(0.42, 12, 10), skinDark, 0, 0.02, 0));
  const loin = mesh(new THREE.BoxGeometry(0.42, 0.5, 0.06), armor, 0, -0.32, 0.3);
  loin.rotation.x = -0.12;
  upper.add(loin);
  // Badan kekar: dada lebar, perut berotot, retakan lava.
  const chest = mesh(new THREE.SphereGeometry(0.62, 16, 12), skin, 0, 0.78, 0.04);
  chest.scale.set(1.25, 1, 0.85);
  upper.add(chest);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) upper.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.12), skinDark, sx * 0.12, 0.32 + i * 0.16, 0.42));
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const c = mesh(new THREE.BoxGeometry(0.02, 0.28 + (i % 3) * 0.1, 0.02), lava, Math.sin(i * 2.3) * 0.42, 0.62 + Math.cos(i * 1.7) * 0.25, 0.5 - Math.abs(Math.sin(i * 2.3)) * 0.16);
    c.rotation.z = Math.sin(i * 3.1) * 0.7;
    cracks.push(c);
    upper.add(c);
  }
  // Inti rune menyala di dada.
  const core = mesh(new THREE.OctahedronGeometry(0.12), lava, 0, 0.86, 0.56);
  upper.add(core);
  // Pelindung bahu berduri.
  for (const sx of [-1, 1]) {
    const pad = mesh(new THREE.SphereGeometry(0.3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), armor, sx * 0.78, 1.12, 0);
    pad.rotation.z = -sx * 0.35;
    upper.add(pad);
    for (let i = 0; i < 3; i++) {
      const sp = mesh(new THREE.ConeGeometry(0.06, 0.34 - i * 0.06, 5), horn, sx * (0.72 + i * 0.12), 1.32 - i * 0.04, -0.05 + i * 0.05);
      sp.rotation.z = -sx * (0.5 + i * 0.25);
      upper.add(sp);
    }
  }
  // Lengan kekar bercakar.
  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.85, 1.05, 0);
    const ua = mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.7, 8), skin, sx * 0.1, -0.32, 0);
    ua.rotation.z = sx * 0.25;
    const fa = mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.66, 8), skinDark, sx * 0.2, -0.92, 0.12);
    fa.rotation.x = -0.35;
    const bracer = mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.3, 8), armor, sx * 0.2, -0.86, 0.1);
    bracer.rotation.x = -0.35;
    const hand = mesh(new THREE.SphereGeometry(0.15, 8, 6), skinDark, sx * 0.24, -1.3, 0.24);
    arm.add(ua, fa, bracer, hand);
    for (let i = 0; i < 4; i++) {
      const cl = mesh(new THREE.ConeGeometry(0.028, 0.22, 5), horn, sx * 0.24 + (i - 1.5) * 0.06, -1.44, 0.3);
      cl.rotation.x = 2.6;
      arm.add(cl);
    }
    arms.push(arm);
    upper.add(arm);
  }
  // Kepala: tengkorak iblis, rahang, mata menyala, tanduk besar melengkung + tanduk kecil.
  const head = new THREE.Group();
  head.position.set(0, 1.38, 0.18);
  upper.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.3, 14, 10), skin, 0, 0.12, 0);
  skull.scale.set(1, 1.05, 1.1);
  const brow = mesh(new THREE.BoxGeometry(0.46, 0.08, 0.14), skinDark, 0, 0.2, 0.24);
  brow.rotation.x = 0.25;
  const jaw = mesh(new THREE.BoxGeometry(0.3, 0.14, 0.3), skinDark, 0, -0.08, 0.16);
  head.add(skull, brow, jaw);
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), eye, sx * 0.11, 0.13, 0.3));
    const fang = mesh(new THREE.ConeGeometry(0.025, 0.1, 5), horn, sx * 0.08, -0.15, 0.3);
    fang.rotation.x = Math.PI;
    head.add(fang);
    head.add(mesh(taperTube([V(sx * 0.2, 0.28, -0.02), V(sx * 0.5, 0.42, -0.12), V(sx * 0.72, 0.78, -0.22), V(sx * 0.62, 1.12, -0.4), V(sx * 0.42, 1.25, -0.58)], 0.1, 0.008, 20, 8), horn));
    head.add(mesh(taperTube([V(sx * 0.14, 0.35, 0.08), V(sx * 0.22, 0.55, 0.02), V(sx * 0.2, 0.68, -0.1)], 0.045, 0.004, 10, 6), horn));
  }
  // Mahkota api di atas kepala.
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const f = mesh(new THREE.ConeGeometry(0.05, 0.3, 5), lava, (i - 2) * 0.09, 0.55 + (2 - Math.abs(i - 2)) * 0.05, -0.02);
    flames.push(f);
    head.add(f);
  }
  // Sayap kelelawar besar.
  const wings: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const w = batWing(sx, 1.9, membrane, horn, geos);
    w.position.set(sx * 0.32, 1.1, -0.42);
    w.rotation.y = sx * 0.35;
    wings.push(w);
    upper.add(w);
  }
  // Ekor berduri.
  const tail = new THREE.Group();
  tail.position.set(0, 1.3, -0.35);
  root.add(tail);
  tail.add(mesh(taperTube([V(0, 0, 0), V(0, -0.5, -0.5), V(0.2, -0.95, -1.0), V(-0.1, -1.1, -1.6), V(0.15, -0.95, -2.1)], 0.13, 0.03, 20, 7), skinDark));
  const tip = mesh(new THREE.ConeGeometry(0.1, 0.3, 4), horn, 0.15, -0.9, -2.25);
  tip.rotation.x = -1.4;
  tail.add(tip);
  const mats = [skin, skinDark, horn, armor, lava, eye, membrane];
  const model = finish(root, mats, geos, 3.6, (t) => {
    chest.scale.y = 1 + Math.sin(t * 1.4) * 0.03;
    head.rotation.y = Math.sin(t * 0.5) * 0.2;
    head.rotation.x = Math.sin(t * 0.8) * 0.05;
    tail.rotation.y = Math.sin(t * 1.1) * 0.35;
    tail.rotation.x = Math.sin(t * 0.7) * 0.08;
    for (const [i, w] of wings.entries()) {
      const s = i === 0 ? -1 : 1;
      w.rotation.y = s * (0.35 + Math.sin(t * 1.6) * 0.25);
      w.rotation.z = s * Math.sin(t * 1.6 + 0.6) * 0.12;
    }
    flames.forEach((f, i) => (f.scale.y = 0.8 + Math.abs(Math.sin(t * 7 + i * 1.3)) * 0.6));
    lava.emissiveIntensity = 2.2 + Math.sin(t * 2.5) * 0.6;
  });
  let phase = 0;
  model.tick = (o) => {
    // Jalan berat: kaki bergantian; ancang-ancang: kedua lengan terangkat tinggi lalu menghantam.
    if (o.moving) phase += o.dt * Math.min(6, 2 + o.speed * 1.4);
    legs.forEach((l, i) => (l.rotation.x = o.moving ? Math.sin(phase + i * Math.PI) * 0.4 : 0));
    const lift = o.state === "windup" ? o.windup : o.state === "strike" ? -0.4 : 0;
    arms.forEach((a, i) => {
      a.rotation.x = -lift * 2.2 + (o.moving ? Math.sin(phase + i * Math.PI) * 0.25 : 0);
      a.rotation.z = (i === 0 ? -1 : 1) * 0.1 * lift;
    });
    upper.rotation.x = o.state === "windup" ? -0.15 * o.windup : o.state === "strike" ? 0.25 : 0;
  };
  return model;
}

/** Shadow Fiend — imp bayangan melayang: badan kecil hitam-ungu, tanduk, mata menyala, sayap kelelawar, ekor asap. */
function makeImp(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const skin = std("#1a0b24", { roughness: 0.7 });
  const dark = std("#0b0410", { roughness: 0.8 });
  const glow = std("#f5d0fe", { emissive: "#c026d3", emissiveIntensity: 3.5 });
  const smoke = std("#3b0a4a", { emissive: "#7e22ce", emissiveIntensity: 0.9, transparent: true, opacity: 0.7 });
  const membrane = std("#2a0a35", { emissive: "#a21caf", emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const body = new THREE.Group();
  body.position.y = 1.0;
  root.add(body);
  const torso = mesh(new THREE.SphereGeometry(0.26, 12, 10), skin, 0, 0, 0);
  torso.scale.set(1, 1.2, 0.85);
  const head = mesh(new THREE.SphereGeometry(0.2, 12, 10), skin, 0, 0.36, 0.04);
  body.add(torso, head);
  for (const sx of [-1, 1]) {
    body.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), glow, sx * 0.08, 0.38, 0.2));
    body.add(mesh(taperTube([V(sx * 0.1, 0.48, 0), V(sx * 0.22, 0.62, -0.06), V(sx * 0.2, 0.78, -0.18)], 0.04, 0.004, 10, 6), dark));
    const arm = mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.38, 6), skin, sx * 0.3, -0.05, 0.08);
    arm.rotation.z = sx * 0.7;
    body.add(arm);
    for (let i = 0; i < 3; i++) {
      const cl = mesh(new THREE.ConeGeometry(0.015, 0.1, 4), glow, sx * 0.44 + (i - 1) * 0.025, -0.2, 0.12);
      cl.rotation.x = 2.8;
      body.add(cl);
    }
  }
  body.add(mesh(new THREE.BoxGeometry(0.14, 0.03, 0.02), glow, 0, 0.27, 0.21));
  const wings: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const w = batWing(sx, 0.62, membrane, dark, geos);
    w.position.set(sx * 0.12, 0.12, -0.2);
    wings.push(w);
    body.add(w);
  }
  // Ekor asap berpusar menggantikan kaki.
  const tailParts: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const p = mesh(new THREE.SphereGeometry(0.2 - i * 0.04, 10, 8), smoke, 0, -0.28 - i * 0.18, -i * 0.05);
    tailParts.push(p);
    body.add(p);
  }
  return finish(root, [skin, dark, glow, smoke, membrane], geos, 1.5, (t) => {
    body.position.y = 1.0 + Math.sin(t * 2.2) * 0.12;
    body.rotation.z = Math.sin(t * 1.3) * 0.08;
    for (const [i, w] of wings.entries()) w.rotation.y = (i === 0 ? -1 : 1) * (0.2 + Math.sin(t * 11) * 0.55);
    tailParts.forEach((p, i) => {
      p.position.x = Math.sin(t * 3 + i * 0.9) * 0.06 * i;
      p.scale.setScalar(1 + Math.sin(t * 4 + i) * 0.1);
    });
    glow.emissiveIntensity = 3 + Math.sin(t * 5) * 0.8;
  });
}

/** Fire Salamander — kadal api rendah & panjang: kulit merah bersisik, jambul api di punggung, perut berpijar, ekor panjang. */
function makeSalamander(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const scale = std("#7f1d1d", { roughness: 0.6 });
  const dark = std("#3a0a0a", { roughness: 0.7 });
  const belly = std("#ffb347", { emissive: "#f97316", emissiveIntensity: 1.4 });
  const fire = std("#ffd27a", { emissive: "#ff5a00", emissiveIntensity: 3 });
  const eye = std("#fff7b0", { emissive: "#fde047", emissiveIntensity: 3 });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const body = mesh(new THREE.CapsuleGeometry(0.26, 0.9, 6, 12), scale, 0, 0.42, 0);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.1, 1, 0.8);
  const bellyM = mesh(new THREE.CapsuleGeometry(0.2, 0.8, 4, 10), belly, 0, 0.3, 0);
  bellyM.rotation.x = Math.PI / 2;
  const head = new THREE.Group();
  head.position.set(0, 0.48, 0.78);
  const skull = mesh(new THREE.SphereGeometry(0.22, 12, 10), scale, 0, 0, 0);
  skull.scale.set(1, 0.7, 1.4);
  const jaw = mesh(new THREE.BoxGeometry(0.28, 0.06, 0.3), dark, 0, -0.1, 0.12);
  head.add(skull, jaw);
  for (const sx of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), eye, sx * 0.13, 0.08, 0.12));
  const tail = new THREE.Group();
  tail.position.set(0, 0.4, -0.7);
  tail.add(mesh(taperTube([V(0, 0, 0), V(0.15, -0.08, -0.45), V(-0.12, -0.18, -0.9), V(0.1, -0.24, -1.3)], 0.2, 0.02, 18, 7), scale));
  const tailFire = mesh(new THREE.ConeGeometry(0.08, 0.3, 6), fire, 0.1, -0.15, -1.38);
  tailFire.rotation.x = -0.8;
  tail.add(tailFire);
  // Jambul api di punggung.
  const crest: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const c = mesh(new THREE.ConeGeometry(0.05, 0.22 + (3 - Math.abs(i - 3)) * 0.05, 5), fire, 0, 0.7, 0.55 - i * 0.2);
    crest.push(c);
    root.add(c);
  }
  // Kaki melebar ke samping (gaya kadal).
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [
    [-1, 0.45],
    [1, 0.45],
    [-1, -0.4],
    [1, -0.4],
  ]) {
    const leg = new THREE.Group();
    leg.position.set(lx * 0.24, 0.4, lz);
    const up = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.3, 6), scale, lx * 0.14, -0.04, 0);
    up.rotation.z = lx * 1.1;
    const dn = mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.3, 6), dark, lx * 0.27, -0.24, 0);
    const foot = mesh(new THREE.SphereGeometry(0.06, 6, 5), dark, lx * 0.28, -0.38, 0.04);
    foot.scale.set(1.3, 0.5, 1.6);
    leg.add(up, dn, foot);
    legs.push(leg);
    root.add(leg);
  }
  root.add(body, bellyM, head, tail);
  const model = finish(root, [scale, dark, belly, fire, eye], geos, 0.95, (t) => {
    head.rotation.y = Math.sin(t * 1.4) * 0.2;
    tail.rotation.y = Math.sin(t * 2.2) * 0.3;
    crest.forEach((c, i) => (c.scale.y = 0.8 + Math.abs(Math.sin(t * 8 + i)) * 0.5));
    tailFire.scale.setScalar(0.9 + Math.abs(Math.sin(t * 9)) * 0.4);
    belly.emissiveIntensity = 1.2 + Math.sin(t * 3) * 0.4;
  });
  let phase = 0;
  model.tick = (o) => {
    if (o.moving) phase += o.dt * Math.min(14, 4 + o.speed * 2);
    legs.forEach((l, i) => (l.rotation.x = o.moving ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : 0));
    // Badan & ekor meliuk saat berlari.
    if (o.moving) tail.rotation.y = Math.sin(phase) * 0.5;
    head.rotation.x = o.state === "windup" ? -0.4 * o.windup : 0;
  };
  return model;
}

/** Inferno Drake — naga api berkaki empat: leher & ekor panjang, kepala bertanduk, sayap selaput besar, perut lava. */
function makeDrake(): EnemyModel {
  const root = new THREE.Group();
  const { geos, mesh } = kit();
  const scale = std("#5c0f0f", { roughness: 0.55, metalness: 0.15 });
  const dark = std("#200606", { roughness: 0.6 });
  const horn = std("#2a1a14", { roughness: 0.4 });
  const lava = std("#ffb347", { emissive: "#ff4d00", emissiveIntensity: 2.2 });
  const eye = std("#fff3a0", { emissive: "#ffb000", emissiveIntensity: 4 });
  const membrane = std("#4a0c0c", { emissive: "#dc2626", emissiveIntensity: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.93 });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const body = mesh(new THREE.SphereGeometry(0.62, 16, 12), scale, 0, 1.05, 0);
  body.scale.set(0.95, 0.85, 1.45);
  const belly = mesh(new THREE.SphereGeometry(0.5, 14, 10), lava, 0, 0.88, 0.05);
  belly.scale.set(0.85, 0.6, 1.3);
  root.add(body, belly);
  // Leher melengkung + kepala.
  const neck = mesh(taperTube([V(0, 1.15, 0.65), V(0, 1.55, 0.95), V(0, 1.85, 1.1)], 0.26, 0.17, 12, 8), scale);
  root.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 1.92, 1.18);
  root.add(head);
  const skull = mesh(new THREE.BoxGeometry(0.32, 0.26, 0.5), scale, 0, 0, 0.12);
  const snout = mesh(new THREE.BoxGeometry(0.24, 0.16, 0.3), dark, 0, -0.05, 0.48);
  const jaw = mesh(new THREE.BoxGeometry(0.22, 0.07, 0.42), dark, 0, -0.17, 0.32);
  head.add(skull, snout, jaw);
  const mouthGlow = mesh(new THREE.BoxGeometry(0.18, 0.04, 0.3), lava, 0, -0.12, 0.38);
  head.add(mouthGlow);
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), eye, sx * 0.13, 0.06, 0.3));
    head.add(mesh(taperTube([V(sx * 0.1, 0.12, 0), V(sx * 0.18, 0.28, -0.22), V(sx * 0.14, 0.36, -0.5)], 0.06, 0.006, 12, 6), horn));
  }
  for (let i = 0; i < 6; i++) {
    const sp = mesh(new THREE.ConeGeometry(0.05, 0.22, 5), horn, 0, 1.55 - i * 0.03, 0.4 - i * 0.28);
    sp.rotation.x = -0.4;
    root.add(sp);
  }
  // Ekor panjang.
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, -0.8);
  root.add(tail);
  tail.add(mesh(taperTube([V(0, 0, 0), V(0, -0.25, -0.7), V(0.25, -0.5, -1.4), V(-0.1, -0.62, -2.0)], 0.3, 0.03, 18, 8), scale));
  // Kaki.
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [
    [-1, 0.45],
    [1, 0.45],
    [-1, -0.45],
    [1, -0.45],
  ]) {
    const leg = new THREE.Group();
    leg.position.set(lx * 0.42, 0.95, lz);
    const up = mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.55, 8), scale, 0, -0.25, 0);
    const dn = mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.5, 8), dark, 0, -0.68, 0.06);
    const claw = mesh(new THREE.SphereGeometry(0.11, 8, 6), horn, 0, -0.92, 0.12);
    claw.scale.set(1, 0.5, 1.4);
    leg.add(up, dn, claw);
    legs.push(leg);
    root.add(leg);
  }
  // Sayap besar.
  const wings: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const w = batWing(sx, 1.6, membrane, horn, geos);
    w.position.set(sx * 0.35, 1.45, 0.2);
    wings.push(w);
    root.add(w);
  }
  const model = finish(root, [scale, dark, horn, lava, eye, membrane], geos, 2.4, (t) => {
    head.rotation.x = Math.sin(t * 1.2) * 0.08;
    head.rotation.y = Math.sin(t * 0.7) * 0.18;
    tail.rotation.y = Math.sin(t * 1.5) * 0.3;
    body.scale.y = 0.85 + Math.sin(t * 2) * 0.02;
    for (const [i, w] of wings.entries()) {
      const s = i === 0 ? -1 : 1;
      w.rotation.z = s * (Math.sin(t * 2.4) * 0.35 - 0.15);
      w.rotation.y = s * 0.2;
    }
    lava.emissiveIntensity = 1.9 + Math.sin(t * 3) * 0.5;
  });
  let phase = 0;
  model.tick = (o) => {
    if (o.moving) phase += o.dt * Math.min(10, 3 + o.speed * 1.5);
    legs.forEach((l, i) => (l.rotation.x = o.moving ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0));
    // Ancang-ancang: kepala ditarik ke belakang & mulut menyala terang (semburan api).
    head.rotation.x = o.state === "windup" ? -0.5 * o.windup : o.state === "strike" ? 0.35 : head.rotation.x;
    mouthGlow.scale.setScalar(o.state === "windup" ? 1 + o.windup * 1.5 : 1);
    if (o.state === "windup") for (const [i, w] of wings.entries()) w.rotation.z = (i === 0 ? -1 : 1) * (0.6 * o.windup);
  };
  return model;
}

export const BUILDERS: Record<string, (low?: boolean) => EnemyModel> = {
  slime: makeShadowSlime,
  wolf: makeWolf,
  golem: makeGolem,
  mushroom: makeMushroom,
  bat: makeBat,
  wisp: makeWisp,
  boar: makeBoar,
  treant: makeTreant,
  demon_lord: makeDemonLord,
  imp: makeImp,
  salamander: makeSalamander,
  drake: makeDrake,
};

// ------------------------------------------------------------------ Pasukan Kerangka (KayKit Skeletons, CC0)
const MON = "/characters/monsters";
/** Model ber-rig "Rig_Medium" + properti di tulang handslot + klip serangan. */
export const SKELETONS: Record<string, { model: string; height: number; props: { url: string; slot: "handslot.r" | "handslot.l" }[]; attack: string }> = {
  skel_minion: { model: "Skeleton_Minion", height: 1.45, props: [{ url: "Skeleton_Axe", slot: "handslot.r" }], attack: "Use_Item" },
  skel_warrior: { model: "Skeleton_Warrior", height: 1.85, props: [{ url: "Skeleton_Blade", slot: "handslot.r" }, { url: "Skeleton_Shield_Large_A", slot: "handslot.l" }], attack: "Use_Item" },
  skel_rogue: { model: "Skeleton_Rogue", height: 1.7, props: [{ url: "Skeleton_Crossbow", slot: "handslot.l" }], attack: "Throw" },
  skel_mage: { model: "Skeleton_Mage", height: 1.75, props: [{ url: "Skeleton_Staff", slot: "handslot.r" }], attack: "Interact" },
};

/** Tampilan khusus per kerangka: helm/jubah/perisai gelap, bilah menyala. */
interface PartLook {
  color: string;
  metal?: number;
  rough?: number;
  glow?: string;
  glowK?: number;
}
interface SkeletonLook {
  helmet?: PartLook;
  cloak?: PartLook;
  shield?: PartLook;
  blade?: PartLook;
}
const SKELETON_LOOK: Record<string, SkeletonLook> = {
  skel_warrior: {
    helmet: { color: "#8b869e", metal: 0.35, rough: 0.45 },
    cloak: { color: "#7a2230", rough: 0.9 },
    shield: { color: "#77728a", metal: 0.35, rough: 0.5 },
    blade: { color: "#ffb4b4", metal: 0.6, rough: 0.25, glow: "#ef4444", glowK: 1.8 },
  },
};

const gltfCache = new Map<string, Promise<GLTF>>();
const loadCached = (loader: GLTFLoader, url: string) => {
  let p = gltfCache.get(url);
  if (!p) {
    p = loader.loadAsync(url);
    gltfCache.set(url, p);
    p.catch(() => gltfCache.delete(url));
  }
  return p;
};

async function loadSkeleton(id: string, loader: GLTFLoader): Promise<EnemyModel> {
  const def = SKELETONS[id];
  const [gltf, anims, ...props] = await Promise.all([
    loadCached(loader, `${MON}/${def.model}.glb`),
    loadCached(loader, `${MON}/skeleton_anims.glb`),
    ...def.props.map((p) => loadCached(loader, `${MON}/${p.url}.glb`)),
  ]);
  const model = cloneSkinned(gltf.scene) as THREE.Group;
  const glows: THREE.MeshStandardMaterial[] = [];
  // Ukuran: normalkan ke tinggi yang diinginkan.
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const k = def.height / Math.max(0.01, box.max.y - box.min.y);
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
  const mats: THREE.MeshStandardMaterial[] = [];
  const own = new Map<string, THREE.MeshStandardMaterial>();
  const look = SKELETON_LOOK[id] ?? {};
  // `key` = bagian dengan tampilan khusus (helm, jubah, perisai, bilah) → material sendiri.
  const prep = (root: THREE.Object3D, part?: string) =>
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false; // mesh ber-skin: kotak batas tidak ikut animasi
      const src = m.material as THREE.MeshStandardMaterial;
      const key = part ?? (look.helmet && /Helmet/i.test(m.name) ? "helmet" : look.cloak && /Cloak/i.test(m.name) ? "cloak" : "");
      const cacheKey = `${src.uuid}:${key}`;
      let mat = own.get(cacheKey);
      if (!mat) {
        mat = src.clone();
        const tint = key ? look[key as keyof SkeletonLook] : undefined;
        if (tint) {
          mat.color.set(tint.color);
          if (tint.metal !== undefined) mat.metalness = tint.metal;
          if (tint.rough !== undefined) mat.roughness = tint.rough;
          if (tint.glow) {
            // Bilah menyala mengikuti pola tekstur.
            mat.emissive.set(tint.glow);
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = tint.glowK ?? 1.6;
          }
        }
        mat.userData.baseEmissive = mat.emissive?.clone() ?? new THREE.Color(0);
        mat.userData.baseIntensity = mat.emissiveIntensity ?? 1;
        own.set(cacheKey, mat);
        mats.push(mat);
      }
      m.material = mat;
    });
  prep(model);
  def.props.forEach((p, i) => {
    // GLTFLoader membuang "." dari nama node (handslot.r → handslotr).
    const slot = model.getObjectByName(p.slot) ?? model.getObjectByName(p.slot.replace(".", ""));
    if (!slot) return;
    const prop = props[i].scene.clone();
    const part = /Shield/i.test(p.url) ? "shield" : /Blade|Axe/i.test(p.url) ? "blade" : undefined;
    prep(prop, part && look[part] ? part : undefined);
    // Bilah menyala: material bilah ikut berdenyut (lihat tick).
    if (part === "blade" && look.blade?.glow)
      prop.traverse((o) => {
        const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if ((o as THREE.Mesh).isMesh && mm && !glows.includes(mm)) glows.push(mm);
      });
    slot.add(prop);
  });
  const holder = new THREE.Group();
  holder.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clip = (name: string) => anims.animations.find((c) => c.name === name);
  const clips: Record<string, THREE.AnimationClip | undefined> = {
    idle: clip("Idle_A"),
    walk: clip("Walking_A"),
    run: clip("Running_A"),
    attack: clip(def.attack),
    hit: clip("Hit_A"),
    death: clip("Death_A"),
    spawn: clip("Spawn_Ground"),
  };
  let current: THREE.AnimationAction | null = null;
  let currentName = "";
  let lockUntil = 0;
  let clock = 0;
  const start = (name: string, once: boolean, fade = 0.15) => {
    const c = clips[name] ?? clips.idle;
    if (!c) return;
    const next = mixer.clipAction(c);
    if (current === next && !once) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    if (current && current !== next) next.crossFadeFrom(current, fade, false);
    next.play();
    current = next;
    currentName = name;
    lockUntil = once && name !== "death" ? clock + c.duration * 0.9 : 0;
  };
  start("idle", false);
  return {
    root: holder,
    idle: () => undefined,
    height: def.height,
    mats,
    mixer,
    play(kind) {
      if (kind === "idle") start("idle", false);
      else start(kind, true, kind === "hit" ? 0.08 : 0.15);
      if (kind === "death") lockUntil = Infinity;
    },
    tick({ t, dt, state, moving, speed }) {
      clock += dt;
      // Denyut cahaya bilah (lebih terang saat ancang-ancang). Arena sudah mengisi intensitas dasar + kilatan.
      for (const g of glows) g.emissiveIntensity += state === "dead" ? -g.emissiveIntensity : Math.sin(t * 5) * 0.5 + (state === "windup" ? 1.2 : 0);
      if (state === "dead" || clock < lockUntil) return;
      // Jalan / lari / diam sesuai gerak.
      const want = state === "stun" ? "hit" : moving ? (speed > 2.6 ? "run" : "walk") : "idle";
      if (want !== currentName) start(want, false, 0.2);
      if (current && (want === "walk" || want === "run")) current.timeScale = THREE.MathUtils.clamp(speed / (want === "run" ? 4.5 : 1.6), 0.6, 1.6);
      else if (current) current.timeScale = 1;
    },
    dispose() {
      mixer.stopAllAction();
      for (const m of mats) m.dispose();
    },
  };
}

/** Muat .glb musuh (bila ada di ENEMY_GLB) dengan AnimationMixer. */
export async function loadGlbEnemy(loader: GLTFLoader, url: string): Promise<EnemyModel> {
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const holder = new THREE.Group();
  holder.add(model);
  const mats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    mat.userData.baseEmissive = mat.emissive?.clone() ?? new THREE.Color(0);
    mat.userData.baseIntensity = mat.emissiveIntensity ?? 1;
    m.material = mat;
    mats.push(mat);
  });
  const mixer = new THREE.AnimationMixer(model);
  const find = (re: RegExp) => gltf.animations.find((c) => re.test(c.name));
  const clips = { idle: find(/idle/i), attack: find(/attack|bite|punch|slash/i), hit: find(/hit|hurt|react/i), death: find(/death|die/i) };
  let current: THREE.AnimationAction | null = null;
  const play = (kind: keyof typeof clips) => {
    const clip = clips[kind] ?? clips.idle;
    if (!clip) return;
    const next = mixer.clipAction(clip);
    next.reset();
    next.setLoop(kind === "idle" ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = kind === "death";
    if (current && current !== next) next.crossFadeFrom(current, 0.15, false);
    next.play();
    current = next;
    if (kind !== "idle" && kind !== "death") {
      const back = () => {
        mixer.removeEventListener("finished", back);
        play("idle");
      };
      mixer.addEventListener("finished", back);
    }
  };
  play("idle");
  return {
    root: holder,
    idle: () => undefined,
    height: box.max.y - box.min.y,
    mats,
    mixer,
    play,
    dispose() {
      mixer.stopAllAction();
      for (const m of mats) m.dispose();
    },
  };
}

/** Muat model musuh: .glb bila tersedia, jika gagal/tidak ada → model sementara. */
export async function buildEnemy(id: string, loader: GLTFLoader, low = false): Promise<EnemyModel> {
  const variant = VARIANTS[id];
  if (variant) {
    const own = variant.model ? BUILDERS[variant.model] : undefined;
    return applyVariant(own ? own(low) : await buildEnemy(variant.base, loader, low), variant);
  }
  if (SKELETONS[id]) {
    try {
      return await loadSkeleton(id, loader);
    } catch {
      return BUILDERS.slime(low);
    }
  }
  const url = ENEMY_GLB[id];
  const fallback = () => (BUILDERS[id] ?? BUILDERS.slime)(low);
  if (!url) return fallback();
  try {
    return await loadGlbEnemy(loader, url);
  } catch {
    return fallback();
  }
}
