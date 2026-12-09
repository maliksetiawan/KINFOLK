/**
 * Rambut tambahan & penutup kepala buatan sendiri (geometri procedural, tanpa aset luar).
 *
 * Semua bentuk dibuat di "ruang tengkorak": satuan = jari-jari tengkorak, x = samping, y = atas,
 * z = depan, titik (0,0,0) = pusat tengkorak. modular.ts menghitung matriks ruang ini → ruang tulang
 * Head, lalu memasang hasilnya sebagai anak tulang Head (ikut gerak kepala).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Piece = { geo: THREE.BufferGeometry; kind: "hair" | "cloth" | "trim" | "gold" | "gem" };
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

/** Gaya rambut cewek procedural memakai lapisan "licin" ini sebagai dasar (bukan rambut cepak). */
const SLICK = (info: SkullInfo) => shell(info, { front: info.eyeY + 0.72, side: info.eyeY + 0.02, back: -0.7, bangs: 0.04, thick: 0.07 });

export function hairPieces(id: string, info: SkullInfo): Piece[] {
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
