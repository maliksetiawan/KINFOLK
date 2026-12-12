/**
 * VFX cabang Awakening (Lv 30+) & Combo Shatter — three.js prosedural, AdditiveBlending, tanpa aset.
 * Semua fungsi mengembalikan Vfx (update(dt) sampai false → dispose()), sama seperti skillVfx.ts.
 */
import * as THREE from "three";
import { softTexture, type Vfx } from "./vfx";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const add = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const glow = (color: THREE.ColorRepresentation, size: number, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  s.scale.setScalar(size);
  return s;
};
/** Buang semua geometri & material di bawah `root`. */
const disposeTree = (root: THREE.Object3D) =>
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });

const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

/** Lingkaran rune jam (angka romawi + jarum) — putih, diwarnai material. */
function clockTexture() {
  return canvasTex("clock", 512, (g, s) => {
    const c = s / 2;
    g.strokeStyle = "#fff";
    g.fillStyle = "#fff";
    g.lineCap = "round";
    const ring = (r: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    };
    ring(s * 0.48, 6);
    ring(s * 0.44, 2);
    ring(s * 0.3, 3);
    g.font = `700 ${s * 0.06}px serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const roman = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(roman[i], c + Math.cos(a) * s * 0.37, c + Math.sin(a) * s * 0.37);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * s * 0.44, c + Math.sin(a) * s * 0.44);
      g.lineTo(c + Math.cos(a) * s * 0.48, c + Math.sin(a) * s * 0.48);
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      g.fillRect(c + Math.cos(a) * s * 0.46 - 1, c + Math.sin(a) * s * 0.46 - 1, 2, 2);
    }
  });
}
/** Lingkaran segel hitam-emas (Monarch Domain). */
function sigilTexture() {
  return canvasTex("sigil", 512, (g, s) => {
    const c = s / 2;
    g.strokeStyle = "#fff";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(c, c, s * 0.47, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    g.arc(c, c, s * 0.4, 0, Math.PI * 2);
    g.stroke();
    // Bintang 6 sudut (dua segitiga).
    for (const off of [0, Math.PI / 3]) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = off + (i / 3) * Math.PI * 2 - Math.PI / 2;
        const x = c + Math.cos(a) * s * 0.4;
        const y = c + Math.sin(a) * s * 0.4;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.lineWidth = 3;
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.arc(c + Math.cos(a) * s * 0.435, c + Math.sin(a) * s * 0.435, s * 0.02, 0, Math.PI * 2);
      g.fill();
    }
  });
}

const groundDisc = (tex: THREE.Texture, color: THREE.ColorRepresentation, r: number, opacity = 1) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  return m;
};

// ------------------------------------------------------------------ Shadow Blade
/** Bayangan hitam-ungu yang meledak kecil (titik awal & akhir Phantom Blink). */
export function createShadowFlash(scene: THREE.Scene, pos: THREE.Vector3, opts: { low?: boolean } = {}): Vfx {
  const group = new THREE.Group();
  group.position.copy(pos);
  const n = opts.low ? 6 : 12;
  const parts: { s: THREE.Sprite; v: THREE.Vector3 }[] = [];
  for (let i = 0; i < n; i++) {
    const s = glow(i % 3 === 0 ? "#f5d0fe" : i % 2 ? "#7e22ce" : "#1e1b4b", 0.5 + Math.random() * 0.4, 0.9);
    const a = Math.random() * Math.PI * 2;
    parts.push({ s, v: new THREE.Vector3(Math.cos(a) * 2.5, Math.random() * 2.2, Math.sin(a) * 2.5) });
    group.add(s);
  }
  const core = glow("#a855f7", 2.4);
  group.add(core);
  scene.add(group);
  let t = 0;
  return {
    darken: 0.15,
    shake: 0,
    update(dt) {
      t += dt;
      const k = t / 0.45;
      core.scale.setScalar(2.4 * (1 - k * 0.7));
      core.material.opacity = 1 - k;
      for (const p of parts) {
        p.s.position.addScaledVector(p.v, dt);
        p.s.material.opacity = 0.9 * (1 - k);
      }
      return k < 1;
    },
    dispose() {
      scene.remove(group);
      disposeTree(group);
    },
  };
}

/** Lingkaran hitam-emas + 6 pedang ungu yang mengorbit pemain dan sesekali menebas ke luar. */
export function createBladeDomain(scene: THREE.Scene, follow: () => THREE.Vector3, opts: { dur?: number; radius?: number; low?: boolean } = {}) {
  const dur = opts.dur ?? 6;
  const R = opts.radius ?? 3.6;
  const group = new THREE.Group();
  const sigil = groundDisc(sigilTexture(), "#fbbf24", R, 0.9);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 48), new THREE.MeshBasicMaterial({ color: "#0b0612", transparent: true, opacity: 0.55, depthWrite: false }));
  dark.rotation.x = -Math.PI / 2;
  dark.position.y = -0.01;
  const inner = groundDisc(sigilTexture(), "#a855f7", R * 0.6, 0.8);
  inner.position.y = 0.01;
  group.add(dark, sigil, inner);
  // Pedang: bilah pipih (ungu, inti terang) + gagang emas.
  const bladeGeo = new THREE.ConeGeometry(0.11, 1.5, 4);
  bladeGeo.scale(1, 1, 0.25);
  const guardGeo = new THREE.BoxGeometry(0.42, 0.06, 0.08);
  const bladeMat = add("#a855f7", 0.95);
  const edgeMat = add("#f5d0fe", 0.8);
  const guardMat = new THREE.MeshBasicMaterial({ color: "#fbbf24" });
  const blades: { g: THREE.Group; phase: number; dart: number; aura: THREE.Sprite }[] = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(bladeGeo, bladeMat);
    b.rotation.x = Math.PI; // ujung ke bawah
    const e = new THREE.Mesh(bladeGeo, edgeMat);
    e.rotation.x = Math.PI;
    e.scale.set(0.45, 1.02, 0.45);
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.y = 0.78;
    const aura = glow("#7e22ce", 1.2, 0.6);
    g.add(b, e, guard, aura);
    group.add(g);
    blades.push({ g, phase: (i / 6) * Math.PI * 2, dart: 0, aura });
  }
  scene.add(group);
  let t = 0;
  let spin = 0;
  return {
    darken: 0,
    shake: 0,
    /** Pedang ke-i melesat ke arah `dir` (sudut dunia) sesaat. */
    strike(angle: number) {
      const b = blades.reduce((best, x) => (x.dart < best.dart ? x : best), blades[0]);
      b.dart = 1;
      b.phase = angle - spin;
    },
    update(dt: number) {
      t += dt;
      spin += dt * 2.2;
      const p = follow();
      group.position.set(p.x, p.y + 0.06, p.z);
      const fadeIn = ease(t / 0.35);
      const fadeOut = 1 - clamp01((t - dur + 0.4) / 0.4);
      const k = fadeIn * fadeOut;
      sigil.rotation.z = spin * 0.3;
      inner.rotation.z = -spin * 0.5;
      (sigil.material as THREE.MeshBasicMaterial).opacity = 0.9 * k;
      (inner.material as THREE.MeshBasicMaterial).opacity = 0.7 * k * (0.7 + Math.sin(t * 6) * 0.3);
      (dark.material as THREE.MeshBasicMaterial).opacity = 0.55 * k;
      for (const b of blades) {
        b.dart = Math.max(0, b.dart - dt * 3);
        const a = b.phase + spin;
        const reach = 1.9 + Math.sin(b.dart * Math.PI) * (R - 1.4);
        b.g.position.set(Math.sin(a) * reach, 1.3 + Math.sin(t * 3 + b.phase) * 0.15 - Math.sin(b.dart * Math.PI) * 0.6, Math.cos(a) * reach);
        // Bilah condong ke arah putaran; saat menebas, menukik.
        b.g.rotation.set(0, a + Math.PI / 2, 0.5 + Math.sin(b.dart * Math.PI) * 1.2);
        b.g.scale.setScalar(Math.max(0.001, k));
        b.aura.material.opacity = 0.6 * k;
      }
      return t < dur;
    },
    dispose() {
      scene.remove(group);
      disposeTree(group);
    },
  };
}

// ------------------------------------------------------------------ Tech Engineer
/** Drone 3D yang melayang di samping bahu pemain. `pos` = titik moncong laser. */
export function createDrone(scene: THREE.Scene, follow: () => THREE.Vector3, opts: { dur?: number } = {}) {
  const dur = opts.dur ?? 10;
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.8, roughness: 0.3 });
  const trimMat = new THREE.MeshBasicMaterial({ color: "#22d3ee" });
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), bodyMat);
  body.scale.set(1.3, 0.6, 1.3);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), trimMat);
  eye.position.set(0, -0.05, 0.3);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 32), trimMat);
  ring.rotation.x = Math.PI / 2;
  const rotors: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.06), bodyMat);
    arm.position.set(Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3);
    arm.rotation.y = -a;
    const rotor = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), add("#67e8f9", 0.35));
    rotor.rotation.x = -Math.PI / 2;
    rotor.position.set(Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55);
    rotors.push(rotor);
    group.add(arm, rotor);
  }
  const halo = glow("#22d3ee", 1.1, 0.7);
  group.add(body, eye, ring, halo);
  scene.add(group);
  const pos = new THREE.Vector3();
  let t = 0;
  let recoil = 0;
  let aim = 0;
  return {
    darken: 0,
    shake: 0,
    pos,
    /** Hadapkan & beri hentakan saat menembak. */
    fire(target: THREE.Vector3) {
      aim = Math.atan2(target.x - group.position.x, target.z - group.position.z);
      recoil = 1;
    },
    update(dt: number) {
      t += dt;
      recoil = Math.max(0, recoil - dt * 6);
      const p = follow();
      const want = new THREE.Vector3(p.x + Math.sin(t * 0.7) * 0.9, p.y + 2.3 + Math.sin(t * 2.4) * 0.12, p.z + Math.cos(t * 0.7) * 0.9);
      group.position.lerp(want, 1 - Math.exp(-dt * 8));
      group.rotation.y = aim;
      group.rotation.x = -recoil * 0.25;
      for (const r of rotors) r.rotation.z += dt * 40;
      ring.rotation.z += dt * 3;
      halo.material.opacity = 0.5 + recoil * 0.5;
      const s = Math.min(ease(t / 0.3), 1 - clamp01((t - dur + 0.3) / 0.3));
      group.scale.setScalar(Math.max(0.001, s));
      group.updateMatrixWorld();
      pos.copy(eye.position).applyMatrix4(group.matrixWorld);
      return t < dur;
    },
    dispose() {
      scene.remove(group);
      disposeTree(group);
    },
  };
}

/** Sinar plasma raksasa biru-emas lurus ke depan + cincin kejut (Hyperion Orbital Cannon). */
export function createPlasmaCannon(scene: THREE.Scene, from: THREE.Vector3, dir: THREE.Vector3, opts: { length?: number; width?: number; dur?: number; low?: boolean } = {}): Vfx {
  const len = opts.length ?? 28;
  const W = opts.width ?? 2.4;
  const dur = opts.dur ?? 1.1;
  const d = dir.clone().normalize();
  const group = new THREE.Group();
  group.position.copy(from).addScaledVector(d, len / 2);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
  const outer = new THREE.Mesh(geo, add("#fbbf24", 0.45));
  const mid = new THREE.Mesh(geo, add("#38bdf8", 0.8));
  const core = new THREE.Mesh(geo, add("#ffffff", 1));
  for (const m of [outer, mid, core]) m.scale.y = len;
  group.add(outer, mid, core);
  // Cincin energi yang meluncur sepanjang sinar.
  const ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 40);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < (opts.low ? 4 : 8); i++) {
    const r = new THREE.Mesh(ringGeo, add(i % 2 ? "#fde68a" : "#7dd3fc", 0.9));
    r.rotation.x = Math.PI / 2;
    rings.push(r);
    group.add(r);
  }
  // Bola muzzle & ujung.
  const muzzle = glow("#e0f2fe", W * 3);
  muzzle.position.copy(from);
  const tip = glow("#fbbf24", W * 2.4);
  tip.position.copy(from).addScaledVector(d, len);
  scene.add(group, muzzle, tip);
  let t = 0;
  const fx = {
    darken: 0.5,
    shake: 1,
    update(dt: number) {
      t += dt;
      const k = t / dur;
      const w = k < 0.08 ? ease(k / 0.08) : 1 - clamp01((k - 0.55) / 0.45);
      const flick = 0.9 + Math.random() * 0.2;
      outer.scale.x = outer.scale.z = W * w * flick;
      mid.scale.x = mid.scale.z = W * 0.62 * w;
      core.scale.x = core.scale.z = W * 0.28 * w * flick;
      rings.forEach((r, i) => {
        const p = ((t * 2.2 + i / rings.length) % 1) - 0.5;
        r.position.y = p * len;
        r.scale.setScalar(W * (0.9 + Math.sin(t * 20 + i) * 0.1) * w);
      });
      muzzle.scale.setScalar(W * 3 * w * flick);
      tip.scale.setScalar(W * 2.4 * w * flick);
      fx.shake = w;
      fx.darken = 0.5 * w;
      return k < 1;
    },
    dispose() {
      scene.remove(group, muzzle, tip);
      disposeTree(group);
      muzzle.material.dispose();
      tip.material.dispose();
    },
  };
  return fx;
}

// ------------------------------------------------------------------ Chronomancer
/** Kubah waktu biru-emas (fresnel + wireframe) dengan jam rune berputar di lantai. */
export function createTimeDome(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; dur?: number } = {}): Vfx {
  const R = opts.radius ?? 5;
  const dur = opts.dur ?? 6;
  const group = new THREE.Group();
  group.position.copy(pos);
  const domeGeo = new THREE.SphereGeometry(R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const fresnel = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uFade;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
        float band = 0.5 + 0.5 * sin(vY * 6.0 - uTime * 3.0);
        vec3 col = mix(vec3(0.22, 0.55, 1.0), vec3(1.0, 0.78, 0.3), band * f);
        gl_FragColor = vec4(col * (0.35 + f * 1.6), (0.08 + f * 0.75) * uFade);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(domeGeo, fresnel);
  const wireMat = new THREE.MeshBasicMaterial({ color: "#7dd3fc", wireframe: true, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
  const wire = new THREE.Mesh(new THREE.SphereGeometry(R * 1.005, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), wireMat);
  const clock = groundDisc(clockTexture(), "#fbbf24", R * 0.96, 0.9);
  clock.position.y = 0.06;
  const clock2 = groundDisc(clockTexture(), "#38bdf8", R * 0.6, 0.6);
  clock2.position.y = 0.07;
  // Jarum jam.
  const handGeo = new THREE.PlaneGeometry(0.12, 1);
  handGeo.translate(0, 0.5, 0);
  const hourHand = new THREE.Mesh(handGeo, add("#fde68a", 0.9));
  const minHand = new THREE.Mesh(handGeo, add("#e0f2fe", 0.9));
  for (const h of [hourHand, minHand]) {
    h.rotation.x = -Math.PI / 2;
    h.position.y = 0.08;
  }
  hourHand.scale.y = R * 0.45;
  minHand.scale.y = R * 0.75;
  group.add(dome, wire, clock, clock2, hourHand, minHand);
  scene.add(group);
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const fade = Math.min(ease(t / 0.4), 1 - clamp01((t - dur + 0.5) / 0.5));
      fresnel.uniforms.uTime.value = t;
      fresnel.uniforms.uFade.value = fade;
      dome.scale.setScalar(0.2 + 0.8 * ease(t / 0.4));
      wire.scale.copy(dome.scale);
      wire.rotation.y = t * 0.15;
      wireMat.opacity = 0.18 * fade;
      clock.rotation.z = t * 0.25;
      clock2.rotation.z = -t * 0.6;
      (clock.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade;
      (clock2.material as THREE.MeshBasicMaterial).opacity = 0.6 * fade;
      hourHand.rotation.z = -t * 0.5;
      minHand.rotation.z = -t * 3;
      for (const h of [hourHand, minHand]) (h.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade;
      return t < dur;
    },
    dispose() {
      scene.remove(group);
      disposeTree(group);
    },
  };
}

/** Bintang yang menyusut lalu meledak menjadi cincin galaksi (Supernova Genesis). onBlast dipanggil saat meledak. */
export function createSupernova(scene: THREE.Scene, pos: THREE.Vector3, opts: { charge?: number; radius?: number; low?: boolean; onBlast?: () => void } = {}): Vfx {
  const charge = opts.charge ?? 2;
  const R = opts.radius ?? 6;
  const group = new THREE.Group();
  group.position.copy(pos).setY(pos.y + 2.6);
  const star = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), add("#fff7d6", 1));
  const corona = glow("#fbbf24", 6, 0.9);
  const halo = glow("#c084fc", 9, 0.5);
  group.add(halo, corona, star);
  // Partikel tersedot masuk selama pengisian.
  const n = opts.low ? 120 : 320;
  const pGeo = new THREE.BufferGeometry();
  const arr = new Float32Array(n * 3);
  const seeds: { r: number; a: number; y: number; sp: number }[] = [];
  for (let i = 0; i < n; i++) seeds.push({ r: 3 + Math.random() * 5, a: Math.random() * Math.PI * 2, y: (Math.random() - 0.5) * 3, sp: 0.6 + Math.random() });
  pGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const pMat = new THREE.PointsMaterial({ map: softTexture(), color: "#fde68a", size: 0.25, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const points = new THREE.Points(pGeo, pMat);
  group.add(points);
  // Cincin galaksi (spiral 2 lengan) — muncul saat ledakan.
  const gN = opts.low ? 260 : 700;
  const gGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(gN * 3);
  const gCol = new Float32Array(gN * 3);
  const cA = new THREE.Color("#a855f7");
  const cB = new THREE.Color("#fbbf24");
  const cW = new THREE.Color("#ffffff");
  for (let i = 0; i < gN; i++) {
    const arm = i % 2;
    const u = Math.random();
    const r = 0.3 + u * 1;
    const a = arm * Math.PI + u * 4.2 + (Math.random() - 0.5) * 0.5;
    gPos[i * 3] = Math.cos(a) * r;
    gPos[i * 3 + 1] = (Math.random() - 0.5) * 0.06;
    gPos[i * 3 + 2] = Math.sin(a) * r;
    const c = Math.random() < 0.15 ? cW : cA.clone().lerp(cB, u);
    gCol.set([c.r, c.g, c.b], i * 3);
  }
  gGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3));
  gGeo.setAttribute("color", new THREE.BufferAttribute(gCol, 3));
  const gMat = new THREE.PointsMaterial({ map: softTexture(), size: 0.35, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const galaxy = new THREE.Points(gGeo, gMat);
  galaxy.position.copy(pos).setY(pos.y + 0.4);
  galaxy.visible = false;
  const shellMat = add("#fde68a", 0.9);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), shellMat);
  shell.visible = false;
  shell.position.copy(pos).setY(pos.y + 0.6);
  const ringMat = add("#c084fc", 1);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 72), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(pos).setY(pos.y + 0.12);
  ring.visible = false;
  scene.add(group, galaxy, shell, ring);
  let t = 0;
  let blasted = false;
  const fx = {
    darken: 0.3,
    shake: 0,
    update(dt: number) {
      t += dt;
      if (t < charge) {
        const k = t / charge;
        // Mengembang sebentar, lalu menyusut makin terang & cepat berdenyut.
        const s = k < 0.35 ? 0.4 + ease(k / 0.35) * 1.2 : 1.6 * (1 - ease((k - 0.35) / 0.65) * 0.85);
        star.scale.setScalar(s * (1 + Math.sin(t * (10 + k * 40)) * 0.06));
        corona.scale.setScalar(6 * s);
        halo.scale.setScalar(9 * (1 - k * 0.5));
        group.rotation.y += dt * (1 + k * 6);
        for (let i = 0; i < n; i++) {
          const sd = seeds[i];
          const rr = sd.r * (1 - ((k * sd.sp * 1.4) % 1));
          const a = sd.a + t * 2 * sd.sp;
          arr.set([Math.cos(a) * rr, sd.y * (rr / sd.r), Math.sin(a) * rr], i * 3);
        }
        pGeo.attributes.position.needsUpdate = true;
        fx.darken = 0.3 + k * 0.5;
        fx.shake = k * 0.25;
        return true;
      }
      if (!blasted) {
        blasted = true;
        group.visible = false;
        galaxy.visible = shell.visible = ring.visible = true;
        opts.onBlast?.();
      }
      const e = t - charge;
      const k = e / 1.6;
      shell.scale.setScalar(R * 0.8 * ease(e / 0.35));
      shellMat.opacity = 0.9 * (1 - clamp01(e / 0.45));
      ring.scale.setScalar(R * 1.4 * ease(e / 0.6));
      ringMat.opacity = 1 - clamp01((e - 0.2) / 0.6);
      galaxy.scale.setScalar(R * (0.4 + ease(e / 0.8) * 1.1));
      galaxy.rotation.y += dt * 1.6;
      gMat.opacity = Math.min(1, e / 0.15) * (1 - clamp01((k - 0.5) / 0.5));
      fx.shake = Math.max(0, 1 - e * 1.5);
      fx.darken = 0.8 * (1 - clamp01(e / 1.2));
      return k < 1;
    },
    dispose() {
      scene.remove(group, galaxy, shell, ring);
      disposeTree(group);
      disposeTree(galaxy);
      disposeTree(shell);
      disposeTree(ring);
    },
  };
  return fx;
}

// ------------------------------------------------------------------ Combo Shatter
/** Pecahan kristal emas-ungu yang meledak ke segala arah lalu jatuh. */
export function createShardBurst(scene: THREE.Scene, pos: THREE.Vector3, opts: { low?: boolean; groundY?: number } = {}): Vfx {
  const n = opts.low ? 14 : 30;
  const geo = new THREE.OctahedronGeometry(0.16, 0);
  geo.scale(0.6, 1.8, 0.6);
  const mats = [add("#fbbf24", 1), add("#c084fc", 1), add("#fff7d6", 1)];
  const group = new THREE.Group();
  const shards: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mats[i % 3]);
    m.position.copy(pos);
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 6);
    shards.push({ m, v, spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) });
    group.add(m);
  }
  const core = glow("#fde68a", 4);
  core.position.copy(pos);
  const core2 = glow("#a855f7", 6, 0.7);
  core2.position.copy(pos);
  group.add(core2, core);
  scene.add(group);
  const floor = opts.groundY ?? pos.y - 1;
  let t = 0;
  return {
    darken: 0.25,
    shake: 0.6,
    update(dt) {
      t += dt;
      const k = t / 0.9;
      for (const s of shards) {
        s.v.y -= 14 * dt;
        s.v.multiplyScalar(Math.exp(-dt * 1.2));
        s.m.position.addScaledVector(s.v, dt);
        if (s.m.position.y < floor) {
          s.m.position.y = floor;
          s.v.y = Math.abs(s.v.y) * 0.3;
        }
        s.m.rotation.x += s.spin.x * dt;
        s.m.rotation.y += s.spin.y * dt;
        s.m.scale.setScalar(Math.max(0.001, 1 - clamp01((k - 0.6) / 0.4)));
      }
      core.scale.setScalar(4 * (1 + k * 1.5));
      core.material.opacity = 1 - clamp01(k * 3);
      core2.scale.setScalar(6 * (1 + k));
      core2.material.opacity = 0.7 * (1 - clamp01(k * 2));
      return k < 1;
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      for (const m of mats) m.dispose();
      core.material.dispose();
      core2.material.dispose();
    },
  };
}

/** Laser tipis singkat (drone) — tanpa getar kamera. */
export function createLaser(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, opts: { color?: THREE.ColorRepresentation; width?: number; dur?: number } = {}): Vfx {
  const dur = opts.dur ?? 0.18;
  const W = opts.width ?? 0.07;
  const dir = to.clone().sub(from);
  const len = dir.length();
  dir.normalize();
  const group = new THREE.Group();
  group.position.copy(from).addScaledVector(dir, len / 2);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const geo = new THREE.CylinderGeometry(1, 1, len, 6, 1, true);
  const outer = new THREE.Mesh(geo, add(opts.color ?? "#22d3ee", 0.8));
  const core = new THREE.Mesh(geo, add("#ecfeff", 1));
  group.add(outer, core);
  const hit = glow(opts.color ?? "#22d3ee", 0.9);
  hit.position.copy(to);
  scene.add(group, hit);
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const w = 1 - clamp01(t / dur);
      outer.scale.set(W * 2 * w, 1, W * 2 * w);
      core.scale.set(W * 0.6 * w, 1, W * 0.6 * w);
      hit.scale.setScalar(0.9 * (0.5 + w));
      hit.material.opacity = w;
      return t < dur;
    },
    dispose() {
      scene.remove(group, hit);
      disposeTree(group);
      hit.material.dispose();
    },
  };
}
