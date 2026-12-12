/**
 * Kota Kerajaan Benteng Sanctuary (peta Sanctuary Plaza) — gaya kota benteng Eropa abad ke-16.
 *
 * - Tembok batu oktagonal bergigi benteng, 8 menara pengawas, 4 gatehouse berjeruji besi + obor + panji KINFOLK
 *   di titik jalan menembus tembok.
 * - Lantai kota 100% batu (cobblestone + ubin jalan utama); rumput hanya di luar tembok.
 * - Bangunan Tudor 2–3 lantai yang detail: lantai dasar batu di atas fondasi, lantai atas plester menjorok
 *   0,25 m (jettying) dengan korbel kayu miring, rangka balok kayu (vertikal/horizontal/diagonal), atap pelana
 *   curam bertekstur genteng dengan overhang & bargeboard, dormer, cerobong batu berasap, jendela berbingkai kayu
 *   berkaca hangat, pintu berbingkai lengkung batu + undakan + lentera besi. Termasuk tavern berpapan nama gantung,
 *   menara jam, dan barak penjaga.
 * - Kastil Kerajaan (distrik utara): keep, sayap, menara bulat & persegi beratap kerucut runcing, menara agung,
 *   jembatan penghubung antar-menara, jendela gothic tinggi, panji.
 *
 * Tata letak DETERMINISTIK: lot bangunan di grid blok kota (bukan Math.random). Semua InstancedMesh per jenis
 * bagian (balok, jendela, korbel…) → ringan walau ±30 bangunan.
 */
import * as THREE from "three";

/** Jari-jari luar (sudut) tembok oktagonal & apothem (jarak ke sisi). Sisi datar menghadap utara/selatan/timur/barat. */
export const CITADEL_R = 84;
export const CITADEL_APOTHEM = CITADEL_R * Math.cos(Math.PI / 8);
/** Jarak "oktagon" dari pusat kota (nilai = apothem oktagon yang melewati titik). */
export const octDist = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) / Math.SQRT2);
/** Kastil Kerajaan (distrik utara), menghadap selatan ke alun-alun. */
export const CASTLE = { x: -6, z: -54, w: 34, d: 22 };
/** Barak penjaga & menara jam (koordinat tetap). */
const BARRACKS = { x: -52, z: -30, w: 16, d: 8 };
const CLOCKTOWER = { x: 32, z: -26 };

export interface CitadelCtx {
  root: THREE.Group;
  heightAt: (x: number, z: number) => number;
  block: (x: number, z: number, r: number) => void;
  blockers: THREE.Object3D[];
  low: boolean;
  canvasTexture: (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;
  disposables: { dispose(): void }[];
  updaters: ((dt: number, t: number) => void)[];
  center: { x: number; z: number; plazaR: number };
  roads: THREE.Vector2[][];
  /** Tempat yang sudah terisi (hall, market, forge, kios…) — lot bangunan dijauhkan. */
  reserved: { x: number; z: number; r: number }[];
}

export interface Citadel {
  gates: { x: number; z: number; nx: number; nz: number }[];
  /** Titik di depan pintu bangunan (dunia) — tujuan jalan-jalan warga. */
  doors: { x: number; z: number }[];
  castleStairs: { x: number; z: number };
  barracks: { x: number; z: number };
  /**
   * Tangga/undakan yang bisa dipijak (dunia): pusat, arah dari ujung bawah → atas, setengah panjang & lebar,
   * tinggi ujung bawah & atas (absolut). Dipakai walkHeight di world.ts.
   */
  stairs: Stair[];
}

export interface Stair {
  cx: number;
  cz: number;
  dx: number;
  dz: number;
  half: number;
  halfW: number;
  h0: number;
  h1: number;
}

interface House {
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  floors: number;
  roof: 0 | 1 | 2;
  plaster: 0 | 1;
  kind: "house" | "tavern" | "barracks";
}

export function buildCitadel(ctx: CitadelCtx): Citadel {
  const { root, heightAt, block, disposables, updaters, low } = ctx;
  const C = ctx.center;
  const own = <T extends { dispose(): void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const yAxis = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(yAxis, ry), new THREE.Vector3(sx, sy, sz));
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true, blocker = false) => {
    if (!list.length) return null;
    own(geo);
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.castShadow = shadow && !low;
    m.receiveShadow = true;
    root.add(m);
    if (blocker) ctx.blockers.push(m);
    return m;
  };
  const unitBox = () => new THREE.BoxGeometry(1, 1, 1);
  const blockLine = (ax: number, az: number, bx: number, bz: number, r: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (r * 1.2)));
    for (let i = 0; i <= n; i++) block(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r);
  };
  const blockRect = (x: number, z: number, w: number, d: number, yaw: number) => {
    const r = Math.min(w, d) / 2;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const nx = Math.max(1, Math.round(w / (r * 1.3)));
    const nz = Math.max(1, Math.round(d / (r * 1.3)));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const lx = -w / 2 + r + ((w - 2 * r) * i) / Math.max(1, nx - 1);
        const lz = -d / 2 + r + ((d - 2 * r) * j) / Math.max(1, nz - 1);
        block(x + lx * c + lz * s, z - lx * s + lz * c, r);
      }
  };
  const floorY = heightAt(C.x, C.z);
  /**
   * Level tanah kota (dataran rata). Pusat alun-alun dihitung "jalan" (sedikit cekung −0,12 m), jadi ambil yang
   * tertinggi dari beberapa titik dataran supaya lantai batu tidak tenggelam di bawah tanah.
   */
  const cityY = Math.max(floorY, heightAt(C.x + 30, C.z + 30), heightAt(C.x - 30, C.z - 30), heightAt(C.x + 30, C.z - 30));
  /** Tekstur kanvas berulang (wrap). */
  const tiled = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rx = 1, ry = 1) => {
    const t = own(ctx.canvasTexture(w, h, draw));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    return t;
  };
  let seed = 1234567;
  const sr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // ---------------------------------------------------------------- Material (palet hangat & realistis, bukan warna mainan)
  const ashlarTex = tiled(256, 256, (g) => {
    g.fillStyle = "#8f877a";
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? 32 : 0;
      for (let col = -1; col < 5; col++) {
        const v = 132 + Math.floor(sr() * 34);
        g.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
        g.fillRect(col * 64 + off + 2, row * 32 + 2, 60, 28);
      }
    }
  });
  const stone = own(new THREE.MeshStandardMaterial({ map: ashlarTex, roughness: 0.88 }));
  const stoneDark = own(new THREE.MeshStandardMaterial({ color: "#6e675c", roughness: 0.9 }));
  const plinthMat = own(new THREE.MeshStandardMaterial({ color: "#6b645a", roughness: 0.92 }));
  const plasterA = own(new THREE.MeshStandardMaterial({ color: "#c8bfb0", roughness: 0.92 }));
  const plasterB = own(new THREE.MeshStandardMaterial({ color: "#a89f91", roughness: 0.92 }));
  const timber = own(new THREE.MeshStandardMaterial({ color: "#3b2314", roughness: 0.85 }));
  const roofTex = (base: string, line: string) =>
    tiled(
      128,
      128,
      (g) => {
        g.fillStyle = base;
        g.fillRect(0, 0, 128, 128);
        for (let row = 0; row < 8; row++) {
          const y = row * 16;
          g.fillStyle = line;
          g.fillRect(0, y + 13, 128, 3);
          for (let i = 0; i < 9; i++) {
            const x = i * 16 + (row % 2 ? 8 : 0);
            g.fillRect(x, y, 2, 14);
            g.fillStyle = `rgba(255,255,255,${0.02 + sr() * 0.05})`;
            g.fillRect(x + 2, y, 13, 6);
            g.fillStyle = line;
          }
        }
      },
      3,
      3,
    );
  const roofMats = [
    own(new THREE.MeshStandardMaterial({ map: roofTex("#7c3f2c", "#4a2418"), roughness: 0.82 })),
    own(new THREE.MeshStandardMaterial({ map: roofTex("#3a414a", "#22272d"), roughness: 0.7, metalness: 0.08 })),
    own(new THREE.MeshStandardMaterial({ map: roofTex("#523828", "#2e1f15"), roughness: 0.9 })),
  ];
  const iron = own(new THREE.MeshStandardMaterial({ color: "#2f3136", roughness: 0.45, metalness: 0.85 }));
  const woodMat = own(new THREE.MeshStandardMaterial({ color: "#5a3c24", roughness: 0.88 }));
  const glass = own(new THREE.MeshStandardMaterial({ color: "#ffd98a", emissive: "#ffb347", emissiveIntensity: 1.5, roughness: 0.3, toneMapped: false }));
  const gold = own(new THREE.MeshStandardMaterial({ color: "#c9a043", roughness: 0.35, metalness: 0.85 }));
  const flameMat = own(new THREE.MeshBasicMaterial({ color: "#ffa53a", toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  const bannerTex = own(
    ctx.canvasTexture(256, 640, (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 640);
      grd.addColorStop(0, "#1e3a8a");
      grd.addColorStop(1, "#0b1a44");
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 640);
      g.strokeStyle = "#e8b94a";
      g.lineWidth = 10;
      g.strokeRect(14, 14, 228, 600);
      g.fillStyle = "#e8b94a";
      g.beginPath();
      g.arc(128, 150, 58, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#13286a";
      g.beginPath();
      g.arc(150, 136, 52, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e8b94a";
      g.font = "700 46px Georgia, serif";
      g.textAlign = "center";
      "KINFOLK".split("").forEach((ch, i) => g.fillText(ch, 128, 270 + i * 50));
    }),
  );
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  const bannerMat = own(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.85, side: THREE.DoubleSide }));
  const wave = { value: 0 };
  bannerMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWave = wave;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWave;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float k = 1.0 - uv.y;
        transformed.z += sin(uWave * 2.4 + position.y * 2.2 + position.x * 3.0) * 0.18 * (0.35 + k);`,
      );
  };
  updaters.push((_, t) => {
    wave.value = t;
    flameMat.opacity = 0.85 + Math.sin(t * 13) * 0.1;
    glass.emissiveIntensity = 1.4 + Math.sin(t * 0.7) * 0.08;
  });
  const banners: THREE.Matrix4[] = [];
  const flames: THREE.Matrix4[] = [];
  const sconces: THREE.Matrix4[] = [];

  // ---------------------------------------------------------------- Lantai kota: cobblestone abu-abu tua 100% di dalam tembok
  {
    const tex = tiled(512, 512, (g) => {
      g.fillStyle = "#56524c";
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 1500; i++) {
        const v = 96 + Math.floor(sr() * 48);
        g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
        g.beginPath();
        g.ellipse(sr() * 512, sr() * 512, 8 + sr() * 9, 7 + sr() * 7, sr() * 3, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(30,26,22,0.55)";
        g.lineWidth = 2;
        g.stroke();
      }
    });
    const R = CITADEL_R - 1.2;
    const shape = new THREE.Shape(
      Array.from({ length: 8 }, (_, k) => {
        const a = Math.PI / 8 + (k * Math.PI) / 4;
        return new THREE.Vector2(Math.cos(a) * R, -Math.sin(a) * R);
      }),
    );
    const geo = own(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2));
    // UV dunia: 1 ulangan tekstur tiap 7 m.
    const pos = geo.getAttribute("position");
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 7, pos.getZ(i) / 7);
    tex.repeat.set(1, 1);
    // Urutan titik bentuk searah jarum jam → normal menghadap bawah setelah diputar; DoubleSide supaya tetap terlihat.
    const mat = own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
    const floor = new THREE.Mesh(geo, mat);
    floor.position.set(C.x, cityY + 0.012, C.z);
    floor.receiveShadow = true;
    root.add(floor);
  }

  // ---------------------------------------------------------------- Titik gerbang = jalan menembus tembok
  const A = CITADEL_APOTHEM;
  const gates: Citadel["gates"] = [];
  for (const line of ctx.roads) {
    const first = line[0];
    if (!first || octDist(first.x - C.x, first.y - C.z) >= A) continue;
    for (let i = 1; i < line.length; i++) {
      const p = line[i];
      if (octDist(p.x - C.x, p.y - C.z) < A) continue;
      const ang = Math.round(Math.atan2(p.y - C.z, p.x - C.x) / (Math.PI / 4)) * (Math.PI / 4);
      const nx = Math.cos(ang);
      const nz = Math.sin(ang);
      const along = -(p.x - C.x) * nz + (p.y - C.z) * nx;
      const gx = C.x + nx * A - nz * along;
      const gz = C.z + nz * A + nx * along;
      if (!gates.some((g) => Math.hypot(g.x - gx, g.z - gz) < 20)) gates.push({ x: gx, z: gz, nx, nz });
      break;
    }
  }
  // Hanya gerbang SELATAN (menghadap jalan utama ke alun-alun) yang terbuka; gerbang UTARA (di belakang kastil)
  // ditiadakan (tembok utuh); gerbang lain berdiri tapi tertutup jeruji besi (tidak bisa dilewati).
  const openGate = gates.reduce<(typeof gates)[number] | null>((b, g) => (!b || g.nz > b.nz ? g : b), null);
  const northGate = gates.reduce<(typeof gates)[number] | null>((b, g) => (!b || g.nz < b.nz ? g : b), null);
  if (northGate && northGate !== openGate && northGate.nz < -0.5) gates.splice(gates.indexOf(northGate), 1);
  const nearGate = (x: number, z: number, r: number) => gates.some((g) => Math.hypot(g.x - x, g.z - z) < r);

  // ---------------------------------------------------------------- Tembok oktagonal + gigi benteng + menara sudut
  {
    const walls: THREE.Matrix4[] = [];
    const plinths: THREE.Matrix4[] = [];
    const merlons: THREE.Matrix4[] = [];
    const H = 8;
    const T = 2.6;
    const corners = Array.from({ length: 8 }, (_, k) => {
      const a = Math.PI / 8 + (k * Math.PI) / 4;
      return { x: C.x + Math.cos(a) * CITADEL_R, z: C.z + Math.sin(a) * CITADEL_R };
    });
    for (let k = 0; k < 8; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 8];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const N = Math.ceil(len / 2);
      let runStart = -1;
      const flush = (i0: number, i1: number) => {
        if (i1 <= i0) return;
        const t0 = i0 / N;
        const t1 = i1 / N;
        const mx = a.x + (b.x - a.x) * ((t0 + t1) / 2);
        const mz = a.z + (b.z - a.z) * ((t0 + t1) / 2);
        const l = len * (t1 - t0);
        walls.push(M(mx, floorY + 0.8 + H / 2, mz, yaw, T, H, l));
        plinths.push(M(mx, floorY + 0.4, mz, yaw, T + 1.2, 0.8, l + 0.4));
        const n = Math.floor(l / 1.6);
        for (let m = 0; m < n; m++) {
          const tt = t0 + ((t1 - t0) * (m + 0.5)) / n;
          const x = a.x + (b.x - a.x) * tt;
          const z = a.z + (b.z - a.z) * tt;
          for (const side of [-1, 1]) {
            const ox = Math.cos(yaw) * side * (T / 2 - 0.25);
            const oz = -Math.sin(yaw) * side * (T / 2 - 0.25);
            merlons.push(M(x + ox, floorY + 0.8 + H + 0.45, z + oz, yaw, 0.5, 0.9, 0.8));
          }
        }
        blockLine(a.x + (b.x - a.x) * t0, a.z + (b.z - a.z) * t0, a.x + (b.x - a.x) * t1, a.z + (b.z - a.z) * t1, 1.6);
      };
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const open = nearGate(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 7.5) || i === N;
        if (!open && runStart < 0) runStart = i;
        if (open && runStart >= 0) {
          flush(runStart, i);
          runStart = -1;
        }
      }
    }
    instanced(unitBox(), stone, walls, true, true);
    instanced(unitBox(), plinthMat, plinths);
    instanced(unitBox(), stoneDark, merlons);
    const towers: THREE.Matrix4[] = [];
    const rings: THREE.Matrix4[] = [];
    const roofs: THREE.Matrix4[] = [];
    const tPlinth: THREE.Matrix4[] = [];
    for (const c of corners) {
      towers.push(M(c.x, floorY + 0.8 + 8, c.z, 0, 4.2, 16, 4.2));
      tPlinth.push(M(c.x, floorY + 0.45, c.z, 0, 5.2, 0.9, 5.2));
      rings.push(M(c.x, floorY + 0.8 + 16.6, c.z, 0, 4.7, 1.2, 4.7));
      roofs.push(M(c.x, floorY + 0.8 + 20.4, c.z, 0, 5, 6.4, 5));
      block(c.x, c.z, 4.6);
      banners.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x - (c.x - C.x) * 0.06, floorY + 11, c.z - (c.z - C.z) * 0.06), new THREE.Quaternion().setFromAxisAngle(yAxis, Math.atan2(C.x - c.x, C.z - c.z)), new THREE.Vector3(1.6, 4, 1)));
    }
    instanced(new THREE.CylinderGeometry(1, 1.08, 1, 16), stone, towers, true, true);
    instanced(new THREE.CylinderGeometry(1, 1, 1, 16), stoneDark, rings);
    instanced(new THREE.CylinderGeometry(1, 1, 1, 16), plinthMat, tPlinth);
    instanced(new THREE.ConeGeometry(1, 1, 16), roofMats[1], roofs);
  }

  // ---------------------------------------------------------------- Gatehouse
  {
    const gTowers: THREE.Matrix4[] = [];
    const gTops: THREE.Matrix4[] = [];
    const lintels: THREE.Matrix4[] = [];
    const bars: THREE.Matrix4[] = [];
    const gPlinths: THREE.Matrix4[] = [];
    for (const g of gates) {
      const tx = -g.nz;
      const tz = g.nx;
      const yaw = Math.atan2(g.nx, g.nz);
      for (const sg of [-1, 1]) {
        const x = g.x + tx * 6.6 * sg;
        const z = g.z + tz * 6.6 * sg;
        gTowers.push(M(x, floorY + 0.8 + 7.5, z, yaw, 5.4, 15, 5.4));
        gPlinths.push(M(x, floorY + 0.45, z, yaw, 6.4, 0.9, 6.4));
        gTops.push(M(x, floorY + 0.8 + 15.6, z, yaw + Math.PI / 4, 4.6, 2.4, 4.6));
        blockRect(x, z, 5.6, 5.6, yaw);
        for (const face of [-1, 1]) {
          const sx = x - tx * 2.85 * sg + g.nx * face * 2.9;
          const sz = z - tz * 2.85 * sg + g.nz * face * 2.9;
          sconces.push(M(sx, floorY + 4.6, sz, yaw, 0.2, 0.7, 0.2));
          flames.push(M(sx, floorY + 5.2, sz, yaw, 0.28, 0.55, 0.28));
        }
        banners.push(M(x + g.nx * 2.75, floorY + 9.2, z + g.nz * 2.75, yaw, 1.6, 4.2, 1));
      }
      // Balok lengkung MELINTANG di atas bukaan (sumbu x lokal = arah tembok), menyambung kedua menara.
      lintels.push(M(g.x, floorY + 0.8 + 9.8, g.z, yaw, 8.4, 3.6, 3));
      const open = g === openGate;
      // Jeruji besi (portcullis): terbuka = terangkat ke balok; tertutup = turun penuh ke tanah.
      const barBottom = open ? 6.0 : 0;
      const barTop = 8.0;
      const barH = barTop - barBottom;
      for (let i = -3; i <= 3; i++) bars.push(M(g.x + tx * i * 1.05, floorY + 0.8 + barBottom + barH / 2, g.z + tz * i * 1.05, yaw, 0.16, barH, 0.16));
      for (let y = barBottom + 0.5; y < barTop; y += 1.2) bars.push(M(g.x, floorY + 0.8 + y, g.z, yaw, 7.6, 0.14, 0.14));
      if (!open) blockLine(g.x - tx * 4, g.z - tz * 4, g.x + tx * 4, g.z + tz * 4, 1.2);
    }
    instanced(unitBox(), stone, gTowers, true, true);
    instanced(unitBox(), plinthMat, gPlinths);
    instanced(new THREE.ConeGeometry(1, 1, 4), roofMats[1], gTops);
    instanced(unitBox(), stone, lintels, true, true);
    instanced(unitBox(), iron, bars);
  }

  // ---------------------------------------------------------------- Ubin batu jalan utama + lampu lentera jalan
  {
    const slabs: THREE.Matrix4[] = [];
    const lampPosts: THREE.Matrix4[] = [];
    const lampHeads: THREE.Matrix4[] = [];
    for (const line of ctx.roads) {
      const first = line[0];
      if (!first || octDist(first.x - C.x, first.y - C.z) >= A) continue;
      let acc = 0;
      let lampAcc = 6;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1];
        const b = line[i];
        const da = octDist(a.x - C.x, a.y - C.z);
        if (da > A + 6) break;
        // Jalan ke gerbang tertutup/ditiadakan berhenti di dalam tembok.
        if (da > A - 2 && !(openGate && Math.hypot(a.x - openGate.x, a.y - openGate.z) < 14)) break;
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        acc += seg;
        lampAcc += seg;
        if (Math.hypot(a.x - C.x, a.y - C.z) < C.plazaR + 1.5) continue;
        if (acc < 1.8) continue;
        acc = 0;
        const yaw = Math.atan2(b.x - a.x, b.y - a.y);
        // Ubin tipis (tebal 4 cm) tepat di atas lantai kota — kaki tidak tenggelam.
        slabs.push(M(a.x, cityY + 0.022, a.y, yaw, 6.2, 0.04, 2.3));
        if (lampAcc > 14 && da < A - 6) {
          lampAcc = 0;
          for (const sg of [-1, 1]) {
            const lx = a.x + Math.cos(yaw) * 4 * sg;
            const lz = a.y - Math.sin(yaw) * 4 * sg;
            lampPosts.push(M(lx, heightAt(lx, lz) + 1.75, lz, 0, 0.08, 3.5, 0.08));
            lampHeads.push(M(lx, heightAt(lx, lz) + 3.65, lz, Math.PI / 4, 0.3, 0.4, 0.3));
            block(lx, lz, 0.25);
          }
        }
      }
    }
    // Ubin persegi panjang (flagstone) lebih gelap — membedakan jalan utama dari cobblestone kota.
    const flagTex = tiled(256, 256, (g) => {
      g.fillStyle = "#3f3b36";
      g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 3; col++) {
          const v = 88 + Math.floor(sr() * 30);
          g.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
          g.fillRect(col * 86 + (row % 2 ? 40 : 0) - 20 + 3, row * 64 + 3, 80, 58);
        }
    });
    const slabGeo = unitBox();
    const uv = slabGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 0.8);
    const road = instanced(slabGeo, own(new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.85 })), slabs, false);
    if (road) road.receiveShadow = true;
    instanced(new THREE.CylinderGeometry(1, 1.3, 1, 6), iron, lampPosts);
    instanced(new THREE.OctahedronGeometry(1), glass, lampHeads, false);
  }

  // ---------------------------------------------------------------- Kastil Kerajaan (distrik utara)
  const castleStairs = { x: CASTLE.x, z: CASTLE.z + CASTLE.d / 2 + 6.5 };
  const stairs: Stair[] = [];
  {
    const cx = CASTLE.x;
    const cz = CASTLE.z;
    const W = CASTLE.w;
    const D = CASTLE.d;
    const g = new THREE.Group();
    g.position.set(cx, floorY, cz);
    root.add(g);
    ctx.blockers.push(g);
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      own(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = !low;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const crenels: THREE.Matrix4[] = [];
    const crenelate = (x0: number, x1: number, z0: number, z1: number, y: number) => {
      for (let x = x0 + 0.5; x <= x1 - 0.5; x += 1.5) for (const z of [z0, z1]) crenels.push(M(cx + x, floorY + y, cz + z, 0, 0.6, 1, 0.6));
      for (let z = z0 + 1.5; z <= z1 - 1.5; z += 1.5) for (const x of [x0, x1]) crenels.push(M(cx + x, floorY + y, cz + z, 0, 0.6, 1, 0.6));
    };
    const gothic: THREE.Matrix4[] = [];
    const gothicTops: THREE.Matrix4[] = [];
    const gothicWin = (x: number, y: number, z: number, ry: number, h = 3.2) => {
      gothic.push(M(cx + x, floorY + y, cz + z, ry, 0.95, h, 0.12));
      gothicTops.push(M(cx + x, floorY + y + h / 2 + 0.35, cz + z, ry, 0.48, 0.7, 0.08));
    };
    // Fondasi & tangga lebar.
    part(new THREE.BoxGeometry(W + 6, 1.4, D + 6), plinthMat, 0, 0.7, 0);
    for (let i = 0; i < 7; i++) part(new THREE.BoxGeometry(12 - i * 0.4, 0.2, 1.1), stone, 0, 0.1 + i * 0.2, D / 2 + 3 + 6.6 - i * 1.0);
    // Tangga bisa dipijak: tanjakan 0 → 1,4 m (sesuai 7 undakan) dari kaki tangga ke fondasi kastil.
    {
      const zLow = D / 2 + 3 + 6.6 + 0.55;
      const zHigh = D / 2 + 3 + 6.6 - 6 * 1.0 - 0.55;
      stairs.push({ cx: cx, cz: cz + (zLow + zHigh) / 2, dx: 0, dz: -1, half: (zLow - zHigh) / 2, halfW: 5, h0: floorY, h1: floorY + 1.4 });
      // Pelataran datar di atas fondasi depan (sampai pintu) — tidak jatuh ke dalam fondasi setelah undakan teratas.
      const zDoor = D / 2 + 0.6;
      stairs.push({ cx: cx, cz: cz + (zHigh + zDoor) / 2, dx: 0, dz: -1, half: (zHigh - zDoor) / 2 + 0.05, halfW: (W + 6) / 2, h0: floorY + 1.4, h1: floorY + 1.4 });
    }
    // Keep utama + sayap kiri & kanan.
    part(new THREE.BoxGeometry(18, 16, 14), stone, 0, 1.4 + 8, -1);
    crenelate(-9, 9, -8, 6, 1.4 + 16.5);
    for (const sx of [-1, 1]) {
      part(new THREE.BoxGeometry(8, 11, 18), stone, sx * 13, 1.4 + 5.5, 0);
      crenelate(sx * 13 - 4, sx * 13 + 4, -9, 9, 1.4 + 11.5);
      for (const z of [-5, 0, 5]) gothicWin(sx * 17.06, 1.4 + 6, z, Math.PI / 2);
      gothicWin(sx * 13 + 1.5, 1.4 + 6, 9.06, 0);
      gothicWin(sx * 13 - 1.5, 1.4 + 6, 9.06, 0);
    }
    // Fasad depan: dua menara bulat pengapit pintu besar + jendela gothic tinggi.
    for (const sx of [-1, 1]) {
      part(new THREE.CylinderGeometry(3.2, 3.4, 22, 20), stone, sx * 5.5, 1.4 + 11, D / 2 - 1.2);
      part(new THREE.CylinderGeometry(3.6, 3.6, 1.2, 20), stoneDark, sx * 5.5, 1.4 + 22.4, D / 2 - 1.2);
      part(new THREE.ConeGeometry(3.7, 9, 20), roofMats[1], sx * 5.5, 1.4 + 27.5, D / 2 - 1.2);
      part(new THREE.ConeGeometry(0.15, 2.4, 6), gold, sx * 5.5, 1.4 + 33.2, D / 2 - 1.2);
      gothicWin(sx * 5.5, 1.4 + 13, D / 2 + 2.05, 0, 2.6);
      banners.push(M(cx + sx * 5.5, floorY + 1.4 + 8, cz + D / 2 + 2.2, 0, 1.8, 5, 1));
    }
    part(new THREE.BoxGeometry(5, 8, 0.5), woodMat, 0, 1.4 + 4, 6.05);
    part(new THREE.BoxGeometry(4.2, 7, 0.1), glass, 0, 1.4 + 3.6, 6.35);
    part(new THREE.TorusGeometry(2.6, 0.4, 8, 20, Math.PI), stone, 0, 1.4 + 8, 6.2);
    for (const x of [-6.5, -2.2, 2.2, 6.5]) gothicWin(x, 1.4 + 11.5, 6.06, 0, 3.6);
    // 4 menara sudut bulat dengan atap kerucut runcing berlapis.
    const corners: [number, number][] = [
      [-W / 2, -D / 2],
      [W / 2, -D / 2],
      [-W / 2, D / 2],
      [W / 2, D / 2],
    ];
    for (const [x, z] of corners) {
      part(new THREE.CylinderGeometry(3.5, 3.8, 24, 20), stone, x, 1.4 + 12, z);
      part(new THREE.CylinderGeometry(4.0, 4.0, 1.2, 20), stoneDark, x, 1.4 + 24.4, z);
      part(new THREE.ConeGeometry(4.1, 5, 20), roofMats[1], x, 1.4 + 27.5, z);
      part(new THREE.ConeGeometry(2.4, 6, 20), roofMats[1], x, 1.4 + 32.5, z);
      part(new THREE.ConeGeometry(0.14, 2.2, 6), gold, x, 1.4 + 36.6, z);
      gothicWin(x + Math.sign(x) * 0.1, 1.4 + 15, z + Math.sign(z) * 3.6, 0, 2.4);
    }
    // Menara agung (persegi) di belakang keep + jembatan penghubung ke menara sudut belakang.
    part(new THREE.BoxGeometry(9, 32, 9), stone, 0, 1.4 + 16, -6);
    part(new THREE.ConeGeometry(7.2, 12, 4), roofMats[1], 0, 1.4 + 38, -6, Math.PI / 4);
    part(new THREE.ConeGeometry(0.2, 3, 6), gold, 0, 1.4 + 45.5, -6);
    crenelate(-4.5, 4.5, -10.5, -1.5, 1.4 + 32.5);
    for (const sx of [-1, 1]) {
      gothicWin(sx * 4.56, 1.4 + 24, -6, Math.PI / 2, 4);
      // Jembatan tertutup (jalan penghubung) dari menara agung ke menara sudut belakang.
      const bx0 = sx * 4.5;
      const bx1 = sx * (W / 2 - 3.5);
      part(new THREE.BoxGeometry(Math.abs(bx1 - bx0), 2.6, 3), stone, (bx0 + bx1) / 2, 1.4 + 20, -D / 2 + 0.2);
      part(new THREE.BoxGeometry(Math.abs(bx1 - bx0), 0.5, 3.4), roofMats[1], (bx0 + bx1) / 2, 1.4 + 21.55, -D / 2 + 0.2);
      for (let k = 0; k < 3; k++) gothicWin((bx0 * (2 - k) + bx1 * (k + 1)) / 3, 1.4 + 20, -D / 2 + 1.76, 0, 1.2);
    }
    gothicWin(0, 1.4 + 26, -1.44, 0, 4.4);
    instanced(unitBox(), stoneDark, crenels);
    instanced(unitBox(), glass, gothic, false);
    instanced(new THREE.OctahedronGeometry(1), glass, gothicTops, false);
    blockRect(cx, cz, W + 7, D + 7, 0);
  }

  // ---------------------------------------------------------------- Lot bangunan (grid blok kota, deterministik)
  const roadDist = (x: number, z: number) => {
    let best = Infinity;
    for (const line of ctx.roads)
      for (const p of line) {
        const d = Math.hypot(p.x - x, p.y - z);
        if (d < best) best = d;
      }
    return best;
  };
  const nearestRoad = (x: number, z: number) => {
    let best = { x, z, d: Infinity };
    for (const line of ctx.roads)
      for (const p of line) {
        const d = Math.hypot(p.x - x, p.y - z);
        if (d < best.d) best = { x: p.x, z: p.y, d };
      }
    return best;
  };
  const houses: House[] = [];
  // Barak penjaga (fondasi panjang, menghadap jalan).
  houses.push({ x: C.x + BARRACKS.x, z: C.z + BARRACKS.z, yaw: 0, w: BARRACKS.w, d: BARRACKS.d, floors: 2, roof: 1, plaster: 1, kind: "barracks" });
  {
    const STEP = 11;
    const lots: { x: number; z: number; d: number }[] = [];
    for (let gx = -6; gx <= 6; gx++)
      for (let gz = -6; gz <= 6; gz++) {
        const lx = gx * STEP + (gz % 2 ? 2.5 : 0);
        const lz = gz * STEP;
        const x = C.x + lx;
        const z = C.z + lz;
        if (octDist(lx, lz) > A - 9.5) continue;
        if (Math.hypot(lx, lz) < C.plazaR + 9) continue;
        if (roadDist(x, z) < 8) continue;
        if (ctx.reserved.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 5)) continue;
        if (Math.abs(x - (C.x + CASTLE.x)) < CASTLE.w / 2 + 9 && Math.abs(z - (C.z + CASTLE.z)) < CASTLE.d / 2 + 11) continue;
        if (Math.abs(x - (C.x + BARRACKS.x)) < BARRACKS.w / 2 + 6 && Math.abs(z - (C.z + BARRACKS.z)) < BARRACKS.d / 2 + 6) continue;
        if (Math.hypot(x - (C.x + CLOCKTOWER.x), z - (C.z + CLOCKTOWER.z)) < 10) continue;
        if (nearGate(x, z, 16)) continue;
        lots.push({ x, z, d: Math.hypot(lx, lz) });
      }
    // Paling dekat pusat lebih dulu (blok inti padat), maksimal 32 rumah + barak + menara jam.
    lots.sort((a, b) => a.d - b.d);
    let tavernDone = false;
    lots.slice(0, 32).forEach((l, i) => {
      const nr = nearestRoad(l.x, l.z);
      const yaw = Math.round(Math.atan2(nr.x - l.x, nr.z - l.z) / (Math.PI / 2)) * (Math.PI / 2);
      const kind: House["kind"] = !tavernDone ? "tavern" : "house";
      tavernDone = true;
      houses.push({
        x: l.x,
        z: l.z,
        yaw,
        w: kind === "tavern" ? 9.4 : 7 + (i % 3) * 0.6,
        d: kind === "tavern" ? 7.6 : 6.2 + (i % 2) * 0.8,
        floors: kind === "tavern" ? 3 : i % 4 === 0 ? 3 : 2,
        roof: (i % 3) as 0 | 1 | 2,
        plaster: (i % 2) as 0 | 1,
        kind,
      });
    });
  }

  // ---------------------------------------------------------------- Bangunan Tudor (semua bagian instanced)
  const doors: { x: number; z: number }[] = [];
  const smokeEmitters: THREE.Vector3[] = [];
  {
    const P = {
      plinth: [] as THREE.Matrix4[],
      ground: [] as THREE.Matrix4[],
      upperA: [] as THREE.Matrix4[],
      upperB: [] as THREE.Matrix4[],
      upperStone: [] as THREE.Matrix4[],
      beams: [] as THREE.Matrix4[],
      corbels: [] as THREE.Matrix4[],
      roofs: [[], [], []] as THREE.Matrix4[][],
      gableA: [] as THREE.Matrix4[],
      gableB: [] as THREE.Matrix4[],
      barge: [] as THREE.Matrix4[],
      dormer: [] as THREE.Matrix4[],
      dormerRoof: [[], [], []] as THREE.Matrix4[][],
      chimney: [] as THREE.Matrix4[],
      chimneyCap: [] as THREE.Matrix4[],
      frames: [] as THREE.Matrix4[],
      panes: [] as THREE.Matrix4[],
      sills: [] as THREE.Matrix4[],
      jambs: [] as THREE.Matrix4[],
      arches: [] as THREE.Matrix4[],
      doorLeaf: [] as THREE.Matrix4[],
      steps: [] as THREE.Matrix4[],
      lampBr: [] as THREE.Matrix4[],
      lamps: [] as THREE.Matrix4[],
      barrels: [] as THREE.Matrix4[],
      crates: [] as THREE.Matrix4[],
    };
    for (const h of houses) {
      const y0 = heightAt(h.x, h.z);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(yAxis, h.yaw);
      /** Matriks dari koordinat lokal rumah (depan = +Z lokal). */
      const L = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, qLocal?: THREE.Quaternion) => {
        const p = new THREE.Vector3(lx, ly, lz).applyQuaternion(qYaw).add(new THREE.Vector3(h.x, y0, h.z));
        const q = qLocal ? qYaw.clone().multiply(qLocal) : qYaw;
        return new THREE.Matrix4().compose(p, q, new THREE.Vector3(sx, sy, sz));
      };
      const world = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyQuaternion(qYaw).add(new THREE.Vector3(h.x, 0, h.z));
      const PL = 0.4;
      const G = 3.0;
      const F = 2.7;
      const stoneUpper = h.kind === "barracks";
      P.plinth.push(L(0, PL / 2, 0, h.w + 0.6, PL, h.d + 0.6));
      P.ground.push(L(0, PL + G / 2, 0, h.w, G, h.d));
      // Lantai atas: menjorok 0,25 m tiap lantai (jettying) + korbel kayu miring di bawah tonjolan.
      for (let f = 1; f < h.floors; f++) {
        const wf = h.w + 0.5 * f;
        const df = h.d + 0.5 * f;
        const yb = PL + G + F * (f - 1);
        (stoneUpper ? P.upperStone : h.plaster ? P.upperB : P.upperA).push(L(0, yb + F / 2, 0, wf, F, df));
        if (stoneUpper) continue;
        // Rangka balok kayu di muka depan & belakang.
        for (const side of [-1, 1]) {
          const zf = side * (df / 2 + 0.04);
          const posts = Math.max(4, Math.round(wf / 1.25));
          const xs: number[] = [];
          for (let k = 0; k <= posts; k++) xs.push(-wf / 2 + 0.08 + ((wf - 0.16) * k) / posts);
          for (const x of xs) P.beams.push(L(x, yb + F / 2, zf, 0.16, F, 0.1));
          for (const yy of [yb + 0.08, yb + 1.0, yb + F - 0.08]) P.beams.push(L(0, yy, zf, wf, 0.16, 0.1));
          // Silang diagonal di panel tanpa jendela (panel tepi & tengah).
          for (let k = 0; k < posts; k++) {
            const xa = xs[k];
            const xb = xs[k + 1];
            const xm = (xa + xb) / 2;
            const winHere = Math.abs(Math.abs(xm) - wf * 0.3) < 0.7;
            if (winHere) continue;
            const pw = xb - xa;
            const ph = 0.92;
            const len = Math.hypot(pw, ph);
            const ang = Math.atan2(ph, pw);
            for (const sgn of [-1, 1]) P.beams.push(L(xm, yb + 0.08 + ph / 2, zf, len, 0.12, 0.08, new THREE.Quaternion().setFromAxisAngle(zAxis, sgn * ang)));
          }
          // Korbel di bawah tonjolan.
          const dPrev = h.d + 0.5 * (f - 1);
          for (const x of xs.filter((_, k) => k % 2 === 0)) P.corbels.push(L(x, yb - 0.22, side * (dPrev / 2 + 0.12), 0.14, 0.55, 0.14, new THREE.Quaternion().setFromAxisAngle(xAxis, -side * 0.6)));
        }
        // Rangka sisi: tiang sudut & balok.
        for (const sx of [-1, 1]) {
          const xf = sx * (wf / 2 + 0.04);
          for (const z of [-df / 2 + 0.1, 0, df / 2 - 0.1]) P.beams.push(L(xf, yb + F / 2, z, 0.1, F, 0.16));
          for (const yy of [yb + 0.08, yb + F - 0.08]) P.beams.push(L(xf, yy, 0, 0.1, 0.16, df));
        }
      }
      // Atap pelana curam (bubungan sepanjang lebar) dengan overhang, gable berplester & bargeboard.
      const ft = h.floors - 1;
      const wt = h.w + 0.5 * ft;
      const dt = h.d + 0.5 * ft;
      const top = PL + G + F * ft;
      const rise = (dt / 2) * 1.15;
      const th = Math.atan2(rise, dt / 2);
      const eave = 0.6;
      const runOut = dt / 2 + eave;
      const slopeLen = runOut / Math.cos(th);
      const roofLen = wt + 0.9;
      for (const side of [-1, 1]) {
        const zc = side * (runOut / 2);
        const yc = top + rise - (runOut / 2) * Math.tan(th) + 0.1;
        const q = new THREE.Quaternion().setFromAxisAngle(xAxis, side * th);
        P.roofs[h.roof].push(L(0, yc, zc, roofLen, 0.2, slopeLen, q));
        // Bargeboard (lis kayu ukir) di kedua ujung gable.
        for (const ex of [-1, 1]) P.barge.push(L(ex * (roofLen / 2 + 0.02), yc - 0.06, zc, 0.08, 0.34, slopeLen, q));
      }
      for (const ex of [-1, 1]) {
        (h.plaster ? P.gableB : P.gableA).push(L(ex * (wt / 2), top, 0, 0.22, rise, dt));
        // Tiang & balok kayu di gable.
        P.beams.push(L(ex * (wt / 2 + 0.12), top + rise * 0.45, 0, 0.1, rise * 0.9, 0.16));
        P.beams.push(L(ex * (wt / 2 + 0.12), top + 0.08, 0, 0.1, 0.16, dt));
      }
      // Dormer di lereng depan (1–2).
      const dormers = wt > 8.5 ? [-wt * 0.22, wt * 0.22] : [0];
      for (const dx of dormers) {
        const zz = dt / 4 + 0.15;
        const ys = top + rise * (1 - (dt / 4) / (dt / 2));
        P.dormer.push(L(dx, ys + 0.55, zz, 1.3, 1.3, 1.5));
        P.dormerRoof[h.roof].push(L(dx, ys + 1.2, zz + 0.05, 1.7, 0.85, 1.7));
        P.frames.push(L(dx, ys + 0.55, zz + 0.77, 0.9, 0.95, 0.08));
        P.panes.push(L(dx, ys + 0.55, zz + 0.8, 0.66, 0.72, 0.05));
      }
      // Cerobong batu berasap.
      const chX = wt / 2 - 1.1;
      const chZ = -dt / 4;
      const chH = rise * (1 - Math.abs(chZ) / (dt / 2)) + 1.5;
      P.chimney.push(L(chX, top + chH / 2, chZ, 0.85, chH, 0.85));
      P.chimneyCap.push(L(chX, top + chH + 0.1, chZ, 1.05, 0.2, 1.05));
      smokeEmitters.push(world(chX, chZ).setY(y0 + top + chH + 0.3));
      // Jendela berbingkai kayu & kaca hangat.
      const win = (lx: number, ly: number, lz: number, side: number) => {
        P.frames.push(L(lx, ly, lz, 1.05, 1.3, 0.12));
        P.panes.push(L(lx, ly, lz + side * 0.04, 0.82, 1.05, 0.06));
        P.sills.push(L(lx, ly - 0.72, lz + side * 0.08, 1.25, 0.1, 0.28));
      };
      for (const side of [-1, 1]) {
        for (const lx of [-h.w * 0.3, h.w * 0.3]) win(lx, PL + 1.65, side * (h.d / 2 + 0.03), side);
        for (let f = 1; f < h.floors; f++) {
          const wf = h.w + 0.5 * f;
          const df = h.d + 0.5 * f;
          for (const lx of [-wf * 0.3, wf * 0.3]) win(lx, PL + G + F * (f - 1) + 1.45, side * (df / 2 + 0.06), side);
        }
      }
      // Pintu berbingkai lengkung batu, undakan & lentera besi gantung.
      const dz = h.d / 2;
      for (const sx of [-1, 1]) P.jambs.push(L(sx * 0.82, PL + 1.15, dz + 0.1, 0.32, 2.3, 0.36));
      P.arches.push(L(0, PL + 2.3, dz + 0.1, 0.82, 0.82, 1));
      P.doorLeaf.push(L(0, PL + 1.15, dz + 0.04, 1.32, 2.3, 0.1));
      P.steps.push(L(0, 0.12, dz + 0.55, 1.9, 0.24, 0.8));
      {
        const sc = world(0, dz + 0.55);
        stairs.push({ cx: sc.x, cz: sc.z, dx: -Math.sin(h.yaw), dz: -Math.cos(h.yaw), half: 0.4, halfW: 0.95, h0: y0 + 0.24, h1: y0 + 0.24 });
      }
      P.lampBr.push(L(1.32, PL + 2.55, dz + 0.24, 0.5, 0.06, 0.06));
      P.lamps.push(L(1.5, PL + 2.3, dz + 0.42, 0.24, 0.34, 0.24));
      const front = world(0, dz + 2.4);
      doors.push({ x: front.x, z: front.z });
      // Tong & peti di gang samping (rumah ganjil).
      if (houses.indexOf(h) % 2 === 1) {
        P.barrels.push(L(h.w / 2 + 0.75, 0.45, h.d * 0.2, 0.42, 0.9, 0.42));
        P.barrels.push(L(h.w / 2 + 0.75, 0.45, h.d * 0.2 - 0.95, 0.42, 0.9, 0.42));
        P.crates.push(L(h.w / 2 + 0.75, 0.35, -h.d * 0.2, 0.7, 0.7, 0.7));
      }
      blockRect(h.x, h.z, h.w + 0.8, h.d + 0.8, h.yaw);
      // Tavern: papan nama gantung + barak: panji & rak senjata.
      if (h.kind === "tavern") {
        const sign = new THREE.Mesh(
          own(new THREE.BoxGeometry(1.6, 1.0, 0.08)),
          own(
            new THREE.MeshStandardMaterial({
              map: (() => {
                const t = own(
                  ctx.canvasTexture(512, 320, (g) => {
                    g.fillStyle = "#3b2314";
                    g.fillRect(0, 0, 512, 320);
                    g.strokeStyle = "#c9a043";
                    g.lineWidth = 12;
                    g.strokeRect(10, 10, 492, 300);
                    g.fillStyle = "#e8c66a";
                    g.font = "700 64px Georgia, serif";
                    g.textAlign = "center";
                    g.fillText("THE GILDED", 256, 130);
                    g.fillText("GRIFFIN", 256, 205);
                    g.font = "500 34px Georgia, serif";
                    g.fillText("~ Tavern & Inn ~", 256, 270);
                  }),
                );
                t.colorSpace = THREE.SRGBColorSpace;
                return t;
              })(),
              roughness: 0.8,
            }),
          ),
        );
        sign.applyMatrix4(L(-h.w / 2 + 0.2, PL + G + 0.9, h.d / 2 + 1.25, 1, 1, 1));
        root.add(sign);
        P.lampBr.push(L(-h.w / 2 + 0.2, PL + G + 1.5, h.d / 2 + 0.7, 0.08, 0.08, 1.3));
      }
      if (h.kind === "barracks") {
        for (const sx of [-1, 1]) banners.push(L(sx * 4.5, PL + G + 1.2, h.d / 2 + 0.3, 1.5, 3.6, 1));
      }
    }
    instanced(unitBox(), plinthMat, P.plinth);
    instanced(unitBox(), stone, P.ground, true, true);
    instanced(unitBox(), plasterA, P.upperA, true, true);
    instanced(unitBox(), plasterB, P.upperB, true, true);
    instanced(unitBox(), stone, P.upperStone, true, true);
    instanced(unitBox(), timber, P.beams, false);
    instanced(unitBox(), timber, P.corbels, false);
    P.roofs.forEach((list, i) => instanced(unitBox(), roofMats[i], list, true, true));
    const gable = (() => {
      const tri = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
      return new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
    })();
    instanced(gable, plasterA, P.gableA);
    instanced(gable.clone(), plasterB, P.gableB);
    instanced(unitBox(), timber, P.barge, false);
    instanced(unitBox(), plasterA, P.dormer);
    const dormerRoof = (() => {
      const tri = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
      return new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
    })();
    P.dormerRoof.forEach((list, i) => instanced(dormerRoof.clone(), roofMats[i], list));
    own(dormerRoof);
    instanced(unitBox(), stone, P.chimney);
    instanced(unitBox(), stoneDark, P.chimneyCap);
    instanced(unitBox(), timber, P.frames, false);
    instanced(unitBox(), glass, P.panes, false);
    instanced(unitBox(), stoneDark, P.sills, false);
    instanced(unitBox(), stone, P.jambs, false);
    instanced(new THREE.TorusGeometry(1, 0.22, 6, 14, Math.PI), stone, P.arches, false);
    instanced(unitBox(), woodMat, P.doorLeaf, false);
    instanced(unitBox(), stoneDark, P.steps);
    instanced(unitBox(), iron, P.lampBr, false);
    instanced(unitBox(), glass, P.lamps, false);
    instanced(new THREE.CylinderGeometry(1, 0.88, 1, 12), woodMat, P.barrels);
    instanced(unitBox(), woodMat, P.crates);
  }

  // ---------------------------------------------------------------- Menara jam (distrik timur laut)
  {
    const x = C.x + CLOCKTOWER.x;
    const z = C.z + CLOCKTOWER.z;
    const y = heightAt(x, z);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, ry = 0) => {
      own(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.rotation.y = ry;
      m.castShadow = !low;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(7.4, 0.8, 7.4), plinthMat, x, y + 0.4, z);
    add(new THREE.BoxGeometry(6, 20, 6), stone, x, y + 0.8 + 10, z);
    add(new THREE.BoxGeometry(6.6, 0.7, 6.6), stoneDark, x, y + 21.1, z);
    const clockTex = own(
      ctx.canvasTexture(256, 256, (g) => {
        g.fillStyle = "#e9e1cc";
        g.beginPath();
        g.arc(128, 128, 120, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#3b2314";
        g.lineWidth = 10;
        g.stroke();
        g.fillStyle = "#3b2314";
        g.font = "700 28px Georgia, serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        ["XII", "III", "VI", "IX"].forEach((n, i) => {
          const a = (i / 4) * Math.PI * 2 - Math.PI / 2;
          g.fillText(n, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
        });
      }),
    );
    clockTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = own(new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5, emissive: "#3a2a10", emissiveIntensity: 0.4 }));
    const hands: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const fx = x + Math.sin(a) * 3.04;
      const fz = z + Math.cos(a) * 3.04;
      const face = add(new THREE.CircleGeometry(2.2, 32), faceMat, fx, y + 16, fz, a);
      face.castShadow = false;
      for (const len of [1.5, 1.05]) {
        const hand = add(new THREE.BoxGeometry(0.12, len, 0.04).translate(0, len / 2, 0), iron, x + Math.sin(a) * 3.1, y + 16, z + Math.cos(a) * 3.1, a);
        hands.push(hand);
      }
    }
    // Belfry terbuka (4 pilar) + atap piramida slate + finial emas.
    for (const [dx, dz] of [
      [-2.6, -2.6],
      [2.6, -2.6],
      [-2.6, 2.6],
      [2.6, 2.6],
    ] as [number, number][])
      add(new THREE.BoxGeometry(0.8, 4, 0.8), stone, x + dx, y + 23.5, z + dz);
    add(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 12), gold, x, y + 23, z);
    add(new THREE.BoxGeometry(6.6, 0.6, 6.6), stoneDark, x, y + 25.8, z);
    add(new THREE.ConeGeometry(5, 8, 4), roofMats[1], x, y + 30.1, z, Math.PI / 4);
    add(new THREE.ConeGeometry(0.18, 2.4, 6), gold, x, y + 35.3, z);
    blockRect(x, z, 7.6, 7.6, 0);
    updaters.push((_, t) => {
      // Jarum jam berputar pelan (jam dunia game).
      hands.forEach((hnd, i) => {
        hnd.rotation.z = -(i % 2 === 0 ? t * 0.05 : t * 0.6);
      });
    });
  }

  // ---------------------------------------------------------------- Asap cerobong (partikel ringan, naik & memudar)
  if (!low && smokeEmitters.length) {
    const PER = 5;
    const N = smokeEmitters.length * PER;
    const pos = new Float32Array(N * 3);
    const seed2 = new Float32Array(N);
    for (let i = 0; i < N; i++) seed2[i] = (i * 0.618) % 1;
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = own(new THREE.PointsMaterial({ color: "#d8d2c8", size: 1.1, transparent: true, opacity: 0.22, depthWrite: false }));
    root.add(new THREE.Points(geo, mat));
    updaters.push((_, t) => {
      for (let i = 0; i < N; i++) {
        const e = smokeEmitters[Math.floor(i / PER)];
        const life = (t * 0.18 + seed2[i]) % 1;
        pos[i * 3] = e.x + Math.sin(t * 0.6 + i) * 0.3 + life * 1.6;
        pos[i * 3 + 1] = e.y + life * 6;
        pos[i * 3 + 2] = e.z + Math.cos(t * 0.5 + i) * 0.3;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  // ---------------------------------------------------------------- Properti kota: sumur batu, kereta kuda kayu
  {
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      own(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = !low;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };
    for (const wa of WELLS) {
      const wx = C.x + wa.x;
      const wz = C.z + wa.z;
      const wy = heightAt(wx, wz);
      add(new THREE.CylinderGeometry(1.3, 1.4, 1, 16, 1, true), stone, wx, wy + 0.5, wz);
      add(new THREE.CylinderGeometry(1.2, 1.2, 0.1, 16), own(new THREE.MeshStandardMaterial({ color: "#1e4d5c", roughness: 0.1 })), wx, wy + 0.6, wz);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.18, 2.6, 0.18), woodMat, wx + sx * 1.2, wy + 1.3, wz);
      add(new THREE.BoxGeometry(2.6, 0.12, 0.12), woodMat, wx, wy + 2.5, wz);
      add(new THREE.ConeGeometry(1.9, 1.1, 4), roofMats[2], wx, wy + 3.1, wz, Math.PI / 4);
      block(wx, wz, 1.6);
    }
    for (const c of CARTS) {
      const x = C.x + c.x;
      const z = C.z + c.z;
      const y = heightAt(x, z);
      add(new THREE.BoxGeometry(2.6, 0.7, 1.5), woodMat, x, y + 0.95, z, c.yaw);
      add(new THREE.BoxGeometry(1.4, 0.08, 0.08), woodMat, x + Math.sin(c.yaw) * 2, y + 0.75, z + Math.cos(c.yaw) * 2, c.yaw);
      for (const sx of [-0.9, 0.9]) {
        const wheel = add(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 14), woodMat, x + Math.cos(c.yaw) * sx, y + 0.55, z - Math.sin(c.yaw) * sx, c.yaw);
        wheel.rotation.z = Math.PI / 2;
      }
      // Muatan: tong & peti.
      add(new THREE.CylinderGeometry(0.35, 0.32, 0.7, 10), woodMat, x, y + 1.65, z, c.yaw);
      add(new THREE.BoxGeometry(0.6, 0.5, 0.6), woodMat, x + Math.cos(c.yaw) * 0.7, y + 1.55, z - Math.sin(c.yaw) * 0.7, c.yaw);
      block(x, z, 1.5);
    }
  }

  // Panji, obor (dikumpulkan dari semua bagian).
  const flag = instanced(new THREE.PlaneGeometry(1, 1, 4, 10), bannerMat, banners, false);
  if (flag) flag.renderOrder = 1;
  instanced(new THREE.CylinderGeometry(1, 0.6, 1, 6), iron, sconces);
  instanced(new THREE.ConeGeometry(1, 1, 8), flameMat, flames, false);
  if (!low) {
    for (const g of gates.slice(0, 2)) {
      const l = new THREE.PointLight("#ff9a3c", 8, 14, 1.7);
      l.position.set(g.x - g.nx * 3.5, floorY + 5, g.z - g.nz * 3.5);
      root.add(l);
    }
  }
  return { gates, doors, castleStairs, barracks: { x: C.x + BARRACKS.x, z: C.z + BARRACKS.z + BARRACKS.d / 2 + 2.5 }, stairs };
}

/** Sumur & kereta kayu (relatif pusat kota) — juga dipakai plaza.ts sebagai tempat terisi. */
export const WELLS = [{ x: -15, z: -18 }];
export const CARTS = [
  { x: 30, z: 13, yaw: 0.4 },
  { x: -30, z: 38, yaw: 2.1 },
];
