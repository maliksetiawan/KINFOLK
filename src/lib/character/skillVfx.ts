/**
 * VFX skill tree (three.js murni, prosedural & ringan): AdditiveBlending, partikel sprite/Points,
 * PointLight dari pool (tidak menambah lampu baru saat bertarung → shader tidak dikompilasi ulang),
 * serta nilai `shake` / `darken` yang dibaca arena untuk getar kamera & layar menggelap.
 *
 * Semua fungsi mengembalikan Vfx: panggil update(dt) tiap frame sampai false, lalu dispose().
 */
import * as THREE from "three";
import { softTexture, type Vfx } from "./vfx";

type MutVfx = Vfx & { darken: number; shake: number };
type GroundFn = (x: number, z: number) => number;

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const add = (color: THREE.ColorRepresentation, opacity = 1, side: THREE.Side = THREE.DoubleSide) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side });
const glowSprite = (color: THREE.ColorRepresentation, size: number, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  s.scale.setScalar(size);
  return s;
};

// ------------------------------------------------------------------ Pool PointLight
const lightPools = new WeakMap<THREE.Scene, THREE.PointLight[]>();
/** Siapkan lampu sekali di awal (intensitas 0) supaya efek tidak memicu kompilasi shader saat bertarung. */
export function warmSkillLights(scene: THREE.Scene, count = 2) {
  if (lightPools.has(scene)) return;
  const pool: THREE.PointLight[] = [];
  for (let i = 0; i < count; i++) {
    const l = new THREE.PointLight("#ffffff", 0, 18, 1.6);
    l.userData.busy = false;
    scene.add(l);
    pool.push(l);
  }
  lightPools.set(scene, pool);
}
export function disposeSkillLights(scene: THREE.Scene) {
  const pool = lightPools.get(scene);
  if (!pool) return;
  for (const l of pool) scene.remove(l);
  lightPools.delete(scene);
}
function borrowLight(scene: THREE.Scene, low?: boolean): THREE.PointLight | null {
  if (low) return null;
  const l = lightPools.get(scene)?.find((x) => !x.userData.busy) ?? null;
  if (l) l.userData.busy = true;
  return l;
}
function releaseLight(l: THREE.PointLight | null) {
  if (!l) return;
  l.intensity = 0;
  l.userData.busy = false;
}

// ------------------------------------------------------------------ Tekstur kanvas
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
/** Lingkaran rune (putih — diwarnai lewat material). */
function runeTexture() {
  return canvasTex("rune", 512, (g, s) => {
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
    ring(244, 10);
    ring(222, 3);
    ring(150, 5);
    ring(132, 2);
    // Huruf rune di antara dua cincin luar.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.save();
      g.translate(c + Math.cos(a) * 186, c + Math.sin(a) * 186);
      g.rotate(a + Math.PI / 2);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-8, -14);
      g.lineTo(-8 + rnd() * 16, 14);
      g.moveTo(8, -14);
      g.lineTo(-6 + rnd() * 12, rnd() * 12 - 6);
      if (rnd() > 0.5) {
        g.moveTo(-10, 0);
        g.lineTo(10, 0);
      }
      g.stroke();
      g.restore();
    }
    // Bintang segi enam di tengah.
    g.lineWidth = 5;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k * (Math.PI / 3) - Math.PI / 2;
        const x = c + Math.cos(a) * 128;
        const y = c + Math.sin(a) * 128;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    const grad = g.createRadialGradient(c, c, 0, c, c, 120);
    grad.addColorStop(0, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(c, c, 120, 0, Math.PI * 2);
    g.fill();
  });
}
function starTexture() {
  return canvasTex("star", 128, (g, s) => {
    const c = s / 2;
    g.fillStyle = "#fff";
    g.shadowColor = "#fff";
    g.shadowBlur = 14;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 18 : 48;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  });
}
/** Gradien vertikal lembut (untuk bilah gelombang / pilar). */
function bladeTexture() {
  return canvasTex("blade", 128, (g, s) => {
    const grad = g.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    const side = g.createLinearGradient(0, 0, s, 0);
    side.addColorStop(0, "rgba(0,0,0,1)");
    side.addColorStop(0.25, "rgba(0,0,0,0)");
    side.addColorStop(0.75, "rgba(0,0,0,0)");
    side.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = side;
    g.fillRect(0, 0, s, s);
  });
}

// ------------------------------------------------------------------ Partikel sprite sederhana
interface Ember {
  s: THREE.Sprite;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  grow: number;
  gravity: number;
  base: number;
}
class Embers {
  list: Ember[] = [];
  constructor(private group: THREE.Object3D) {}
  spawn(p: THREE.Vector3, color: THREE.ColorRepresentation, o: { v?: THREE.Vector3; life?: number; size?: number; grow?: number; gravity?: number; opacity?: number; scaleY?: number } = {}) {
    const s = glowSprite(color, o.size ?? 0.2, o.opacity ?? 1);
    if (o.scaleY) s.scale.y *= o.scaleY;
    s.position.copy(p);
    this.group.add(s);
    this.list.push({ s, v: o.v ?? new THREE.Vector3(), life: 0, max: o.life ?? 0.5, size: o.size ?? 0.2, grow: o.grow ?? 0, gravity: o.gravity ?? 0, base: o.opacity ?? 1 });
  }
  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.life += dt;
      const k = e.life / e.max;
      if (k >= 1) {
        this.group.remove(e.s);
        e.s.material.dispose();
        this.list.splice(i, 1);
        continue;
      }
      e.v.y -= e.gravity * dt;
      e.s.position.addScaledVector(e.v, dt);
      const sc = e.size + e.grow * k;
      e.s.scale.set(sc, sc * (e.s.scale.y / Math.max(1e-6, e.s.scale.x)), sc);
      e.s.material.opacity = e.base * (1 - k * k);
    }
    return this.list.length > 0;
  }
  dispose() {
    for (const e of this.list) {
      this.group.remove(e.s);
      e.s.material.dispose();
    }
    this.list.length = 0;
  }
}

// ================================================================== VANGUARD
/** Crimson Dash: jejak bayangan merah tua di belakang karakter + percikan api/darah merah. */
export function createGhostTrail(scene: THREE.Scene, follow: () => THREE.Vector3, opts: { color?: THREE.ColorRepresentation; dur?: number; low?: boolean } = {}): Vfx {
  const color = new THREE.Color(opts.color ?? "#991b1b");
  const dur = opts.dur ?? 0.32;
  const group = new THREE.Group();
  scene.add(group);
  const ghosts = new Embers(group);
  const embers = new Embers(group);
  let t = 0;
  let next = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      if (t < dur && t >= next) {
        next = t + (opts.low ? 0.06 : 0.03);
        const p = follow().clone().add(new THREE.Vector3(0, 0.95, 0));
        ghosts.spawn(p, color, { life: 0.38, size: 0.9, opacity: 0.75, scaleY: 2.2 });
        ghosts.spawn(p, "#450a0a", { life: 0.3, size: 0.6, opacity: 0.5, scaleY: 2.6 });
        for (let i = 0; i < (opts.low ? 2 : 4); i++) {
          embers.spawn(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.6)), Math.random() < 0.5 ? "#ef4444" : "#fb923c", {
            v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3),
            life: 0.4 + Math.random() * 0.3,
            size: 0.12 + Math.random() * 0.1,
            gravity: 6,
          });
        }
      }
      const a = ghosts.update(dt);
      const b = embers.update(dt);
      return t < dur || a || b;
    },
    dispose() {
      ghosts.dispose();
      embers.dispose();
      scene.remove(group);
    },
  };
}

/** Cincin yang mengembang: di tanah (default) atau tegak menghadap `facing` (perisai / gelombang). */
export function createRingPulse(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; color?: THREE.ColorRepresentation; dur?: number; facing?: number; width?: number; opacity?: number } = {}): Vfx {
  const R = opts.radius ?? 2;
  const dur = opts.dur ?? 0.45;
  const w = opts.width ?? 0.18;
  const geo = new THREE.RingGeometry(1 - w, 1, 64);
  const mat = add(opts.color ?? "#93c5fd", opts.opacity ?? 1);
  const mesh = new THREE.Mesh(geo, mat);
  const holder = new THREE.Group();
  holder.position.copy(pos);
  if (opts.facing === undefined) mesh.rotation.x = -Math.PI / 2;
  else holder.rotation.y = opts.facing;
  holder.add(mesh);
  scene.add(holder);
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const k = t / dur;
      mesh.scale.setScalar(R * (0.15 + ease(k) * 0.85));
      mat.opacity = (opts.opacity ?? 1) * (1 - clamp01((k - 0.3) / 0.7));
      return k < 1;
    },
    dispose() {
      scene.remove(holder);
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Petir zig-zag singkat dari `from` ke `to` (berkedip, lalu pudar). */
export function createLightning(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, opts: { color?: THREE.ColorRepresentation; dur?: number; jitter?: number; segments?: number } = {}): Vfx {
  const dur = opts.dur ?? 0.22;
  const n = opts.segments ?? 8;
  const jitter = opts.jitter ?? 0.35;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const p = from.clone().lerp(to, i / n);
    if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * jitter * 2, (Math.random() - 0.5) * jitter * 2, (Math.random() - 0.5) * jitter * 2));
    pts.push(p);
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: opts.color ?? "#c4b5fd", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  const line2 = new THREE.Line(geo, core);
  line2.position.y = 0.02;
  scene.add(line, line2);
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const k = t / dur;
      const blink = Math.sin(t * 90) > -0.3 ? 1 : 0.25;
      mat.opacity = (1 - k) * blink;
      core.opacity = (1 - k) * 0.8 * blink;
      return k < 1;
    },
    dispose() {
      scene.remove(line, line2);
      geo.dispose();
      mat.dispose();
      core.dispose();
    },
  };
}

/** Bintang kilat stun yang berputar di atas kepala musuh selama `dur`. */
export function createStunStars(scene: THREE.Scene, follow: () => THREE.Vector3 | null, dur: number): Vfx {
  const group = new THREE.Group();
  scene.add(group);
  const mats: THREE.SpriteMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.SpriteMaterial({ map: starTexture(), color: i ? "#fde68a" : "#93c5fd", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const s = new THREE.Sprite(m);
    s.scale.setScalar(0.32);
    group.add(s);
    mats.push(m);
  }
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const at = follow();
      if (!at) return false;
      group.position.copy(at);
      group.children.forEach((s, i) => {
        const a = t * 5 + (i / 3) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.4, 0.15 + Math.sin(t * 8 + i) * 0.05, Math.sin(a) * 0.4);
      });
      const fade = 1 - clamp01((t - dur + 0.25) / 0.25);
      for (const m of mats) m.opacity = fade;
      return t < dur;
    },
    dispose() {
      scene.remove(group);
      for (const m of mats) m.dispose();
    },
  };
}

/** Ragnarok Cleave: sabit energi merah raksasa meluncur di tanah + retakan cahaya. Posisi ujung = start + arah × speed × t. */
export function createGroundWave(
  scene: THREE.Scene,
  start: THREE.Vector3,
  facing: number,
  opts: { length?: number; speed?: number; width?: number; color?: THREE.ColorRepresentation; groundAt: GroundFn; low?: boolean },
): Vfx {
  const length = opts.length ?? 14;
  const speed = opts.speed ?? 22;
  const W = opts.width ?? 2.4;
  const color = new THREE.Color(opts.color ?? "#ef4444");
  const dir = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  const travel = length / speed;
  const group = new THREE.Group();
  scene.add(group);

  const wave = new THREE.Group();
  wave.rotation.y = facing;
  group.add(wave);
  const span = Math.PI * 0.9;
  const arcGeo = new THREE.RingGeometry(W * 0.55, W, 48, 1, -Math.PI / 2 - span / 2, span);
  const arcMat = add(color, 0.95);
  const arcCore = add("#fff1f2", 0.9);
  const arc = new THREE.Mesh(arcGeo, arcMat);
  arc.rotation.x = -Math.PI / 2;
  const coreGeo = new THREE.RingGeometry(W * 0.9, W, 48, 1, -Math.PI / 2 - span / 2, span);
  const core = new THREE.Mesh(coreGeo, arcCore);
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.02;
  // Bilah tegak bercahaya (lengkung = 5 bidang miring kecil).
  const bladeGeo = new THREE.PlaneGeometry(W * 0.75, 2.2);
  bladeGeo.translate(0, 1.1, 0);
  const bladeMat = new THREE.MeshBasicMaterial({ map: bladeTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = -2; i <= 2; i++) {
    const a = (i / 2) * (span / 2);
    const b = new THREE.Mesh(bladeGeo, bladeMat);
    b.position.set(Math.sin(a) * W * 0.85, 0, Math.cos(a) * W * 0.85 - W * 0.6);
    b.rotation.y = a;
    wave.add(b);
  }
  arc.position.z = -W * 0.6;
  core.position.z = -W * 0.6;
  wave.add(arc, core);

  const cracks: { m: THREE.Mesh; life: number }[] = [];
  const crackGeo = new THREE.PlaneGeometry(0.09, 1.3);
  const crackMat = add("#fb923c", 1);
  const embers = new Embers(group);
  let t = 0;
  let nextCrack = 0;
  const vfx: MutVfx = {
    darken: 0.2,
    shake: 1,
    update(dt) {
      t += dt;
      const d = Math.min(length, speed * t);
      const p = start.clone().addScaledVector(dir, d);
      p.y = opts.groundAt(p.x, p.z) + 0.05;
      wave.position.copy(p);
      const fade = 1 - clamp01((t - travel) / 0.25);
      arcMat.opacity = 0.95 * fade;
      arcCore.opacity = 0.9 * fade;
      bladeMat.opacity = fade;
      wave.scale.setScalar(0.7 + ease(t / 0.15) * 0.3);
      if (t < travel && t >= nextCrack) {
        nextCrack = t + (opts.low ? 0.07 : 0.035);
        for (let i = 0; i < 2; i++) {
          const m = new THREE.Mesh(crackGeo, crackMat.clone());
          const side = (Math.random() - 0.5) * W * 1.4;
          const cp = p.clone().add(new THREE.Vector3(Math.cos(facing) * side, 0, -Math.sin(facing) * side));
          cp.y = opts.groundAt(cp.x, cp.z) + 0.04;
          m.position.copy(cp);
          m.rotation.set(-Math.PI / 2, 0, facing + (Math.random() - 0.5) * 1.2);
          m.scale.y = 0.6 + Math.random() * 1.2;
          group.add(m);
          cracks.push({ m, life: 0 });
        }
        embers.spawn(p.clone().setY(p.y + 0.6), Math.random() < 0.5 ? "#ef4444" : "#fdba74", {
          v: new THREE.Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 3, (Math.random() - 0.5) * 3),
          life: 0.6,
          size: 0.18,
          gravity: 9,
        });
      }
      for (let i = cracks.length - 1; i >= 0; i--) {
        const c = cracks[i];
        c.life += dt;
        (c.m.material as THREE.MeshBasicMaterial).opacity = 1 - clamp01(c.life / 1.3);
        if (c.life > 1.3) {
          group.remove(c.m);
          (c.m.material as THREE.Material).dispose();
          cracks.splice(i, 1);
        }
      }
      const e = embers.update(dt);
      vfx.shake = t < travel ? 0.9 : 0;
      vfx.darken = t < travel ? 0.25 : 0;
      return t < travel + 0.3 || cracks.length > 0 || e;
    },
    dispose() {
      embers.dispose();
      for (const c of cracks) (c.m.material as THREE.Material).dispose();
      scene.remove(group);
      arcGeo.dispose();
      coreGeo.dispose();
      bladeGeo.dispose();
      crackGeo.dispose();
      arcMat.dispose();
      arcCore.dispose();
      bladeMat.dispose();
      crackMat.dispose();
    },
  };
  return vfx;
}

/** Earthshatter: pecahan batu & tanah terlempar ke atas lalu jatuh memantul. */
export function createDebris(scene: THREE.Scene, pos: THREE.Vector3, opts: { count?: number; radius?: number; groundAt: GroundFn; low?: boolean }): Vfx {
  const N = opts.low ? Math.ceil((opts.count ?? 22) / 2) : opts.count ?? 22;
  const geo = new THREE.DodecahedronGeometry(0.14, 0);
  const mats = [new THREE.MeshStandardMaterial({ color: "#6b5640", roughness: 1, flatShading: true }), new THREE.MeshStandardMaterial({ color: "#8a7458", roughness: 1, flatShading: true })];
  const group = new THREE.Group();
  scene.add(group);
  const rocks = Array.from({ length: N }, (_, i) => {
    const m = new THREE.Mesh(geo, mats[i % 2]);
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * (opts.radius ?? 1.5);
    m.position.set(pos.x + Math.cos(a) * r, pos.y + 0.2, pos.z + Math.sin(a) * r);
    m.scale.setScalar(0.6 + Math.random() * 1.6);
    group.add(m);
    const sp = 2 + Math.random() * 5;
    return { m, v: new THREE.Vector3(Math.cos(a) * sp, 5 + Math.random() * 6, Math.sin(a) * sp), spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10), bounced: false, s: m.scale.x };
  });
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      for (const r of rocks) {
        r.v.y -= 22 * dt;
        r.m.position.addScaledVector(r.v, dt);
        r.m.rotation.x += r.spin.x * dt;
        r.m.rotation.y += r.spin.y * dt;
        const g = opts.groundAt(r.m.position.x, r.m.position.z) + 0.08;
        if (r.m.position.y < g) {
          r.m.position.y = g;
          if (!r.bounced) {
            r.v.multiplyScalar(0.35);
            r.v.y = Math.abs(r.v.y) + 1.5;
            r.bounced = true;
          } else r.v.set(0, 0, 0);
        }
        r.m.scale.setScalar(r.s * (1 - clamp01((t - 1.2) / 0.5)));
      }
      return t < 1.7;
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

// ================================================================== RANGER
/** Piercing Rail: sinar laser biru elektrik lurus + cincin gelombang kecil di sepanjang lintasan. */
export function createBeam(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, opts: { color?: THREE.ColorRepresentation; width?: number; dur?: number; low?: boolean } = {}): Vfx {
  const color = opts.color ?? "#38bdf8";
  const width = opts.width ?? 0.32;
  const dur = opts.dur ?? 0.45;
  const dir = to.clone().sub(from);
  const len = dir.length();
  dir.normalize();
  const group = new THREE.Group();
  group.position.copy(from).addScaledVector(dir, len / 2);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  scene.add(group);
  const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  const outerMat = add(color, 0.7);
  const coreMat = add("#f0f9ff", 1);
  const outer = new THREE.Mesh(geo, outerMat);
  const core = new THREE.Mesh(geo, coreMat);
  outer.scale.set(width, len, width);
  core.scale.set(width * 0.3, len, width * 0.3);
  group.add(outer, core);
  const rings: Vfx[] = [];
  const facing = Math.atan2(dir.x, dir.z);
  const step = opts.low ? 6 : 3;
  for (let d = 2; d < len; d += step) {
    rings.push(createRingPulse(scene, from.clone().addScaledVector(dir, d), { radius: 0.9, color, dur: 0.35, facing, width: 0.25 }));
  }
  const light = borrowLight(scene, opts.low);
  if (light) {
    light.color.set(color);
    light.position.copy(from).addScaledVector(dir, Math.min(6, len / 2));
    light.intensity = 60;
  }
  let t = 0;
  return {
    darken: 0,
    shake: 0.3,
    update(dt) {
      t += dt;
      const k = t / dur;
      const w = k < 0.15 ? ease(k / 0.15) : 1 - clamp01((k - 0.15) / 0.85);
      outer.scale.x = outer.scale.z = width * (0.3 + w);
      core.scale.x = core.scale.z = width * 0.3 * (0.5 + w);
      outerMat.opacity = 0.7 * w;
      coreMat.opacity = w;
      if (light) light.intensity = 60 * w;
      let any = false;
      for (const r of rings) any = r.update(dt) || any;
      return k < 1 || any;
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      outerMat.dispose();
      coreMat.dispose();
      for (const r of rings) r.dispose();
      releaseLight(light);
    },
  };
}

/** Ranjau kristal (objek di tanah): kristal merah berkedip + cincin. update(t) dipanggil arena. */
export function createTrapCrystal(color = "#ef4444") {
  const group = new THREE.Group();
  const crystalGeo = new THREE.OctahedronGeometry(0.22, 0);
  const crystalMat = new THREE.MeshStandardMaterial({ color: "#7f1d1d", emissive: color, emissiveIntensity: 1.2, roughness: 0.25, metalness: 0.2, flatShading: true });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.scale.y = 1.6;
  crystal.position.y = 0.38;
  const ringGeo = new THREE.RingGeometry(0.42, 0.5, 40);
  const ringMat = add(color, 0.85);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  const halo = glowSprite(color, 0.9, 0.8);
  halo.position.y = 0.38;
  group.add(crystal, ring, halo);
  return {
    obj: group,
    update(t: number, armed: boolean) {
      const blink = armed ? (Math.sin(t * 14) > 0 ? 1 : 0.25) : 0.5;
      crystalMat.emissiveIntensity = 0.4 + blink * 1.4;
      halo.material.opacity = 0.3 + blink * 0.6;
      crystal.rotation.y = t * 2;
      crystal.position.y = 0.38 + Math.sin(t * 4) * 0.05;
      ring.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    },
    dispose() {
      crystalGeo.dispose();
      crystalMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      halo.material.dispose();
    },
  };
}

/** Bola ledakan dua lapis (oranye di dalam, cyan di luar) + percikan + kilatan lampu. */
export function createExplosionBall(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; inner?: THREE.ColorRepresentation; outer?: THREE.ColorRepresentation; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 2.2;
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const innerMat = add(opts.inner ?? "#fb923c", 1, THREE.FrontSide);
  const outerMat = add(opts.outer ?? "#22d3ee", 0.6, THREE.FrontSide);
  const group = new THREE.Group();
  group.position.copy(pos);
  const inner = new THREE.Mesh(geo, innerMat);
  const outer = new THREE.Mesh(geo, outerMat);
  group.add(inner, outer);
  scene.add(group);
  const embers = new Embers(group);
  for (let i = 0; i < (opts.low ? 10 : 24); i++) {
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 6);
    embers.spawn(new THREE.Vector3(), Math.random() < 0.5 ? (opts.inner ?? "#fb923c") : (opts.outer ?? "#22d3ee"), { v, life: 0.5 + Math.random() * 0.4, size: 0.14 + Math.random() * 0.12, gravity: 9 });
  }
  const light = borrowLight(scene, opts.low);
  if (light) {
    light.color.set(opts.inner ?? "#fb923c");
    light.position.copy(pos).setY(pos.y + 1);
    light.intensity = 70;
  }
  let t = 0;
  return {
    darken: 0,
    shake: 0.4,
    update(dt) {
      t += dt;
      const k = t / 0.45;
      inner.scale.setScalar(R * 0.55 * ease(k));
      outer.scale.setScalar(R * ease(k / 0.9));
      innerMat.opacity = 1 - clamp01(k);
      outerMat.opacity = 0.6 * (1 - clamp01(k));
      if (light) light.intensity = 70 * Math.max(0, 1 - t / 0.5);
      const e = embers.update(dt);
      return k < 1 || e;
    },
    dispose() {
      embers.dispose();
      scene.remove(group);
      geo.dispose();
      innerMat.dispose();
      outerMat.dispose();
      releaseLight(light);
    },
  };
}

/** Lingkaran rune di tanah. `fire` = api sihir menyala di dalam lingkaran (Astral Meteor). */
export function createRuneCircle(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; color?: THREE.ColorRepresentation; dur?: number; spin?: number; fire?: boolean; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 2;
  const dur = opts.dur ?? 1;
  const color = new THREE.Color(opts.color ?? "#38bdf8");
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.MeshBasicMaterial({ map: runeTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.setScalar(R);
  const group = new THREE.Group();
  group.position.copy(pos).setY(pos.y + 0.06);
  group.add(mesh);
  scene.add(group);
  const flames = new Embers(group);
  let t = 0;
  let next = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const fadeIn = clamp01(t / 0.2);
      const fadeOut = 1 - clamp01((t - dur + 0.35) / 0.35);
      mat.opacity = fadeIn * fadeOut * (opts.fire ? 0.85 + Math.sin(t * 9) * 0.15 : 1);
      mesh.rotation.z += dt * (opts.spin ?? 0.8);
      mesh.scale.setScalar(R * (0.85 + ease(t / 0.25) * 0.15));
      if (opts.fire && t < dur - 0.3 && t >= next) {
        next = t + (opts.low ? 0.09 : 0.035);
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * R * 0.9;
        flames.spawn(new THREE.Vector3(Math.cos(a) * r, 0.1, Math.sin(a) * r), Math.random() < 0.6 ? color : "#f0abfc", {
          v: new THREE.Vector3(0, 1.2 + Math.random() * 1.6, 0),
          life: 0.55 + Math.random() * 0.35,
          size: 0.35 + Math.random() * 0.35,
          grow: -0.2,
          opacity: 0.8,
          scaleY: 1.6,
        });
      }
      const f = flames.update(dt);
      return t < dur || f;
    },
    dispose() {
      flames.dispose();
      scene.remove(group);
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Orbital Snipe: pilar cahaya tebal dari langit (±0,6 dtk) + kilatan lampu terang + cincin kejut. */
export function createSkyBeam(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; color?: THREE.ColorRepresentation; dur?: number; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 1.4;
  const dur = opts.dur ?? 0.6;
  const color = opts.color ?? "#38bdf8";
  const H = 40;
  const group = new THREE.Group();
  group.position.copy(pos);
  scene.add(group);
  const geo = new THREE.CylinderGeometry(1, 1, H, 24, 1, true);
  geo.translate(0, H / 2, 0);
  const outerMat = add(color, 0.65);
  const coreMat = add("#f0f9ff", 1);
  const outer = new THREE.Mesh(geo, outerMat);
  const core = new THREE.Mesh(geo, coreMat);
  group.add(outer, core);
  const discGeo = new THREE.CircleGeometry(1, 40);
  const discMat = add(color, 0.8);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  group.add(disc);
  const wave = createRingPulse(scene, pos.clone().setY(pos.y + 0.08), { radius: R * 3.2, color, dur: 0.55, width: 0.12 });
  const light = borrowLight(scene, opts.low);
  if (light) {
    light.color.set(color);
    light.position.copy(pos).setY(pos.y + 2);
    light.intensity = 160;
  }
  let t = 0;
  const vfx: MutVfx = {
    darken: 0,
    shake: 1,
    update(dt) {
      t += dt;
      const grow = ease(t / 0.08);
      const end = 1 - clamp01((t - dur) / 0.2);
      const w = grow * end * (1 + Math.sin(t * 50) * 0.05);
      outer.scale.set(R * w, 1, R * w);
      core.scale.set(R * 0.35 * w, 1, R * 0.35 * w);
      outerMat.opacity = 0.65 * end;
      coreMat.opacity = end;
      disc.scale.setScalar(R * 1.6 * grow);
      discMat.opacity = 0.8 * end;
      outer.rotation.y += dt * 4;
      if (light) light.intensity = 160 * end;
      vfx.shake = t < dur ? 0.7 : 0;
      const wv = wave.update(dt);
      return t < dur + 0.2 || wv;
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      outerMat.dispose();
      coreMat.dispose();
      discGeo.dispose();
      discMat.dispose();
      wave.dispose();
      releaseLight(light);
    },
  };
  return vfx;
}

/** Starfall Barrage: puluhan garis proyektil cahaya menghujani area (radius 5 m) selama `dur`. */
export function createStarfall(scene: THREE.Scene, center: THREE.Vector3, opts: { radius?: number; dur?: number; color?: THREE.ColorRepresentation; groundAt: GroundFn; low?: boolean }): Vfx {
  const R = opts.radius ?? 5;
  const dur = opts.dur ?? 3;
  const color = opts.color ?? "#fde68a";
  const N = opts.low ? 14 : 30;
  const group = new THREE.Group();
  scene.add(group);
  const geo = new THREE.BoxGeometry(0.06, 0.06, 2.2);
  const mat = add(color, 0.95);
  const headMat = new THREE.SpriteMaterial({ map: softTexture(), color: "#ffffff", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const fall = new THREE.Vector3(-0.25, -1, 0.12).normalize();
  const speed = 34;
  const streaks = Array.from({ length: N }, () => {
    const m = new THREE.Mesh(geo, mat);
    const head = new THREE.Sprite(headMat);
    head.scale.setScalar(0.4);
    head.position.z = 1.1;
    m.add(head);
    m.visible = false;
    group.add(m);
    return { m, target: new THREE.Vector3(), alive: false };
  });
  const sparks = new Embers(group);
  const shoot = (s: (typeof streaks)[number], delay: number) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * R;
    s.target.set(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
    s.target.y = opts.groundAt(s.target.x, s.target.z);
    s.m.position.copy(s.target).addScaledVector(fall, -(16 + delay * speed));
    s.m.lookAt(s.m.position.clone().add(fall));
    s.m.visible = true;
    s.alive = true;
  };
  streaks.forEach((s, i) => shoot(s, (i / N) * 0.45));
  let t = 0;
  return {
    darken: 0.15,
    shake: 0.25,
    update(dt) {
      t += dt;
      let any = false;
      for (const s of streaks) {
        if (!s.alive) continue;
        any = true;
        s.m.position.addScaledVector(fall, speed * dt);
        if (s.m.position.y <= s.target.y + 0.1) {
          sparks.spawn(s.target.clone().setY(s.target.y + 0.15), color, { life: 0.22, size: 0.3, grow: 1.2 });
          if (!opts.low) {
            for (let i = 0; i < 2; i++) {
              sparks.spawn(s.target.clone().setY(s.target.y + 0.1), "#ffffff", {
                v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4),
                life: 0.3,
                size: 0.08,
                gravity: 10,
              });
            }
          }
          if (t < dur - 0.4) shoot(s, Math.random() * 0.15);
          else {
            s.alive = false;
            s.m.visible = false;
          }
        }
      }
      const sp = sparks.update(dt);
      return any || sp || t < dur;
    },
    dispose() {
      sparks.dispose();
      scene.remove(group);
      geo.dispose();
      mat.dispose();
      headMat.dispose();
    },
  };
}

// ================================================================== ARCANIST
/** Shadow Chains: 4 rantai cahaya ungu gelap melilit tubuh musuh selama `dur`. */
export function createChains(scene: THREE.Scene, follow: () => THREE.Vector3 | null, opts: { dur?: number; color?: THREE.ColorRepresentation; height?: number } = {}): Vfx {
  const dur = opts.dur ?? 2;
  const H = opts.height ?? 1.5;
  const color = opts.color ?? "#9333ea";
  const group = new THREE.Group();
  scene.add(group);
  const geos: THREE.BufferGeometry[] = [];
  const mat = add(color, 0.95);
  const coreMat = add("#f5d0fe", 0.7);
  for (let k = 0; k < 4; k++) {
    const pts: THREE.Vector3[] = [];
    const dirn = k % 2 ? 1 : -1;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const a = (k / 4) * Math.PI * 2 + dirn * u * Math.PI * 2.4;
      const r = 0.62 - u * 0.12;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.05 + u * H, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 64, 0.035, 6, false);
    const c = new THREE.TubeGeometry(curve, 64, 0.012, 4, false);
    geos.push(g, c);
    group.add(new THREE.Mesh(g, mat), new THREE.Mesh(c, coreMat));
  }
  const ringGeo = new THREE.RingGeometry(0.6, 0.85, 40);
  geos.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);
  let t = 0;
  return {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const at = follow();
      if (at) group.position.copy(at);
      // Rantai mengencang dari lebar ke pas badan.
      const tight = 1.5 - ease(t / 0.25) * 0.5;
      group.scale.set(tight, 1, tight);
      group.rotation.y += dt * 0.9;
      const fade = 1 - clamp01((t - dur + 0.3) / 0.3);
      mat.opacity = (0.8 + Math.sin(t * 12) * 0.15) * fade;
      coreMat.opacity = 0.7 * fade;
      return t < dur && !!at;
    },
    dispose() {
      scene.remove(group);
      for (const g of geos) g.dispose();
      mat.dispose();
      coreMat.dispose();
    },
  };
}

/** Eclipse Cataclysm (tahap 1): pusaran partikel ungu-biru yang tersedot ke tengah + piringan gelap. */
export function createVortex(scene: THREE.Scene, pos: THREE.Vector3, opts: { radius?: number; dur?: number; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 6;
  const dur = opts.dur ?? 0.9;
  const N = opts.low ? 90 : 260;
  const group = new THREE.Group();
  group.position.copy(pos);
  scene.add(group);
  const positions = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const seeds = Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, r: R * (0.4 + Math.random() * 0.6), y: Math.random() * 2.2, s: 0.6 + Math.random() * 0.8 }));
  const cA = new THREE.Color("#a855f7");
  const cB = new THREE.Color("#3b82f6");
  for (let i = 0; i < N; i++) {
    const c = cA.clone().lerp(cB, Math.random());
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({ size: 0.22, map: softTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(geo, mat);
  group.add(pts);
  const discGeo = new THREE.CircleGeometry(1, 48);
  const discMat = new THREE.MeshBasicMaterial({ color: "#05010d", transparent: true, opacity: 0, depthWrite: false });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  group.add(disc);
  const core = glowSprite("#1e1b4b", 1, 0.9);
  core.position.y = 1.2;
  group.add(core);
  const rim = glowSprite("#7c3aed", 1, 0.8);
  rim.position.y = 1.2;
  group.add(rim);
  let t = 0;
  const vfx: MutVfx = {
    darken: 0,
    shake: 0.2,
    update(dt) {
      t += dt;
      const k = clamp01(t / dur);
      for (let i = 0; i < N; i++) {
        const s = seeds[i];
        const r = s.r * (1 - ease(k) * 0.92);
        const a = s.a + t * (3 + (1 - r / R) * 9) * s.s;
        positions.set([Math.cos(a) * r, 0.2 + s.y * (1 - k * 0.5), Math.sin(a) * r], i * 3);
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.9;
      disc.scale.setScalar(R * (0.4 + k * 0.6));
      discMat.opacity = 0.55 * k;
      core.scale.setScalar(0.5 + k * 2.2);
      rim.scale.setScalar(1 + k * 3.4);
      vfx.darken = 0.55 * k;
      vfx.shake = 0.2 + k * 0.4;
      return t < dur;
    },
    dispose() {
      scene.remove(group);
      geo.dispose();
      mat.dispose();
      discGeo.dispose();
      discMat.dispose();
      core.material.dispose();
      rim.material.dispose();
    },
  };
  return vfx;
}

/** Astral Meteor: batu kristal ungu menyala jatuh diagonal dari langit; `onImpact` saat menyentuh tanah. */
export function createMeteor(scene: THREE.Scene, to: THREE.Vector3, opts: { dur?: number; color?: THREE.ColorRepresentation; onImpact: () => void; low?: boolean }): Vfx {
  const dur = opts.dur ?? 0.75;
  const color = new THREE.Color(opts.color ?? "#d946ef");
  const from = to.clone().add(new THREE.Vector3(-7, 22, 5));
  const group = new THREE.Group();
  scene.add(group);
  const geo = new THREE.IcosahedronGeometry(0.75, 0);
  const mat = new THREE.MeshStandardMaterial({ color: "#3b0764", emissive: color, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.3, flatShading: true });
  const rock = new THREE.Mesh(geo, mat);
  const halo = glowSprite(color, 3.2, 0.9);
  const hot = glowSprite("#ffffff", 1.2, 0.8);
  const meteor = new THREE.Group();
  meteor.add(rock, halo, hot);
  group.add(meteor);
  const trail = new Embers(group);
  const light = borrowLight(scene, opts.low);
  if (light) {
    light.color.copy(color);
    light.intensity = 40;
  }
  let t = 0;
  let hit = false;
  return {
    darken: 0.2,
    shake: 0,
    update(dt) {
      t += dt;
      if (!hit) {
        const k = clamp01(t / dur);
        meteor.position.lerpVectors(from, to, k * k);
        rock.rotation.x += dt * 6;
        rock.rotation.y += dt * 4;
        if (light) light.position.copy(meteor.position);
        for (let i = 0; i < (opts.low ? 1 : 3); i++) {
          trail.spawn(meteor.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6)), Math.random() < 0.5 ? color : "#f5d0fe", {
            life: 0.45,
            size: 0.6 + Math.random() * 0.5,
            grow: -0.4,
            opacity: 0.75,
          });
        }
        if (k >= 1) {
          hit = true;
          meteor.visible = false;
          if (light) light.intensity = 0;
          opts.onImpact();
        }
      }
      const tr = trail.update(dt);
      return !hit || tr;
    },
    dispose() {
      trail.dispose();
      scene.remove(group);
      geo.dispose();
      mat.dispose();
      halo.material.dispose();
      hot.material.dispose();
      releaseLight(light);
    },
  };
}
