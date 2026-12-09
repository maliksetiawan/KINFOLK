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
}

/** Lokasi landmark (juga dipakai arena untuk sarang monster tetap). */
export const FORT = { x: 14, z: -60, cells: 7, S: 3 };
export const HAMLET = { x: 56, z: 12, S: 2.4 };

export interface Structures {
  dispose(): void;
}

export function buildStructures(ctx: Ctx): Structures {
  const { scene, loader, heightAt, obstacles } = ctx;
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
          if (src.type === "MeshBasicMaterial") {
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

  // ---------------------------------------------------------------- Benteng Kerangka
  {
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
          for (const sx of [-1, 1]) place(`${C}/flag-banner-long.glb`, x + sx * S * 0.45, z + S * 0.6, base(x, z + S * 0.6, 1), 0, S * 0.8);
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
  {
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
