/**
 * Latar "Hutan Purba" untuk layar pilih & buat karakter: pohon raksasa, rumput bergoyang, semak & pakis,
 * berkas cahaya matahari menembus tajuk, serbuk cahaya melayang. Kanvas terpisah di belakang studio
 * (kanvas studio transparan), jadi kartu karakter yang di-capture tetap berlatar bening.
 */
import * as THREE from "three";
import { drawExpBar, drawTitleBadge } from "./titleCanvas";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { makeLeafCard, loadProp, rng, treeGeometry, windMaterial } from "./world";
import { bowPose, buildAssembly, loadCharacter, loadMocap, playMocap, poseFrame, releaseAssembly, type Assembly } from "./scene";
import { lookKey, roles, type CharacterConfig } from "./config";
import { equipWeapon, type Weapon } from "./weapons";
import { dressGear, gearLookKey, skinWeapon, styleWeapon, type GearDress } from "./gearVisuals";
import { createWeaponAura, type WeaponAura } from "./aura";
import { weaponVfx, type GearLook } from "./gear";

/** Satu slot di layar Pilih Karakter (config null = slot kosong). */
export interface RosterEntry {
  slot: number;
  name: string;
  level: number;
  /** EXP di level ini (bar EXP di label). */
  exp?: number;
  config: CharacterConfig | null;
  /** Gear yang sedang dipakai (tampil di tubuh + senjata bertema + aura, sama seperti di dunia). */
  gear?: GearLook | null;
}

export interface Glade {
  setActive(active: boolean): void;
  /** Tampilkan karakter-karakter akun berdiri di lapangan (layar Pilih Karakter). */
  setRoster(list: RosterEntry[]): void;
  /** Karakter yang sedang dipilih: kuda-kuda siap tempur + sorotan cahaya + cincin rune kelas + flourish. */
  setSelected(slot: number | null): void;
  dispose(): void;
}

export interface GladeOptions {
  low?: boolean;
  /** Kursor mengarah ke slot (null = tidak ada). */
  onHover?: (slot: number | null) => void;
  /** Slot diklik / diketuk. */
  onPick?: (slot: number) => void;
}

/** Posisi berdiri slot 1–3 (tengah sedikit lebih maju). */
const SPOTS = [new THREE.Vector3(-2.05, 0, -0.3), new THREE.Vector3(0, 0, 0.2), new THREE.Vector3(2.05, 0, -0.3)];
/** Kuda-kuda siap tempur per kelas saat disorot kursor. */
/** Gaya santai saat tidak disorot — tiap karakter beda (duduk, lipat tangan, dll). */
const IDLES = ["fold", "idle", "phone", "talk"] as const;
/** Warna kelas untuk cincin rune karakter terpilih. */
const CLASS_RING: Record<string, string> = { melee: "#f59e0b", ranged: "#06b6d4", mage: "#a855f7" };
/** Gerak flourish singkat saat karakter dipilih. */
const FLOURISH: Record<string, string> = { melee: "combo", mage: "spell", ranged: "guard" };
/** Urutan titik untuk karakter yang ada: tengah dulu, lalu kiri, lalu kanan. */
const FILL_ORDER = [1, 0, 2];
const READY: Record<string, string> = { melee: "guard", mage: "spell", ranged: "idle" };

const ASSETS = "/characters/world";

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGlade(canvas: HTMLCanvasElement, opts: GladeOptions = {}): Glade {
  const low = !!opts.low;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 160);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // Langit: hijau-keemasan, terang di kiri atas (arah matahari).
  scene.background = keep(
    canvasTex(16, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, "#fff6d6");
      gr.addColorStop(0.35, "#cfe3a6");
      gr.addColorStop(0.7, "#7fa86a");
      gr.addColorStop(1, "#3d5a33");
      g.fillStyle = gr;
      g.fillRect(0, 0, 16, 256);
    }),
  );
  scene.fog = new THREE.Fog("#cfe0a0", 16, 60);

  const hemi = new THREE.HemisphereLight("#fff4d0", "#5a7a3a", 2.3);
  const sun = new THREE.DirectionalLight("#ffe2a8", 3.8);
  sun.position.set(-9, 16, 6);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -8, near: 1, far: 50 });
  sun.shadow.bias = -0.0005;
  const fill = new THREE.DirectionalLight("#9fd0ff", 0.5);
  fill.position.set(8, 4, 8);
  scene.add(hemi, sun, fill);

  let active = true;
  let disposed = false;
  const time = { value: 0 };
  const r = rng(2024);
  const texLoader = new THREE.TextureLoader();
  const tex = (url: string, srgb: boolean, rep: number) => {
    const t = keep(texLoader.load(url));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  // ---- Tanah: lantai hutan + lapangan terang (sedikit lebih kuning) di tengah.
  const groundGeo = keep(new THREE.CircleGeometry(70, 64));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = keep(
    new THREE.MeshStandardMaterial({ map: tex(`${ASSETS}/tex/forrest_ground_01_diff.jpg`, true, 26), normalMap: tex(`${ASSETS}/tex/forrest_ground_01_nor.jpg`, false, 26), color: "#b9c79a", roughness: 1 }),
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const patch = new THREE.Mesh(
    keep(new THREE.CircleGeometry(4.5, 48)).rotateX(-Math.PI / 2),
    keep(
      new THREE.MeshBasicMaterial({
        map: keep(
          canvasTex(128, 128, (g) => {
            const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
            gr.addColorStop(0, "rgba(255,240,180,0.55)");
            gr.addColorStop(1, "rgba(255,240,180,0)");
            g.fillStyle = gr;
            g.fillRect(0, 0, 128, 128);
          }),
        ),
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  patch.position.y = 0.01;
  scene.add(patch);

  // ---- Pohon: satu pohon raksasa di belakang + barisan pohon hutan.
  const barkMat = keep(new THREE.MeshStandardMaterial({ map: tex(`${ASSETS}/tex/bark_brown_02_diff.jpg`, true, 1), normalMap: tex(`${ASSETS}/tex/bark_brown_02_nor.jpg`, false, 1), roughness: 0.95 }));
  const leafMat = keep(windMaterial(new THREE.MeshStandardMaterial({ alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, color: "#cfe3a8" }), time, 0.012, 2.5));
  void makeLeafCard(new THREE.LoadingManager()).then((t) => {
    keep(t);
    leafMat.map = t;
    leafMat.needsUpdate = true;
  });
  const addTree = (seed: number, variant: number, x: number, z: number, s: number, yaw: number, girth = 1) => {
    const g = treeGeometry(seed, variant);
    keep(g.wood);
    keep(g.leaves);
    const grp = new THREE.Group();
    const wood = new THREE.Mesh(g.wood, barkMat);
    const leaves = new THREE.Mesh(g.leaves, leafMat);
    wood.castShadow = leaves.castShadow = !low;
    wood.receiveShadow = true;
    grp.add(wood, leaves);
    grp.position.set(x, -0.1, z);
    grp.scale.set(s * girth, s, s * girth);
    grp.rotation.y = yaw;
    scene.add(grp);
  };
  addTree(7, 0, -1.5, -12, 2.6, 0.6, 1.9); // pohon raksasa: batang gemuk, tajuk lebar
  const ring = low ? 14 : 24;
  for (let i = 0; i < ring; i++) {
    const a = -Math.PI * 0.95 + (i / (ring - 1)) * Math.PI * 0.9 + (r() - 0.5) * 0.15;
    const d = 13 + r() * 16;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d - 2;
    if (Math.abs(x + 1.5) < 8 && z > -20) continue;
    addTree(31 + i * 7, i % 3, x, z, 0.9 + r() * 0.6, r() * 6.28);
  }
  // Pohon di kiri & kanan depan (bingkai).
  addTree(91, 1, -8.5, 1.5, 1.2, 1.3);
  addTree(97, 0, 9, -1, 1.25, 2.2);

  // ---- Rumput: kartu bersilang berinstans yang bergoyang.
  const bladeTex = keep(
    canvasTex(64, 128, (g) => {
      for (let i = 0; i < 9; i++) {
        const x = 6 + i * 6.5 + (Math.random() - 0.5) * 4;
        const lean = (Math.random() - 0.5) * 18;
        const h = 70 + Math.random() * 55;
        const gr = g.createLinearGradient(0, 128, 0, 128 - h);
        gr.addColorStop(0, "#2f4d1f");
        gr.addColorStop(1, Math.random() < 0.5 ? "#a7cf64" : "#8dbb52");
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - 3, 128);
        g.quadraticCurveTo(x + lean * 0.4, 128 - h * 0.6, x + lean, 128 - h);
        g.quadraticCurveTo(x + lean * 0.4 + 2, 128 - h * 0.5, x + 3, 128);
        g.fill();
      }
    }),
  );
  const tuft = (() => {
    const a = new THREE.PlaneGeometry(0.7, 0.55);
    a.translate(0, 0.275, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    const c = a.clone().rotateY(Math.PI / 4);
    const geo = new THREE.BufferGeometry();
    const merge = [a, b, c];
    const pos: number[] = [];
    const uv: number[] = [];
    const nrm: number[] = [];
    for (const g of merge) {
      const ng = g.toNonIndexed();
      pos.push(...(ng.getAttribute("position").array as Float32Array));
      uv.push(...(ng.getAttribute("uv").array as Float32Array));
      for (let i = 0; i < ng.getAttribute("position").count; i++) nrm.push(0, 1, 0);
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    return keep(geo);
  })();
  const grassMat = keep(windMaterial(new THREE.MeshStandardMaterial({ map: bladeTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), time, 0.22, 0.05));
  const nGrass = low ? 1400 : 3200;
  const grass = new THREE.InstancedMesh(tuft, grassMat, nGrass);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let gi = 0;
  while (gi < nGrass) {
    const x = (r() - 0.5) * 40;
    const z = 3.2 - r() * 28;
    const dc = Math.hypot(x, z);
    if (dc < 1.3 && r() < 0.85) continue; // tempat karakter berdiri sedikit lebih lapang
    if (SPOTS.some((p) => Math.hypot(x - p.x, z - p.z) < 0.75)) continue;
    const s = 0.45 + r() * 0.5 + (dc > 8 ? 0.35 : 0);
    m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3(s, s * (0.8 + r() * 0.6), s));
    grass.setMatrixAt(gi++, m);
  }
  grass.receiveShadow = true;
  scene.add(grass);

  // ---- Bunga kecil di antara rumput.
  const flowerTex = keep(
    canvasTex(32, 32, (g) => {
      g.fillStyle = "#fff";
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#ffd34d";
      g.beginPath();
      g.arc(16, 16, 4, 0, Math.PI * 2);
      g.fill();
    }),
  );
  const flowerGeo = keep(new THREE.PlaneGeometry(0.16, 0.16));
  const flowerMat = keep(new THREE.MeshStandardMaterial({ map: flowerTex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: false }));
  const nFlower = low ? 120 : 260;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, nFlower);
  const palette = ["#ffffff", "#f9a8d4", "#c4b5fd", "#fde68a", "#fecaca"].map((c) => new THREE.Color(c));
  for (let i = 0; i < nFlower; i++) {
    const x = (r() - 0.5) * 30;
    const z = 6 - r() * 24;
    m.compose(new THREE.Vector3(x, 0.2 + r() * 0.25, z), q.setFromEuler(new THREE.Euler(-Math.PI / 2 + (r() - 0.5) * 0.8, r() * 6.28, 0)), new THREE.Vector3(1, 1, 1));
    flowers.setMatrixAt(i, m);
    flowers.setColorAt(i, palette[Math.floor(r() * palette.length)]);
  }
  scene.add(flowers);

  // ---- Semak, pakis & batu berlumut (model Poly Haven yang sama dengan dunia).
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const propSpots: Record<string, [number, number, number, number][]> = {
    fern_02: [[-3.2, 1.2, 1.3, 0.4], [3.6, 0.5, 1.1, 2.1], [-1.4, -5.5, 1.6, 1], [5.5, -4, 1.4, 0.2], [-6, -2.5, 1.5, 2.6], [1.6, 3.2, 0.9, 1.7]],
    shrub_02: [[-5.2, -6, 1.3, 0.3], [6.8, -7, 1.5, 1.9], [-9, -10, 1.8, 0.8], [2.8, -11, 1.4, 2.4]],
    rock_moss_set_01: [[-4.8, -5.5, 0.35, 0.4], [5.2, -4.2, 0.3, 1.5]],
  };
  for (const [id, spots] of Object.entries(propSpots)) {
    if (low && id === "shrub_02") continue;
    void loadProp(id, gltf, texLoader)
      .then((parts) => {
        if (disposed) return;
        for (const [x, z, s, yaw] of spots) {
          for (const { geo, mat } of parts) {
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(x, -0.03, z);
            mesh.scale.setScalar(s);
            mesh.rotation.y = yaw;
            mesh.castShadow = !low;
            mesh.receiveShadow = true;
            scene.add(mesh);
          }
        }
        parts.forEach(({ geo, mat }) => disposables.push(geo, mat));
      })
      .catch(() => undefined);
  }

  // ---- Berkas cahaya (god rays) dari kiri atas menembus tajuk.
  const rayTex = keep(
    canvasTex(64, 256, (g) => {
      const gx = g.createLinearGradient(0, 0, 64, 0);
      gx.addColorStop(0, "rgba(255,255,255,0)");
      gx.addColorStop(0.5, "rgba(255,255,255,1)");
      gx.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gx;
      g.fillRect(0, 0, 64, 256);
      g.globalCompositeOperation = "destination-in";
      const gy = g.createLinearGradient(0, 0, 0, 256);
      gy.addColorStop(0, "rgba(0,0,0,0)");
      gy.addColorStop(0.25, "rgba(0,0,0,1)");
      gy.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gy;
      g.fillRect(0, 0, 64, 256);
    }),
  );
  const rays: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; base: number }[] = [];
  const rayGeo = keep(new THREE.PlaneGeometry(1, 1));
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const mat = keep(new THREE.MeshBasicMaterial({ map: rayTex, color: "#fff1c4", transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const mesh = new THREE.Mesh(rayGeo, mat);
    const w = 0.8 + r() * 1.6;
    mesh.scale.set(w, 16, 1);
    mesh.position.set(-5 + i * 1.8 + r(), 5.5, -3 + r() * 4);
    mesh.rotation.set(0, 0.25, -0.42);
    scene.add(mesh);
    rays.push({ mesh, mat, phase: r() * 6.28, base: 0.16 + r() * 0.16 });
  }

  // ---- Serbuk cahaya melayang.
  const nMotes = low ? 90 : 200;
  const motePos = new Float32Array(nMotes * 3);
  const moteSeed = new Float32Array(nMotes);
  for (let i = 0; i < nMotes; i++) {
    motePos.set([(r() - 0.5) * 18, 0.2 + r() * 6, 4 - r() * 16], i * 3);
    moteSeed[i] = r() * 100;
  }
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = keep(
    new THREE.PointsMaterial({
      size: 0.09,
      map: keep(
        canvasTex(32, 32, (g) => {
          const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
          gr.addColorStop(0, "rgba(255,236,170,1)");
          gr.addColorStop(0.4, "rgba(255,240,170,0.5)");
          gr.addColorStop(1, "rgba(255,240,170,0)");
          g.fillStyle = gr;
          g.fillRect(0, 0, 32, 32);
        }),
      ),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: "#fff2b0",
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // ---- Barisan karakter (layar Pilih Karakter).
  type Spot = {
    slot: number;
    sig: string;
    group: THREE.Group;
    ring: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    label: THREE.Sprite;
    labelMat: THREE.SpriteMaterial;
    hit: THREE.Mesh;
    asm: Assembly | null;
    weapon: Weapon | null;
    dress: GearDress | null;
    aura: WeaponAura | null;
    role: string | null;
    idle: string;
    seat: THREE.Mesh | null;
    hover: number;
    hovered: boolean;
    bow: number;
    t0: number;
    gone: boolean;
  };
  const spots = new Map<number, Spot>();
  // ---- Sorotan karakter terpilih: spotlight lembut dari atas + berkas cahaya + cincin rune berputar.
  let selectedSlot: number | null = null;
  let flourishUntil = 0;
  let clockNow = 0;
  const spot = new THREE.SpotLight("#fff1c9", low ? 0 : 18, 9, 0.42, 0.6, 1.4);
  spot.castShadow = false;
  scene.add(spot, spot.target);
  const shaftMat = keep(
    new THREE.MeshBasicMaterial({
      color: "#fff3cf",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      map: keep(
        canvasTex(8, 128, (g) => {
          const gr = g.createLinearGradient(0, 0, 0, 128);
          gr.addColorStop(0, "rgba(255,255,255,0)");
          gr.addColorStop(0.6, "rgba(255,255,255,0.55)");
          gr.addColorStop(1, "rgba(255,255,255,0.9)");
          g.fillStyle = gr;
          g.fillRect(0, 0, 8, 128);
        }),
      ),
    }),
  );
  const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.35, 0.95, 4.2, 24, 1, true).translate(0, 2.1, 0)), shaftMat);
  shaft.renderOrder = 5;
  scene.add(shaft);
  const runeTex = keep(
    canvasTex(256, 256, (g) => {
      g.translate(128, 128);
      g.strokeStyle = "#ffffff";
      g.lineWidth = 4;
      for (const rad of [118, 96]) {
        g.beginPath();
        g.arc(0, 0, rad, 0, Math.PI * 2);
        g.stroke();
      }
      g.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
        g.lineTo(Math.cos(a + (Math.PI * 2) / 3) * 96, Math.sin(a + (Math.PI * 2) / 3) * 96);
        g.stroke();
      }
      g.font = "bold 20px serif";
      g.fillStyle = "#ffffff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      const glyphs = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.save();
        g.rotate(a);
        g.fillText(glyphs[i], 0, -107);
        g.restore();
      }
    }),
  );
  const runeMat = keep(new THREE.MeshBasicMaterial({ map: runeTex, color: "#f59e0b", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const rune = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2)), runeMat);
  rune.position.y = 0.04;
  scene.add(rune);
  const auraBody = new THREE.Vector3();
  const auraHand = new THREE.Vector3();
  const ringGeo = keep(new THREE.RingGeometry(0.55, 0.72, 48).rotateX(-Math.PI / 2));
  const hitGeo = keep(new THREE.CylinderGeometry(0.55, 0.55, 2.1, 10).translate(0, 1.05, 0));
  const hitMat = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  const labelTexOf = (e: RosterEntry, color: string) =>
    canvasTex(512, 256, (g) => {
      g.textAlign = "center";
      if (e.config) {
        // Badge gelap halus berbingkai amber supaya teks terbaca di atas latar hutan terang.
        const rr = (x: number, y: number, w: number, h: number, rad: number) => {
          g.beginPath();
          g.moveTo(x + rad, y);
          g.arcTo(x + w, y, x + w, y + h, rad);
          g.arcTo(x + w, y + h, x, y + h, rad);
          g.arcTo(x, y + h, x, y, rad);
          g.arcTo(x, y, x + w, y, rad);
          g.closePath();
        };
        rr(36, 14, 440, 214, 28);
        g.fillStyle = "rgba(2,6,23,0.75)";
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = "rgba(245,158,11,0.35)";
        g.stroke();
      }
      g.shadowColor = "rgba(0,0,0,0.85)";
      g.shadowBlur = 14;
      if (e.config) {
        const role = roles.find((r) => r.id === e.config!.role);
        g.font = "600 58px system-ui, sans-serif";
        g.fillStyle = "#ffffff";
        g.fillText(e.name.toUpperCase(), 256, 70);
        g.font = "500 34px system-ui, sans-serif";
        g.fillStyle = color;
        g.fillText(`Lv. ${e.level} · ${role?.label ?? ""}`, 256, 124);
        g.shadowBlur = 0;
        drawTitleBadge(g, e.level, 256, 172, 22);
        drawExpBar(g, e.level, e.exp ?? 0, 146, 204, 220, 8);
      } else {
        g.font = "300 96px system-ui, sans-serif";
        g.fillStyle = "#fff8dc";
        g.fillText("+", 256, 84);
        g.font = "500 34px system-ui, sans-serif";
        g.fillText("Buat karakter", 256, 140);
      }
    });
  const dropSpot = (sp: Spot) => {
    sp.gone = true;
    sp.weapon?.dispose();
    sp.dress?.dispose();
    sp.aura?.dispose();
    if (sp.asm) releaseAssembly(sp.asm);
    scene.remove(sp.group);
    sp.ringMat.dispose();
    sp.labelMat.map?.dispose();
    sp.labelMat.dispose();
    spots.delete(sp.slot);
  };
  const placeSpot = (sp: Spot, pos: THREE.Vector3) => {
    sp.group.position.copy(pos);
    sp.group.rotation.y = -pos.x * 0.1;
  };
  const setRoster = (list: RosterEntry[]) => {
    const want = new Set(list.map((e) => e.slot));
    for (const sp of [...spots.values()]) if (!want.has(sp.slot)) dropSpot(sp);
    // Karakter yang ada menempati tengah dulu; slot kosong mengisi sisanya.
    const filled = list.filter((e) => e.config).sort((a, b) => a.slot - b.slot);
    const empty = list.filter((e) => !e.config).sort((a, b) => a.slot - b.slot);
    const free = FILL_ORDER.slice(filled.length).sort((a, b) => a - b);
    const where = new Map<number, number>();
    filled.forEach((e, i) => where.set(e.slot, FILL_ORDER[i]));
    empty.forEach((e, i) => free[i] !== undefined && where.set(e.slot, free[i]));
    for (const e of list) {
      const pos = SPOTS[where.get(e.slot) ?? -1];
      if (!pos) continue;
      const order = filled.indexOf(e);
      const hash = [...e.name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
      const idle = e.config ? IDLES[(hash + order) % IDLES.length] : "idle";
      const sig = e.config ? `${lookKey(e.config)}|${e.config.role}|${e.name}|${e.level}|${e.exp ?? 0}|${idle}|${gearLookKey(e.gear)}` : "empty";
      const old = spots.get(e.slot);
      if (old?.sig === sig) {
        placeSpot(old, pos);
        continue;
      }
      if (old) dropSpot(old);
      const color = e.config ? (roles.find((r) => r.id === e.config!.role)?.color ?? "#ffffff") : "#fde68a";
      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = -pos.x * 0.1;
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.03;
      const labelMat = new THREE.SpriteMaterial({ map: labelTexOf(e, color), transparent: true, depthWrite: false, depthTest: false, fog: false });
      const label = new THREE.Sprite(labelMat);
      label.scale.set(1.6, 0.8, 1);
      // ±0,5 m di atas kepala (lebih tinggi lagi bila bersayap) → tidak menutupi wajah/mahkota.
      label.position.y = !e.config ? 1.1 : 2.7 + (e.gear?.costume?.wings ? 0.3 : 0);
      label.renderOrder = 10;
      const hit = new THREE.Mesh(hitGeo, hitMat);
      group.add(ring, label, hit);
      scene.add(group);
      const sp: Spot = { slot: e.slot, sig, group, ring, ringMat, label, labelMat, hit, asm: null, weapon: null, dress: null, aura: null, role: e.config?.role ?? null, idle, seat: null, hover: 0, hovered: false, bow: 0, t0: r() * 10, gone: false };
      spots.set(e.slot, sp);
      if (!e.config) continue;
      const cfg = e.config;
      void Promise.all([loadMocap(), loadCharacter(cfg, () => undefined)])
        .then(([, source]) => {
          if (sp.gone || disposed) return;
          const asm = buildAssembly(source, lookKey(cfg));
          asm.root.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) o.castShadow = !low;
          });
          group.add(asm.root);
          playMocap(asm, idle, 0.05); // blend > 0: poseFrame membagi dengan waktu blend
          group.updateMatrixWorld(true);
          for (const inst of asm.instances) poseFrame(inst, 0.1, sp.t0);
          asm.root.updateMatrixWorld(true);
          sp.asm = asm;
          // Gear yang dipakai: tubuh, senjata bertema & aura (sama seperti di dunia).
          sp.dress = dressGear(asm.instances[0].model, e.gear);
          sp.weapon = skinWeapon(styleWeapon(equipWeapon(asm.instances[0].model, cfg.role), e.gear?.weapon), e.gear?.costume?.weaponSkin);
          const theme = weaponVfx(e.gear?.weapon);
          if (theme && theme.tier > 0) {
            sp.aura = createWeaponAura(scene, low);
            sp.aura.set(theme);
          }
          if (sp.hovered || sp.slot === selectedSlot) playMocap(asm, READY[cfg.role] ?? "idle", 0.3);
        })
        .catch((err) => console.error("[glade] gagal memuat karakter", err));
    }
    lookGoal.set(-0.1, list.length ? 1.9 : 2.6, -6);
  };

  // Sorot & klik karakter.
  const pointer = new THREE.Vector2();
  const picker = new THREE.Raycaster();
  let hoverSlot: number | null = null;
  const slotAt = (clientX: number, clientY: number) => {
    const rc = canvas.getBoundingClientRect();
    pointer.set(((clientX - rc.left) / rc.width) * 2 - 1, -((clientY - rc.top) / rc.height) * 2 + 1);
    picker.setFromCamera(pointer, camera);
    const hits = picker.intersectObjects([...spots.values()].map((s) => s.hit), false);
    return hits.length ? ([...spots.values()].find((s) => s.hit === hits[0].object)?.slot ?? null) : null;
  };
  const setHover = (slot: number | null) => {
    if (slot === hoverSlot) return;
    hoverSlot = slot;
    canvas.style.cursor = slot === null ? "" : "pointer";
    for (const sp of spots.values()) {
      const on = sp.slot === slot;
      if (on === sp.hovered) continue;
      sp.hovered = on;
      if (sp.asm && sp.role && sp.slot !== selectedSlot) playMocap(sp.asm, on ? (READY[sp.role] ?? "idle") : sp.idle, on ? 0.25 : 0.45);
    }
    opts.onHover?.(slot);
  };
  const onMove = (e: PointerEvent) => setHover(slotAt(e.clientX, e.clientY));
  const onLeave = () => setHover(null);
  const onClick = (e: MouseEvent) => {
    const slot = slotAt(e.clientX, e.clientY);
    if (slot !== null) opts.onPick?.(slot);
  };
  if (opts.onPick) {
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);
  }

  const setSelected = (slot: number | null) => {
    if (slot === selectedSlot) return;
    const prev = selectedSlot !== null ? spots.get(selectedSlot) : undefined;
    selectedSlot = slot;
    if (prev?.asm && prev.role) playMocap(prev.asm, prev.hovered ? (READY[prev.role] ?? "idle") : prev.idle, 0.4);
    const sp = slot !== null ? spots.get(slot) : undefined;
    if (sp?.asm && sp.role) {
      // Flourish senjata singkat, lalu kuda-kuda siap tempur.
      playMocap(sp.asm, FLOURISH[sp.role] ?? "idle", 0.2);
      flourishUntil = clockNow + 1.3;
    }
  };
  const updateSelection = (dt: number, t: number) => {
    clockNow = t;
    const sp = selectedSlot !== null ? spots.get(selectedSlot) : undefined;
    const on = !!(sp && sp.role);
    if (sp && on) {
      const p = sp.group.position;
      shaft.position.set(p.x, 0, p.z);
      rune.position.set(p.x, 0.04, p.z);
      spot.position.set(p.x, 6.5, p.z + 0.8);
      spot.target.position.set(p.x, 0, p.z);
      runeMat.color.set(CLASS_RING[sp.role!] ?? "#f59e0b");
      if (flourishUntil && t > flourishUntil) {
        flourishUntil = 0;
        if (sp.asm) playMocap(sp.asm, READY[sp.role!] ?? "idle", 0.35);
      }
    }
    const k = 1 - Math.exp(-dt * 5);
    shaftMat.opacity += ((on ? 0.13 : 0) - shaftMat.opacity) * k;
    runeMat.opacity += ((on ? 0.85 : 0) - runeMat.opacity) * k;
    spot.intensity += ((on && !low ? 18 : 0) - spot.intensity) * k;
    rune.rotation.y = t * 0.5;
    rune.scale.setScalar(1 + Math.sin(t * 2) * 0.03);
  };

  const updateRoster = (dt: number, t: number) => {
    updateSelection(dt, t);
    for (const sp of spots.values()) {
      sp.hover += ((sp.hovered ? 1 : 0) - sp.hover) * (1 - Math.exp(-dt * 8));
      sp.ringMat.opacity = 0.3 + sp.hover * 0.55 + Math.sin(t * 2 + sp.t0) * 0.05;
      sp.ring.scale.setScalar(1 + sp.hover * 0.15);
      const s = 1 + sp.hover * 0.12;
      sp.label.scale.set(1.6 * s, 0.8 * s, 1);
      if (!sp.asm) {
        if (!sp.role) sp.label.position.y = 1.1 + Math.sin(t * 1.5 + sp.t0) * 0.06; // slot kosong: "+" melayang
        continue;
      }
      // Menoleh sedikit ke kamera saat disorot.
      const face = -sp.group.position.x * 0.1 + sp.hover * sp.group.position.x * 0.12;
      sp.group.rotation.y = face;
      sp.group.updateMatrixWorld(true);
      for (const inst of sp.asm.instances) poseFrame(inst, dt, t + sp.t0);
      sp.bow += ((sp.role === "ranged" && sp.hovered ? 1 : 0) - sp.bow) * (1 - Math.exp(-dt * 8));
      bowPose(sp.asm, sp.bow, 0.05);
      sp.weapon?.update(t, sp.bow);
      sp.dress?.update(t);
      if (sp.aura) {
        sp.group.getWorldPosition(auraBody);
        if (sp.weapon) sp.weapon.obj.getWorldPosition(auraHand);
        else auraHand.copy(auraBody).setY(auraBody.y + 0.9);
        sp.aura.update(dt, t, auraBody, auraHand, true);
      }
    }
  };

  // ---- Kamera: setinggi mata, melihat ke pohon raksasa; bergoyang pelan.
  const lookAt = new THREE.Vector3(-0.3, 2.6, -6);
  const lookGoal = lookAt.clone();
  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Layar tegak: mundur supaya pohon raksasa tetap masuk.
    camera.fov = w / h < 1 ? 58 : 42;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    timer.update();
    const t = timer.getElapsed();
    const dt = Math.min(0.05, timer.getDelta());
    time.value = t;
    camera.position.set(Math.sin(t * 0.07) * 0.6, 1.75 + Math.sin(t * 0.11) * 0.08, 7.2);
    lookAt.lerp(lookGoal, 1 - Math.exp(-dt * 2));
    camera.lookAt(lookAt);
    updateRoster(dt, t);
    for (const ray of rays) ray.mat.opacity = ray.base * (0.75 + Math.sin(t * 0.5 + ray.phase) * 0.25);
    for (let i = 0; i < nMotes; i++) {
      const s = moteSeed[i];
      motePos[i * 3] += Math.sin(t * 0.3 + s) * dt * 0.12;
      motePos[i * 3 + 1] += (0.08 + Math.sin(t * 0.7 + s) * 0.06) * dt;
      motePos[i * 3 + 2] += Math.cos(t * 0.25 + s) * dt * 0.1;
      if (motePos[i * 3 + 1] > 6.5) motePos[i * 3 + 1] = 0.2;
    }
    moteGeo.getAttribute("position").needsUpdate = true;
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    setRoster,
    setSelected,
    setActive(next) {
      if (next === active || disposed) return;
      active = next;
      cancelAnimationFrame(raf);
      if (active) {
        timer.update();
        raf = requestAnimationFrame(loop);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      for (const sp of [...spots.values()]) dropSpot(sp);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      timer.dispose();
      ro.disconnect();
      grass.dispose();
      flowers.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
