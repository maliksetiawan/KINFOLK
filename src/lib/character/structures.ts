/**
 * Landmark di luar Zona Aman, disusun dari potongan modular Kenney (CC0):
 * - Benteng Kerangka (Castle Kit) — markas pasukan kerangka di selatan jauh, lengkap dengan mesin perang yang hancur.
 * - Desa Pos Jaga (Retro Medieval Kit) — dua rumah, menara jaga, pagar, tong & peti di padang timur.
 * Potongan berukuran 1 unit (pusat di dasar); `S` mengubahnya ke meter. Tabrakan = deretan lingkaran.
 */
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

interface Ctx {
  scene: THREE.Scene;
  loader: GLTFLoader;
  heightAt: (x: number, z: number) => number;
  obstacles: { x: number; z: number; r: number }[];
  /** PointLight untuk obor (kualitas tinggi). */
  lights?: boolean;
  /** Bangun benteng (peta Shattered Ruins) / desa (peta Whispering Woods). */
  fort?: boolean;
  hamlet?: boolean;
}

/** Lokasi landmark (juga dipakai arena untuk sarang monster tetap). */
/** Benteng tua → reruntuhan di Shattered Ruins (barat). */
export const FORT = { x: -162, z: 23, cells: 7, S: 3 };
/** Desa penebang kayu di tepi Whispering Woods (utara-timur). */
export const HAMLET = { x: 67, z: -142, S: 2.4 };

export interface Structures {
  update(t: number): void;
  dispose(): void;
}

/**
 * Bahan benteng dark-fantasy dari palet atlas Kenney: batu → granit tua (#334155/#1e293b) berpola bata
 * prosedural, atap & bendera → ungu gelap (#3b0764), tiang emas, celah jendela → cahaya lilin hangat.
 */
function castleMaterial(map: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0.05 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPosC;\nvarying vec3 vWNorC;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPosC = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNorC = normalize(mat3(modelMatrix) * objectNormal);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPosC;\nvarying vec3 vWNorC;\nfloat castleGlow;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          // Kotak palet atlas Kenney (16 kolom × 4 baris): pasti, tidak menebak dari warna.
          float col = floor(vMapUv.x * 16.0);
          float row = floor(vMapUv.y * 4.0);
          vec3 c = diffuseColor.rgb;
          castleGlow = 0.0;
          if (row > 2.5 && col < 1.5) {
            // Celah jendela: cahaya lilin hangat.
            diffuseColor.rgb = vec3(0.08, 0.04, 0.01);
            castleGlow = 1.0;
          } else if (row < 2.5) {
            // Atap genteng & bendera: ungu gelap (#3b0764), sedikit bergaris seperti genteng.
            float tile = 0.8 + 0.2 * step(0.25, fract(vWPosC.y * 3.5));
            diffuseColor.rgb = vec3(0.044, 0.002, 0.127) * tile * 1.5;
          } else if (col > 5.5 && col < 7.5) {
            // Tiang bendera: emas tua.
            diffuseColor.rgb = vec3(0.55, 0.3, 0.05);
          } else if (col > 7.5 && col < 11.5) {
            // Kayu mesin perang: gelap & lapuk.
            diffuseColor.rgb = c * 0.35;
          } else {
            // Batu: granit tua #334155 (panel) / #1e293b (rangka & bebatuan) berpola bata.
            vec3 granite = col > 13.5 ? vec3(0.033, 0.053, 0.091) : vec3(0.013, 0.022, 0.044);
            granite *= 1.7;
            vec3 n = abs(normalize(vWNorC));
            vec2 bp = n.y > 0.7 ? vWPosC.xz : (n.x > n.z ? vWPosC.zy : vWPosC.xy);
            bp *= vec2(1.3, 2.6);
            bp.x += step(1.0, mod(floor(bp.y), 2.0)) * 0.5;
            vec2 f = fract(bp);
            float mortar = 1.0 - smoothstep(0.02, 0.08, min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y)));
            float jitter = fract(sin(dot(floor(bp), vec2(12.9898, 78.233))) * 43758.5453);
            granite *= 0.8 + jitter * 0.45;
            diffuseColor.rgb = mix(granite, granite * 0.4, mortar);
          }
        }`,
      )
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.96, 0.62, 0.04) * castleGlow * 2.2;");
  };
  return mat;
}

export function buildStructures(ctx: Ctx): Structures {
  const { scene, loader, heightAt, obstacles } = ctx;
  const anims: ((t: number) => void)[] = [];
  let castleMat: THREE.MeshStandardMaterial | null = null;
  const root = new THREE.Group();
  root.name = "structures";
  scene.add(root);
  const cache = new Map<string, Promise<THREE.Group>>();
  const owned = new Set<THREE.Material>();
  let alive = true;

  const load = (url: string) => {
    let p = cache.get(url);
    if (!p) {
      p = loader.loadAsync(url).then((g) => {
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          // Retro Medieval memakai bahan "unlit" → ganti ke bahan yang terkena cahaya supaya menyatu dengan dunia.
          const src = m.material as THREE.MeshBasicMaterial;
          if (url.includes("/castle/")) {
            castleMat ??= castleMaterial(src.map ?? null);
            owned.add(castleMat);
            m.material = castleMat;
          } else if (src.type === "MeshBasicMaterial") {
            const lit = new THREE.MeshStandardMaterial({ map: src.map, color: src.color, roughness: 0.95, transparent: src.transparent, alphaTest: src.alphaTest });
            owned.add(lit);
            src.dispose();
            m.material = lit;
          } else owned.add(src);
        });
        return g.scene;
      });
      cache.set(url, p);
    }
    return p;
  };

  /** Pasang satu potongan: posisi dunia (x, z), ketinggian dasar y, putaran (kelipatan 90°), skala. */
  const place = (url: string, x: number, z: number, y: number, rot: number, s: number) => {
    void load(url).then((src) => {
      if (!alive) return;
      const o = src.clone();
      o.position.set(x, y, z);
      o.rotation.y = rot;
      o.scale.setScalar(s);
      root.add(o);
    });
  };
  const block = (x: number, z: number, r: number) => obstacles.push({ x, z, r });
  /** Dasar terendah di sekitar titik (supaya potongan tidak melayang di lereng). */
  const base = (x: number, z: number, r: number) => Math.min(heightAt(x, z), heightAt(x + r, z), heightAt(x - r, z), heightAt(x, z + r), heightAt(x, z - r)) - 0.1; // tanah di bawah bangunan sudah diratakan (PADS di world.ts)

  /** Obor dinding: tiang + mangkuk besi + api (berkedip) + cahaya oranye hangat. */
  const torchMats = {
    iron: new THREE.MeshStandardMaterial({ color: "#27272a", roughness: 0.5, metalness: 0.7 }),
    flame: new THREE.MeshBasicMaterial({ color: "#fdba74", transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    core: new THREE.MeshBasicMaterial({ color: "#fff7ed", toneMapped: false }),
  };
  for (const m of Object.values(torchMats)) owned.add(m);
  const torch = (x: number, z: number, y: number) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 6), torchMats.iron);
    pole.position.y = -0.45;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.18, 8), torchMats.iron);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 8).translate(0, 0.32, 0), torchMats.flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6).translate(0, 0.2, 0), torchMats.core);
    g.add(pole, bowl, flame, core);
    g.position.set(x, y, z);
    root.add(g);
    let light: THREE.PointLight | null = null;
    if (ctx.lights) {
      light = new THREE.PointLight("#fb923c", 4, 11, 2);
      light.position.set(x, y + 0.45, z);
      root.add(light);
    }
    const ph = x * 1.7 + z;
    anims.push((t) => {
      const f = 1 + Math.sin(t * 13 + ph) * 0.12 + Math.sin(t * 29 + ph * 2) * 0.06;
      flame.scale.set(1, f, 1);
      flame.rotation.y = t * 2 + ph;
      if (light) light.intensity = 3.6 * f;
    });
  };

  // ---------------------------------------------------------------- Benteng Kerangka
  if (ctx.fort !== false) {
    const C = "/characters/world/castle";
    const { S, cells } = FORT;
    const half = (cells - 1) / 2;
    const floorY = base(FORT.x, FORT.z, half * S);
    const at = (i: number, j: number) => [FORT.x + (i - half) * S, FORT.z + (j - half) * S] as const;
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        const edge = i === 0 || j === 0 || i === cells - 1 || j === cells - 1;
        if (!edge) continue;
        const [x, z] = at(i, j);
        const corner = (i === 0 || i === cells - 1) && (j === 0 || j === cells - 1);
        // Gerbang terbuka di tengah sisi utara (menghadap plaza).
        if (j === cells - 1 && Math.abs(i - half) < 0.6) {
          for (const sx of [-1, 1]) {
            place(`${C}/flag-banner-long.glb`, x + sx * S * 0.45, z + S * 0.6, base(x, z + S * 0.6, 1), 0, S * 0.8);
            torch(x + sx * S * 0.62, z + S * 0.75, base(x, z + S * 0.75, 1) + 2.3);
          }
          continue;
        }
        const y = Math.min(floorY, base(x, z, S * 0.5));
        // Sisi luar menghadap keluar benteng.
        const rot = j === 0 ? Math.PI : j === cells - 1 ? 0 : i === 0 ? -Math.PI / 2 : Math.PI / 2;
        if (corner) {
          place(`${C}/tower-square.glb`, x, z, y, rot, S);
          place(`${C}/tower-square-mid-windows.glb`, x, z, y + 1.31 * S, rot, S);
          place(`${C}/tower-square-top-roof.glb`, x, z, y + 2.31 * S, rot, S);
          block(x, z, S * 0.62);
        } else {
          place(`${C}/wall.glb`, x, z, y, rot, S);
          block(x, z, S * 0.55);
        }
      }
    }
    // Mesin perang yang hancur & batu di luar benteng.
    const deco: [string, number, number, number, number][] = [
      ["siege-catapult-demolished", -1.6, 1.9, 0.6, 1.4],
      ["siege-trebuchet-demolished", 1.8, 1.6, -0.5, 1.3],
      ["siege-ballista-demolished", -1.9, -0.6, 2.2, 1.2],
      ["rocks-large", 1.9, -1.2, 0.4, 1.6],
      ["rocks-small", -0.8, 2.3, 1.1, 1.4],
      ["rocks-small", 2.2, 0.3, 2.6, 1.2],
    ];
    const reach = (half + 1) * S;
    for (const [name, dx, dz, rot, k] of deco) {
      const x = FORT.x + dx * reach * 0.62;
      const z = FORT.z + dz * reach * 0.62;
      place(`${C}/${name}.glb`, x, z, base(x, z, 1), rot, S * 0.55 * k);
      block(x, z, 1.4 * k);
    }
  }

  // ---------------------------------------------------------------- Desa Pos Jaga
  if (ctx.hamlet !== false) {
    const M = "/characters/world/medieval";
    const { S } = HAMLET;
    /** Rumah 2×2 blok: pintu & jendela di depan (+Z lokal), atap pelana. */
    const house = (cx: number, cz: number, rot: number) => {
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      const w = (lx: number, lz: number) => [cx + lx * c + lz * sn, cz - lx * sn + lz * c] as const;
      const y = base(cx, cz, S * 1.2);
      const cells: [number, number, string][] = [
        [-0.5, 0.5, "wall-paint-door"],
        [0.5, 0.5, "wall-paint-window"],
        [-0.5, -0.5, "wall-paint"],
        [0.5, -0.5, "wall-paint-window"],
      ];
      for (const [lx, lz, name] of cells) {
        const [x, z] = w(lx * S, lz * S);
        place(`${M}/${name}.glb`, x, z, y, rot, S);
        block(x, z, S * 0.6);
      }
      // Atap: dua sisi miring saling membelakangi.
      for (const [lx, lz, r] of [
        [-0.5, 0.5, 0],
        [0.5, 0.5, 0],
        [-0.5, -0.5, Math.PI],
        [0.5, -0.5, Math.PI],
      ] as const) {
        const [x, z] = w(lx * S, lz * S);
        place(`${M}/roof.glb`, x, z, y + S, rot + r, S);
      }
    };
    house(HAMLET.x - 5, HAMLET.z - 3, 0.35);
    house(HAMLET.x + 6, HAMLET.z + 2, -0.9);
    // Menara jaga.
    {
      const x = HAMLET.x - 2;
      const z = HAMLET.z + 8;
      const y = base(x, z, S * 0.6);
      place(`${M}/tower-base.glb`, x, z, y, 0, S);
      place(`${M}/tower.glb`, x, z, y + S, 0, S);
      place(`${M}/tower.glb`, x, z, y + S * 2, 0, S);
      place(`${M}/tower-top.glb`, x, z, y + S * 3, 0, S);
      block(x, z, S * 0.55);
    }
    // Pagar kayu melingkar sebagian, tong & peti.
    for (let i = 0; i < 9; i++) {
      const a = -0.6 + i * 0.33;
      const r = 13;
      const x = HAMLET.x + Math.cos(a) * r;
      const z = HAMLET.z + Math.sin(a) * r;
      place(`${M}/fence-wood.glb`, x, z, base(x, z, 0.5), -a, S * 0.8);
      block(x, z, 0.7);
    }
    const props: [string, number, number, number][] = [
      ["barrels", 1.5, -1, 0.3],
      ["detail-barrel", 2.6, -0.2, 0],
      ["detail-crate", -1.2, 3, 0.5],
      ["detail-crate-ropes", -0.2, 3.6, 1.2],
      ["pulley-crate", 3.4, 4.6, 0.2],
    ];
    for (const [name, dx, dz, rot] of props) {
      const x = HAMLET.x + dx;
      const z = HAMLET.z + dz;
      place(`${M}/${name}.glb`, x, z, base(x, z, 0.4) + 0.3, rot, S * 0.55);
      block(x, z, 0.6);
    }
  }

  return {
    update(t) {
      for (const a of anims) a(t);
    },
    dispose() {
      alive = false;
      scene.remove(root);
      root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const m of owned) {
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
    },
  };
}
