/**
 * Campfire Plaza (zona aman) — pusat dunia KINFOLK RPG.
 *
 *            Portal Arena (utara)
 *                    │
 *  Hall of Memories ─ 🔥 ─ Merchant Market
 *     (barat)        │        (timur)
 *              spawn (selatan)
 *
 * Bangunan dirakit dari Quaternius "Medieval Village MegaKit" (CC0) — public/characters/world/village.glb.
 * Utara = −Z (arah kamera awal), timur = +X.
 */
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const PLAZA = new THREE.Vector2(0, 52);
/** Jari-jari lantai bata & area yang diratakan. */
export const PLAZA_R = 11;
/** Di dalam jari-jari ini = "Campfire Plaza · Zona Aman". */
export const SAFE_R = 27;

export type ZoneId = "campfire" | "hall" | "quest" | "arena" | "market" | "wardrobe";

export interface Zone {
  id: ZoneId;
  x: number;
  z: number;
  r: number;
}

const HALL = new THREE.Vector2(PLAZA.x - 21, PLAZA.y);
const MARKET = new THREE.Vector2(PLAZA.x + 20, PLAZA.y);
const PORTAL = new THREE.Vector2(PLAZA.x, PLAZA.y - 21);
const QUEST = new THREE.Vector2(PLAZA.x + 6.5, PLAZA.y - 6);
const WARDROBE = new THREE.Vector2(PLAZA.x - 6.5, PLAZA.y - 6);

export const ZONES: Zone[] = [
  { id: "hall", x: HALL.x + 5.6, z: HALL.y - 1, r: 2.6 },
  { id: "market", x: MARKET.x - 4.2, z: MARKET.y, r: 4 },
  { id: "arena", x: PORTAL.x, z: PORTAL.y + 1.2, r: 3 },
  { id: "quest", x: QUEST.x - 0.6, z: QUEST.y + 1.1, r: 2 },
  { id: "wardrobe", x: WARDROBE.x + 0.6, z: WARDROBE.y + 1.1, r: 2 },
  { id: "campfire", x: PLAZA.x, z: PLAZA.y, r: 3.4 },
];

/** Titik muncul: selatan api unggun, menghadap utara. */
/** Titik tengah adegan battle (di depan portal, menghadap plaza). */
export const ARENA_SPOT = new THREE.Vector2(PORTAL.x, PORTAL.y + 5);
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
  // Jalan ke portal + lapangan tanah arena (tanpa rumput tinggi supaya musuh terlihat utuh).
  [
    [PLAZA.x, PLAZA.y - 10],
    [PORTAL.x, PORTAL.y + 1.5],
  ],
  [
    [PORTAL.x - 6.5, PORTAL.y + 2.5],
    [PORTAL.x + 6.5, PORTAL.y + 2.5],
  ],
  [
    [PORTAL.x - 7, PORTAL.y + 5],
    [PORTAL.x + 7, PORTAL.y + 5],
  ],
  [
    [PORTAL.x - 6.5, PORTAL.y + 7.5],
    [PORTAL.x + 6.5, PORTAL.y + 7.5],
  ],
  [
    [PORTAL.x - 4.5, PORTAL.y + 10],
    [PORTAL.x + 4.5, PORTAL.y + 10],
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
}

export interface Plaza {
  update(dt: number, t: number): void;
  dispose(): void;
}

export function buildPlaza(ctx: Ctx): Plaza {
  const { scene, heightAt, obstacles } = ctx;
  const root = new THREE.Group();
  root.name = "plaza";
  scene.add(root);
  const ground = heightAt(PLAZA.x, PLAZA.y);
  const disposables: { dispose(): void }[] = [];
  const updaters: ((dt: number, t: number) => void)[] = [];
  const block = (x: number, z: number, r: number) => obstacles.push({ x, z, r });

  // ---------------------------------------------------------------- Api unggun
  {
    const fire = new THREE.Group();
    fire.position.set(PLAZA.x, ground, PLAZA.y);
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
    block(PLAZA.x, PLAZA.y, 1.05);

    // Bangku kayu gelondongan melingkar.
    const benchGeo = new THREE.CylinderGeometry(0.24, 0.24, 2.1, 9);
    benchGeo.rotateZ(Math.PI / 2);
    disposables.push(benchGeo);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = PLAZA.x + Math.cos(a) * 3.3;
      const z = PLAZA.y + Math.sin(a) * 3.3;
      const bench = new THREE.Mesh(benchGeo, logMat);
      bench.position.set(x, heightAt(x, z) + 0.24, z);
      bench.rotation.y = -a + Math.PI / 2;
      bench.castShadow = bench.receiveShadow = true;
      root.add(bench);
      block(x + Math.cos(a + Math.PI / 2) * 0.6, z + Math.sin(a + Math.PI / 2) * 0.6, 0.35);
      block(x - Math.cos(a + Math.PI / 2) * 0.6, z - Math.sin(a + Math.PI / 2) * 0.6, 0.35);
    }
  }

  // ---------------------------------------------------------------- Lampu tiang di tepi plaza
  {
    const postMat = new THREE.MeshStandardMaterial({ color: "#3b2a1c", roughness: 0.8 });
    const lampMat = new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: "#ffb85c", emissiveIntensity: 2.2 });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6);
    postGeo.translate(0, 1.3, 0);
    const lampGeo = new THREE.BoxGeometry(0.26, 0.32, 0.26);
    disposables.push(postMat, lampMat, postGeo, lampGeo);
    const angles = [0.35, 1.25, 1.9, 2.8, 3.5, 4.4, 5.0, 5.9];
    const posts = new THREE.InstancedMesh(postGeo, postMat, angles.length);
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, angles.length);
    const m = new THREE.Matrix4();
    angles.forEach((a, i) => {
      const x = PLAZA.x + Math.cos(a) * (PLAZA_R + 0.6);
      const z = PLAZA.y + Math.sin(a) * (PLAZA_R + 0.6);
      const y = heightAt(x, z);
      posts.setMatrixAt(i, m.makeTranslation(x, y, z));
      lamps.setMatrixAt(i, m.makeTranslation(x, y + 2.7, z));
      block(x, z, 0.15);
    });
    posts.castShadow = true;
    root.add(posts, lamps);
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
      g.fillText(title, 256, 98);
      g.fillStyle = "#3a2a18";
      g.font = "500 30px system-ui, sans-serif";
      lines.forEach((l, i) => g.fillText(l, 256, 170 + i * 50));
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
    signBoard("CAMPFIRE PLAZA", ["↑ Portal Arena", "← Hall of Memories", "Merchant Market →"], "#7a3a10"),
    PLAZA.x + 5.5,
    PLAZA.y + 6.2,
    new THREE.Vector2(SPAWN_POINT.x + 1, SPAWN_POINT.y + 4),
  );

  // ---------------------------------------------------------------- Portal Arena
  {
    const portal = new THREE.Group();
    const x = PORTAL.x;
    const z = PORTAL.y;
    portal.position.set(x, heightAt(x, z), z);
    const stone = new THREE.MeshStandardMaterial({ color: "#6f6b78", roughness: 0.85 });
    const ringGeo = new THREE.TorusGeometry(1.8, 0.22, 10, 40);
    const baseGeo = new THREE.CylinderGeometry(2.6, 2.9, 0.3, 24);
    const discGeo = new THREE.CircleGeometry(1.62, 48);
    const swirl = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float s = sin(a * 5.0 + r * 12.0 - uTime * 3.0) * 0.5 + 0.5;
          vec3 c = mix(vec3(0.35,0.15,0.9), vec3(0.4,0.9,1.0), s * (1.0 - r));
          float alpha = smoothstep(1.0, 0.75, r) * (0.55 + 0.35 * s);
          gl_FragColor = vec4(c, alpha); }`,
    });
    disposables.push(stone, ringGeo, baseGeo, discGeo, swirl);
    const ring = new THREE.Mesh(ringGeo, stone);
    ring.position.y = 2.25;
    ring.castShadow = true;
    const disc = new THREE.Mesh(discGeo, swirl);
    disc.position.y = 2.25;
    const base = new THREE.Mesh(baseGeo, stone);
    base.position.y = 0.1;
    base.receiveShadow = true;
    portal.add(ring, disc, base);
    for (const sx of [-2.15, 2.15]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), stone);
      pillar.position.set(sx, 1.3, 0);
      pillar.castShadow = true;
      disposables.push(pillar.geometry);
      portal.add(pillar);
      block(x + sx, z, 0.4);
    }
    if (!ctx.low) {
      const pl = new THREE.PointLight("#8a6bff", 10, 10, 1.8);
      pl.position.set(0, 2.2, 0.6);
      portal.add(pl);
    }
    updaters.push((_, t) => {
      swirl.uniforms.uTime.value = t;
      ring.rotation.z = Math.sin(t * 0.5) * 0.05;
    });
    // Menghadap plaza (selatan).
    portal.rotation.y = 0;
    root.add(portal);
    block(x, z - 0.2, 0.9);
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
        o.position.set(x, y, z);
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

      // Merchant Market: dua kios menghadap plaza (barat) + gerobak & peti.
      const stall = (cx: number, cz: number) => {
        const s = new THREE.Group();
        s.position.set(cx, heightAt(cx, cz), cz);
        s.rotation.y = -Math.PI / 2;
        for (const [x, z] of [
          [-2, -1],
          [2, -1],
          [-2, 1],
          [2, 1],
        ]) {
          const p = put("Corner_Exterior_Wood", s, x, 0, z);
          if (p) p.scale.y = 0.85;
        }
        for (const x of [-1, 1]) {
          put("Roof_Wooden_2x1", s, x, 2.4, 0);
          put("Roof_Wooden_2x1", s, x, 2.4, 0, Math.PI);
        }
        put("Prop_Crate", s, -1, 0, 1.4, 0.2);
        put("Prop_Crate", s, 1.1, 0, 1.5, -0.3);
        put("Prop_Crate", s, 1.1, 1.06, 1.45, 0.4);
        root.add(s);
        s.updateMatrixWorld(true);
        for (const [lx, lz] of [
          [-2, -1],
          [2, -1],
          [-2, 1],
          [2, 1],
          [-1, 1.4],
          [1.1, 1.5],
          [0, 0],
        ]) {
          v.set(lx, 0, lz).applyMatrix4(s.matrixWorld);
          block(v.x, v.z, lx === 0 ? 1.2 : 0.55);
        }
      };
      stall(MARKET.x, MARKET.y - 3.4);
      stall(MARKET.x, MARKET.y + 3.4);
      const marketPlate = signPlate(ctx, "MERCHANT MARKET", "#f3e6c8", "#3a2414");
      marketPlate.position.set(MARKET.x - 2.6, heightAt(MARKET.x, MARKET.y) + 2.7, MARKET.y);
      marketPlate.rotation.y = -Math.PI / 2;
      root.add(marketPlate);
      const wagon = put("Prop_Wagon", root, MARKET.x + 3, heightAt(MARKET.x + 3, MARKET.y + 9), MARKET.y + 9, 2.4);
      if (wagon) block(MARKET.x + 3, MARKET.y + 8, 1.4);

      // Lantai bata plaza (satu instanced mesh).
      const floor = pieces.get("Floor_Brick");
      const floorMesh = floor?.getObjectByProperty("isMesh", true) as THREE.Mesh | undefined;
      if (floorMesh) {
        const cells: THREE.Matrix4[] = [];
        for (let x = -PLAZA_R + 1; x <= PLAZA_R - 1; x += 2) {
          for (let z = -PLAZA_R + 1; z <= PLAZA_R - 1; z += 2) {
            if (Math.hypot(x, z) > PLAZA_R - 0.4) continue;
            const wx = PLAZA.x + x;
            const wz = PLAZA.y + z;
            cells.push(new THREE.Matrix4().makeTranslation(wx, heightAt(wx, wz) + 0.03, wz));
          }
        }
        const inst = new THREE.InstancedMesh(floorMesh.geometry, floorMesh.material, cells.length);
        cells.forEach((c, i) => inst.setMatrixAt(i, c));
        inst.receiveShadow = true;
        root.add(inst);
      }
    },
    undefined,
    () => undefined,
  );

  return {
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
