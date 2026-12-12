/**
 * Gambar kecil pilihan tampilan (rambut, atasan, sepatu…) untuk Studio: karakter dirender di kanvas
 * offscreen dengan pilihan itu terpasang, lalu disimpan sebagai data URL (di-cache per tampilan).
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildAssembly, cameraFor, loadCharacter, loadMocap, playMocap, poseFrame, releaseAssembly } from "./scene";
import { lookKey, type CharacterConfig } from "./config";
import { dressGear, skinWeapon, styleWeapon } from "./gearVisuals";
import { equipWeapon } from "./weapons";
import type { CostumeLook } from "./costumes";

/** Bingkai gambar: muka, badan atas, kaki, sepatu, seluruh badan, punggung (sayap). */
export type ThumbFrame = "face" | "upper" | "legs" | "feet" | "full" | "back";

const SIZE = 200;
const MAX_CACHE = 160;

interface Thumbnailer {
  /** `costume` = lapisan kostum (aksen procedural, sayap) ikut dipasang. */
  render(config: CharacterConfig, frame: ThumbFrame, costume?: CostumeLook | null): Promise<string>;
}

let shared: Thumbnailer | null = null;

export function getThumbnailer(): Thumbnailer {
  shared ??= createThumbnailer();
  return shared;
}

function createThumbnailer(): Thumbnailer {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight("#fff4e0", 2.4);
  key.position.set(1.5, 3, 3);
  const rim = new THREE.DirectionalLight("#c4b5fd", 2.2);
  rim.position.set(-2.5, 2.5, -2);
  scene.add(key, rim, new THREE.HemisphereLight("#e8ecff", "#2a2438", 0.9));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);

  const cache = new Map<string, Promise<string>>();
  let queue: Promise<unknown> = Promise.resolve();

  const shoot = async (cfg: CharacterConfig, frame: ThumbFrame, costume: CostumeLook | null) => {
    await loadMocap();
    const source = await loadCharacter(cfg, () => undefined);
    const asm = buildAssembly(source, lookKey(cfg));
    scene.add(asm.root);
    let dress: ReturnType<typeof dressGear> | null = null;
    let weapon: ReturnType<typeof skinWeapon> = null;
    try {
      playMocap(asm, "idle", 0.05);
      asm.root.updateMatrixWorld(true);
      for (const inst of asm.instances) poseFrame(inst, 0.1, 0.4);
      // Sedikit miring (3/4) supaya bentuknya terbaca; sayap dilihat dari belakang.
      asm.root.rotation.y = frame === "back" ? Math.PI - 0.55 : -0.32;
      asm.root.updateMatrixWorld(true);
      if (costume) {
        dress = dressGear(asm.instances[0].model, { costume, costumeFem: cfg.gender === "f" });
        // ±3 detik simulasi (30 fps) → kain fisika sudah jatuh tenang & aksen beranimasi di keadaan tampil.
        for (let i = 0; i < 90; i++) dress.update(0.6 + i / 30);
        if (costume.weaponSkin) {
          weapon = skinWeapon(styleWeapon(equipWeapon(asm.instances[0].model, cfg.role), null), costume.weaponSkin);
          // Model senjata KayKit dimuat async → tunggu sebentar lalu terapkan skin.
          for (let i = 0; i < 12; i++) {
            weapon?.update(0.5 + i * 0.05);
            await new Promise((r) => setTimeout(r, 60));
          }
        }
        asm.root.updateMatrixWorld(true);
      }
      const h = asm.height;
      if (frame === "face") {
        const c = cameraFor("face", asm, 1);
        camera.position.copy(c.pos).lerp(c.target, 0.22); // lebih rapat: kepala memenuhi kotak
        camera.fov = c.fov;
        camera.lookAt(c.target);
      } else {
        const [y, d, fov] =
          frame === "upper" ? [asm.headY - 0.32, 1.75, 30] : frame === "legs" ? [h * 0.3, 2.3, 30] : frame === "full" ? [h * 0.52, 2.75, 30] : frame === "back" ? [h * 0.68, 3.2, 30] : [0.16, 1.15, 30];
        camera.fov = fov;
        camera.position.set(0, y + (frame === "feet" ? 0.25 : 0.05), d);
        camera.lookAt(0, y, 0);
      }
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      return canvas.toDataURL("image/png");
    } finally {
      weapon?.dispose();
      dress?.dispose();
      scene.remove(asm.root);
      releaseAssembly(asm);
    }
  };

  return {
    render(cfg, frame, costume = null) {
      const k = `${lookKey(cfg)}|${frame}|${costume ? JSON.stringify(costume) : ""}`;
      let p = cache.get(k);
      if (p) {
        cache.delete(k);
        cache.set(k, p);
        return p;
      }
      // Satu per satu (kanvas & scene dipakai bergantian).
      p = queue.then(() => shoot(cfg, frame, costume));
      queue = p.catch(() => undefined);
      cache.set(k, p);
      p.catch(() => cache.delete(k));
      while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
      return p;
    },
  };
}
