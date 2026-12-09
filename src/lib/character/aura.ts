/**
 * Aura tubuh dari senjata utama (lihat weaponVfx() di gear.ts), tampil di dunia (plaza & lapangan):
 * - Common: tanpa aura.
 * - R: partikel biru halus di sekitar tangan / senjata.
 * - SR: aura api & asap yang berdenyut di sekitar tubuh.
 * - SSR: aura kosmik penuh (cincin di tanah, partikel galaksi yang mengorbit, kilat ungu sesekali).
 */
import * as THREE from "three";
import type { WeaponVfx } from "./gear";
import { createLightning } from "./skillVfx";
import { softTexture, type Vfx } from "./vfx";

interface Mote {
  s: THREE.Sprite;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
}

export interface WeaponAura {
  set(theme: WeaponVfx | null): void;
  /** `body` = posisi kaki pemain, `hand` = titik tangan/senjata, `visible` = false saat orang pertama / tersembunyi. */
  update(dt: number, t: number, body: THREE.Vector3, hand: THREE.Vector3, visible: boolean): void;
  dispose(): void;
}

export function createWeaponAura(scene: THREE.Scene, low: boolean): WeaponAura {
  let theme: WeaponVfx | null = null;
  const map = softTexture();
  const motes: Mote[] = [];
  const pool: THREE.Sprite[] = [];
  const MAX = low ? 40 : 110;
  let acc = 0;
  let boltIn = 2;
  const bolts: Vfx[] = [];

  // Cincin di tanah (SR/SSR) — berdenyut.
  const ringGeo = new THREE.RingGeometry(0.55, 0.95, 48);
  const ringMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  // Cahaya lembut di tubuh (SR/SSR).
  const glowMat = new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Sprite(glowMat);
  glow.visible = false;
  scene.add(glow);

  const spawn = (at: THREE.Vector3, color: THREE.ColorRepresentation, v: THREE.Vector3, life: number, size: number) => {
    if (motes.length >= MAX) return;
    const s = pool.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    (s.material as THREE.SpriteMaterial).color.set(color);
    s.position.copy(at);
    s.scale.setScalar(size);
    s.visible = true;
    scene.add(s);
    motes.push({ s, v, life: 0, max: life, size });
  };
  const clear = () => {
    for (const m of motes) {
      scene.remove(m.s);
      pool.push(m.s);
    }
    motes.length = 0;
    for (const b of bolts) b.dispose();
    bolts.length = 0;
  };
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  return {
    set(next) {
      if (next?.tier === theme?.tier && next?.colorPrimary === theme?.colorPrimary) return;
      theme = next && next.tier > 0 ? next : null;
      clear();
      ring.visible = false;
      glow.visible = false;
    },
    update(dt, t, body, hand, visible) {
      // Partikel lama tetap bergerak & pudar.
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life += dt;
        m.s.position.addScaledVector(m.v, dt);
        const k = m.life / m.max;
        (m.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.min(1, k) * Math.PI);
        m.s.scale.setScalar(m.size * (1 - k * 0.4));
        if (k >= 1) {
          scene.remove(m.s);
          pool.push(m.s);
          motes.splice(i, 1);
        }
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        if (!bolts[i].update(dt)) {
          bolts[i].dispose();
          bolts.splice(i, 1);
        }
      }
      const th = theme;
      const show = !!th && visible;
      ring.visible = show && th!.tier >= 2;
      glow.visible = show && th!.tier >= 2;
      if (!show || !th) return;

      const pulse = 0.5 + 0.5 * Math.sin(t * (th.tier === 3 ? 2.2 : 3.4));
      if (th.tier >= 2) {
        ring.position.set(body.x, body.y + 0.04, body.z);
        ring.scale.setScalar(th.tier === 3 ? 1.35 + pulse * 0.15 : 1 + pulse * 0.12);
        ring.rotation.z = t * 0.6;
        ringMat.color.set(th.tier === 3 ? th.colorSecondary : th.colorPrimary);
        ringMat.opacity = (th.tier === 3 ? 0.55 : 0.35) * (0.6 + pulse * 0.4);
        glow.position.set(body.x, body.y + 1, body.z);
        glow.scale.setScalar(th.tier === 3 ? 2.6 : 2.1);
        glowMat.color.set(th.colorPrimary);
        glowMat.opacity = (th.tier === 3 ? 0.22 : 0.16) * (0.5 + pulse * 0.5);
      }

      // Laju partikel per detik.
      const rate = [0, 10, 26, 40][th.tier] * (low ? 0.5 : 1);
      acc += dt * rate;
      while (acc >= 1) {
        acc -= 1;
        if (th.tier === 1) {
          // R: percikan biru halus di tangan / senjata.
          spawn(hand.clone().add(new THREE.Vector3(rnd(-0.18, 0.18), rnd(-0.15, 0.2), rnd(-0.18, 0.18))), Math.random() < 0.6 ? th.colorPrimary : "#bae6fd", new THREE.Vector3(rnd(-0.1, 0.1), rnd(0.15, 0.4), rnd(-0.1, 0.1)), rnd(0.6, 1), rnd(0.06, 0.11));
        } else if (th.tier === 2) {
          // SR: api & asap naik dari sekitar tubuh.
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.2, 0.55);
          const smoke = Math.random() < 0.3;
          spawn(
            new THREE.Vector3(body.x + Math.cos(a) * r, body.y + rnd(0.05, 1.2), body.z + Math.sin(a) * r),
            smoke ? th.colorSecondary === "#1E1B4B" ? "#3b0764" : "#44403c" : Math.random() < 0.5 ? th.colorPrimary : th.colorSecondary,
            new THREE.Vector3(rnd(-0.05, 0.05), rnd(0.5, 1.1), rnd(-0.05, 0.05)),
            rnd(0.5, 0.9),
            smoke ? rnd(0.22, 0.34) : rnd(0.08, 0.15),
          );
        } else {
          // SSR: partikel galaksi yang mengorbit + bintang putih.
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.45, 0.85);
          const h = rnd(0.1, 1.9);
          const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(rnd(0.6, 1.1));
          const c = Math.random() < 0.15 ? "#ffffff" : Math.random() < 0.5 ? th.colorPrimary : th.colorSecondary;
          spawn(new THREE.Vector3(body.x + Math.cos(a) * r, body.y + h, body.z + Math.sin(a) * r), c, tangent.setY(rnd(0.05, 0.3)), rnd(0.7, 1.2), rnd(0.06, 0.13));
        }
      }
      // SSR: kilat ungu sesekali di sekitar tubuh.
      if (th.tier === 3 && !low) {
        boltIn -= dt;
        if (boltIn <= 0) {
          boltIn = rnd(1.2, 2.6);
          const a = Math.random() * Math.PI * 2;
          const from = new THREE.Vector3(body.x + Math.cos(a) * 0.5, body.y + rnd(1.4, 2), body.z + Math.sin(a) * 0.5);
          const to = new THREE.Vector3(body.x + Math.cos(a + 0.8) * 0.7, body.y + rnd(0.1, 0.5), body.z + Math.sin(a + 0.8) * 0.7);
          bolts.push(createLightning(scene, from, to, { color: "#c084fc", dur: 0.18, jitter: 0.15, segments: 6 }));
        }
      }
    },
    dispose() {
      clear();
      for (const s of pool) {
        scene.remove(s);
        s.material.dispose();
      }
      pool.length = 0;
      scene.remove(ring, glow);
      ringGeo.dispose();
      ringMat.dispose();
      glowMat.dispose();
    },
  };
}
