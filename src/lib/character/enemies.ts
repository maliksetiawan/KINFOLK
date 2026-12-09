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
  const coreM = std("#fff7ed", { emissive: "#fdba74", emissiveIntensity: 3, flatShading: false });
  const flameM = std("#f97316", { emissive: "#ea580c", emissiveIntensity: 2.2, transparent: true, opacity: 0.85 });
  const tipM = std("#facc15", { emissive: "#f59e0b", emissiveIntensity: 2.5, transparent: true, opacity: 0.8 });
  const eyeM = std("#1c1917", { roughness: 0.5 });
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);
  const core = mesh(new THREE.SphereGeometry(0.24, 16, 12), coreM);
  const shell = mesh(new THREE.IcosahedronGeometry(0.36, 1), flameM);
  body.add(core, shell);
  const flames: THREE.Mesh[] = [];
  const coneGeo = new THREE.ConeGeometry(0.12, 0.45, 6);
  geos.push(coneGeo);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = new THREE.Mesh(coneGeo, i % 2 ? tipM : flameM);
    f.position.set(Math.cos(a) * 0.2, 0.25, Math.sin(a) * 0.2);
    f.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    flames.push(f);
    body.add(f);
  }
  const tail = mesh(new THREE.ConeGeometry(0.22, 0.6, 8), flameM, 0, -0.45, 0);
  tail.rotation.x = Math.PI;
  body.add(tail);
  for (const sx of [-0.09, 0.09]) {
    const e = mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM, sx, 0.05, 0.3);
    e.scale.set(1, 1.4, 0.6);
    body.add(e);
  }
  return finish(root, [coreM, flameM, tipM, eyeM], geos, 1.75, (t) => {
    body.position.y = 1.05 + Math.sin(t * 2.4) * 0.12;
    shell.rotation.y = t * 1.5;
    shell.scale.setScalar(1 + Math.sin(t * 9) * 0.06);
    flames.forEach((f, i) => (f.scale.y = 0.8 + Math.abs(Math.sin(t * 8 + i * 1.3)) * 0.5));
    tail.scale.x = tail.scale.z = 1 + Math.sin(t * 6) * 0.1;
  });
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

export const BUILDERS: Record<string, (low?: boolean) => EnemyModel> = {
  slime: makeShadowSlime,
  wolf: makeWolf,
  golem: makeGolem,
  mushroom: makeMushroom,
  bat: makeBat,
  wisp: makeWisp,
  boar: makeBoar,
  treant: makeTreant,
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
  // Ukuran: normalkan ke tinggi yang diinginkan.
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const k = def.height / Math.max(0.01, box.max.y - box.min.y);
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
  const mats: THREE.MeshStandardMaterial[] = [];
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const prep = (root: THREE.Object3D) =>
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false; // mesh ber-skin: kotak batas tidak ikut animasi
      const src = m.material as THREE.MeshStandardMaterial;
      let mat = own.get(src);
      if (!mat) {
        mat = src.clone();
        mat.userData.baseEmissive = mat.emissive?.clone() ?? new THREE.Color(0);
        mat.userData.baseIntensity = mat.emissiveIntensity ?? 1;
        own.set(src, mat);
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
    prep(prop);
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
    tick({ dt, state, moving, speed }) {
      clock += dt;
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
