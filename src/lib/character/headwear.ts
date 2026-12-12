/**
 * Rambut tambahan & penutup kepala buatan sendiri (geometri procedural, tanpa aset luar).
 *
 * Semua bentuk dibuat di "ruang tengkorak": satuan = jari-jari tengkorak, x = samping, y = atas,
 * z = depan, titik (0,0,0) = pusat tengkorak. modular.ts menghitung matriks ruang ini → ruang tulang
 * Head, lalu memasang hasilnya sebagai anak tulang Head (ikut gerak kepala).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Piece = {
  geo: THREE.BufferGeometry;
  kind: "hair" | "cloth" | "trim" | "gold" | "gem";
  /** Rambut berkilau lembut (roughness rendah) — gaya pita berlapis. */
  gloss?: boolean;
  /** Rambut panjang berayun: bagian di bawah tinggi `top` (ruang tengkorak) ikut bergerak. */
  sway?: { top: number };
};
/** Tinggi mata di ruang tengkorak (dipakai supaya tidak menutupi wajah). */
export interface SkullInfo {
  eyeY: number;
  eyeZ: number;
  /** Permukaan kepala asli (ruang tengkorak): posisi, normal, segitiga — untuk lapisan rambut yang pas. */
  surface?: { pos: Float32Array; nor: Float32Array; index: number[] };
}

const UP = new THREE.Vector3(0, 1, 0);

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
    return n;
  });
  const out = mergeGeometries(flat, false) ?? flat[0];
  out.computeBoundingSphere();
  return out;
}

/** Tabung meruncing mengikuti kurva (kuncir, ekor rambut). */
function taperTube(points: THREE.Vector3[], r0: number, r1: number, bulge = 0.25): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const T = 20;
  const S = 10;
  const g = new THREE.TubeGeometry(curve, T, 1, S, false);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (S + 1)) / T;
    const c = curve.getPointAt(Math.min(1, t));
    // Membulat di pangkal, meruncing di ujung.
    const r = THREE.MathUtils.lerp(r0, r1, t) * (1 + bulge * Math.sin(Math.PI * Math.min(1, t * 1.6)));
    v.fromBufferAttribute(pos, i).sub(c).setLength(r).add(c);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // Tutup ujung dengan bola kecil.
  const end = new THREE.SphereGeometry(r1 * 1.05, 8, 6).translate(...points[points.length - 1].toArray());
  return merge([g, end]);
}

/** Kerucut menghadap arah `dir` dari permukaan bola berjari-jari `r`. */
function spike(dir: THREE.Vector3, r: number, radius: number, length: number, flat = 1): THREE.BufferGeometry {
  const d = dir.clone().normalize();
  const g = new THREE.ConeGeometry(radius, length, 5, 1).scale(flat, 1, 1).translate(0, length / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  g.applyQuaternion(q);
  return g.translate(d.x * r, d.y * r, d.z * r);
}

// ------------------------------------------------------------------ Rambut
/** Tepi garis rambut per arah (0 = depan): tinggi depan/samping/belakang + poni bergerigi. */
function hairline(o: { front: number; side: number; back: number; bangs?: number }) {
  return (x: number, z: number) => {
    const th = Math.atan2(x, z);
    const c = Math.cos(th);
    // Pelipis tetap tertutup: tepi naik ke dahi hanya di sektor depan (garis rambut melengkung).
    const front = THREE.MathUtils.smoothstep(c, 0.45, 0.97);
    let e = c >= 0 ? THREE.MathUtils.lerp(o.side, o.front, front) : THREE.MathUtils.lerp(o.side, o.back, -c);
    if (o.bangs) e -= o.bangs * front * (0.55 + 0.45 * Math.abs(Math.sin(th * 9)));
    return e;
  };
}

/**
 * Lapisan rambut dari permukaan kepala asli: segitiga di atas garis rambut, digembungkan searah
 * normal (lebih tebal di ubun-ubun). Pasti menempel pas di dahi/pelipis, tidak seperti bola.
 */
function shell(info: SkullInfo, o: { front: number; side: number; back: number; bangs?: number; thick?: number; frontOnly?: boolean; minR?: number }): THREE.BufferGeometry | null {
  const sf = info.surface;
  if (!sf) return null;
  const edge = hairline(o);
  const n = sf.pos.length / 3;
  const pos = new Float32Array(sf.pos);
  const below = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const x = pos[k * 3];
    const z = pos[k * 3 + 2];
    const front = Math.cos(Math.atan2(x, z));
    below[k] = pos[k * 3 + 1] - edge(x, z) + (o.frontOnly && front < 0.35 ? -99 : 0);
  }
  const keep: number[] = [];
  for (let t = 0; t < sf.index.length; t += 3) {
    const tri = [sf.index[t], sf.index[t + 1], sf.index[t + 2]];
    if (tri.some((k) => below[k] >= 0) && tri.every((k) => below[k] > -50)) keep.push(...tri);
  }
  const thick = o.thick ?? 0.07;
  for (let k = 0; k < n; k++) {
    if (below[k] < 0 && below[k] > -50) pos[k * 3 + 1] = edge(pos[k * 3], pos[k * 3 + 2]);
    const y = pos[k * 3 + 1];
    const off = thick * (1 + 0.8 * Math.max(0, y));
    pos[k * 3] += sf.nor[k * 3] * off;
    pos[k * 3 + 1] += sf.nor[k * 3 + 1] * off;
    pos[k * 3 + 2] += sf.nor[k * 3 + 2] * off;
    // Tirai: di bawah ubun-ubun, jari-jari mendatar minimal minR → jatuh lurus menutupi telinga.
    if (o.minR) {
      const x = pos[k * 3];
      const z = pos[k * 3 + 2];
      const h = Math.hypot(x, z / 1.12);
      const want = o.minR * (1 + 0.06 * Math.max(0, -pos[k * 3 + 1]));
      const f = 1 - THREE.MathUtils.smoothstep(pos[k * 3 + 1], 0.1, 0.6);
      if (h > 1e-4 && h < want && f > 0) {
        const sc = THREE.MathUtils.lerp(1, want / h, f);
        pos[k * 3] = x * sc;
        pos[k * 3 + 2] = z * sc;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(sf.nor), 3));
  g.setIndex(keep);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ Helai pita meruncing (Monarch & Empress)
/** Jari-jari kulit kepala per arah (dari permukaan kepala asli, dihaluskan) → akar helai menempel pas. */
function scalpRadius(info: SkullInfo): (th: number, ph: number) => number {
  const NT = 36;
  const NP = 18;
  let grid = new Float32Array(NT * NP);
  const sf = info.surface;
  if (sf) {
    for (let k = 0; k < sf.pos.length; k += 3) {
      const x = sf.pos[k];
      const y = sf.pos[k + 1];
      const z = sf.pos[k + 2];
      const r = Math.hypot(x, y, z);
      if (r < 0.3) continue;
      const ti = Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * NT) % NT;
      const pi = Math.min(NP - 1, Math.floor((Math.acos(THREE.MathUtils.clamp(y / r, -1, 1)) / Math.PI) * NP));
      grid[pi * NT + ti] = Math.max(grid[pi * NT + ti], r);
    }
  }
  // Telinga/hidung diratakan & sel kosong diisi; lalu diburamkan supaya helai tidak patah-patah.
  for (let i = 0; i < grid.length; i++) grid[i] = THREE.MathUtils.clamp(grid[i] || 1.08, 0.98, 1.2);
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(grid.length);
    for (let p = 0; p < NP; p++)
      for (let t = 0; t < NT; t++) {
        let sum = 0;
        for (let dp = -1; dp <= 1; dp++) for (let dt = -1; dt <= 1; dt++) sum += grid[THREE.MathUtils.clamp(p + dp, 0, NP - 1) * NT + ((t + dt + NT) % NT)];
        next[p * NT + t] = sum / 9;
      }
    grid = next;
  }
  return (th, ph) => {
    const tf = ((((th + Math.PI) / (Math.PI * 2)) % 1) + 1) * NT - 0.5;
    const pf = THREE.MathUtils.clamp((ph / Math.PI) * NP - 0.5, 0, NP - 1);
    const t0 = Math.floor(tf);
    const p0 = Math.floor(pf);
    const p1 = Math.min(NP - 1, p0 + 1);
    const g = (p: number, t: number) => grid[p * NT + (t % NT)];
    const { lerp } = THREE.MathUtils;
    return lerp(lerp(g(p0, t0), g(p0, t0 + 1), tf - t0), lerp(g(p1, t0), g(p1, t0 + 1), tf - t0), pf - p0);
  };
}

/**
 * Satu helai rambut: pita melengkung mengikuti CatmullRomCurve3. Pangkal menyempit (tertanam di helai lain),
 * badan melebar, ujung meruncing ke 0. Penampang lensa beralur, selalu rebah menghadap ke luar.
 * `sharp` 1 = meruncing sejak awal (jambul); lebih besar = tetap lebar sampai dekat ujung (rambut panjang).
 */
function ribbon(pts: THREE.Vector3[], width: number, thick: number, sharp = 1.6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const T = 14;
  const S = 12;
  const pos = new Float32Array((T + 1) * S * 3);
  const idx: number[] = [];
  const P = new THREE.Vector3();
  const Tg = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  for (let i = 0; i <= T; i++) {
    const t = i / T;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, Tg);
    // Arah luar: dari pusat kepala; di bawah kepala dari sumbu tegak → pita panjang tidak terpelintir.
    N.set(P.x, Math.max(0, P.y), P.z).normalize();
    N.addScaledVector(Tg, -N.dot(Tg));
    if (N.lengthSq() < 1e-6) N.set(0, 0, 1);
    N.normalize();
    B.crossVectors(Tg, N).normalize();
    const tip = Math.pow(Math.max(0, 1 - Math.pow(t, sharp)), 0.8);
    const root = 0.35 + 0.65 * THREE.MathUtils.smoothstep(t, 0, 0.3);
    const w = (width / 2) * tip * root;
    const h = (thick / 2) * (0.04 + 0.96 * tip) * root;
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      // Sisi luar berselang-seling punggung & alur → terbaca sebagai untaian, bukan pita plastik polos.
      const ridge = sn > 0 ? 1 + (j % 2 ? 0.3 : -0.3) : 0.5;
      const o = (i * S + j) * 3;
      pos[o] = P.x + B.x * c * w + N.x * sn * h * ridge;
      pos[o + 1] = P.y + B.y * c * w + N.y * sn * h * ridge;
      pos[o + 2] = P.z + B.z * c * w + N.z * sn * h * ridge;
    }
  }
  for (let i = 0; i < T; i++)
    for (let j = 0; j < S; j++) {
      const a = i * S + j;
      const b = i * S + ((j + 1) % S);
      idx.push(a, a + S, b, b, a + S, b + S);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Penulis helai dalam koordinat bola kepala: θ = putaran (0 = depan, + = kiri karakter), φ = dari ubun-ubun ke bawah. */
function strandKit(info: SkullInfo) {
  const R = scalpRadius(info);
  const at = (th: number, ph: number, k: number) =>
    new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)).multiplyScalar(R(th, ph) * k);
  /** φ untuk tinggi y (ujung poni sejajar mata). */
  const phiAt = (y: number) => Math.acos(THREE.MathUtils.clamp(y / 1.12, -1, 1));
  return { at, phiAt };
}
/** Acak tetap per indeks, −1..1 (bentuk rambut sama di setiap muat). */
const jit = (i: number, k = 1) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

/** Monarch Messy Spiky Hair: baris helai bertumpuk dari tengkuk ke ubun-ubun, rebah di kepala lalu mencuat di ujung. */
function monarchHair(info: SkullInfo): Piece[] {
  const { at, phiAt } = strandKit(info);
  const e = info.eyeY;
  const geos: THREE.BufferGeometry[] = [];
  const base = shell(info, { front: e + 0.6, side: e + 0.1, back: -0.6, thick: 0.05 });
  if (base) geos.push(base);
  // Baris: [jumlah, φ akar, φ ujung, θ minimum dari depan, angkatan, mencuat di ujung, lebar]
  const rows: [number, number, number, number, number, number, number][] = [
    [7, 1.2, 2.3, 1.95, 1.08, 0.3, 0.52],
    [10, 0.85, 1.9, 1.45, 1.14, 0.34, 0.58],
    [10, 0.42, 1.4, 0.95, 1.2, 0.36, 0.62],
    [9, 0.04, 1.15, 0.4, 1.25, 0.34, 0.66],
  ];
  rows.forEach(([n, p0, p1, gapTh, lift, flick, w], r) => {
    for (let i = 0; i < n; i++) {
      const span = Math.PI * 2 - gapTh * 2;
      const th = gapTh + ((i + 0.5 + jit(i, r + 2) * 0.25) / n) * span;
      const dir = th < Math.PI ? 1 : -1; // menyapu ke belakang dari tiap sisi
      const sweep = dir * (0.16 + Math.abs(jit(i, r + 9)) * 0.16);
      const end = p1 + jit(i, r + 5) * 0.14;
      const tip = at(th + sweep * 1.4, end, lift + flick);
      tip.y += 0.06 + flick * 0.25;
      geos.push(
        ribbon([at(th, p0, 1), at(th + sweep * 0.2, THREE.MathUtils.lerp(p0, end, 0.35), lift + 0.03), at(th + sweep * 0.7, THREE.MathUtils.lerp(p0, end, 0.75), lift + 0.04), tip], w, 0.17),
      );
    }
  });
  // Poni (9): akar di ubun-ubun depan, menyapu miring menutupi dahi, ujung tepat di atas mata.
  for (let i = 0; i < 9; i++) {
    const s = i / 4 - 1;
    const th = s * 0.95;
    const sweep = (i % 3 === 1 ? -0.16 : 0.24) + jit(i, 4) * 0.08;
    const tip = phiAt(e + 0.2 - Math.abs(s) * 0.12 + jit(i, 2) * 0.1);
    const k = 1.1 + (i % 2) * 0.05;
    geos.push(ribbon([at(th * 0.45, 0.22, 1.08), at(th * 0.85, 0.62, k + 0.1), at(th + sweep * 0.4, (0.62 + tip) / 2 + 0.1, k + 0.07), at(th + sweep, tip, k)], 0.46, 0.15));
  }
  // Jambul pusaran (4): melengkung naik lalu jatuh ke arah berbeda → siluet atas tidak rata.
  for (const [th, end, up] of [[0.6, 0.95, 1.52], [-0.9, 1.0, 1.5], [2.3, 0.9, 1.52], [-2.5, 1.0, 1.5]]) {
    geos.push(ribbon([at(th + 2.6, 0.1, 1.1), at(th, 0.14, 1.3), at(th, end * 0.6, up - 0.06), at(th + 0.25, end, up)], 0.44, 0.17));
  }
  // Satu helai melintang di atas poni.
  geos.push(ribbon([at(0.15, 0.2, 1.15), at(-0.05, 0.6, 1.32), at(-0.35, 0.95, 1.32), at(-0.75, 1.2, 1.26)], 0.34, 0.14));
  // Jambang runcing di depan telinga.
  for (const sd of [-1, 1]) {
    geos.push(ribbon([at(sd * 1.3, 0.8, 1.04), at(sd * 1.28, 1.2, 1.12), at(sd * 1.24, phiAt(e - 0.2), 1.08), at(sd * 1.12, phiAt(e - 0.6), 1.04)], 0.36, 0.12));
    geos.push(ribbon([at(sd * 1.1, 0.65, 1.05), at(sd * 1.14, 1.05, 1.17), at(sd * 1.16, phiAt(e - 0.28), 1.12)], 0.34, 0.12));
  }
  return [{ geo: merge(geos), kind: "hair", gloss: true }];
}

/** Empress Long Layered Hair: helai lebar dari belahan tengah, menyelimuti kepala lalu menjuntai sampai punggung. */
function empressHair(info: SkullInfo): Piece[] {
  const { at, phiAt } = strandKit(info);
  const e = info.eyeY;
  const geos: THREE.BufferGeometry[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const base = shell(info, { front: e + 0.62, side: e, back: -0.7, thick: 0.05 });
  if (base) geos.push(base);
  /** Juntaian di bawah kepala: rebah mengikuti tengkuk → pundak → punggung. */
  const hang = (th: number, out: number, len: number): THREE.Vector3[] => {
    const x = Math.sin(th);
    const z = Math.min(Math.cos(th) * 1.1, -0.35);
    return [
      V(x * (1.12 + out), e - 1.2, z * (1 + out) - 0.05),
      V(x * (1.12 + out), e - 2.0, Math.min(z, -0.8) - 0.55 - out),
      V(x * (1.18 + out), e - 2.0 - len * 0.5, Math.min(z, -0.9) - 1.0 - out),
      V(x * (1.12 + out), e - 2.0 - len, Math.min(z, -0.9) - 1.1 - out),
    ];
  };
  // Lapisan dalam (7): mengisi celah di belakang leher.
  for (let j = 0; j < 7; j++) {
    const th = Math.PI + (j / 6 - 0.5) * 2.5;
    geos.push(ribbon([at(th, 0.9, 1), at(th, 1.5, 1.08), ...hang(th, 0, 2.0 + jit(j, 3) * 0.3)], 0.66, 0.16, 4));
  }
  // Lapisan luar (16): dari belahan tengah, melengkung di sisi kepala, lalu jatuh ke punggung.
  for (const sd of [-1, 1])
    for (let k = 0; k < 8; k++) {
      const f = k / 7;
      const th = sd * THREE.MathUtils.lerp(1.62, 2.95, f);
      // Akar berderet di garis belahan: depan → belakang ubun-ubun.
      const p = THREE.MathUtils.lerp(0.5, -0.45, f);
      const root = at(p >= 0 ? sd * 0.08 : Math.PI - sd * 0.08, Math.abs(p), 1.14);
      const lift = 1.12 + (k % 2) * 0.05 + (sd > 0 ? 0.025 : 0);
      geos.push(ribbon([root, at(th * THREE.MathUtils.lerp(0.55, 0.95, f), THREE.MathUtils.lerp(0.55, 0.6, f), lift + 0.07), at(th * THREE.MathUtils.lerp(0.85, 1, f), 1.0, lift + 0.05), at(th, 1.45, lift), ...hang(th, 0.08 + (k % 2) * 0.07 + (sd > 0 ? 0.03 : 0), 2.3 + jit(k, sd + 4) * 0.35)], 0.6, 0.17, 4));
    }
  // Poni berbulu (8): terbelah di tengah, makin ke tepi makin panjang.
  for (const sd of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const tip = phiAt(e + 0.22 - k * 0.1);
      const th = sd * (0.06 + k * 0.24);
      geos.push(ribbon([at(sd * 0.05, 0.42, 1.06), at(th * 0.8, 0.8, 1.16 + (k % 2) * 0.03), at(th + sd * 0.08, (0.8 + tip) / 2 + 0.08, 1.14), at(th + sd * (k % 2 ? 0.2 : 0.04), tip, 1.1)], 0.36, 0.12, 1.8));
    }
  // Helai hime: membingkai pipi sampai melewati bahu + pendamping lebih pendek.
  for (const sd of [-1, 1]) {
    geos.push(ribbon([at(sd * 0.1, 0.48, 1.06), at(sd * 0.95, 0.88, 1.18), at(sd * 1.2, 1.4, 1.17), V(sd * 1.06, e - 0.9, 0.4), V(sd * 1.0, e - 1.7, 0.55), V(sd * 0.92, e - 2.5, 0.85)], 0.5, 0.15, 3));
    geos.push(ribbon([at(sd * 0.1, 0.44, 1.05), at(sd * 1.1, 0.85, 1.14), at(sd * 1.42, 1.4, 1.14), V(sd * 1.18, e - 0.8, 0.16), V(sd * 1.2, e - 1.5, 0.2)], 0.44, 0.14, 2.4));
  }
  return [{ geo: merge(geos), kind: "hair", gloss: true, sway: { top: e - 0.6 } }];
}

/**
 * Ayunan rambut panjang (di vertex shader): makin jauh di bawah `sway.top` makin ikut berayun, kepala tetap diam.
 * Dorongan ke belakang mengikuti kecepatan kepala. Dipasang di tiap klon model (callback tidak ikut ter-clone).
 */
export function installHairSway(mesh: THREE.Mesh) {
  const sw = mesh.userData.sway as { top: number } | undefined;
  if (!sw) return;
  const uSway = { value: new THREE.Vector3(0, 0, sw.top) };
  (mesh.material as THREE.Material).onBeforeCompile = (shader) => {
    shader.uniforms.uSway = uSway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform vec3 uSway;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      float hd = max(0.0, uSway.z - transformed.y);
      float hb = hd * hd / (hd + 1.2);
      transformed.z -= uSway.x * hb;
      transformed.x += uSway.y * hb;
      transformed.y += abs(uSway.x) * hb * 0.3;`,
    );
  };
  const last = new THREE.Vector3();
  let lastT = -1;
  let swing = 0;
  mesh.onBeforeRender = () => {
    const now = performance.now() / 1000;
    const dt = lastT < 0 ? 0 : now - lastT;
    if (lastT >= 0 && dt < 0.004) return; // bayangan/kamera kedua di frame yang sama
    lastT = now;
    const m = mesh.matrixWorld.elements;
    const speed = dt > 0 && dt < 0.5 ? Math.hypot(m[12] - last.x, m[14] - last.z) / dt : 0;
    last.set(m[12], 0, m[14]);
    swing += (Math.min(1, speed / 3) - swing) * Math.min(1, dt * 5);
    uSway.value.x = swing * (0.4 + Math.sin(now * 8) * 0.07) + Math.max(0, Math.sin(now * 1.6)) * 0.015;
    uSway.value.y = Math.sin(now * 1.3) * 0.015 + Math.sin(now * 6) * 0.04 * swing;
  };
}

/** Gaya rambut cewek procedural memakai lapisan "licin" ini sebagai dasar (bukan rambut cepak). */
const SLICK = (info: SkullInfo) => shell(info, { front: info.eyeY + 0.72, side: info.eyeY + 0.02, back: -0.7, bangs: 0.04, thick: 0.07 });

export function hairPieces(id: string, info: SkullInfo): Piece[] {
  if (id === "monarch") return monarchHair(info);
  if (id === "empress") return empressHair(info);
  const geos: THREE.BufferGeometry[] = [];
  const ties: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry | null) => g && geos.push(g);
  if (id === "ponytail" || id === "pigtails" || id === "braid" || id === "twinbuns" || id === "sidepony") push(SLICK(info));
  if (id === "bob") {
    // Menutup telinga sampai rahang, berponi; ditebalkan supaya bervolume.
    push(shell(info, { front: info.eyeY + 0.45, side: info.eyeY - 0.95, back: -1.2, bangs: 0.16, thick: 0.12, minR: 1.2 }));
  } else if (id === "bangs") {
    push(shell(info, { front: info.eyeY + 0.4, side: info.eyeY + 0.25, back: 0, bangs: 0.14, thick: 0.12, frontOnly: true }));
  } else if (id === "braid") {
    for (let k = 0; k < 11; k++) {
      const t = k / 10;
      const r = THREE.MathUtils.lerp(0.26, 0.13, t);
      geos.push(new THREE.SphereGeometry(r, 10, 8).scale(1.15, 0.9, 1).translate((k % 2 ? 0.07 : -0.07) * (1 - t * 0.5), -0.35 - t * 1.85, -1.12 + t * 0.05));
    }
    ties.push(new THREE.TorusGeometry(0.11, 0.04, 6, 12).rotateX(Math.PI / 2).translate(0, -2.28, -1.07));
  } else if (id === "twinbuns") {
    for (const s of [-1, 1]) {
      const bun = new THREE.IcosahedronGeometry(0.36, 2);
      const p = bun.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        v.multiplyScalar(1 + 0.06 * Math.sin(Math.atan2(v.x, v.z) * 5 + v.y * 9)); // lilitan
        p.setXYZ(i, v.x, v.y, v.z);
      }
      bun.computeVertexNormals();
      geos.push(bun.translate(0.62 * s, 0.98, -0.22));
    }
  } else if (id === "sidepony") {
    geos.push(
      taperTube([new THREE.Vector3(0.8, 0.3, -0.55), new THREE.Vector3(1.2, 0.05, -0.45), new THREE.Vector3(1.3, -0.6, -0.1), new THREE.Vector3(1.15, -1.3, 0.25), new THREE.Vector3(1.0, -1.85, 0.35)], 0.3, 0.08, 0.35),
    );
    ties.push(new THREE.TorusGeometry(0.2, 0.06, 6, 12).rotateY(Math.PI / 2).rotateZ(0.7).translate(0.98, 0.22, -0.55));
  } else if (id === "ponytail") {
    geos.push(
      taperTube([new THREE.Vector3(0, 0.78, -0.7), new THREE.Vector3(0, 1.0, -1.15), new THREE.Vector3(0, 0.6, -1.6), new THREE.Vector3(0, -0.2, -1.78), new THREE.Vector3(0, -1.0, -1.65), new THREE.Vector3(0, -1.6, -1.45)], 0.3, 0.08, 0.4),
    );
    ties.push(new THREE.TorusGeometry(0.22, 0.07, 6, 14).rotateX(0.7).translate(0, 0.86, -0.86));
  } else if (id === "pigtails") {
    for (const s of [-1, 1]) {
      geos.push(
        taperTube([new THREE.Vector3(0.85 * s, 0.35, -0.5), new THREE.Vector3(1.25 * s, 0.2, -0.62), new THREE.Vector3(1.45 * s, -0.4, -0.55), new THREE.Vector3(1.42 * s, -1.1, -0.4), new THREE.Vector3(1.3 * s, -1.6, -0.3)], 0.28, 0.08, 0.35),
      );
      ties.push(new THREE.TorusGeometry(0.2, 0.06, 6, 12).rotateY(Math.PI / 2).rotateZ(0.9 * s).translate(1.12 * s, 0.25, -0.58));
    }
  } else if (id === "mohawk") {
    for (let k = 0; k < 11; k++) {
      const a = THREE.MathUtils.lerp(0.75, -1.9, k / 10); // sudut dari atas: depan → atas → belakang
      const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      const len = 0.42 + Math.sin((k / 10) * Math.PI) * 0.32;
      geos.push(spike(dir, 0.98, 0.26, len, 0.32));
    }
  } else if (id === "spiky") {
    const n = 26;
    for (let i = 0; i < n; i++) {
      // Titik Fibonacci di setengah bola atas; hindari wajah.
      const y = 1 - (i / (n - 1)) * 1.15;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * 2.39996;
      const dir = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
      if (dir.z > 0.35 && dir.y < 0.55) continue;
      if (dir.y < -0.05 && dir.z > -0.3) continue;
      const tilt = dir.clone().add(new THREE.Vector3(0, 0.35, -0.25)).normalize();
      geos.push(spike(tilt, 0.95, 0.24, 0.5 + ((i * 7) % 5) * 0.05));
    }
  } else if (id === "afro") {
    const g = new THREE.IcosahedronGeometry(1, 4);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const brow = info.eyeY + 0.42;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Ikal: tonjolan halus.
      const bump = 1 + 0.045 * Math.sin(v.x * 11) * Math.sin(v.y * 13) * Math.sin(v.z * 12);
      v.set(v.x * 1.38, v.y * 1.22 + 0.3, v.z * 1.32 - 0.14).multiplyScalar(bump);
      // Wajah & telinga bawah: rapat ke tengkorak, garis rambut di atas alis.
      if (v.z > -0.1 && v.y < brow + 0.35) {
        const f = THREE.MathUtils.smoothstep(v.z, -0.1, 0.6);
        const len = v.length();
        v.multiplyScalar(THREE.MathUtils.lerp(1, 1.06 / len, f));
        if (v.z > 0.45 && v.y < brow) v.y = brow;
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    geos.push(g);
  }
  const out: Piece[] = [];
  if (geos.length) out.push({ geo: merge(geos), kind: "hair" });
  if (ties.length) out.push({ geo: merge(ties), kind: "trim" });
  return out;
}

/** Rambut dasar dari kit Quaternius untuk gaya procedural (supaya garis rambut tetap rapi). */
export const HAIR_BASE: Record<string, string | null> = {
  ponytail: null,
  pigtails: null,
  braid: null,
  twinbuns: null,
  sidepony: null,
  bob: null,
  bangs: "long",
  mohawk: "buzz",
  spiky: "buzz",
  afro: "buzz",
  monarch: null,
  empress: null,
};

// ------------------------------------------------------------------ Penutup kepala
/**
 * Bagian dalam topi sebagai tudung bola: rambut di dalam sudut `polar` (dari atas, setelah
 * kemiringan `tilt`) yang lebih jauh dari `r` ditarik ke `r` supaya tidak tembus.
 */
export interface Cap {
  r: number;
  polar: number;
  tilt: number;
}

export function headwearPieces(id: string, info: SkullInfo): { pieces: Piece[]; cap: Cap | null } {
  const tiltBack = (g: THREE.BufferGeometry, a: number) => g.rotateX(-a);
  if (id === "beanie") {
    // Dipakai agak ke belakang: tepi depan di atas alis, tepi belakang menutup tengkuk.
    const beta = 0.1 * Math.PI;
    const tilt = 0.55;
    const cap = tiltBack(new THREE.SphereGeometry(1.14, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2 + beta).scale(1.02, 1, 1.16).translate(0, 0, 0.05), tilt);
    const rimY = -Math.sin(beta) * 1.14;
    const cuff = tiltBack(new THREE.CylinderGeometry(1.17, 1.18, 0.36, 30, 1, true).scale(1.02, 1, 1.18).translate(0, rimY + 0.17, 0.05), tilt);
    // Rajutan: garis-garis vertikal halus.
    const pos = cap.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.multiplyScalar(1 + 0.012 * Math.sin(Math.atan2(v.x, v.z) * 28));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    cap.computeVertexNormals();
    const pom = tiltBack(new THREE.IcosahedronGeometry(0.3, 2).translate(0, 1.36, 0), tilt);
    // Sedikit lebih rendah dari tepi kupluk: rambut di bawah tepi ikut dirapatkan.
    return { pieces: [{ geo: merge([cap, cuff]), kind: "cloth" }, { geo: pom, kind: "trim" }], cap: { r: 1.06, polar: Math.PI / 2 + beta + 0.2, tilt } };
  }
  if (id === "wizard") {
    const base = 0.34;
    const H = 2.5;
    const brim = new THREE.CylinderGeometry(1.75, 1.8, 0.05, 36, 1).translate(0, base, 0);
    const cone = new THREE.ConeGeometry(1.2, H, 28, 10, true).scale(1, 1, 1.1).translate(0, base + H / 2, 0.04);
    const pos = cone.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = Math.max(0, (v.y - base) / H);
      v.z -= t * t * 1.1; // ujung melengkung ke belakang
      v.x += Math.sin(t * 3) * t * 0.15;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    cone.computeVertexNormals();
    const band = new THREE.CylinderGeometry(1.19, 1.2, 0.24, 28, 1, true).scale(1, 1, 1.1).translate(0, base + 0.13, 0.04);
    const hat = [brim, cone, band].map((g) => tiltBack(g, 0.16));
    return {
      pieces: [
        { geo: merge([hat[0], hat[1]]), kind: "cloth" },
        { geo: hat[2], kind: "gold" },
      ],
      cap: { r: 1.05, polar: 0.55 * Math.PI, tilt: 0.16 },
    };
  }
  if (id === "headband") {
    const y = info.eyeY + 0.5;
    // Kepala lebih panjang ke depan daripada bola → ikat kepala lonjong, sedikit maju.
    const band = tiltBack(new THREE.TorusGeometry(1.1, 0.085, 8, 44).rotateX(Math.PI / 2).scale(1.02, 1.6, 1.16).translate(0, y, 0.1), 0.12);
    const tails = [-1, 1].map((s) =>
      tiltBack(
        new THREE.BoxGeometry(0.16, 0.62, 0.03)
          .translate(0, -0.3, 0)
          .rotateZ(0.32 * s)
          .rotateX(0.35)
          .translate(0.1 * s, y + 0.02, -1.15),
        0.12,
      ),
    );
    return { pieces: [{ geo: merge([band, ...tails]), kind: "cloth" }], cap: null };
  }
  if (id === "crown") {
    const y = 0.72;
    const ring = new THREE.CylinderGeometry(1.02, 0.95, 0.32, 12, 1, true).translate(0, y, 0);
    const spikes: THREE.BufferGeometry[] = [];
    const gems: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const x = Math.sin(a) * 1.0;
      const z = Math.cos(a) * 1.0;
      spikes.push(new THREE.ConeGeometry(0.15, 0.45, 4).translate(x, y + 0.38, z));
      spikes.push(new THREE.SphereGeometry(0.06, 6, 4).translate(x, y + 0.63, z));
      if (k % 2 === 0) gems.push(new THREE.OctahedronGeometry(0.1, 0).translate(Math.sin(a) * 1.04, y, Math.cos(a) * 1.04));
    }
    return {
      pieces: [
        { geo: tiltBack(merge([ring, ...spikes]), 0.12), kind: "gold" },
        { geo: tiltBack(merge(gems), 0.12), kind: "gem" },
      ],
      cap: null,
    };
  }
  return { pieces: [], cap: null };
}

/** Warna bawaan bagian kain bila warna kain = "asli"/"varian". */
export const HEADWEAR_COLOR: Record<string, string> = {
  beanie: "#8a3b34",
  wizard: "#3e2f7a",
  headband: "#c0392b",
  crown: "#e0b84a",
};
