/**
 * Sanctuary Plaza (zona aman) — pusat Kinfolk Realm.
 *
 *            Papan Panduan Bertarung (utara)
 *                    │
 *  Hall of Memories ─ 🔥 ─ Merchant Market
 *     (barat)        │        (timur)
 *              spawn (selatan)
 *
 * Bangunan dirakit dari Quaternius "Medieval Village MegaKit" (CC0) — public/characters/world/village.glb.
 * Utara = −Z (arah kamera awal), timur = +X.
 */
import * as THREE from "three";
import { buildCitadel, CARTS, CITADEL_APOTHEM, WELLS, type Citadel } from "./citadel";
import { buildPlazaDecor } from "./plazaDecor";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Sanctuary Plaza: pusat Kinfolk Realm (zona aman). */
export const PLAZA = new THREE.Vector2(0, 0);
/** Jari-jari lantai bata & area yang diratakan. */
export const PLAZA_R = 11;
/** Di dalam jari-jari ini = "Sanctuary Plaza · Zona Aman". */
/** Zona aman = seluruh kota di dalam tembok benteng (apothem tembok oktagonal). */
export const SAFE_R = Math.round(CITADEL_APOTHEM);

export type ZoneId = "campfire" | "hall" | "quest" | "arena" | "market" | "wardrobe" | "forge" | "guard";

export interface Zone {
  id: ZoneId;
  x: number;
  z: number;
  r: number;
}

const HALL = new THREE.Vector2(PLAZA.x - 21, PLAZA.y);
/** Api unggun (pojok barat daya alun-alun; pusatnya kini Air Mancur Kristal Astral). */
const CAMPFIRE = new THREE.Vector2(PLAZA.x - 12, PLAZA.y + 16);
const MARKET = new THREE.Vector2(PLAZA.x + 20, PLAZA.y);
const PORTAL = new THREE.Vector2(PLAZA.x, PLAZA.y - 21);
const QUEST = new THREE.Vector2(PLAZA.x + 6.5, PLAZA.y - 6);
const WARDROBE = new THREE.Vector2(PLAZA.x - 6.5, PLAZA.y - 6);
/** Toko Senjata (enhance gear) — titik layanan di depan konter, sisi tenggara plaza. */
export const FORGE = new THREE.Vector2(PLAZA.x + 15, PLAZA.y + 15.5);
/** Arah dari toko ke plaza (muka toko) & pusat bangunan (di belakang FORGE). */
const SHOP_U = new THREE.Vector2(PLAZA.x - FORGE.x, PLAZA.y - FORGE.y).normalize();
const SHOP_C = FORGE.clone().addScaledVector(SHOP_U, -1.6);
const SHOP_YAW = Math.atan2(SHOP_U.x, SHOP_U.y);
/** NPC "Penjual Scam" berdiri di balik konter, menghadap plaza. */
export const SHOPKEEPER = { x: SHOP_C.x + SHOP_U.x * 0.35, z: SHOP_C.y + SHOP_U.y * 0.35, facing: SHOP_YAW, name: "Penjual Scam" };
/** Merchant Market: bangunan toko (tata letak sama dengan Toko Senjata), muka menghadap plaza (barat). */
const MART_U = new THREE.Vector2(-1, 0);
const MART_C = new THREE.Vector2(MARKET.x - 0.5, MARKET.y);
const MART_YAW = Math.atan2(MART_U.x, MART_U.y);
/** NPC "Penjaga Sanctuary" (Main Story Bab 1): berdiri di barat titik muncul, menghadap pusat plaza. */
export const GUARD = { x: PLAZA.x - 4.6, z: PLAZA.y + 8.6, facing: Math.atan2(4.6, -8.6), name: "Penjaga Sanctuary" };
/** NPC pedagang Merchant Market. */
export const MERCHANT = { x: MART_C.x + MART_U.x * 0.35, z: MART_C.y + MART_U.y * 0.35, facing: MART_YAW, name: "Juragan Diskon" };

export const ZONES: Zone[] = [
  { id: "hall", x: HALL.x + 5.6, z: HALL.y - 1, r: 2.6 },
  { id: "market", x: MARKET.x - 4.2, z: MARKET.y, r: 4 },
  { id: "arena", x: PORTAL.x, z: PORTAL.y + 1.2, r: 3 },
  { id: "quest", x: QUEST.x - 0.6, z: QUEST.y + 1.1, r: 2 },
  { id: "wardrobe", x: WARDROBE.x + 0.6, z: WARDROBE.y + 1.1, r: 2 },
  { id: "campfire", x: CAMPFIRE.x, z: CAMPFIRE.y, r: 3.4 },
  { id: "forge", x: FORGE.x - 1.6, z: FORGE.y - 1.6, r: 2.8 },
  { id: "guard", x: GUARD.x + 0.9, z: GUARD.z - 0.9, r: 2.2 },
];

/** Titik muncul: selatan api unggun, menghadap utara. */
/** Radius lapangan pertarungan. */
export const ARENA_R = 8;
export const SPAWN_POINT = new THREE.Vector2(PLAZA.x, PLAZA.y + 7.5);

/** Jalur tanah tambahan dari plaza ke Hall, Market & Portal (dipakai world.ts untuk warna tanah & rumput). */
export const PLAZA_PATHS: [number, number][][] = [
  [
    [PLAZA.x - 9, PLAZA.y],
    [HALL.x + 8, HALL.y - 0.5],
    [HALL.x + 5, HALL.y - 1],
  ],
  [
    [PLAZA.x + 9, PLAZA.y],
    [MARKET.x - 7, MARKET.y + 0.3],
    [MARKET.x - 3, MARKET.y],
  ],
  [
    [PLAZA.x + 7, PLAZA.y + 6.5],
    [FORGE.x - 2.5, FORGE.y - 2.5],
  ],
  // Jalan ke papan panduan (utara).
  [
    [PLAZA.x, PLAZA.y - 10],
    [PORTAL.x, PORTAL.y + 1.5],
  ],
];

interface Ctx {
  scene: THREE.Scene;
  loader: GLTFLoader;
  heightAt: (x: number, z: number) => number;
  obstacles: { x: number; z: number; r: number }[];
  /** Kualitas rendah: tanpa lampu titik & partikel. */
  low: boolean;
  canvasTexture: (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;
  /** Jalan setapak dunia (dari kota ke dunia lain) — untuk jalan batu, gerbang tembok & tata letak rumah. */
  roads: THREE.Vector2[][];
}

export interface Plaza {
  /** Kota benteng (gerbang, pintu rumah, tangga kastil) — dipakai NPC penjaga & warga. */
  readonly citadel: Citadel;
  update(dt: number, t: number): void;
  /** Bangunan padat — kamera tidak boleh menembusnya (diisi setelah aset dimuat). */
  readonly blockers: THREE.Object3D[];
  dispose(): void;
}

export function buildPlaza(ctx: Ctx): Plaza {
  const { scene, heightAt, obstacles } = ctx;
  const root = new THREE.Group();
  root.name = "plaza";
  scene.add(root);
  const disposables: { dispose(): void }[] = [];
  const updaters: ((dt: number, t: number) => void)[] = [];
  const block = (x: number, z: number, r: number) => obstacles.push({ x, z, r });
  const blockers: THREE.Object3D[] = [];
  /** Penghalang rapat di sepanjang garis (lokal grup → dunia): lingkaran tiap `step` m. */
  const blockLine = (g: THREE.Object3D, ax: number, az: number, bx: number, bz: number, r: number, step = 0.6) => {
    g.updateMatrixWorld(true);
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    const v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      v.set(ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n).applyMatrix4(g.matrixWorld);
      block(v.x, v.z, r);
    }
  };

  // ---------------------------------------------------------------- Api unggun
  {
    const fire = new THREE.Group();
    fire.position.set(CAMPFIRE.x, heightAt(CAMPFIRE.x, CAMPFIRE.y), CAMPFIRE.y);
    const logMat = new THREE.MeshStandardMaterial({ color: "#5a3b22", roughness: 0.95 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#8d8a84", roughness: 0.9 });
    disposables.push(logMat, stoneMat);
    const logGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.3, 7);
    const stoneGeo = new THREE.DodecahedronGeometry(0.2, 0);
    disposables.push(logGeo, stoneGeo);
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(logGeo, logMat);
      const a = (i / 5) * Math.PI * 2;
      log.position.set(Math.cos(a) * 0.22, 0.32, Math.sin(a) * 0.22);
      log.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      log.castShadow = true;
      fire.add(log);
    }
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Mesh(stoneGeo, stoneMat);
      const a = (i / 12) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85);
      s.rotation.set(i, i * 2, 0);
      s.scale.setScalar(0.9 + ((i * 37) % 5) * 0.08);
      fire.add(s);
    }
    // Lidah api: kerucut bercahaya (additive) yang bergoyang.
    const flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv; varying float vH;
        void main(){ vUv = uv; vec3 p = position; vH = uv.y;
          float w = sin(uTime*7.0 + position.y*6.0 + float(gl_InstanceID)*1.7) * 0.06 * uv.y;
          p.x += w; p.z += cos(uTime*5.0 + float(gl_InstanceID))*0.04*uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv; varying float vH;
        void main(){ float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
          vec3 c = mix(vec3(1.0,0.85,0.35), vec3(1.0,0.25,0.02), vH);
          float a = smoothstep(0.0, 0.6, edge) * (1.0 - vH) * 0.95;
          gl_FragColor = vec4(c * a, a); }`,
    });
    const flameGeo = new THREE.ConeGeometry(0.28, 1.1, 10, 1, true);
    flameGeo.translate(0, 0.55, 0);
    disposables.push(flameMat, flameGeo);
    const flames = new THREE.InstancedMesh(flameGeo, flameMat, 5);
    const m = new THREE.Matrix4();
    const flameBase = [
      [0, 0, 1.0],
      [0.13, 0.08, 0.75],
      [-0.12, -0.06, 0.8],
      [0.05, -0.14, 0.6],
      [-0.06, 0.13, 0.65],
    ];
    flames.position.y = 0.25;
    fire.add(flames);
    const light = ctx.low ? null : new THREE.PointLight("#ff8a3a", 18, 14, 1.6);
    if (light) {
      light.position.set(0, 1.1, 0);
      fire.add(light);
    }
    // Bara yang naik.
    const emberCount = ctx.low ? 0 : 40;
    const emberGeo = new THREE.BufferGeometry();
    const emberPos = new Float32Array(emberCount * 3);
    const emberSeed = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) emberSeed[i] = Math.random();
    emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({ color: "#ffb35a", size: 0.06, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    disposables.push(emberGeo, emberMat);
    if (emberCount) fire.add(new THREE.Points(emberGeo, emberMat));
    updaters.push((_, t) => {
      flameMat.uniforms.uTime.value = t;
      flameBase.forEach(([x, z, s], i) => {
        const k = s * (0.9 + Math.sin(t * 9 + i * 2.1) * 0.1);
        m.makeScale(k, k * (1 + Math.sin(t * 6 + i) * 0.12), k).setPosition(x, 0, z);
        flames.setMatrixAt(i, m);
      });
      flames.instanceMatrix.needsUpdate = true;
      if (light) light.intensity = 16 + Math.sin(t * 13) * 2 + Math.sin(t * 7.3) * 2.5;
      for (let i = 0; i < emberCount; i++) {
        const life = (t * 0.35 + emberSeed[i]) % 1;
        const a = emberSeed[i] * 40 + t * 0.6;
        emberPos[i * 3] = Math.cos(a) * 0.25 * (0.3 + life);
        emberPos[i * 3 + 1] = 0.4 + life * 3;
        emberPos[i * 3 + 2] = Math.sin(a) * 0.25 * (0.3 + life);
      }
      emberGeo.attributes.position.needsUpdate = true;
    });
    root.add(fire);
    block(CAMPFIRE.x, CAMPFIRE.y, 1.05);

    // Bangku kayu gelondongan melingkar.
    const benchGeo = new THREE.CylinderGeometry(0.24, 0.24, 2.1, 9);
    benchGeo.rotateZ(Math.PI / 2);
    disposables.push(benchGeo);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = CAMPFIRE.x + Math.cos(a) * 3.3;
      const z = CAMPFIRE.y + Math.sin(a) * 3.3;
      const bench = new THREE.Mesh(benchGeo, logMat);
      bench.position.set(x, heightAt(x, z) + 0.24, z);
      bench.rotation.y = -a + Math.PI / 2;
      bench.castShadow = bench.receiveShadow = true;
      root.add(bench);
      block(x + Math.cos(a + Math.PI / 2) * 0.6, z + Math.sin(a + Math.PI / 2) * 0.6, 0.35);
      block(x - Math.cos(a + Math.PI / 2) * 0.6, z - Math.sin(a + Math.PI / 2) * 0.6, 0.35);
    }
  }

  // ---------------------------------------------------------------- Papan misi & lemari (kayu + kanvas)
  const woodMat = new THREE.MeshStandardMaterial({ color: "#7a5636", roughness: 0.85 });
  disposables.push(woodMat);
  const signBoard = (title: string, lines: string[], color: string) => {
    const tex = ctx.canvasTexture(512, 384, (g) => {
      g.fillStyle = "#6e4d30";
      g.fillRect(0, 0, 512, 384);
      g.fillStyle = "#e9dcc0";
      g.fillRect(24, 24, 464, 336);
      g.fillStyle = color;
      g.font = "700 52px Georgia, serif";
      g.textAlign = "center";
      g.fillText(title, 256, 98, 440);
      g.fillStyle = "#3a2a18";
      g.font = "500 30px system-ui, sans-serif";
      lines.forEach((l, i) => g.fillText(l, 256, 170 + i * 50, 440));
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    disposables.push(tex, mat);
    const group = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.08), [woodMat, woodMat, woodMat, woodMat, mat, woodMat]);
    board.position.y = 1.55;
    for (const x of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), woodMat);
      post.position.set(x, 1.1, -0.06);
      group.add(post);
    }
    group.add(board);
    group.traverse((o) => {
      o.castShadow = true;
      if ((o as THREE.Mesh).geometry) disposables.push((o as THREE.Mesh).geometry);
    });
    return group;
  };
  const face = (obj: THREE.Object3D, x: number, z: number, to = PLAZA) => {
    obj.position.set(x, heightAt(x, z), z);
    obj.rotation.y = Math.atan2(to.x - x, to.y - z);
    root.add(obj);
    block(x, z, 0.8);
  };
  face(signBoard("PAPAN MISI", ["Quest harian", "Tekan E untuk membuka"], "#8a2a1a"), QUEST.x, QUEST.y);
  face(signBoard("LEMARI", ["Ganti gaya dari", "koleksi bajumu"], "#2a4a8a"), WARDROBE.x, WARDROBE.y);
  face(
    signBoard("SANCTUARY PLAZA", ["↑ Whispering Woods · Lv 5–15", "← Shattered Ruins · Lv 16–30", "↗ Frostpeak 31–45 · ↘ Ignis 46–55", "↓ Abyssal Demon Realm · Lv 56+"], "#7a3a10"),
    PLAZA.x + 5.5,
    PLAZA.y + 6.2,
    new THREE.Vector2(SPAWN_POINT.x + 1, SPAWN_POINT.y + 4),
  );

  // ---------------------------------------------------------------- Papan Panduan Bertarung (bekas Portal Arena)
  {
    const board = new THREE.Group();
    const x = PORTAL.x;
    const z = PORTAL.y;
    board.position.set(x, heightAt(x, z), z);
    const postGeo = new THREE.BoxGeometry(0.16, 2.3, 0.16);
    disposables.push(postGeo);
    for (const sx of [-1.15, 1.15]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(sx, 1.15, 0);
      post.castShadow = true;
      board.add(post);
    }
    const plate = signPlate(ctx, "PANDUAN BERTARUNG", "#2b1d12", "#f3c867");
    plate.position.set(0, 1.95, 0.1);
    board.add(plate);
    root.add(board);
    block(x, z, 0.9);
  }

  // ---------------------------------------------------------------- Toko Senjata (isi prosedural; dinding & atap dari village.glb)
  // Lokal: +Z = muka toko (menghadap plaza), lebar 6 m (x −3..3), dalam 4 m (z −2..2), depan terbuka + konter.
  const shop = new THREE.Group();
  shop.position.set(SHOP_C.x, heightAt(SHOP_C.x, SHOP_C.y), SHOP_C.y);
  shop.rotation.y = SHOP_YAW;
  root.add(shop);
  {
    const stone = new THREE.MeshStandardMaterial({ color: "#6b6560", roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: "#4b4b55", roughness: 0.35, metalness: 0.75 });
    const steel = new THREE.MeshStandardMaterial({ color: "#c9ccd6", roughness: 0.25, metalness: 0.85 });
    const gold = new THREE.MeshStandardMaterial({ color: "#d4a531", roughness: 0.35, metalness: 0.8 });
    const ember = new THREE.MeshStandardMaterial({ color: "#f97316", emissive: "#f97316", emissiveIntensity: 2.4, toneMapped: false });
    const plank = new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.85 });
    disposables.push(stone, iron, steel, gold, ember, plank);
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = shop) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      disposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    // Lantai papan.
    box(5.8, 0.08, 3.8, plank, 0, 0.04, 0);
    // Konter depan (dengan papan atas) — pemain berhenti di sini.
    box(4.6, 0.95, 0.6, plank, 0, 0.48, 1.45);
    box(4.8, 0.08, 0.75, woodMat, 0, 0.99, 1.45);
    // Barang di konter: pedang tergeletak, perisai bundar, kantong koin.
    const sword = box(0.09, 0.02, 1.0, steel, -1.4, 1.05, 1.45);
    sword.rotation.y = 0.4;
    box(0.3, 0.04, 0.06, gold, -1.4, 1.06, 1.45).rotation.y = 0.4;
    const shieldGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.06, 16);
    disposables.push(shieldGeo);
    const shield = new THREE.Mesh(shieldGeo, iron);
    shield.position.set(1.35, 1.07, 1.4);
    shield.castShadow = true;
    shop.add(shield);
    const bossGeo = new THREE.SphereGeometry(0.09, 10, 8);
    disposables.push(bossGeo);
    const boss = new THREE.Mesh(bossGeo, gold);
    boss.position.set(1.35, 1.11, 1.4);
    shop.add(boss);
    const bagGeo = new THREE.SphereGeometry(0.16, 10, 8);
    disposables.push(bagGeo);
    const bag = new THREE.Mesh(bagGeo, new THREE.MeshStandardMaterial({ color: "#8a6a3a", roughness: 0.9 }));
    disposables.push(bag.material as THREE.Material);
    bag.scale.set(1, 0.8, 1);
    bag.position.set(0.3, 1.14, 1.5);
    shop.add(bag);
    // Tungku (pojok kiri belakang) + bara + cerobong menembus atap.
    box(1.4, 1.0, 1.1, stone, -2.1, 0.5, -1.3);
    box(1.0, 0.1, 0.7, ember, -2.1, 1.04, -1.3);
    const chimGeo = new THREE.CylinderGeometry(0.28, 0.36, 3.6, 8);
    disposables.push(chimGeo);
    const chim = new THREE.Mesh(chimGeo, stone);
    chim.position.set(-2.3, 2.8, -1.55);
    chim.castShadow = true;
    shop.add(chim);
    // Landasan tempa (tengah kiri).
    const baseGeo = new THREE.CylinderGeometry(0.2, 0.28, 0.55, 8);
    disposables.push(baseGeo);
    const anvilBase = new THREE.Mesh(baseGeo, iron);
    anvilBase.position.set(-1.0, 0.33, 0.1);
    shop.add(anvilBase);
    box(0.85, 0.2, 0.32, iron, -1.0, 0.7, 0.1);
    const hornGeo = new THREE.ConeGeometry(0.14, 0.38, 8).rotateZ(-Math.PI / 2);
    disposables.push(hornGeo);
    const horn = new THREE.Mesh(hornGeo, iron);
    horn.position.set(-0.4, 0.7, 0.1);
    shop.add(horn);
    // Rak senjata di dinding belakang: pedang, kapak, tombak.
    box(3.2, 0.1, 0.25, plank, 0.9, 2.05, -1.82);
    box(3.2, 0.1, 0.25, plank, 0.9, 0.55, -1.82);
    for (let i = 0; i < 6; i++) {
      const x = -0.35 + i * 0.5;
      const kind = i % 3;
      if (kind === 0) {
        box(0.09, 1.3, 0.03, steel, x, 1.3, -1.75);
        box(0.32, 0.05, 0.08, gold, x, 0.72, -1.75);
      } else if (kind === 1) {
        box(0.05, 1.4, 0.05, plank, x, 1.25, -1.75);
        box(0.34, 0.32, 0.04, steel, x + 0.12, 1.75, -1.75);
      } else {
        box(0.04, 1.7, 0.04, plank, x, 1.2, -1.75);
        const tipGeo = new THREE.ConeGeometry(0.07, 0.3, 4);
        disposables.push(tipGeo);
        const tip = new THREE.Mesh(tipGeo, steel);
        tip.position.set(x, 2.2, -1.75);
        shop.add(tip);
      }
    }
    // Tong berisi pedang (kanan depan dalam).
    const barrelGeo = new THREE.CylinderGeometry(0.34, 0.3, 0.75, 12);
    disposables.push(barrelGeo);
    const barrel = new THREE.Mesh(barrelGeo, plank);
    barrel.position.set(2.2, 0.42, 0.4);
    barrel.castShadow = true;
    shop.add(barrel);
    for (let i = 0; i < 4; i++) {
      const b = box(0.07, 1.0, 0.03, steel, 2.2 + Math.cos(i * 1.6) * 0.14, 1.0, 0.4 + Math.sin(i * 1.6) * 0.14);
      b.rotation.z = Math.cos(i * 1.6) * 0.18;
    }
    // Papan nama gantung di atas muka toko.
    const plate = signPlate(ctx, "TOKO SENJATA", "#2b1d12", "#f3c867");
    plate.position.set(0, 3.45, 2.3);
    shop.add(plate);
    if (!ctx.low) {
      const glowL = new THREE.PointLight("#fb923c", 4, 7, 2);
      glowL.position.set(-2.0, 1.5, -1.0);
      shop.add(glowL);
      updaters.push((_, t) => (glowL.intensity = 3.6 + Math.sin(t * 9) * 0.5 + Math.sin(t * 23) * 0.25));
    }
    // Penghalang: dinding 3 sisi + konter (pemain tidak bisa masuk ke balik konter).
    blockLine(shop, -3, -2, 3, -2, 0.45);
    blockLine(shop, -3, -2, -3, 2, 0.45);
    blockLine(shop, 3, -2, 3, 2, 0.45);
    blockLine(shop, -2.4, 1.45, 2.4, 1.45, 0.42);
    blockLine(shop, -1.5, 0, 1.5, 0, 1.2, 1.5);
  }

  // ---------------------------------------------------------------- Merchant Market (isi prosedural; dinding & atap dari village.glb)
  // Lokal sama dengan Toko Senjata: +Z = muka (menghadap plaza), 6 × 4 m, depan terbuka + konter.
  const mart = new THREE.Group();
  mart.position.set(MART_C.x, heightAt(MART_C.x, MART_C.y), MART_C.y);
  mart.rotation.y = MART_YAW;
  root.add(mart);
  {
    const plank = new THREE.MeshStandardMaterial({ color: "#7a5636", roughness: 0.85 });
    const gold = new THREE.MeshStandardMaterial({ color: "#d4a531", roughness: 0.35, metalness: 0.8 });
    const glass = (c: string) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.1, transparent: true, opacity: 0.85 });
    const red = glass("#ef4444");
    const blue = glass("#3b82f6");
    const green = glass("#22c55e");
    const paper = new THREE.MeshStandardMaterial({ color: "#efe2c0", roughness: 0.9 });
    const sack = new THREE.MeshStandardMaterial({ color: "#a08156", roughness: 1 });
    const cloths = ["#7c3aed", "#0ea5e9", "#e11d48", "#f59e0b"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    disposables.push(plank, gold, red, blue, green, paper, sack, ...cloths);
    const geo = <T extends THREE.BufferGeometry>(g: T) => {
      disposables.push(g);
      return g;
    };
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo(g), mat);
      m.position.set(x, y, z);
      m.rotation.set(0, ry, rz);
      m.castShadow = m.receiveShadow = true;
      mart.add(m);
      return m;
    };
    // Lantai papan & konter depan.
    add(new THREE.BoxGeometry(5.8, 0.08, 3.8), plank, 0, 0.04, 0);
    add(new THREE.BoxGeometry(4.6, 0.95, 0.6), plank, 0, 0.48, 1.45);
    add(new THREE.BoxGeometry(4.8, 0.08, 0.75), woodMat, 0, 0.99, 1.45);
    // Barang di konter: deretan ramuan, gulungan scroll, kantong koin & timbangan emas.
    [red, blue, green, red, blue].forEach((m, i) => {
      const x = -1.9 + i * 0.22;
      add(new THREE.CylinderGeometry(0.05, 0.065, 0.16, 10), m, x, 1.11, 1.5);
      add(new THREE.SphereGeometry(0.045, 8, 6), m, x, 1.22, 1.5);
    });
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 8), paper, -0.2 + i * 0.09, 1.07, 1.42, 0.2, Math.PI / 2);
    add(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 0.85, 1), sack, 0.75, 1.12, 1.45);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), gold, 1.55, 1.17, 1.45);
    add(new THREE.BoxGeometry(0.36, 0.015, 0.03), gold, 1.55, 1.31, 1.45);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.08, 0.06, 0.02, 12), gold, 1.55 + sx * 0.17, 1.24, 1.45);
    // Rak belakang: gulungan kain berwarna, karung & peti.
    add(new THREE.BoxGeometry(4.2, 0.05, 0.45), plank, 0, 1.2, -1.6);
    add(new THREE.BoxGeometry(4.2, 0.05, 0.45), plank, 0, 1.8, -1.6);
    cloths.forEach((m, i) => add(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 12), m, -1.4 + i * 0.9, 1.34, -1.6, 0, Math.PI / 2));
    for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1.25, 1), sack, -1.6 + i * 0.35, 1.96, -1.6);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.45, 0.45, 0.45), woodMat, 1.2 + i * 0.5, 2.0, -1.6, i * 0.2);
    // Papan nama & lentera hangat.
    const plate = signPlate(ctx, "MERCHANT MARKET", "#2b1d12", "#f3e6c8");
    plate.position.set(0, 3.45, 2.3);
    mart.add(plate);
    const lamp = new THREE.MeshStandardMaterial({ color: "#fde68a", emissive: "#fbbf24", emissiveIntensity: 2, toneMapped: false });
    disposables.push(lamp);
    add(new THREE.SphereGeometry(0.09, 10, 8), lamp, -2.2, 2.55, 1.6);
    add(new THREE.SphereGeometry(0.09, 10, 8), lamp, 2.2, 2.55, 1.6);
    if (!ctx.low) {
      const l = new THREE.PointLight("#fbbf24", 3, 7, 2);
      l.position.set(0, 2.2, 0.8);
      mart.add(l);
    }
    // Penghalang: dinding 3 sisi + konter.
    blockLine(mart, -3, -2, 3, -2, 0.45);
    blockLine(mart, -3, -2, -3, 2, 0.45);
    blockLine(mart, 3, -2, 3, 2, 0.45);
    blockLine(mart, -2.4, 1.45, 2.4, 1.45, 0.42);
    blockLine(mart, -1.5, 0, 1.5, 0, 1.2, 1.5);
  }

  // ---------------------------------------------------------------- Bangunan (village.glb)
  let alive = true;
  ctx.loader.load(
    "/characters/world/village.glb",
    (gltf) => {
      if (!alive) return;
      const pieces = new Map<string, THREE.Object3D>();
      for (const s of gltf.scenes) {
        const node = s.children[0];
        if (node) pieces.set(node.name.replace(/_\d+$/, ""), node);
      }
      const put = (name: string, parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) => {
        const src = pieces.get(name);
        if (!src) return null;
        const o = src.clone();
        // Simpan offset bawaan potongan GLB (alas dinding/atap di y = 0), diputar ikut ry.
        const ox = src.position.x;
        const oz = src.position.z;
        const c = Math.cos(ry);
        const sn = Math.sin(ry);
        o.position.set(x + ox * c + oz * sn, y + src.position.y, z - ox * sn + oz * c);
        o.rotation.set(0, ry, 0);
        o.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        parent.add(o);
        return o;
      };

      // Hall of Memories: 8×8 m, pintu di depan (lokal +Z) → menghadap plaza (timur).
      const hall = new THREE.Group();
      const hy = heightAt(HALL.x, HALL.y);
      hall.position.set(HALL.x, hy, HALL.y);
      hall.rotation.y = Math.PI / 2;
      const W = "Wall_UnevenBrick_Straight";
      const WIN = "Wall_UnevenBrick_Window_Wide_Round";
      const DOOR = "Wall_UnevenBrick_Door_Round";
      [-3, -1, 1, 3].forEach((x, i) => {
        put(i === 1 ? DOOR : i === 2 ? W : WIN, hall, x, 0, 4);
        put(i === 1 || i === 2 ? W : WIN, hall, -x, 0, -4, Math.PI);
        put(i === 1 || i === 2 ? WIN : W, hall, 4, 0, -x, Math.PI / 2);
        put(i === 1 || i === 2 ? WIN : W, hall, -4, 0, x, -Math.PI / 2);
      });
      for (const [x, z, ry] of [
        [4, 4, 0],
        [-4, 4, -Math.PI / 2],
        [-4, -4, Math.PI],
        [4, -4, Math.PI / 2],
      ]) put("Corner_Exterior_Brick", hall, x, 0, z, ry);
      put("Roof_RoundTiles_8x8", hall, 0, 3, 0);
      put("Roof_Front_Brick8", hall, 0, 3, 4);
      put("Roof_Front_Brick8", hall, 0, 3, -4, Math.PI);
      put("Door_2_Round", hall, -1.53, 0, 4);
      put("Prop_Vine1", hall, 2.9, 3, 4.12);
      for (let i = -3; i <= 3; i += 2) put("Floor_Brick", hall, i, 0.02, 5.2);
      // Papan nama di atas pintu.
      const plate = signPlate(ctx, "HALL OF MEMORIES", "#f3e6c8", "#3a2414");
      plate.position.set(-1, 3.35, 4.2);
      hall.add(plate);
      root.add(hall);
      blockers.push(hall);
      // Dinding = penghalang (lingkaran kecil di sepanjang keliling).
      hall.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      for (let k = -4; k <= 4; k += 1) {
        for (const [lx, lz] of [
          [k, 4],
          [k, -4],
          [4, k],
          [-4, k],
        ]) {
          v.set(lx, 0, lz).applyMatrix4(hall.matrixWorld);
          block(v.x, v.z, 0.75);
        }
      }

      // Toko Senjata & Merchant Market: dinding bata 3 sisi (depan terbuka), tiang kayu di muka, atap genteng.
      const houseShell = (house: THREE.Group) => {
        for (const x of [-2, 0, 2]) put("Wall_UnevenBrick_Straight", house, x, 0, -2, Math.PI);
        for (const z of [-1, 1]) {
          put(z === -1 ? "Wall_UnevenBrick_Window_Wide_Round" : "Wall_UnevenBrick_Straight", house, 3, 0, z, Math.PI / 2);
          put(z === -1 ? "Wall_UnevenBrick_Straight" : "Wall_UnevenBrick_Window_Wide_Round", house, -3, 0, z, -Math.PI / 2);
        }
        put("Corner_Exterior_Brick", house, 3, 0, -2, Math.PI / 2);
        put("Corner_Exterior_Brick", house, -3, 0, -2, Math.PI);
        put("Corner_Exterior_Wood", house, 3, 0, 2);
        put("Corner_Exterior_Wood", house, -3, 0, 2, -Math.PI / 2);
        // Atap 8×8 diperkecil jadi 6×4 (kali skala bawaan GLB; alas atap tetap di atas dinding).
        const shrink = (o: THREE.Object3D | null, sx: number, sy: number, sz: number) => {
          if (!o) return;
          o.position.y = 3 + (o.position.y - 3) * sy;
          o.scale.multiply(new THREE.Vector3(sx, sy, sz));
        };
        shrink(put("Roof_RoundTiles_8x8", house, 0, 3, 0), 0.75, 0.75, 0.5);
        shrink(put("Roof_Front_Brick8", house, 0, 3, -2, Math.PI), 0.75, 0.75, 1);
        shrink(put("Roof_Front_Brick8", house, 0, 3, 2), 0.75, 0.75, 1);
        put("Prop_Crate", house, 2.3, 0, -1.3, 0.3);
        // Depan terbuka → sisi dalam dinding & kolong atap ikut terlihat (mesh GLB satu sisi).
        const twoSided = new Map<THREE.Material, THREE.Material>();
        house.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh || Array.isArray(m.material)) return;
          const src = m.material;
          if (src.side === THREE.DoubleSide) return;
          let dbl = twoSided.get(src);
          if (!dbl) {
            dbl = src.clone();
            dbl.side = THREE.DoubleSide;
            twoSided.set(src, dbl);
            disposables.push(dbl);
          }
          m.material = dbl;
        });
        blockers.push(house);
      };
      houseShell(shop);
      houseShell(mart);

      const wagon = put("Prop_Wagon", root, MARKET.x + 3, heightAt(MARKET.x + 3, MARKET.y + 9), MARKET.y + 9, 2.4);
      if (wagon) {
        block(MARKET.x + 3, MARKET.y + 9, 1.3);
        block(MARKET.x + 3 + Math.sin(2.4) * 1.2, MARKET.y + 9 + Math.cos(2.4) * 1.2, 0.9);
        block(MARKET.x + 3 - Math.sin(2.4) * 1.2, MARKET.y + 9 - Math.cos(2.4) * 1.2, 0.9);
      }

    },
    undefined,
    () => undefined,
  );

  // ---------------------------------------------------------------- Ibu kota: alun-alun marmer, air mancur, kios, tempa, kuil & flora
  buildPlazaDecor({
    root,
    heightAt,
    block,
    low: ctx.low,
    canvasTexture: ctx.canvasTexture,
    disposables,
    updaters,
    plaza: { x: PLAZA.x, z: PLAZA.y, r: PLAZA_R },
    hall: { x: HALL.x, z: HALL.y },
    market: { x: MARKET.x, z: MARKET.y },
    forge: { x: FORGE.x, z: FORGE.y },
    paths: PLAZA_PATHS,
  });

  // ---------------------------------------------------------------- Kota benteng: tembok, gerbang, kastil, rumah warga & jalan batu
  const citadel = buildCitadel({
    root,
    heightAt,
    block,
    blockers,
    low: ctx.low,
    canvasTexture: ctx.canvasTexture,
    disposables,
    updaters,
    center: { x: PLAZA.x, z: PLAZA.y, plazaR: PLAZA_R },
    roads: ctx.roads,
    reserved: [
      { x: HALL.x, z: HALL.y, r: 9 },
      { x: MARKET.x, z: MARKET.y, r: 11 },
      { x: FORGE.x, z: FORGE.y, r: 9 },
      { x: CAMPFIRE.x, z: CAMPFIRE.y, r: 5 },
      { x: GUARD.x, z: GUARD.z, r: 2 },
      { x: QUEST.x, z: QUEST.y, r: 2 },
      { x: WARDROBE.x, z: WARDROBE.y, r: 2 },
      { x: PORTAL.x, z: PORTAL.y, r: 3 },
      { x: PLAZA.x - 27, z: PLAZA.y + 26, r: 12 },
      // Kios pasar timur, tungku tempa & kios senjata (lihat plazaDecor).
      { x: MARKET.x - 6, z: MARKET.y - 6, r: 3 },
      { x: MARKET.x - 6, z: MARKET.y + 6, r: 3 },
      { x: FORGE.x - 4.5, z: FORGE.y + 5.5, r: 3 },
      { x: FORGE.x - 6.5, z: FORGE.y + 1.5, r: 3 },
      ...WELLS.map((w) => ({ x: PLAZA.x + w.x, z: PLAZA.y + w.z, r: 2.5 })),
      ...CARTS.map((c) => ({ x: PLAZA.x + c.x, z: PLAZA.y + c.z, r: 2.5 })),
    ],
  });

  return {
    citadel,
    blockers,
    update(dt, t) {
      for (const u of updaters) u(dt, t);
    },
    dispose() {
      alive = false;
      for (const d of disposables) d.dispose();
      scene.remove(root);
    },
  };
}

/** Papan nama kecil (teks di kanvas). */
function signPlate(ctx: Ctx, text: string, bg: string, fg: string): THREE.Mesh {
  const tex = ctx.canvasTexture(1024, 160, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 160);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(10, 10, 1004, 140);
    g.fillStyle = fg;
    g.font = "700 84px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 512, 84);
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.53), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  mesh.castShadow = true;
  return mesh;
}
