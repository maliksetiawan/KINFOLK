/**
 * Senjata di tangan sesuai gaya bertarung (prosedural, tanpa file):
 * Vanguard = pedang (tangan kanan), Ranger = busur (tangan kiri), Arcanist = buku mantra melayang (tangan kiri).
 */
import * as THREE from "three";
import type { CombatStyle } from "./arena";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { findBone } from "./scene";

export interface Weapon {
  obj: THREE.Group;
  /** Animasi kecil (buku melayang, rune berputar). `draw` = bobot tarik tali busur (0..1). */
  update(t: number, draw?: number): void;
  dispose(): void;
}

function collect(obj: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) mats.add(x);
  });
  return () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };
}

function glowSprite(color: string, size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.35)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return { sprite: s, tex };
}

/** Busur: lengan melengkung + tali. Sumbu panjang = Y, menghadap +Z. */
function makeBow(): Weapon {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#5b3a22", roughness: 0.6 });
  const trim = new THREE.MeshStandardMaterial({ color: "#67e8f9", emissive: "#22d3ee", emissiveIntensity: 1.2, roughness: 0.3 });
  const H = 0.58;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -H, 0.02),
    new THREE.Vector3(0, -H * 0.55, -0.12),
    new THREE.Vector3(0, 0, -0.16),
    new THREE.Vector3(0, H * 0.55, -0.12),
    new THREE.Vector3(0, H, 0.02),
  ]);
  const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.018, 6), wood);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), new THREE.MeshStandardMaterial({ color: "#1f2937", roughness: 0.9 }));
  grip.position.z = -0.16;
  g.add(limb, grip); // tali digambar dinamis di attach() (bisa ditarik)
  for (const sy of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 5), trim);
    tip.position.set(0, sy * (H + 0.03), 0.03);
    tip.rotation.x = sy < 0 ? Math.PI : 0;
    g.add(tip);
  }
  const dispose = collect(g);
  return { obj: g, update: () => undefined, dispose };
}

/** Buku mantra tertutup (sampul ungu, sudut emas, rune bercahaya). Bidang buku = XZ, tebal sepanjang Y; panjang sepanjang Z. */
function makeSpellbook(): Weapon {
  const g = new THREE.Group();
  const cover = new THREE.MeshStandardMaterial({ color: "#3b0764", roughness: 0.55 });
  const gold = new THREE.MeshStandardMaterial({ color: "#fbbf24", metalness: 0.8, roughness: 0.3 });
  const page = new THREE.MeshStandardMaterial({ color: "#f5f0e1", roughness: 0.9 });
  const W = 0.17, T = 0.05, L = 0.23;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, T, L), cover);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, T * 0.72, L * 0.95), page);
  pages.position.x = 0.006;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.018, T * 1.08, L * 1.01), gold);
  spine.position.x = -W / 2;
  g.add(body, pages, spine);
  const cornerGeo = new THREE.BoxGeometry(0.03, T * 1.06, 0.03);
  for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(cornerGeo, gold);
    c.position.set(W / 2 - 0.012, 0, sz * (L / 2 - 0.012));
    g.add(c);
  }
  // Rune di kedua sampul.
  const runeMat = new THREE.MeshBasicMaterial({ color: "#e9d5ff", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const runes: THREE.Mesh[] = [];
  for (const sy of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.045, 6), runeMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = sy * (T / 2 + 0.002);
    const tri = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.022, 3), runeMat);
    tri.rotation.x = -Math.PI / 2;
    tri.position.y = sy * (T / 2 + 0.003);
    runes.push(ring, tri);
    g.add(ring, tri);
  }
  const { sprite, tex } = glowSprite("#a855f7", 0.3);
  g.add(sprite);
  const dispose = collect(g);
  return {
    obj: g,
    update(t) {
      runes.forEach((r, i) => (r.rotation.z = t * (i % 2 ? -2 : 1.2)));
      runeMat.opacity = 0.65 + Math.sin(t * 4) * 0.25;
      sprite.material.opacity = 0.5 + Math.sin(t * 4) * 0.2;
    },
    dispose() {
      dispose();
      tex.dispose();
    },
  };
}

/** Pedang satu tangan. Bilah sepanjang +Y. */
function makeSword(): Weapon {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: "#dbe4ee", metalness: 0.9, roughness: 0.22 });
  const edge = new THREE.MeshStandardMaterial({ color: "#bfdbfe", emissive: "#60a5fa", emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.2 });
  const leather = new THREE.MeshStandardMaterial({ color: "#3f2a1d", roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: "#d4a73a", metalness: 0.85, roughness: 0.3 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.012), steel);
  blade.position.y = 0.4;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.043, 0.1, 4), steel);
  tip.position.y = 0.76;
  tip.rotation.y = Math.PI / 4;
  tip.scale.z = 0.28;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.5, 0.016), edge);
  fuller.position.y = 0.38;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.05), gold);
  guard.position.y = 0.08;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.15, 8), leather);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), gold);
  pommel.position.y = -0.085;
  g.add(blade, tip, fuller, guard, handle, pommel);
  const dispose = collect(g);
  return { obj: g, update: () => undefined, dispose };
}

/**
 * Kerangka genggaman dari tulang jari (dalam ruang dunia, pose apa pun — jari anak tulang tangan sehingga relatif tetap):
 * f = arah jari (pergelangan → pangkal jari tengah), k = garis buku jari (telunjuk → kelingking),
 * p = normal telapak (sisi tempat ibu jari & jari menekuk), grip = titik tengah kepalan.
 */
function gripFrame(model: THREE.Object3D, s: "l" | "r") {
  const hand = findBone(model, s === "r" ? "RightHand" : "LeftHand", `hand_${s}`);
  const mid = findBone(model, `middle_01_${s}`);
  const idx = findBone(model, `index_01_${s}`);
  const pinky = findBone(model, `pinky_01_${s}`);
  const thumb = findBone(model, `thumb_01_${s}`);
  if (!hand || !mid || !idx || !pinky || !thumb) return null;
  hand.updateWorldMatrix(true, true);
  const w = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
  const h = w(hand), m = w(mid), i = w(idx), pk = w(pinky), th = w(thumb);
  const f = m.clone().sub(h).normalize();
  const k = pk.clone().sub(i);
  k.addScaledVector(f, -k.dot(f)).normalize();
  const p = new THREE.Vector3().crossVectors(f, k).normalize();
  if (p.dot(th.clone().sub(h)) < 0) p.negate();
  const palmLen = m.distanceTo(h);
  // Kepalan: sedikit melewati pangkal jari, masuk ke sisi telapak.
  const grip = m.clone().addScaledVector(f, palmLen * 0.35).addScaledVector(p, palmLen * 0.45).lerp(i.clone().lerp(pk, 0.5).addScaledVector(f, palmLen * 0.35).addScaledVector(p, palmLen * 0.45), 0.5);
  return { hand, f, k, p, grip, palmLen };
}

/** Sudut tekuk per ruas (pangkal, tengah, ujung) untuk jari & ibu jari. */
interface Curl {
  fingers: [number, number, number];
  thumb: [number, number, number];
}
const FIST: Curl = { fingers: [1.25, 1.5, 0.95], thumb: [0.35, 0.6, 0.5] };
const RELAXED: Curl = { fingers: [0.3, 0.45, 0.3], thumb: [0.1, 0.15, 0.1] };
/** Kait tali busur (tangan penarik). */
const HOOK: Curl = { fingers: [0.75, 1.15, 0.7], thumb: [0.35, 0.55, 0.4] };
/** Menjepit buku: jari hampir lurus di bawah sampul, ibu jari menekan di atas. */
const PINCH: Curl = { fingers: [0.35, 0.4, 0.25], thumb: [0.45, 0.55, 0.35] };

/**
 * Tekuk jari ke arah telapak. Sumbu tiap ruas disimpan di ruang induknya (relatif tangan), jadi
 * berlaku di pose apa pun. `apply(a, b, t)` = campuran dua pose genggam; `restore()` mengembalikan jari.
 */
function fingerRig(model: THREE.Object3D, s: "l" | "r") {
  const fr = gripFrame(model, s);
  if (!fr) return null;
  const { f, k, p } = fr;
  const axisF = new THREE.Vector3().crossVectors(f, p).normalize();
  const t1 = findBone(model, `thumb_01_${s}`);
  const t2 = findBone(model, `thumb_02_${s}`);
  const joints: { bone: THREE.Bone; rest: THREE.Quaternion; axis: THREE.Vector3; finger: boolean; j: number; scale: number }[] = [];
  const pq = new THREE.Quaternion();
  const add = (bone: THREE.Bone | undefined, axisWorld: THREE.Vector3, finger: boolean, j: number, scale = 1) => {
    if (!bone?.parent) return;
    bone.parent.getWorldQuaternion(pq);
    joints.push({ bone, rest: bone.quaternion.clone(), axis: axisWorld.clone().applyQuaternion(pq.invert()), finger, j, scale });
  };
  (["index", "middle", "ring", "pinky"] as const).forEach((name, n) => {
    for (let j = 0; j < 3; j++) add(findBone(model, `${name}_0${j + 1}_${s}`), axisF, true, j, 0.9 + n * 0.05);
  });
  if (t1 && t2) {
    const td = t2.getWorldPosition(new THREE.Vector3()).sub(t1.getWorldPosition(new THREE.Vector3())).normalize();
    // Ibu jari membungkus ke arah telapak & kelingking.
    const toward = p.clone().add(k).normalize();
    const axisT = new THREE.Vector3().crossVectors(toward, td).normalize();
    for (let j = 0; j < 3; j++) add(findBone(model, `thumb_0${j + 1}_${s}`), axisT, false, j);
  }
  const q = new THREE.Quaternion();
  return {
    apply(a: Curl, b: Curl = a, t = 0) {
      for (const x of joints) {
        const ang = x.finger ? a.fingers[x.j] + (b.fingers[x.j] - a.fingers[x.j]) * t : a.thumb[x.j] + (b.thumb[x.j] - a.thumb[x.j]) * t;
        x.bone.quaternion.copy(q.setFromAxisAngle(x.axis, ang * x.scale)).multiply(x.rest);
      }
    },
    restore() {
      for (const x of joints) x.bone.quaternion.copy(x.rest);
    },
  };
}

// ------------------------------------------------------------------ Model KayKit Fantasy Weapons (CC0)
const WEAPON_DIR = "/characters/weapons";
/** Model .glb per jenis + penyesuaian ke kerangka prosedural (bilah/sumbu panjang = +Y, gagang di titik 0). */
const KAYKIT: Record<"sword" | "bow" | "wand", { url: string; scale: number; offset: THREE.Vector3; rot: THREE.Euler }> = {
  sword: { url: `${WEAPON_DIR}/sword_B.glb`, scale: 0.5, offset: new THREE.Vector3(0, 0.19, 0), rot: new THREE.Euler(0, 0, 0) },
  // Model asli: tali di −Z, lengkung di +Z → putar Y π supaya lengkung ke depan (−Z), tali ke badan (+Z).
  bow: { url: `${WEAPON_DIR}/bow_A_withString.glb`, scale: 0.6, offset: new THREE.Vector3(0, 0.09, 0), rot: new THREE.Euler(0, Math.PI, Math.PI / 2) },
  wand: { url: `${WEAPON_DIR}/wand_A.glb`, scale: 0.55, offset: new THREE.Vector3(0, 0.13, 0), rot: new THREE.Euler(0, 0, 0) },
};
let weaponLoader: GLTFLoader | null = null;
const weaponCache = new Map<string, Promise<THREE.Group>>();
function loadWeaponModel(url: string) {
  let p = weaponCache.get(url);
  if (!p) {
    weaponLoader ??= new GLTFLoader();
    p = weaponLoader.loadAsync(url).then((g) => g.scene);
    weaponCache.set(url, p);
    p.catch(() => weaponCache.delete(url));
  }
  return p;
}

/** Ujung tali busur (ruang grup senjata): prosedural vs model KayKit. */
const BOW_ENDS = { proc: 0.6, procZ: 0.02, model: 0.85 * 0.6, modelZ: 0.28 * 0.6 };

/** Buang strip tali bawaan bow_A_withString (datar di y≈0, z≈−0.28) supaya tali bisa digambar & ditarik. */
function stripBowString(mesh: THREE.Mesh) {
  const src = mesh.geometry;
  const pos = src.getAttribute("position");
  const idx = src.index;
  const n = idx ? idx.count : pos.count;
  const keep: number[] = [];
  const isString = (i: number) => Math.abs(pos.getY(i)) < 0.0055 && pos.getZ(i) < -0.24 && Math.abs(pos.getX(i)) < 0.9;
  for (let t = 0; t < n; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    if (!(isString(a) && isString(b) && isString(c))) keep.push(a, b, c);
  }
  const g = src.clone();
  g.setIndex(keep);
  mesh.geometry = g;
  return g;
}

/** Senjata prosedural langsung tampil, lalu diganti model KayKit begitu termuat. */
function withModel(kind: keyof typeof KAYKIT, fallback: Weapon, onModel?: () => void): Weapon {
  const g = new THREE.Group();
  g.add(fallback.obj);
  const def = KAYKIT[kind];
  let model: THREE.Object3D | null = null;
  let gone = false;
  const own: THREE.BufferGeometry[] = [];
  loadWeaponModel(def.url)
    .then((src) => {
      if (gone) return;
      model = src.clone();
      model.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        o.castShadow = true;
        if (kind === "bow") own.push(stripBowString(o as THREE.Mesh));
      });
      model.scale.setScalar(def.scale);
      model.rotation.copy(def.rot);
      model.position.copy(def.offset);
      g.remove(fallback.obj);
      g.add(model);
      onModel?.();
    })
    .catch(() => undefined);
  return {
    obj: g,
    update: fallback.update,
    dispose() {
      gone = true;
      own.forEach((x) => x.dispose());
      fallback.dispose(); // material model KayKit dibagi antar-salinan (cache) → tidak dibuang
    },
  };
}

type Part = "sword" | "bow" | "book" | "wand";

/** Pasang satu senjata ke tangan: gagang tepat di kepalan, arah mengikuti tulang jari. */
function attach(model: THREE.Object3D, part: Part): Weapon | null {
  const side = part === "sword" || part === "wand" ? "r" : "l";
  const fr = gripFrame(model, side);
  if (!fr) return null;
  const { hand, f, k, p, grip, palmLen } = fr;
  const fingers = fingerRig(model, side);
  let bowModel = false;
  const w =
    part === "sword" ? withModel("sword", makeSword()) : part === "bow" ? withModel("bow", makeBow(), () => (bowModel = true)) : part === "wand" ? withModel("wand", makeWand()) : makeSpellbook();
  const mount = new THREE.Group();
  mount.add(w.obj);
  let X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3;
  const at = grip.clone();
  if (part === "sword" || part === "wand") {
    // Gagang melintang di kepalan, bilah keluar dari sisi telunjuk/ibu jari; mata pedang searah jari.
    Y = k.clone().negate();
    X = f.clone();
    Z = new THREE.Vector3().crossVectors(X, Y);
  } else if (part === "bow") {
    // Busur tegak dalam kepalan; lengkung ke punggung tangan, tali ke sisi telapak.
    Y = k.clone().negate();
    Z = p.clone();
    X = new THREE.Vector3().crossVectors(Y, Z);
  } else {
    // Buku dijepit ibu jari & jari: sampul menempel di telapak, buku menjulur searah jari.
    Y = p.clone();
    Z = f.clone();
    X = new THREE.Vector3().crossVectors(Y, Z);
    at.copy(grip).addScaledVector(f, 0.05).addScaledVector(p, 0.02 - palmLen * 0.2);
  }
  const basis = new THREE.Matrix4().makeBasis(X.normalize(), Y.normalize(), Z.normalize());
  const qWorld = new THREE.Quaternion().setFromRotationMatrix(basis);
  const qBone = hand.getWorldQuaternion(new THREE.Quaternion());
  mount.quaternion.copy(qBone.invert().multiply(qWorld));
  const ws = hand.getWorldScale(new THREE.Vector3());
  mount.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
  mount.position.copy(hand.worldToLocal(at));
  hand.add(mount);
  // Busur: selalu tegak (sedikit condong ke depan), lengkung menghadap depan karakter — apa pun pose tangannya.
  let align: (() => void) | null = null;
  if (part === "bow") {
    let top: THREE.Object3D = model;
    while (top.parent && top.parent.type !== "Scene") top = top.parent;
    const tq = new THREE.Quaternion();
    const hq = new THREE.Quaternion();
    const fwd = new THREE.Vector3();
    const up = new THREE.Vector3();
    const zb = new THREE.Vector3();
    const xb = new THREE.Vector3();
    const m4 = new THREE.Matrix4();
    align = () => {
      top.getWorldQuaternion(tq);
      fwd.set(0, 0, 1).applyQuaternion(tq);
      fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) return;
      fwd.normalize();
      up.set(0, 1, 0).addScaledVector(fwd, 0.2).normalize();
      zb.copy(fwd).negate().addScaledVector(up, fwd.dot(up)).normalize(); // tali ke arah badan, lengkung (−Z) ke depan
      xb.crossVectors(up, zb);
      m4.makeBasis(xb, up, zb);
      hand.getWorldQuaternion(hq);
      mount.quaternion.setFromRotationMatrix(m4).premultiply(hq.invert());
    };
    align();
  }
  // Tali busur: dua segmen ujung→titik tarik; saat menarik, titik tarik = kepalan tangan kanan.
  let pull: ((draw: number) => void) | null = null;
  let disposeString = () => undefined as void;
  if (part === "bow") {
    const geo = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 4, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: "#f1ece0" });
    const segs = [new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat)];
    segs.forEach((m) => {
      m.frustumCulled = false;
      m.name = "bow:string"; // dikenali gearVisuals.ts (tali laser neon & ujung busur)
      w.obj.add(m);
    });
    disposeString = () => {
      geo.dispose();
      mat.dispose();
    };
    const top = new THREE.Vector3(), bot = new THREE.Vector3(), mid = new THREE.Vector3(), rest = new THREE.Vector3();
    const d = new THREE.Vector3(), Yv = new THREE.Vector3(0, 1, 0);
    const place = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
      d.subVectors(b, a);
      const len = d.length();
      m.position.addVectors(a, b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(Yv, d.divideScalar(len || 1));
      m.scale.set(1, len, 1);
    };
    pull = (draw) => {
      const h = bowModel ? BOW_ENDS.model : BOW_ENDS.proc;
      const z = bowModel ? BOW_ENDS.modelZ : BOW_ENDS.procZ;
      const oy = bowModel ? KAYKIT.bow.offset.y : 0; // model digeser supaya pegangan di kepalan
      top.set(0, h + oy, z);
      bot.set(0, -h + oy, z);
      rest.set(0, oy, z);
      mid.copy(rest);
      if (draw > 0.01) {
        const rf = gripFrame(model, "r");
        if (rf) {
          w.obj.updateWorldMatrix(true, false);
          const hp = w.obj.worldToLocal(rf.grip.clone().addScaledVector(rf.f, -rf.palmLen * 0.15));
          // Jangan sampai tali "ditarik" ke depan busur saat tangan belum di belakang.
          if (hp.z > z) mid.lerp(hp, Math.min(1, draw));
        }
      }
      place(segs[0], top, mid);
      place(segs[1], mid, bot);
    };
    pull(0);
  }
  const hold = part === "book" ? PINCH : FIST;
  return {
    obj: mount,
    update: (t, draw = 0) => {
      fingers?.apply(hold);
      align?.();
      pull?.(draw);
      w.update(t);
    },
    dispose() {
      fingers?.restore();
      mount.removeFromParent();
      disposeString();
      w.dispose();
    },
  };
}

/**
 * Pasang `obj` (gagang di 0, bilah sepanjang +Y) di kepalan tangan `side`, seperti pedang.
 * `reverse` = reverse-grip: bilah keluar dari sisi kelingking, menjulur di sepanjang lengan bawah (gaya assassin).
 * `clench()` mengepalkan jari tangan itu (panggil tiap frame setelah animasi), `dispose()` melepas.
 */
export function mountInHand(model: THREE.Object3D, side: "l" | "r", obj: THREE.Object3D, reverse = false) {
  const fr = gripFrame(model, side);
  if (!fr) return null;
  const { hand, f, k, grip } = fr;
  const Y = reverse ? k.clone() : k.clone().negate();
  const X = f.clone();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  const basis = new THREE.Matrix4().makeBasis(X.normalize(), Y.normalize(), Z.normalize());
  const mount = new THREE.Group();
  mount.add(obj);
  const qWorld = new THREE.Quaternion().setFromRotationMatrix(basis);
  const qBone = hand.getWorldQuaternion(new THREE.Quaternion());
  mount.quaternion.copy(qBone.invert().multiply(qWorld));
  const ws = hand.getWorldScale(new THREE.Vector3());
  mount.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
  mount.position.copy(hand.worldToLocal(grip.clone()));
  hand.add(mount);
  const fingers = fingerRig(model, side);
  return {
    mount,
    clench: () => fingers?.apply(FIST),
    dispose: () => {
      fingers?.restore();
      mount.removeFromParent();
    },
  };
}

/** Tongkat sihir pendek (cadangan sebelum model KayKit termuat). */
function makeWand(): Weapon {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#4a2f1c", roughness: 0.7 });
  const gem = new THREE.MeshStandardMaterial({ color: "#60a5fa", emissive: "#3b82f6", emissiveIntensity: 1.5, roughness: 0.2 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.45, 8), wood);
  rod.position.y = 0.12;
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), gem);
  tip.position.y = 0.38;
  g.add(rod, tip);
  const dispose = collect(g);
  return { obj: g, update: () => undefined, dispose };
}

/** Senjata sesuai gaya: Vanguard = pedang, Ranger = busur, Arcanist = tongkat (kanan) + buku mantra (kiri). */
export function equipWeapon(model: THREE.Object3D, style: CombatStyle): Weapon | null {
  const parts: Part[] = style === "melee" ? ["sword"] : style === "ranged" ? ["bow"] : ["wand", "book"];
  // Tangan kosong (Vanguard kiri, Ranger kanan) agak menekuk alami; tangan penarik busur mengait tali.
  // Dipasang SEBELUM senjata, karena tali busur membaca posisi jari tangan kanan.
  const free = style === "melee" ? fingerRig(model, "l") : style === "ranged" ? fingerRig(model, "r") : null;
  const ws = parts.map((p) => attach(model, p)).filter((w): w is Weapon => !!w);
  if (!ws.length) {
    free?.restore();
    return null;
  }
  return {
    obj: ws[0].obj,
    update: (t, draw = 0) => {
      free?.apply(RELAXED, HOOK, style === "ranged" ? draw : 0);
      ws.forEach((w) => w.update(t, draw));
    },
    dispose: () => {
      ws.forEach((w) => w.dispose());
      free?.restore();
    },
  };
}
