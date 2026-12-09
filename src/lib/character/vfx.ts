/**
 * Efek visual 3D (three.js murni — proyek ini tidak memakai React Three Fiber).
 *
 * DarkAuraExplosion: ledakan energi ungu-biru gelap untuk Skill.
 * - inti bola neon yang mengembang cepat + gelombang cincin di tanah,
 * - 18 gumpalan kabut api (billboard, additive) ungu elektrik ↔ biru gelap yang bergolak & membesar ±1,2 dtk,
 * - 300 percikan (THREE.Points) melesat ke segala arah dengan gravitasi ringan,
 * - PointLight ungu yang meredup cepat, nilai `darken` (lingkungan gelap sejenak) & `shake` (getar kamera)
 *   yang dibaca pemanggil setiap frame.
 */
import * as THREE from "three";

export interface Vfx {
  /** Maju satu frame; false = efek selesai (lalu panggil dispose). */
  update(dt: number): boolean;
  /** 0..1 — seberapa gelap lingkungan saat ini (untuk exposure/vignette). */
  readonly darken: number;
  /** 0..1 — kekuatan getar kamera saat ini. */
  readonly shake: number;
  dispose(): void;
}

const PURPLE = new THREE.Color("#a855f7");
const BLUE = new THREE.Color("#1d4ed8");
const PINK = new THREE.Color("#e9d5ff");

let softTex: THREE.Texture | null = null;
/** Tekstur bulat lembut (dibuat sekali, dipakai bersama). */
export function softTexture(): THREE.Texture {
  if (softTex) return softTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  softTex = new THREE.CanvasTexture(c);
  softTex.colorSpace = THREE.SRGBColorSpace;
  return softTex;
}

let smokeTex: THREE.Texture | null = null;
/** Gumpalan kabut berbulu (noise sederhana) untuk "api" ungu. */
function smokeTexture(): THREE.Texture {
  if (smokeTex) return smokeTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 30;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    const s = 18 + Math.random() * 26;
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, "rgba(255,255,255,0.32)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  smokeTex = new THREE.CanvasTexture(c);
  smokeTex.colorSpace = THREE.SRGBColorSpace;
  return smokeTex;
}

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/**
 * Ledakan aura gelap di `position` (dunia). `groundY` = tinggi tanah untuk cincin shockwave.
 * `low` = perangkat lemah: partikel & kabut dikurangi, tanpa lampu.
 */
export function createDarkAuraExplosion(scene: THREE.Scene, position: THREE.Vector3, opts: { groundY?: number; low?: boolean; scale?: number } = {}): Vfx {
  const S = opts.scale ?? 1;
  const low = !!opts.low;
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);
  const disposables: { dispose(): void }[] = [];
  let t = 0;
  const DURATION = 1.6;

  // ---- 1a. Inti bola energi neon
  const coreGeo = new THREE.SphereGeometry(0.5, 24, 16);
  const coreMat = new THREE.MeshBasicMaterial({ color: PINK, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const shellMat = new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
  const core = new THREE.Mesh(coreGeo, coreMat);
  const shell = new THREE.Mesh(coreGeo, shellMat);
  group.add(core, shell);
  disposables.push(coreGeo, coreMat, shellMat);

  // ---- 1b. Gelombang cincin di tanah
  const ringGeo = new THREE.RingGeometry(0.82, 1, 64);
  const ringMat = new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = (opts.groundY ?? position.y - 0.9) - position.y + 0.04;
  const ring2 = new THREE.Mesh(ringGeo, ringMat.clone());
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = ring.position.y + 0.01;
  group.add(ring, ring2);
  disposables.push(ringGeo, ringMat, ring2.material as THREE.Material);

  // ---- 2. Kabut api ungu-biru (billboard additive)
  const smoke: { s: THREE.Sprite; v: THREE.Vector3; spin: number; size: number; delay: number; color: THREE.Color }[] = [];
  const SMOKE = low ? 10 : 18;
  for (let i = 0; i < SMOKE; i++) {
    const color = BLUE.clone().lerp(PURPLE, Math.random());
    const mat = new THREE.SpriteMaterial({ map: smokeTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(mat);
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize();
    smoke.push({ s, v: dir.multiplyScalar((0.6 + Math.random() * 1.1) * S), spin: (Math.random() - 0.5) * 3, size: (0.7 + Math.random() * 0.8) * S, delay: Math.random() * 0.12, color });
    group.add(s);
    disposables.push(mat);
  }

  // ---- 3. Percikan partikel (Points)
  const COUNT = low ? 140 : 300;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const vel = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar((2.5 + Math.random() * 5.5) * S);
    vel.set([v.x, v.y + 1.2, v.z], i * 3);
    const c = PINK.clone().lerp(Math.random() < 0.5 ? PURPLE : BLUE, Math.random() * 0.9);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  ptsGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const ptsMat = new THREE.PointsMaterial({ size: 0.09 * S, map: softTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const points = new THREE.Points(ptsGeo, ptsMat);
  points.frustumCulled = false;
  group.add(points);
  disposables.push(ptsGeo, ptsMat);

  // ---- 4. Lampu ungu yang meredup cepat
  const light = low ? null : new THREE.PointLight("#a855f7", 60, 12 * S, 1.6);
  if (light) {
    light.position.set(0, 0.3, 0);
    group.add(light);
  }

  const vfx: Vfx = {
    darken: 0,
    shake: 1,
    update(dt) {
      t += dt;
      const k = t / DURATION;
      // Inti: mengembang cepat lalu memudar.
      const c = ease(t / 0.35);
      core.scale.setScalar((0.2 + c * 1.3) * S);
      shell.scale.setScalar((0.3 + c * 2.1) * S);
      coreMat.opacity = Math.max(0, 1 - t / 0.45);
      shellMat.opacity = Math.max(0, 0.7 - t / 0.6);
      // Shockwave: dua cincin meluas di tanah.
      const r1 = ease(t / 0.7);
      ring.scale.setScalar((0.3 + r1 * 4.2) * S);
      ringMat.opacity = Math.max(0, 0.95 * (1 - r1));
      const r2 = ease((t - 0.12) / 0.9);
      ring2.scale.setScalar((0.2 + Math.max(0, r2) * 3) * S);
      (ring2.material as THREE.MeshBasicMaterial).opacity = t < 0.12 ? 0 : Math.max(0, 0.6 * (1 - r2));
      // Kabut: bergolak (berputar & membesar) selama ±1,2 dtk.
      for (const m of smoke) {
        const lt = Math.max(0, t - m.delay);
        const f = lt / 1.2;
        m.s.position.copy(m.v).multiplyScalar(ease(f) * 1.4);
        m.s.position.y += f * 0.5;
        m.s.material.rotation += m.spin * dt;
        m.s.scale.setScalar(m.size * (0.4 + ease(f) * 1.8));
        m.s.material.opacity = f >= 1 ? 0 : Math.min(1, lt / 0.08) * (1 - f) * 0.85;
        // Inti panas (ungu muda) → mendingin ke biru gelap.
        m.s.material.color.copy(m.color).lerp(BLUE, f * 0.6);
      }
      // Percikan: melesat keluar, gravitasi ringan, hambatan udara.
      const drag = Math.exp(-dt * 1.8);
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3;
        vel[o] *= drag;
        vel[o + 1] = vel[o + 1] * drag - 3.2 * dt;
        vel[o + 2] *= drag;
        pos[o] += vel[o] * dt;
        pos[o + 1] += vel[o + 1] * dt;
        pos[o + 2] += vel[o + 2] * dt;
      }
      ptsGeo.attributes.position.needsUpdate = true;
      ptsMat.opacity = Math.max(0, 1 - Math.max(0, k - 0.35) / 0.65);
      // Lampu, gelap sejenak, getar.
      if (light) light.intensity = 60 * Math.exp(-t * 5);
      (vfx as { darken: number }).darken = t < 0.08 ? t / 0.08 : Math.max(0, 1 - (t - 0.08) / 0.7);
      (vfx as { shake: number }).shake = Math.max(0, 1 - t / 0.45);
      return t < DURATION;
    },
    dispose() {
      scene.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
  return vfx;
}

// ------------------------------------------------------------------ Efek serangan real-time

/** Sabetan cahaya melengkung (melee). `facing` = arah hadap karakter (radian, 0 = +Z). */
const SLASH_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SLASH_FRAG = /* glsl */ `
uniform float uHead;
uniform float uTrail;
uniform float uFade;
uniform float uR0;
uniform float uR1;
uniform float uSpan;
uniform float uFlip;
uniform vec3 uCore;
uniform vec3 uGlow;
varying vec2 vP;
void main() {
  // f = posisi sepanjang busur (0 = awal ayunan, 1 = akhir).
  float f = (atan(vP.y, vP.x) + uSpan * 0.5) / uSpan;
  if (uFlip > 0.5) f = 1.0 - f;
  float d = uHead - f;
  if (d < 0.0 || d > uTrail) discard;
  float tail = 1.0 - d / uTrail;          // 1 di ujung depan (bilah), 0 di ekor
  float r = (length(vP) - uR0) / (uR1 - uR0);
  // Bilah bulan sabit: tebal di depan, menipis ke ekor; inti tajam di tepi luar.
  float w = 0.08 + 0.5 * tail * tail;
  float core = exp(-pow((r - 0.9) / (0.04 + 0.07 * tail), 2.0));
  float glow = smoothstep(0.9 - w * 1.4, 0.9, r) * (1.0 - smoothstep(0.92, 1.0, r));
  float a = (core * 1.2 + glow * 0.55) * pow(tail, 0.8) * uFade;
  a *= smoothstep(0.0, 0.035, d); // ujung depan lembut, bukan potongan lurus
  vec3 col = mix(uGlow, uCore, clamp(core, 0.0, 1.0));
  gl_FragColor = vec4(col * a, a);
}`;

/** Jejak tebasan pedang: bulan sabit bercahaya yang menyapu (inti putih, pendar emas) + percikan. */
export function createSlashArc(scene: THREE.Scene, position: THREE.Vector3, facing: number, opts: { color?: THREE.ColorRepresentation; core?: THREE.ColorRepresentation; radius?: number; flip?: boolean; big?: boolean; tilt?: number } = {}): Vfx {
  const radius = opts.radius ?? 1.8;
  const span = opts.big ? Math.PI * 1.6 : Math.PI * 1.05;
  const r0 = radius * 0.35;
  const geo = new THREE.RingGeometry(r0, radius, 64, 6, -span / 2, span);
  const uniforms = {
    uHead: { value: 0 },
    uTrail: { value: opts.big ? 0.75 : 0.6 },
    uFade: { value: 1 },
    uR0: { value: r0 },
    uR1: { value: radius },
    uSpan: { value: span },
    uFlip: { value: opts.flip ? 1 : 0 },
    uCore: { value: new THREE.Color(opts.core ?? "#fffbeb") },
    uGlow: { value: new THREE.Color(opts.color ?? "#fbbf24") },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: SLASH_VERT, fragmentShader: SLASH_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const holder = new THREE.Group();
  holder.position.copy(position);
  holder.rotation.y = facing;
  // Busur di depan karakter, miring seperti ayunan diagonal (arah miring bergantian tiap combo).
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -Math.PI / 2; // pusat busur (+X geometri) → depan karakter (+Z)
  const tilt = new THREE.Group();
  tilt.rotation.z = opts.tilt ?? (opts.flip ? -1 : 1) * (opts.big ? 0.15 : 0.45);
  tilt.add(mesh);
  holder.add(tilt);

  // Percikan yang terlempar dari ujung bilah.
  const N = opts.big ? 26 : 14;
  const sp = new Float32Array(N * 3);
  const sv = new Float32Array(N * 3);
  const born = new Float32Array(N);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const spMat = new THREE.PointsMaterial({ size: opts.big ? 0.13 : 0.1, map: softTexture(), color: new THREE.Color(opts.color ?? "#fbbf24").lerp(new THREE.Color("#ffffff"), 0.45), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const sparks = new THREE.Points(spGeo, spMat);
  sparks.frustumCulled = false;
  // Partikel tinggal di ruang lokal mesh (z = 0) supaya ikut miring bersama busur.
  for (let i = 0; i < N; i++) {
    born[i] = (i / N) * 0.8;
    sp.set([0, 0, 1e4], i * 3);
  }
  mesh.add(sparks);
  scene.add(holder);

  const SWEEP = opts.big ? 0.2 : 0.13;
  const LIFE = SWEEP + 0.24;
  let t = 0;
  const vfx: Vfx = {
    darken: 0,
    shake: 0,
    update(dt) {
      t += dt;
      const head = Math.min(1, t / SWEEP);
      uniforms.uHead.value = ease(head) * (1 + uniforms.uTrail.value * Math.min(1, Math.max(0, (t - SWEEP) / (LIFE - SWEEP))));
      uniforms.uFade.value = t < SWEEP ? 1 : Math.max(0, 1 - (t - SWEEP) / (LIFE - SWEEP));
      mesh.scale.setScalar(0.92 + ease(t / LIFE) * 0.14);
      for (let i = 0; i < N; i++) {
        const age = t - born[i] * SWEEP;
        if (age < 0) continue;
        if (sv[i * 3] === 0 && sv[i * 3 + 1] === 0) {
          // Lahir di ujung bilah saat ini, melesat menyinggung ayunan.
          let f = born[i];
          if (opts.flip) f = 1 - f;
          const ang = -span / 2 + f * span;
          const rr = radius * (0.82 + Math.random() * 0.2);
          sp.set([Math.cos(ang) * rr, Math.sin(ang) * rr, (Math.random() - 0.5) * 0.2], i * 3);
          const dir = opts.flip ? -1 : 1;
          const sp2 = 3 + Math.random() * 4;
          sv.set([-Math.sin(ang) * dir * sp2 + Math.cos(ang) * 1.5, Math.cos(ang) * dir * sp2 + Math.sin(ang) * 1.5, (Math.random() - 0.5) * 2], i * 3);
        }
        sp[i * 3] += sv[i * 3] * dt;
        sp[i * 3 + 1] += sv[i * 3 + 1] * dt;
        sp[i * 3 + 2] += sv[i * 3 + 2] * dt;
        sv[i * 3] *= 1 - dt * 5;
        sv[i * 3 + 1] *= 1 - dt * 5;
      }
      spGeo.attributes.position.needsUpdate = true;
      spMat.opacity = Math.max(0, 1 - t / (LIFE + 0.1));
      return t < LIFE + 0.1;
    },
    dispose() {
      scene.remove(holder);
      geo.dispose();
      mat.dispose();
      spGeo.dispose();
      spMat.dispose();
    },
  };
  return vfx;
}

/** Gelombang kejut di tanah (ultimate melee, ledakan ranjau). */
export function createShockwave(scene: THREE.Scene, position: THREE.Vector3, opts: { radius?: number; color?: THREE.ColorRepresentation; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 5;
  const color = new THREE.Color(opts.color ?? "#93c5fd");
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);
  const ringGeo = new THREE.RingGeometry(0.8, 1, 72);
  const discGeo = new THREE.CircleGeometry(1, 48);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const discMat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.4 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  const disc = new THREE.Mesh(discGeo, discMat);
  ring.rotation.x = disc.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  disc.position.y = 0.06;
  group.add(ring, disc);
  // Debu & serpihan terlempar.
  const N = opts.low ? 40 : 110;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 4 + Math.random() * 6;
    vel.set([Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s], i * 3);
    pos.set([Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4], i * 3);
  }
  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const ptsMat = new THREE.PointsMaterial({ size: 0.14, map: softTexture(), color: color.clone().lerp(new THREE.Color("#ffffff"), 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(ptsGeo, ptsMat);
  pts.frustumCulled = false;
  group.add(pts);
  const light = opts.low ? null : new THREE.PointLight(color, 40, R * 2.5, 1.6);
  if (light) {
    light.position.y = 0.8;
    group.add(light);
  }
  let t = 0;
  const vfx: Vfx = {
    darken: 0,
    shake: 1,
    update(dt) {
      t += dt;
      const k = t / 0.75;
      ring.scale.setScalar(0.3 + ease(k) * R);
      ringMat.opacity = Math.max(0, 1 - k);
      disc.scale.setScalar(0.3 + ease(k * 1.4) * R * 0.9);
      discMat.opacity = Math.max(0, 0.45 * (1 - k * 1.5));
      for (let i = 0; i < N; i++) {
        const o = i * 3;
        vel[o + 1] -= 12 * dt;
        pos[o] += vel[o] * dt;
        pos[o + 1] = Math.max(0.05, pos[o + 1] + vel[o + 1] * dt);
        pos[o + 2] += vel[o + 2] * dt;
      }
      ptsGeo.attributes.position.needsUpdate = true;
      ptsMat.opacity = Math.max(0, 1 - k);
      if (light) light.intensity = 40 * Math.exp(-t * 6);
      (vfx as { shake: number }).shake = Math.max(0, 1 - t / 0.4);
      return k < 1;
    },
    dispose() {
      scene.remove(group);
      ringGeo.dispose();
      discGeo.dispose();
      ringMat.dispose();
      discMat.dispose();
      ptsGeo.dispose();
      ptsMat.dispose();
    },
  };
  return vfx;
}

/** Pilar energi raksasa dari langit (ultimate mage) — lingkungan gelap & getar kuat. */
export function createEnergyPillar(scene: THREE.Scene, position: THREE.Vector3, opts: { radius?: number; low?: boolean } = {}): Vfx {
  const R = opts.radius ?? 2.6;
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);
  const H = 16;
  const outerGeo = new THREE.CylinderGeometry(1, 1, H, 32, 1, true);
  const innerGeo = new THREE.CylinderGeometry(0.35, 0.35, H, 16, 1, true);
  const outerMat = new THREE.MeshBasicMaterial({ color: "#7c3aed", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const innerMat = new THREE.MeshBasicMaterial({ color: "#f5d0fe", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  const inner = new THREE.Mesh(innerGeo, innerMat);
  outer.position.y = inner.position.y = H / 2;
  group.add(outer, inner);
  const aura = createDarkAuraExplosion(scene, position.clone().setY(position.y + 0.8), { groundY: position.y, low: opts.low, scale: 1.6 });
  const wave = createShockwave(scene, position, { radius: R * 1.6, color: "#a855f7", low: opts.low });
  let t = 0;
  const vfx: Vfx = {
    darken: 1,
    shake: 1,
    update(dt) {
      t += dt;
      const grow = ease(t / 0.18);
      const fade = Math.max(0, 1 - Math.max(0, t - 0.35) / 0.8);
      outer.scale.set(R * (0.2 + grow * 0.8) * (1 + Math.sin(t * 40) * 0.04), 1, R * (0.2 + grow * 0.8));
      inner.scale.set(1 + grow, 1, 1 + grow);
      outerMat.opacity = 0.55 * fade;
      innerMat.opacity = fade;
      outer.rotation.y += dt * 3;
      const a = aura.update(dt);
      const w = wave.update(dt);
      (vfx as { darken: number }).darken = Math.max(aura.darken, t < 0.1 ? 1 : Math.max(0, 1 - (t - 0.1) / 1.1));
      (vfx as { shake: number }).shake = Math.max(aura.shake, w ? wave.shake : 0, t < 0.5 ? 1 : 0);
      return a || w || t < 1.2;
    },
    dispose() {
      scene.remove(group);
      outerGeo.dispose();
      innerGeo.dispose();
      outerMat.dispose();
      innerMat.dispose();
      aura.dispose();
      wave.dispose();
    },
  };
  return vfx;
}
