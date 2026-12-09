/**
 * Pertarungan real-time (action RPG) di seluruh dunia — monster tersebar di padang, hutan & bukit
 * (di luar Zona Aman plaza), mengembara di sekitar sarangnya, mengejar bila pemain mendekat, lalu bangkit lagi.
 *
 * Gaya bertarung ditentukan otomatis dari tampilan karakter (combatStyleOf):
 * Serangan dasar (root skill tree): Vanguard = Iron Slash (3 tebasan), Ranger = Rapid Shot (tahan klik = ngeker),
 * Arcanist = Arcane Bolt (homing). Slot [E] [R] [Q] & Pasif berisi skill dari skill tree (skills.ts) yang dipasang
 * pemain — dijalankan lewat SKILLS[id] di bawah, lengkap dengan VFX dari skillVfx.ts.
 * Mana & HP pulih sendiri di luar pertarungan.
 * Statistik (crit rate, defense, precision, MP, CDR) datang dari atribut karakter lewat setFighter.
 *
 * world.ts membaca `displacement`, `faceAngle`, `moveScale`, `engaged` & `anim` dari sini.
 * Musuh memberi indikator merah di tanah sebelum menyerang (bisa dihindari dengan dodge).
 */
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clampLevel, type CharacterConfig } from "./config";
import { defenseK, foeScale } from "./progression";
import { skillById, type Loadout } from "./skills";
import type { WeaponVfx } from "./gear";
import { createBeam, createChains, createLightning, createDebris, createExplosionBall, createGhostTrail, createGroundWave, createMeteor, createRingPulse, createRuneCircle, createSkyBeam, createStarfall, createStunStars, createTrapCrystal, createVortex, disposeSkillLights, warmSkillLights } from "./skillVfx";
import { buildEnemy, ENEMY_COLOR, WHITE, type EnemyModel } from "./enemies";
import { createDarkAuraExplosion, createShockwave, createSlashArc, softTexture, type Vfx } from "./vfx";

// ------------------------------------------------------------------ Gaya bertarung
export type CombatStyle = "melee" | "ranged" | "mage";

export const COMBAT_STYLES: Record<CombatStyle, { label: string; role: string; attack: string; skill: string; skill2: string; ult: string; color: string }> = {
  melee: { label: "Vanguard", role: "Melee", attack: "Combo tebasan 3×", skill: "Dash Strike", skill2: "Badai Pedang", ult: "Hantaman Bumi", color: "#93c5fd" },
  ranged: { label: "Ranger", role: "Ranged", attack: "Rapid Shot / ngeker", skill: "Backflip + Ranjau", skill2: "Tembakan Kipas", ult: "Hujan Panah", color: "#67e8f9" },
  mage: { label: "Arcanist", role: "Mage", attack: "Bola sihir homing", skill: "Dark Nova", skill2: "Segel Es", ult: "Pilar Energi", color: "#c084fc" },
};

/** Gaya bertarung = kelas yang dipilih pemain. */
export function combatStyleOf(c: CharacterConfig): CombatStyle {
  return c.role;
}

// ------------------------------------------------------------------ API
/** Data musuh lapangan — id & hadiah per kill SAMA dengan game_field_loot() di server. */
export const FOES: Record<string, { name: string; hp: number; atk: number; coins: number; exp: number; aggro: number }> = {
  mushroom: { name: "Jamur Racun", hp: 60, atk: 7, coins: 3, exp: 6, aggro: 6 },
  slime: { name: "Slime Bayangan", hp: 80, atk: 8, coins: 4, exp: 8, aggro: 7 },
  bat: { name: "Kelelawar Senja", hp: 70, atk: 10, coins: 5, exp: 10, aggro: 11 },
  wisp: { name: "Roh Api", hp: 90, atk: 11, coins: 6, exp: 12, aggro: 12 },
  wolf: { name: "Serigala Kabut", hp: 130, atk: 12, coins: 7, exp: 13, aggro: 10 },
  boar: { name: "Babi Taring", hp: 140, atk: 13, coins: 7, exp: 14, aggro: 9 },
  golem: { name: "Golem Batu", hp: 300, atk: 17, coins: 15, exp: 28, aggro: 8 },
  treant: { name: "Treant Tua", hp: 420, atk: 20, coins: 22, exp: 40, aggro: 9 },
  skel_minion: { name: "Kerangka Prajurit", hp: 110, atk: 11, coins: 6, exp: 11, aggro: 9 },
  skel_rogue: { name: "Kerangka Pemanah", hp: 100, atk: 12, coins: 7, exp: 13, aggro: 13 },
  skel_mage: { name: "Kerangka Penyihir", hp: 120, atk: 14, coins: 9, exp: 17, aggro: 12 },
  skel_warrior: { name: "Kerangka Ksatria", hp: 240, atk: 16, coins: 13, exp: 24, aggro: 9 },
};

export const MANA_MAX = 100;
export const SKILL_COST = 25;
export const ULT_COST = 60;
export const ULT_CD = 16;

export interface CombatHud {
  style: CombatStyle;
  hp: number;
  maxHp: number;
  mana: number;
  stamina: number;
  maxMana: number;
  /** Skill terpasang di [E] [R] [Q] (null = slot kosong) + sisa cooldown. */
  slots: Record<"E" | "R" | "Q", { id: string; name: string; color: string; left: number; cd: number; mana: number } | null>;
  passive: { id: string; name: string; color: string } | null;
  /** Sedang dikejar / baru menyerang. */
  engaged: boolean;
  /** Pingsan (menunggu bangkit di plaza). */
  down: boolean;
  /** Musuh terdekat yang sedang dilawan. */
  target: { name: string; hp: number; max: number } | null;
}
export type CombatInput = "attack" | "skill" | "skill2" | "ult" | "dash";

/** Statistik tempur dari progression.combatProfile (selain hp/atk semuanya opsional). */
export interface FighterStats {
  hp: number;
  atk: number;
  def?: number;
  mp?: number;
  critRate?: number;
  cdr?: number;
  precision?: number;
  /** Bonus damage skill (pasif gear SSR). */
  skillDmg?: number;
  /** Lifesteal (pasif gear SSR). */
  lifesteal?: number;
}

/** Dipakai komponen HUD (React). */
export interface FieldCombat {
  /** Nyalakan (karakter online) dengan statistik & gaya bertarung; null = matikan. */
  /** critMul = pengali damage kritikal (dasar 1.5, naik dengan Agility & bonus gelar). level = kunci skill. */
  /** `level` = level pemain: monster lapangan menyesuaikan (kurva eksponensial yang sama). */
  /** `vfx` = tema efek dari senjata utama (warna serangan, efek kena, aura). */
  setFighter(f: { stats: FighterStats; style: CombatStyle; level: number; critMul?: number; loadout?: Loadout; vfx?: WeaponVfx | null } | null): void;
  hud(): CombatHud;
  input(action: CombatInput): void;
  /** Ambil (dan kosongkan) jumlah musuh yang dikalahkan sejak panggilan terakhir. */
  drainKills(): Record<string, number>;
  /** Posisi monster hidup (untuk peta dunia). */
  foeDots(): { x: number; z: number; boss: boolean }[];
  /** Kembalikan kill yang gagal dikirim. */
  restoreKills(k: Record<string, number>): void;
}

interface Ctx {
  scene: THREE.Scene;
  loader: GLTFLoader;
  heightAt: (x: number, z: number) => number;
  canvasTexture: (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;
  low: boolean;
  /** Zona aman (plaza) — monster tidak masuk. */
  safe: { x: number; z: number; r: number };
  /** Jari-jari dunia yang bisa dijelajah (dari titik 0,0). */
  playR: number;
  /** Rintangan (pohon, bangunan) — monster tidak menembus. */
  obstacles: { x: number; z: number; r: number }[];
  /** Sarang tetap (mis. di dalam benteng). */
  fixedCamps: { id: string; x: number; z: number; n: number }[];
  /** Area tanpa sarang acak (landmark). */
  avoid: { x: number; z: number; r: number }[];
  /** Titik terlarang untuk monster (air dalam). */
  blocked: (x: number, z: number) => boolean;
  /** Durasi animasi mocap (detik). */
  duration: (name: string) => number;
  playerTop: () => number;
  /** Lompat salto ke belakang (Backflip Trap). */
  backflip: () => void;
  /** Lompat tinggi (Earthshatter). */
  leap?: () => void;
  /** Pingsan → pindahkan pemain ke titik bangkit. */
  respawn: () => void;
}

export interface Arena {
  combat: FieldCombat;
  /** Pertarungan aktif (karakter online). */
  readonly enabled: boolean;
  /** Sedang dalam pertarungan (dikejar musuh / baru menyerang). */
  readonly engaged: boolean;
  readonly down: boolean;
  readonly shake: number;
  readonly darken: number;
  /** Animasi aksi pemain ("" = jalan/diam biasa). */
  readonly anim: string;
  readonly animSeq: number;
  /** Animasi diam saat bertarung (kuda-kuda). */
  readonly idleAnim: string;
  readonly style: CombatStyle;
  /** Arah hadap paksa (lock-on) atau null. */
  readonly faceAngle: number | null;
  /** 0..1 pengali kecepatan jalan (melambat saat menyerang). */
  readonly moveScale: number;
  /** Perpindahan tambahan frame ini (dash, maju saat menebas, salto). */
  displacement(dt: number): THREE.Vector2;
  update(dt: number, t: number, player: { pos: THREE.Vector3; facing: number; move: THREE.Vector3 }): void;
  /** Bidikan kamera (mouse terkunci → crosshair di tengah layar); null = bidik otomatis. */
  setAim(origin: THREE.Vector3 | null, dir?: THREE.Vector3): void;
  /** Ranger: tahan klik = tarik busur (ngeker), lepas = tembak. Klik cepat = tembakan biasa. */
  bowDraw(): boolean;
  bowRelease(): void;
  /** -1 = tidak menarik busur, selain itu 0..1 kekuatan tarikan. */
  readonly drawCharge: number;
  dispose(): void;
}

type PopKind = "dmg" | "crit" | "heal" | "info" | "hurt";

/** Parameter AI per jenis musuh. */
const AI: Record<string, { speed: number; range: number; windup: number; strike: number; recover: number; kind: "slam" | "lunge" | "smash" | "bolt" | "hex"; radius: number; length: number; width: number; mult: number }> = {
  slime: { speed: 2.2, range: 2.7, windup: 0.85, strike: 0.36, recover: 1.1, kind: "slam", radius: 1.7, length: 0, width: 0, mult: 1 },
  mushroom: { speed: 1.6, range: 2.4, windup: 0.9, strike: 0.34, recover: 1.2, kind: "slam", radius: 1.5, length: 0, width: 0, mult: 1 },
  wolf: { speed: 4.3, range: 5.6, windup: 0.65, strike: 0.3, recover: 0.9, kind: "lunge", radius: 0, length: 6.2, width: 1.4, mult: 1 },
  bat: { speed: 4.8, range: 6, windup: 0.55, strike: 0.28, recover: 0.8, kind: "lunge", radius: 0, length: 6.5, width: 1.2, mult: 1 },
  boar: { speed: 3.6, range: 7.5, windup: 0.75, strike: 0.45, recover: 1.3, kind: "lunge", radius: 0, length: 9, width: 1.6, mult: 1.2 },
  wisp: { speed: 2.4, range: 9, windup: 0.8, strike: 0.2, recover: 1.4, kind: "bolt", radius: 0, length: 11, width: 0.9, mult: 1 },
  golem: { speed: 1.7, range: 3, windup: 1.15, strike: 0.34, recover: 1.5, kind: "smash", radius: 2.6, length: 0, width: 0, mult: 1.3 },
  treant: { speed: 1.4, range: 3.4, windup: 1.3, strike: 0.36, recover: 1.7, kind: "smash", radius: 3.2, length: 0, width: 0, mult: 1.4 },
  skel_minion: { speed: 2.8, range: 2.6, windup: 0.6, strike: 0.3, recover: 0.9, kind: "smash", radius: 1.6, length: 0, width: 0, mult: 1 },
  skel_warrior: { speed: 2.2, range: 3, windup: 0.9, strike: 0.34, recover: 1.2, kind: "smash", radius: 2.3, length: 0, width: 0, mult: 1.2 },
  skel_rogue: { speed: 2.6, range: 10, windup: 0.75, strike: 0.2, recover: 1.2, kind: "bolt", radius: 0, length: 12, width: 0.7, mult: 1 },
  skel_mage: { speed: 2, range: 9, windup: 1.0, strike: 0.4, recover: 1.5, kind: "hex", radius: 2, length: 0, width: 0, mult: 1.1 },
};
/** Musuh besar: lebih sulit didorong, badan lebih lebar. */
const BIG = new Set(["golem", "treant", "skel_warrior"]);
/** Musuh yang memantul saat bergerak. */
const HOPPY = new Set(["slime", "mushroom"]);

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Acak tetap (seed) supaya sarang monster selalu di tempat yang sama. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const angleTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function createArena(ctx: Ctx): Arena {
  const { scene, low } = ctx;
  const glow = softTexture();
  const groundAt = (x: number, z: number) => ctx.heightAt(x, z);

  // ---------------------------------------------------------------- Jam & antrian aksi
  let clock = 0;
  const queue: { at: number; fn: () => void }[] = [];
  const after = (s: number, fn: () => void) => queue.push({ at: clock + s, fn });

  // ---------------------------------------------------------------- Status pemain
  let active = false;
  let down = false;
  let style: CombatStyle = "melee";
  const pPos = new THREE.Vector3();
  let pFacing = 0;
  const moveDir = new THREE.Vector3(0, 0, 1);
  let hp = 100;
  let maxHp = 100;
  let atk = 10;
  let critMul = 1.5;
  let critRate = 0.15;
  let def = 0;
  let playerLevel = 1;
  let skillDmg = 0;
  let lifesteal = 0;
  let lifestealAt = 0;
  // Tema VFX senjata utama (null = efek bawaan).
  let theme: WeaponVfx | null = null;
  let skillThemeAt = 0;
  let defK = 50;
  let precision = 0.82;
  let cdr = 0;
  let maxMana = MANA_MAX;
  let stamina = 100;
  let staminaWait = 0;
  let mana = MANA_MAX;
  // Skill tree: loadout yang terpasang, cooldown per slot & status pasif.
  let loadout: Loadout = { E: null, R: null, Q: null, P: null };
  const slotReady: Record<"E" | "R" | "Q", number> = { E: 0, R: 0, Q: 0 };
  const passive = (key: string) => loadout.P === `${style}.${key}`;
  let castSeq = 0;
  let siphonedCast = -1;
  let basicCount = 0;
  let overloadArmed = false;
  let quickUntil = 0;
  let bloodlustAt = -10;
  let engagedUntil = 0;
  let hurtAt = -10;
  let target: Foe | null = null;
  const kills: Record<string, number> = {};
  let nextAttack = 0;
  let dashReady = 0;
  let combo = -1;
  let lastAttack = -10;
  let invulnUntil = 0;
  let faceAngle: number | null = null;
  let faceUntil = 0;
  let moveScale = 1;
  let moveScaleUntil = 0;
  let anim = "";
  let animLoop = "";
  let animUntil = 0;
  let animSeq = 0;
  let shake = 0;
  let darken = 0;
  const pushes: { dir: THREE.Vector2; dist: number; dur: number; t: number }[] = [];
  const sweeps: { until: number; radius: number; hit: Set<Foe>; onHit: (f: Foe) => void }[] = [];

  const playAnim = (name: string, dur: number) => {
    anim = name;
    animUntil = clock + dur;
    animSeq++;
  };
  const loopAnim = (name: string) => {
    animLoop = name;
    anim = name;
    animUntil = 0;
    animSeq++;
  };
  const face = (angle: number, dur: number) => {
    faceAngle = angle;
    faceUntil = clock + dur;
  };
  const slow = (scale: number, dur: number) => {
    moveScale = scale;
    moveScaleUntil = clock + dur;
  };
  const push = (dir: THREE.Vector2, dist: number, dur: number) => pushes.push({ dir: dir.clone().normalize(), dist, dur, t: 0 });
  const forward = () => new THREE.Vector2(Math.sin(pFacing), Math.cos(pFacing));
  const chest = () => pPos.clone().add(new THREE.Vector3(0, 1.1, 0));

  // ---------------------------------------------------------------- Partikel, kilatan, angka melayang
  const particles: { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; size: number; grow: number; gravity: number }[] = [];
  const spark = (p: THREE.Vector3, color: THREE.ColorRepresentation, o: { v?: THREE.Vector3; life?: number; size?: number; grow?: number; gravity?: number } = {}) => {
    if (particles.length > (low ? 140 : 360)) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.copy(p);
    scene.add(s);
    particles.push({ s, v: o.v ?? new THREE.Vector3(), life: 0, max: o.life ?? 0.5, size: o.size ?? 0.2, grow: o.grow ?? 0, gravity: o.gravity ?? 0 });
  };
  const burst = (p: THREE.Vector3, color: THREE.ColorRepresentation, count: number, speed: number, size = 0.12) => {
    for (let i = 0; i < (low ? Math.ceil(count / 2) : count); i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      spark(p, color, { v, life: 0.3 + Math.random() * 0.35, size: size * (0.6 + Math.random()), gravity: 4 });
    }
  };
  const light = low ? null : new THREE.PointLight("#ffffff", 0, 9, 1.6);
  if (light) scene.add(light);
  // Lampu untuk efek skill disiapkan sekarang (bukan saat skill keluar) supaya tidak tersendat.
  if (!low) warmSkillLights(scene, 2);
  const flash = (p: THREE.Vector3, color: THREE.ColorRepresentation, size = 1.4, power = 24) => {
    spark(p, color, { life: 0.2, size: size * 0.3, grow: size * 4 });
    spark(p, "#ffffff", { life: 0.1, size: size * 0.2, grow: size * 2.5 });
    if (light) {
      light.color.set(color);
      light.position.copy(p);
      light.intensity = Math.max(light.intensity, power);
    }
  };

  const pops: { s: THREE.Sprite; tex: THREE.Texture; life: number; base: THREE.Vector3; big: boolean }[] = [];
  const POP_STYLE: Record<PopKind, { fill: string; stroke: string; size: number }> = {
    dmg: { fill: "#ffffff", stroke: "#1e293b", size: 92 },
    crit: { fill: "#fde047", stroke: "#9a3412", size: 116 },
    heal: { fill: "#86efac", stroke: "#14532d", size: 92 },
    info: { fill: "#e0e7ff", stroke: "#312e81", size: 70 },
    hurt: { fill: "#fca5a5", stroke: "#7f1d1d", size: 96 },
  };
  const pop = (at: THREE.Vector3, text: string, kind: PopKind) => {
    const st = POP_STYLE[kind];
    const tex = ctx.canvasTexture(512, 192, (g) => {
      g.font = `900 ${st.size}px system-ui, -apple-system, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = 18;
      g.strokeStyle = st.stroke;
      g.strokeText(text, 256, 96, 500);
      g.fillStyle = st.fill;
      g.fillText(text, 256, 96, 500);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, fog: false }));
    s.renderOrder = 13;
    const base = at.clone();
    base.x += (Math.random() - 0.5) * 0.6;
    scene.add(s);
    pops.push({ s, tex, life: 0, base, big: kind === "crit" });
  };
  const vfx: Vfx[] = [];

  // ---------------------------------------------------------------- Indikator serangan musuh (di tanah)
  interface Telegraph {
    group: THREE.Group;
    set(p: number): void;
    dispose(): void;
  }
  const teleMats: THREE.Material[] = [];
  const makeTele = (color: THREE.ColorRepresentation, opacity: number) => {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    teleMats.push(m);
    return m;
  };
  const circleTele = (at: THREE.Vector3, r: number, color: THREE.ColorRepresentation = "#ef4444"): Telegraph => {
    const group = new THREE.Group();
    group.position.set(at.x, groundAt(at.x, at.z) + 0.07, at.z);
    const ringGeo = new THREE.RingGeometry(r * 0.93, r, 56);
    const fillGeo = new THREE.CircleGeometry(r, 56);
    const ringMat = makeTele(color, 0.9);
    const baseMat = makeTele(color, 0.14);
    const fillMat = makeTele(color, 0.38);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const base = new THREE.Mesh(fillGeo, baseMat);
    const fill = new THREE.Mesh(fillGeo, fillMat);
    for (const m of [ring, base, fill]) m.rotation.x = -Math.PI / 2;
    fill.position.y = 0.01;
    ring.position.y = 0.02;
    group.add(base, fill, ring);
    scene.add(group);
    return {
      group,
      set(p) {
        fill.scale.setScalar(Math.max(0.001, p));
        ringMat.opacity = 0.6 + Math.sin(clock * 20) * 0.3 * p;
      },
      dispose() {
        scene.remove(group);
        ringGeo.dispose();
        fillGeo.dispose();
        for (const m of [ringMat, baseMat, fillMat]) {
          m.dispose();
          teleMats.splice(teleMats.indexOf(m), 1);
        }
      },
    };
  };
  const lineTele = (from: THREE.Vector3, angle: number, length: number, width: number): Telegraph => {
    const group = new THREE.Group();
    group.position.set(from.x, groundAt(from.x, from.z) + 0.07, from.z);
    group.rotation.y = angle;
    const geo = new THREE.PlaneGeometry(width, 1);
    const baseMat = makeTele("#ef4444", 0.16);
    const fillMat = makeTele("#ef4444", 0.42);
    const base = new THREE.Mesh(geo, baseMat);
    const fill = new THREE.Mesh(geo, fillMat);
    // Bidang XY → lantai, sumbu +Y bidang mengarah ke depan (+Z grup).
    for (const m of [base, fill]) m.rotation.x = Math.PI / 2;
    base.scale.y = length;
    base.position.z = length / 2;
    fill.position.y = 0.01;
    group.add(base, fill);
    scene.add(group);
    return {
      group,
      set(p) {
        const l = Math.max(0.001, p * length);
        fill.scale.y = l;
        fill.position.z = l / 2;
      },
      dispose() {
        scene.remove(group);
        geo.dispose();
        for (const m of [baseMat, fillMat]) {
          m.dispose();
          teleMats.splice(teleMats.indexOf(m), 1);
        }
      },
    };
  };

  // ---------------------------------------------------------------- Musuh
  interface Foe {
    model: EnemyModel | null;
    id: string;
    name: string;
    hp: number;
    max: number;
    atk: number;
    pos: THREE.Vector3;
    facing: number;
    state: "spawn" | "idle" | "chase" | "windup" | "strike" | "recover" | "stun" | "return" | "dead";
    home: THREE.Vector3;
    wander: THREE.Vector3;
    respawnAt: number;
    lv: number;
    t: number;
    kv: THREE.Vector2;
    flash: number;
    spawn: number;
    dying: number;
    stunUntil: number;
    cdUntil: number;
    tele: Telegraph | null;
    target: THREE.Vector3;
    from: THREE.Vector3;
    dir: THREE.Vector2;
    hitDone: boolean;
    bar: { sprite: THREE.Sprite; tex: THREE.CanvasTexture; shown: number };
    height: number;
  }
  const foes: Foe[] = [];
  let foeToken = 0;
  const canAct = () => active && !down;

  const drawBar = (f: Foe) => {
    const c = f.bar.tex.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, 384, 112);
    g.font = "700 36px system-ui, -apple-system, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 7;
    g.strokeStyle = "rgba(0,0,0,0.6)";
    g.strokeText(f.name, 192, 30, 370);
    g.fillStyle = "#ffffff";
    g.fillText(f.name, 192, 30, 370);
    g.fillStyle = "rgba(10,10,14,0.75)";
    g.beginPath();
    g.roundRect(22, 64, 340, 30, 15);
    g.fill();
    const k = Math.max(0, f.hp / f.max);
    if (k > 0) {
      g.fillStyle = f.state === "stun" ? "#fbbf24" : "#f43f5e";
      g.beginPath();
      g.roundRect(28, 69, 328 * k, 20, 10);
      g.fill();
    }
    f.bar.tex.needsUpdate = true;
  };

  const foeChest = (f: Foe) => f.pos.clone().add(new THREE.Vector3(0, f.height * 0.5, 0));
  const alive = () => foes.filter((f) => f.state !== "dead");
  const nearest = (range: number): Foe | null => {
    let best: Foe | null = null;
    let bd = range;
    for (const f of alive()) {
      if (f.state === "spawn" && f.spawn < 0.5) continue;
      const d = Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- Bidikan crosshair
  const aimOrigin = new THREE.Vector3();
  const aimDir = new THREE.Vector3(0, 0, -1);
  let aimOn = false;
  /** Musuh yang paling dekat dengan garis bidik (kerucut sempit di depan kamera). */
  const aimTarget = (range: number): Foe | null => {
    let best: Foe | null = null;
    let bs = Infinity;
    for (const f of alive()) {
      if (f.state === "spawn" && f.spawn < 0.5) continue;
      if (Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z) > range) continue;
      const v = foeChest(f).sub(aimOrigin);
      const along = v.dot(aimDir);
      if (along <= 0) continue;
      const perp = v.addScaledVector(aimDir, -along).length();
      const tol = 0.9 + f.height * 0.35 + along * 0.05;
      if (perp < tol && perp / along < bs) {
        bs = perp / along;
        best = f;
      }
    }
    return best;
  };
  /** Titik yang ditunjuk crosshair (tanah pertama yang kena, maks 35 m). */
  const aimPoint = () => {
    const p = new THREE.Vector3();
    for (let d = 2; d <= 35; d += 1) {
      p.copy(aimOrigin).addScaledVector(aimDir, d);
      if (p.y <= groundAt(p.x, p.z)) return p;
    }
    return p;
  };
  /** Target serangan: mode crosshair → yang dibidik (melee: terdekat di depan kamera); otomatis → terdekat. */
  const pickTarget = (range: number, melee = false): Foe | null => {
    if (!aimOn) return nearest(range);
    if (!melee) return aimTarget(range);
    const camYaw = Math.atan2(aimDir.x, aimDir.z);
    let best: Foe | null = null;
    let bd = range;
    for (const f of alive()) {
      const d = Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z);
      if (d < bd && (d < 1.5 || angleDiff(angleTo(pPos, f.pos), camYaw) < 1.1)) {
        bd = d;
        best = f;
      }
    }
    return best;
  };
  /** Mode crosshair tanpa target: hadap ke arah kamera. */
  const faceAim = (dur: number) => {
    if (!aimOn) return;
    pFacing = Math.atan2(aimDir.x, aimDir.z);
    face(pFacing, dur);
  };

  // ---------------------------------------------------------------- Ngeker (tahan tarik busur)
  /** Waktu mulai menarik busur; -1 = tidak menarik. */
  let drawStart = -1;
  const DRAW_TAP = 0.2;
  const DRAW_FULL = 0.9;
  const drawCharge = () => (drawStart < 0 ? -1 : THREE.MathUtils.clamp((clock - drawStart - DRAW_TAP) / (DRAW_FULL - DRAW_TAP), 0, 1));

  /** Sarang monster: makin jauh dari plaza makin kuat. Posisi tetap (seed). */
  const camps = (() => {
    const r = seeded(9173);
    const list: { id: string; x: number; z: number; n: number }[] = ctx.fixedCamps.map((c) => ({ ...c, n: low ? Math.max(1, c.n - 1) : c.n }));
    const want = list.length + (low ? 18 : 30);
    let tries = 0;
    while (list.length < want && tries++ < 1500) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * (ctx.playR - 8);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const ds = Math.hypot(x - ctx.safe.x, z - ctx.safe.z);
      if (ds < ctx.safe.r + 9 || ctx.blocked(x, z)) continue;
      if (list.some((c) => Math.hypot(c.x - x, c.z - z) < 12)) continue;
      if (ctx.avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r)) continue;
      const roll = r();
      const pick = (ids: string[]) => ids[Math.min(ids.length - 1, Math.floor(roll * ids.length))];
      const id =
        ds < 45
          ? pick(["mushroom", "slime", "slime", "bat", "skel_minion"])
          : ds < 72
            ? pick(["slime", "bat", "wolf", "boar", "wisp", "mushroom", "skel_minion", "skel_rogue", "skel_mage"])
            : pick(["wolf", "wisp", "boar", "golem", "treant", "skel_warrior", "skel_rogue", "skel_mage", "skel_minion"]);
      const n = { mushroom: 5, slime: 4, bat: 3, wisp: 2, wolf: 3, boar: 2, golem: ds > 85 ? 2 : 1, treant: 1, skel_minion: 4, skel_rogue: 2, skel_mage: 2, skel_warrior: 1 }[id] ?? 2;
      list.push({ id, x, z, n: low ? Math.max(1, n - 1) : n + (n >= 3 ? Math.floor(r() * 2) : 0) });
    }
    return list;
  })();

  const makeFoe = (id: string, home: THREE.Vector3, token: number) => {
    const spec = FOES[id] ?? FOES.slime;
    const tex = ctx.canvasTexture(384, 112, () => undefined);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, fog: false }));
    sprite.scale.set(0.15, 0.044, 1);
    sprite.renderOrder = 12;
    sprite.visible = false;
    scene.add(sprite);
    const f: Foe = {
      model: null,
      id,
      name: spec.name,
      hp: spec.hp,
      max: spec.hp,
      atk: spec.atk,
      pos: home.clone(),
      home: home.clone(),
      wander: home.clone(),
      respawnAt: 0,
      lv: 1,
      facing: Math.random() * Math.PI * 2,
      state: "idle",
      t: rand(0, 3),
      kv: new THREE.Vector2(),
      flash: 0,
      spawn: 1,
      dying: 0,
      stunUntil: 0,
      cdUntil: 0,
      tele: null,
      target: new THREE.Vector3(),
      from: new THREE.Vector3(),
      dir: new THREE.Vector2(0, 1),
      hitDone: false,
      bar: { sprite, tex, shown: 0 },
      height: 1.2,
    };
    drawBar(f);
    levelFoe(f);
    f.hp = f.max;
    foes.push(f);
    void buildEnemy(id, ctx.loader, low).then((model) => {
      if (token !== foeToken) {
        model.dispose();
        return;
      }
      f.model = model;
      f.height = model.height;
      scene.add(model.root);
    });
  };

  const spawnField = () => {
    const token = ++foeToken;
    for (const c of camps) {
      for (let i = 0; i < c.n; i++) {
        const a = (i / c.n) * Math.PI * 2 + rand(-0.4, 0.4);
        const d = c.n > 1 ? rand(1.5, 3.8) : 0;
        const x = c.x + Math.cos(a) * d;
        const z = c.z + Math.sin(a) * d;
        makeFoe(c.id, new THREE.Vector3(x, groundAt(x, z), z), token);
      }
    }
  };

  /** Level monster: sekitar level pemain (bos +2), HP & ATK mengikuti kurva eksponensial. */
  const levelFoe = (f: Foe) => {
    const spec = FOES[f.id] ?? FOES.slime;
    const boss = f.id === "golem" || f.id === "treant" || f.id === "skel_warrior";
    const lv = clampLevel(playerLevel + (boss ? 2 : Math.floor(rand(-1, 2))));
    const sc = foeScale(lv);
    f.lv = lv;
    f.max = Math.round(spec.hp * sc.hp);
    f.atk = Math.round(spec.atk * sc.atk);
    f.name = `Lv.${lv} ${spec.name}`;
  };

  /** Bangkit lagi di sarangnya. */
  const revive = (f: Foe) => {
    levelFoe(f);
    f.hp = f.max;
    f.pos.copy(f.home);
    f.wander.copy(f.home);
    f.kv.set(0, 0);
    f.state = "spawn";
    f.spawn = 0;
    f.dying = 0;
    f.t = 0;
    f.flash = 0;
    drawBar(f);
    if (f.model) {
      f.model.root.visible = true;
      f.model.play?.("spawn");
    }
  };

  const disposeFoe = (f: Foe) => {
    f.tele?.dispose();
    f.tele = null;
    if (f.model) {
      scene.remove(f.model.root);
      f.model.dispose();
      f.model = null;
    }
    scene.remove(f.bar.sprite);
    f.bar.sprite.material.dispose();
    f.bar.tex.dispose();
  };

  // ---------------------------------------------------------------- Kerusakan
  const engage = (s = 5) => (engagedUntil = Math.max(engagedUntil, clock + s));
  /** Pingsan: jatuh, lalu bangkit di plaza dengan HP & mana penuh. */
  const knockOut = () => {
    if (down) return;
    down = true;
    hp = 0;
    for (const f of foes) {
      f.tele?.dispose();
      f.tele = null;
      if (f.state !== "dead" && f.state !== "spawn") {
        f.state = "return";
        f.t = 0;
      }
    }
    playAnim("knock", 0.8);
    after(0.8, () => loopAnim("no"));
    pop(pPos.clone().add(new THREE.Vector3(0, ctx.playerTop() + 0.4, 0)), "PINGSAN", "hurt");
    after(3, () => {
      if (!active) return;
      ctx.respawn();
      down = false;
      hp = maxHp;
      mana = maxMana;
      engagedUntil = 0;
      animLoop = "";
      anim = "";
      animSeq++;
    });
  };

  const damageFoe = (f: Foe, base: number, o: { from?: THREE.Vector3; knock?: number; stun?: number; crit?: number; forceCrit?: boolean; cast?: number; dot?: boolean; label?: string } = {}) => {
    if (f.state === "dead" || f.state === "spawn" || !active) return false;
    engage();
    target = f;
    if (f.state === "idle" || f.state === "return") {
      f.state = "chase";
      f.t = 0;
    }
    const crit = !!o.forceCrit || Math.random() < (o.crit ?? critRate);
    // Eagle Eye: +25% damage penuh di jarak ≥ 15 m (mulai 3 m).
    const far = passive("eagle_eye") ? 1 + 0.25 * Math.min(1, Math.max(0, (Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z) - 3) / 12)) : 1;
    // Precision = damage minimum (bagian dari maksimum): makin tinggi, damage makin konsisten.
    // Pasif gear SSR: +Skill Damage untuk serangan dari skill.
    const skill = o.cast !== undefined ? 1 + skillDmg : 1;
    const dmg = Math.max(1, Math.round(base * far * skill * 1.12 * rand(precision, 1) * (crit ? critMul : 1)));
    f.hp = Math.max(0, f.hp - dmg);
    // Pasif gear SSR: Lifesteal (sebagian damage jadi HP).
    if (lifesteal > 0 && hp < maxHp) {
      hp = Math.min(maxHp, hp + dmg * lifesteal);
      if (clock - lifestealAt > 0.4) {
        lifestealAt = clock;
        spark(chest(), "#f87171", { life: 0.3, size: 0.35, grow: 0.5 });
      }
    }
    // Bloodlust: tiap serangan yang kena memulihkan 3% Max HP (DoT tidak dihitung).
    if (passive("bloodlust") && !o.dot && clock - bloodlustAt > 0.15 && hp < maxHp) {
      bloodlustAt = clock;
      hp = Math.min(maxHp, hp + maxHp * 0.03);
      spark(chest(), "#86efac", { life: 0.35, size: 0.4, grow: 0.6 });
    }
    // Soul Siphon: skill yang kena mengurangi cooldown semua slot 1 detik (sekali per skill).
    if (o.cast !== undefined && passive("soul_siphon") && siphonedCast !== o.cast) {
      siphonedCast = o.cast;
      for (const k of ["E", "R", "Q"] as const) slotReady[k] -= 1;
      spark(chest(), "#e879f9", { life: 0.4, size: 0.5, grow: 0.8 });
    }
    // Tema senjata ikut mewarnai skill (efek kena, dibatasi supaya tidak berlebihan).
    if (o.cast !== undefined && !o.dot && theme && theme.tier > 0 && clock - skillThemeAt > 0.15) {
      skillThemeAt = clock;
      themeImpact(foeChest(f), { crit });
    }
    f.flash = 1;
    f.bar.shown = 3;
    f.model?.play?.("hit");
    pop(f.pos.clone().add(new THREE.Vector3(0, f.height + 0.25, 0)), crit ? `CRIT ${dmg.toLocaleString("en-US")}!` : dmg.toLocaleString("en-US"), crit ? "crit" : "dmg");
    if (o.knock) {
      const from = o.from ?? pPos;
      const d = new THREE.Vector2(f.pos.x - from.x, f.pos.z - from.z);
      if (d.lengthSq() < 1e-4) d.set(Math.sin(pFacing), Math.cos(pFacing));
      // Golem berat → terdorong lebih sedikit.
      f.kv.add(d.normalize().multiplyScalar(o.knock * (BIG.has(f.id) ? 2.5 : 6)));
    }
    if (o.stun) {
      f.stunUntil = clock + o.stun;
      f.tele?.dispose();
      f.tele = null;
      f.state = "stun";
      f.t = 0;
      pop(f.pos.clone().add(new THREE.Vector3(0, f.height + 0.6, 0)), o.label ?? "STUN", "info");
    }
    drawBar(f);
    if (f.hp <= 0) {
      f.state = "dead";
      f.dying = 0.0001;
      f.tele?.dispose();
      f.tele = null;
      f.model?.play?.("death");
      burst(foeChest(f), ENEMY_COLOR[f.id] ?? "#a855f7", 30, 4, 0.18);
      f.bar.sprite.visible = false;
      f.respawnAt = clock + rand(22, 32);
      kills[f.id] = (kills[f.id] ?? 0) + 1;
      const sp = FOES[f.id] ?? FOES.slime;
      after(0.35, () => pop(f.pos.clone().add(new THREE.Vector3(0, f.height + 0.7, 0)), `+${sp.exp} EXP`, "heal"));
      if (target === f) target = null;
    }
    return crit;
  };

  /** Kerusakan area (lingkaran) ke semua musuh. */
  const damageArea = (at: THREE.Vector3, r: number, base: number, o: { knock?: number; stun?: number; cast?: number; dot?: boolean } = {}) => {
    let n = 0;
    for (const f of alive()) {
      const extra = BIG.has(f.id) ? 0.5 : 0.2;
      if (Math.hypot(f.pos.x - at.x, f.pos.z - at.z) <= r + extra) {
        damageFoe(f, base, { from: at, ...o });
        n++;
      }
    }
    return n;
  };

  const hurtPlayer = (amount: number, from: THREE.Vector3) => {
    if (!canAct()) return;
    engage();
    const top = pPos.clone().add(new THREE.Vector3(0, ctx.playerTop() + 0.1, 0));
    if (clock < invulnUntil) {
      pop(top, "Dodge!", "info");
      return;
    }
    // Defense mengurangi damage: K / (K + DEF), K mengikuti level (lihat defenseK di progression.ts).
    // Stone Skin: −20% damage diterima.
    const dmg = Math.max(1, Math.round(amount * rand(0.9, 1.15) * (defK / (defK + def)) * (passive("stone_skin") ? 0.8 : 1)));
    hp = Math.max(0, hp - dmg);
    hurtAt = clock;
    pop(top, `−${dmg.toLocaleString("en-US")}`, "hurt");
    flash(chest(), "#f87171", 1.2, 20);
    burst(chest(), "#fca5a5", 10, 3);
    shake = Math.max(shake, 0.55);
    if (anim !== "slash" && anim !== "attack") playAnim("knock", 0.45);
    const d = new THREE.Vector2(pPos.x - from.x, pPos.z - from.z);
    if (d.lengthSq() > 1e-4) push(d, 0.6, 0.15);
    if (hp <= 0) knockOut();
  };

  // ---------------------------------------------------------------- ProjectileManager
  interface Proj {
    obj: THREE.Object3D;
    mats: THREE.Material[];
    geos: THREE.BufferGeometry[];
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    speed: number;
    homing: Foe | null;
    turn: number;
    life: number;
    radius: number;
    dmg: number;
    color: string;
    kind: "arrow" | "orb" | "rain";
    /** Serangan dasar bertema senjata (efek kena & jejak khusus). */
    themed: boolean;
  }
  const projs: Proj[] = [];
  const arrowGeo = new THREE.BoxGeometry(0.05, 0.05, 0.9);
  const makeArrow = (color: string) => {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const shaft = new THREE.Mesh(arrowGeo, mat);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    head.scale.setScalar(0.45);
    head.position.z = 0.45;
    g.add(shaft, head);
    return { obj: g, mats: [mat, head.material] as THREE.Material[] };
  };
  const makeOrb = (color: string, size: number) => {
    const g = new THREE.Group();
    const outer = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    outer.scale.setScalar(size);
    const inner = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ffffff", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    inner.scale.setScalar(size * 0.45);
    g.add(outer, inner);
    return { obj: g, mats: [outer.material, inner.material] as THREE.Material[] };
  };
  const fire = (kind: Proj["kind"], from: THREE.Vector3, dir: THREE.Vector3, o: { speed: number; dmg: number; homing?: Foe | null; color: string; size?: number; life?: number; radius?: number; themed?: boolean }) => {
    const made = kind === "orb" ? makeOrb(o.color, o.size ?? 0.55) : makeArrow(o.color);
    made.obj.position.copy(from);
    scene.add(made.obj);
    projs.push({
      obj: made.obj,
      mats: made.mats,
      geos: [],
      pos: from.clone(),
      vel: dir.clone().normalize().multiplyScalar(o.speed),
      speed: o.speed,
      homing: o.homing ?? null,
      turn: kind === "orb" ? 5 : 0,
      life: o.life ?? (kind === "orb" ? 3 : 1),
      radius: o.radius ?? 1.2,
      dmg: o.dmg,
      color: o.color,
      kind,
      themed: !!o.themed && !!theme,
    });
  };
  /** Proyektil musuh (bola api Roh Api). */
  const enemyShots: { obj: THREE.Object3D; mats: THREE.Material[]; pos: THREE.Vector3; vel: THREE.Vector3; life: number; dmg: number; color: string }[] = [];
  const removeShot = (i: number) => {
    const p = enemyShots[i];
    scene.remove(p.obj);
    for (const m of p.mats) m.dispose();
    enemyShots.splice(i, 1);
  };
  const removeProj = (i: number) => {
    const p = projs[i];
    scene.remove(p.obj);
    for (const m of p.mats) m.dispose();
    projs.splice(i, 1);
  };

  // Ranjau kristal (Backflip Trap): meledak saat musuh mendekat.
  const traps: { pos: THREE.Vector3; crystal: ReturnType<typeof createTrapCrystal>; armAt: number; until: number; cast: number }[] = [];
  const explodeTrap = (i: number) => {
    const tr = traps[i];
    scene.remove(tr.crystal.obj);
    tr.crystal.dispose();
    traps.splice(i, 1);
    vfx.push(createExplosionBall(scene, tr.pos.clone().setY(tr.pos.y + 0.5), { radius: 2.4, inner: "#fb923c", outer: "#22d3ee", low }));
    vfx.push(createShockwave(scene, tr.pos, { radius: 2.8, color: "#fb923c", low }));
    burst(tr.pos.clone().setY(tr.pos.y + 0.4), "#fdba74", 20, 5);
    damageArea(tr.pos, 2.8, atk * 2.6, { knock: 1.2, cast: tr.cast });
  };
  // Efek berkelanjutan skill: DoT per musuh, area yang terus melukai, gelombang yang meluncur, pusaran penyedot.
  const dots: { f: Foe; until: number; next: number; every: number; dmg: number; color: string; cast: number }[] = [];
  const areas: { at: THREE.Vector3; r: number; until: number; next: number; every: number; dmg: number; cast: number; end?: () => void }[] = [];
  const waves: { from: THREE.Vector3; dir: THREE.Vector3; speed: number; length: number; width: number; t: number; dmg: number; hit: Set<Foe>; cast: number }[] = [];
  const pulls: { at: THREE.Vector3; r: number; until: number; small?: boolean }[] = [];
  const foeHead = (f: Foe) => f.pos.clone().add(new THREE.Vector3(0, f.height + 0.2, 0));

  // ---------------------------------------------------------------- Tema VFX senjata
  const jitter = (at: THREE.Vector3, r: number) => at.clone().add(new THREE.Vector3((Math.random() - 0.5) * r, (Math.random() - 0.5) * r, (Math.random() - 0.5) * r));
  /** Partikel galaksi yang melayang ±0,8 detik. */
  const galaxy = (at: THREE.Vector3, n: number, a: string, b: string) => {
    for (let i = 0; i < (low ? Math.ceil(n / 2) : n); i++)
      spark(jitter(at, 1.6), i % 3 === 0 ? "#ffffff" : i % 2 ? a : b, { life: 0.8, size: 0.08 + Math.random() * 0.1, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.4, (Math.random() - 0.5) * 0.6) });
  };
  /** Petir dari atas ke titik kena. */
  const bolt = (at: THREE.Vector3, color: string) => vfx.push(createLightning(scene, at.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(2.2, 3), rand(-0.8, 0.8))), at, { color }));
  /** Efek kena sesuai senjata utama. */
  const themeImpact = (at: THREE.Vector3, o: { crit?: boolean; big?: boolean } = {}) => {
    const t = theme;
    if (!t) return;
    const ground = at.clone().setY(groundAt(at.x, at.z) + 0.08);
    const k = o.big ? 1.3 : 1;
    switch (t.impactType) {
      case "spark":
      case "ember":
      case "wind":
        burst(at, t.colorSecondary, 6, 2.5, 0.09);
        break;
      case "frost":
      case "snow":
        burst(at, "#e0f2fe", 10, 3, 0.12);
        vfx.push(createRingPulse(scene, ground, { radius: 1.3 * k, color: t.colorPrimary, dur: 0.4, width: 0.12 }));
        break;
      case "plasma":
        burst(at, t.colorPrimary, 10, 3.5, 0.12);
        flash(at, t.colorSecondary, 1, 14);
        break;
      case "inferno":
        burst(at, "#f97316", 12, 3.5, 0.14);
        for (let i = 0; i < (low ? 4 : 8); i++) spark(jitter(ground, 1.6), i % 2 ? "#ef4444" : "#fb923c", { life: 0.7, size: 0.12, v: new THREE.Vector3(0, 1.2 + Math.random(), 0) });
        vfx.push(createShockwave(scene, ground, { radius: 1.6 * k, color: t.colorPrimary, low }));
        bolt(at, "#f87171");
        break;
      case "vortex":
        vfx.push(createRuneCircle(scene, ground, { radius: 1.5 * k, color: t.colorPrimary, dur: 0.6, low }));
        vfx.push(createVortex(scene, ground, { radius: 1.8 * k, dur: 0.6, low }));
        break;
      case "shockwave":
        burst(at, t.colorSecondary, 10, 3.5, 0.12);
        vfx.push(createShockwave(scene, ground, { radius: 2 * k, color: t.colorPrimary, low }));
        break;
      case "cosmic":
        vfx.push(createRingPulse(scene, ground, { radius: 1.8 * k, color: t.colorPrimary, dur: 0.5 }));
        bolt(at, "#c084fc");
        galaxy(at, 14, t.colorPrimary, t.colorSecondary);
        flash(at, t.colorSecondary, 1.4, 20);
        break;
      case "blackhole":
        vfx.push(createVortex(scene, ground, { radius: 3 * k, dur: 0.8, low }));
        pulls.push({ at: ground, r: 3.5 * k, until: clock + 0.7, small: true });
        galaxy(at, 12, t.colorPrimary, t.colorSecondary);
        break;
      case "supernova":
        galaxy(at, 6, t.colorPrimary, t.colorSecondary);
        if (o.crit) {
          vfx.push(createExplosionBall(scene, at, { radius: 2.2, inner: "#fde68a", outer: t.colorSecondary, low }));
          vfx.push(createRingPulse(scene, ground, { radius: 2.6, color: t.colorPrimary, dur: 0.5 }));
          shake = Math.max(shake, 0.25);
        }
        break;
    }
  };

  // ---------------------------------------------------------------- Aksi pemain
  const attack = () => {
    if (!canAct() || clock < nextAttack) return;
    combo = clock - lastAttack < 0.9 ? (combo + 1) % 3 : 0;
    lastAttack = clock;
    const third = combo === 2;
    const target = pickTarget(style === "melee" ? 6 : 30, style === "melee");
    if (target) {
      pFacing = angleTo(pPos, target.pos);
      face(pFacing, 0.45);
    } else faceAim(0.45);
    // Quickstep: +30% kecepatan serangan 3 detik setelah dodge.
    const haste = clock < quickUntil ? 1 / 1.3 : 1;
    if (style === "melee") {
      const lock = (third ? 0.58 : 0.34) * haste;
      nextAttack = clock + lock;
      slow(0.25, lock * 0.8);
      playAnim(third ? "attack" : "slash", third ? 0.7 : 0.42);
      const fwd = forward();
      if (target) {
        const d = Math.hypot(target.pos.x - pPos.x, target.pos.z - pPos.z);
        if (d > 1.7) push(fwd, Math.min(d - 1.5, 1.8), 0.14);
      } else push(fwd, 0.5, 0.12);
      after(third ? 0.24 : 0.13, () => {
        if (!canAct()) return;
        const at = pPos.clone().add(new THREE.Vector3(0, 0.95, 0)).add(new THREE.Vector3(Math.sin(pFacing) * 0.2, 0, Math.cos(pFacing) * 0.2));
        const t = theme;
        vfx.push(createSlashArc(scene, at, pFacing, { flip: combo === 1, big: third, radius: (third ? 2.5 : 2) * (t && t.tier >= 2 ? 1.12 : 1), color: t ? t.colorPrimary : third ? "#f59e0b" : "#fbbf24", core: t && t.tier === 0 ? "#f8fafc" : undefined }));
        if (third) after(0.06, () => vfx.push(createSlashArc(scene, at.clone().setY(at.y + 0.1), pFacing, { flip: true, big: true, radius: 2.1, color: t ? t.colorSecondary : "#fde68a", tilt: -0.5 })));
        // SR: gelombang api; SSR: bulan sabit kosmik meninggalkan partikel galaksi.
        if (t?.tier === 2 && third) vfx.push(createGroundWave(scene, pPos.clone(), pFacing, { length: 4.5, speed: 16, width: 1.4, color: t.colorPrimary, groundAt, low }));
        if (t?.tier === 3) galaxy(at.clone().add(new THREE.Vector3(Math.sin(pFacing) * 1.2, 0, Math.cos(pFacing) * 1.2)), third ? 16 : 8, t.colorPrimary, t.colorSecondary);
        // Deteksi kerucut: jarak < 2,8 m & sudut ±65° dari arah hadap.
        let hit = 0;
        for (const f of alive()) {
          const d = Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z);
          const reach = 2.8 + (BIG.has(f.id) ? 0.5 : 0);
          if (d < reach && (d < 0.8 || angleDiff(angleTo(pPos, f.pos), pFacing) < THREE.MathUtils.degToRad(65))) {
            damageFoe(f, atk * (third ? 1.7 : combo === 1 ? 1.1 : 1), { knock: third ? 1.3 : 0.45 });
            flash(foeChest(f), "#ffffff", third ? 1.8 : 1.2, third ? 30 : 18);
            hit++;
          }
        }
        if (hit) shake = Math.max(shake, third ? 0.5 : 0.25);
        if (hit && t) themeImpact(at.clone().add(new THREE.Vector3(Math.sin(pFacing) * 1.5, 0, Math.cos(pFacing) * 1.5)), { big: third });
      });
    } else if (style === "ranged") {
      nextAttack = clock + (third ? 0.42 : 0.24) * haste;
      slow(0.85, 0.15); // tetap lincah saat menembak sambil jalan
      playAnim("cast", 0.34);
      after(0.07, () => {
        if (!canAct()) return;
        const from = chest().add(new THREE.Vector3(Math.sin(pFacing) * 0.5, 0.15, Math.cos(pFacing) * 0.5));
        const aim = target ? foeChest(target).sub(from) : aimOn ? aimPoint().sub(from) : new THREE.Vector3(Math.sin(pFacing), 0, Math.cos(pFacing));
        const angles = third ? [-0.2, 0, 0.2] : [0];
        for (const a of angles) {
          const dir = aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
          fire("arrow", from, dir, { speed: theme && theme.tier > 0 ? 36 : 30, dmg: atk * (third ? 0.6 : 0.75), color: theme?.colorPrimary ?? "#5eead4", radius: 1.1, themed: true });
        }
        flash(from, theme?.colorPrimary ?? "#5eead4", 0.8, 10);
      });
    } else {
      nextAttack = clock + (third ? 0.62 : 0.48) * haste;
      slow(0.75, 0.25);
      // Arcane Overload: tiap 3 serangan dasar, skill berikutnya memicu ledakan kedua.
      if (passive("arcane_overload") && !overloadArmed && ++basicCount >= 3) {
        basicCount = 0;
        overloadArmed = true;
        after(0.3, () => pop(pPos.clone().add(new THREE.Vector3(0, ctx.playerTop() + 0.4, 0)), "OVERLOAD SIAP", "info"));
      }
      playAnim("cast", 0.45);
      after(0.15, () => {
        if (!canAct()) return;
        const from = chest().add(new THREE.Vector3(Math.sin(pFacing) * 0.6, 0.3, Math.cos(pFacing) * 0.6));
        const dir = target ? foeChest(target).sub(from) : aimOn ? aimPoint().sub(from) : new THREE.Vector3(Math.sin(pFacing), 0.1, Math.cos(pFacing));
        const sz = theme ? [0.75, 1, 1.1, 1.25][theme.tier] : 1;
        fire("orb", from, dir, { speed: third ? 8 : 9.5, dmg: atk * (third ? 1.7 : 1.15), homing: target, color: theme?.colorPrimary ?? (third ? "#d946ef" : "#a855f7"), size: (third ? 0.9 : 0.6) * sz, radius: 1.2, themed: true });
        flash(from, theme?.colorPrimary ?? "#c084fc", 0.9, 12);
      });
    }
  };

  /** Mulai ngeker: hanya Ranger. Mengembalikan true kalau busur mulai ditarik. */
  const bowDraw = () => {
    if (style !== "ranged" || !canAct() || drawStart >= 0) return false;
    drawStart = clock;
    engage(3);
    return true;
  };
  /** Lepas tali: tarikan singkat = tembakan biasa (combo), tarikan lama = panah kuat & cepat. */
  const bowRelease = () => {
    if (drawStart < 0) return;
    const held = clock - drawStart;
    const charge = drawCharge();
    drawStart = -1;
    if (!canAct()) return;
    if (held < DRAW_TAP) {
      attack();
      return;
    }
    const full = charge >= 1;
    const target = pickTarget(40);
    if (target) pFacing = angleTo(pPos, target.pos);
    else if (aimOn) pFacing = Math.atan2(aimDir.x, aimDir.z);
    face(pFacing, 0.3);
    combo = -1;
    lastAttack = clock;
    nextAttack = clock + 0.2;
    playAnim("cast", 0.22);
    const from = chest().add(new THREE.Vector3(Math.sin(pFacing) * 0.5, 0.15, Math.cos(pFacing) * 0.5));
    const dir = target ? foeChest(target).sub(from) : aimOn ? aimPoint().sub(from) : new THREE.Vector3(Math.sin(pFacing), 0, Math.cos(pFacing));
    const color = theme ? theme.colorPrimary : full ? "#fde68a" : "#5eead4";
    fire("arrow", from, dir, { speed: 30 + charge * 26, dmg: atk * (0.8 + charge * 1.4), color, radius: full ? 1.4 : 1.1, themed: true });
    flash(from, color, full ? 1.6 : 0.9, full ? 22 : 12);
    if (full) {
      burst(from.clone(), "#fef3c7", 12, 3);
      shake = Math.max(shake, 0.18);
    }
  };

  /** Titik sasaran skill area: musuh yang dibidik, titik crosshair (maks `max` m), atau di depan. */
  const aimSpot = (target: Foe | null, max: number) => {
    let ahead = target ? target.pos.clone() : pPos.clone().add(new THREE.Vector3(Math.sin(pFacing) * 6, 0, Math.cos(pFacing) * 6));
    if (!target && aimOn) {
      const pt = aimPoint();
      const d = Math.hypot(pt.x - pPos.x, pt.z - pPos.z);
      ahead = d > max ? pPos.clone().lerp(pt, max / d) : pt;
    }
    ahead.y = groundAt(ahead.x, ahead.z);
    return ahead;
  };
  /** Hadapkan ke target (atau arah bidikan). */
  const aimAt = (target: Foe | null, dur: number) => {
    if (target) {
      pFacing = angleTo(pPos, target.pos);
      face(pFacing, dur);
    } else faceAim(dur);
  };
  const fwd3 = () => new THREE.Vector3(Math.sin(pFacing), 0, Math.cos(pFacing));
  const bleed = (f: Foe, dmg: number, dur: number, color: string, cast: number) => dots.push({ f, until: clock + dur, next: clock + 0.5, every: 0.5, dmg, color, cast });
  const stunStars = (f: Foe, dur: number) => vfx.push(createStunStars(scene, () => (f.state === "stun" ? foeHead(f) : null), dur));
  /** Arcane Overload: ledakan kedua (+40%) setelah skill bila sudah siap. */
  const echo = (at: THREE.Vector3, r: number, dmg: number, cast: number) => {
    if (!passive("arcane_overload") || !overloadArmed) return;
    overloadArmed = false;
    after(0.35, () => {
      if (!canAct()) return;
      vfx.push(createDarkAuraExplosion(scene, at.clone().setY(at.y + 0.6), { groundY: at.y, low, scale: 0.7 }));
      damageArea(at, r, dmg * 0.4, { cast });
      pop(at.clone().setY(at.y + 2.4), "OVERLOAD!", "crit");
    });
  };

  /** Implementasi tiap skill (kunci = bagian setelah titik pada id skill tree). */
  const SKILLS: Record<string, (cast: number) => void> = {
    // ======================================================== Vanguard — Berserker
    crimson_dash: (cast) => {
      const target = pickTarget(9, true);
      aimAt(target, 0.4);
      const dist = target ? Math.min(Math.hypot(target.pos.x - pPos.x, target.pos.z - pPos.z) + 1.8, 6.5) : 5;
      push(forward(), dist, 0.22);
      invulnUntil = clock + 0.32;
      playAnim("slash", 0.42);
      vfx.push(createGhostTrail(scene, () => pPos, { color: "#991b1b", dur: 0.3, low }));
      sweeps.push({
        until: clock + 0.26,
        radius: 1.6,
        hit: new Set(),
        onHit: (f) => {
          damageFoe(f, atk * 2, { knock: 0.4, cast });
          bleed(f, atk * 0.35, 3, "#ef4444", cast);
          burst(foeChest(f), "#ef4444", 14, 3.5);
          flash(foeChest(f), "#f87171", 1.4, 24);
        },
      });
      after(0.2, () => vfx.push(createSlashArc(scene, chest(), pFacing + Math.PI, { big: true, radius: 2.3, color: "#dc2626", core: "#fee2e2" })));
      shake = Math.max(shake, 0.3);
    },
    ragnarok: (cast) => {
      const target = pickTarget(14, true);
      aimAt(target, 0.8);
      playAnim("attack", 0.9);
      slow(0, 0.6);
      invulnUntil = clock + 0.5;
      for (let i = 0; i < 8; i++) after(i * 0.04, () => spark(chest(), "#ef4444", { life: 0.35, size: 0.6 }));
      after(0.35, () => {
        if (!canAct()) return;
        const dir = fwd3();
        const from = pPos.clone().addScaledVector(dir, 0.6);
        vfx.push(createGroundWave(scene, from, pFacing, { length: 14, speed: 22, width: 2.6, color: "#ef4444", groundAt, low }));
        waves.push({ from, dir, speed: 22, length: 14, width: 2.6, t: 0, dmg: atk * 5, hit: new Set(), cast });
        flash(from.clone().setY(from.y + 0.8), "#ef4444", 3, 60);
        darken = Math.max(darken, 0.35);
        shake = Math.max(shake, 0.9);
      });
    },
    // ======================================================== Vanguard — Guardian
    aegis_bash: (cast) => {
      const target = pickTarget(5, true);
      aimAt(target, 0.45);
      if (target && Math.hypot(target.pos.x - pPos.x, target.pos.z - pPos.z) > 1.8) push(forward(), 1.2, 0.12);
      playAnim("attack", 0.55);
      slow(0.3, 0.45);
      after(0.18, () => {
        if (!canAct()) return;
        const at = chest().add(new THREE.Vector3(Math.sin(pFacing) * 0.9, -0.1, Math.cos(pFacing) * 0.9));
        vfx.push(createRingPulse(scene, at, { radius: 2.2, color: "#60a5fa", facing: pFacing, width: 0.22, dur: 0.4 }));
        vfx.push(createRingPulse(scene, at, { radius: 1.4, color: "#fcd34d", facing: pFacing, width: 0.3, dur: 0.32 }));
        flash(at, "#93c5fd", 1.6, 30);
        let hit = 0;
        for (const f of alive()) {
          const d = Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z);
          if (d < 3.2 + (BIG.has(f.id) ? 0.5 : 0) && (d < 0.9 || angleDiff(angleTo(pPos, f.pos), pFacing) < THREE.MathUtils.degToRad(60))) {
            damageFoe(f, atk * 1.6, { knock: 0.8, stun: 1.5, cast });
            stunStars(f, 1.5);
            hit++;
          }
        }
        if (hit) shake = Math.max(shake, 0.45);
      });
    },
    earthshatter: (cast) => {
      const target = pickTarget(8, true);
      aimAt(target, 0.7);
      ctx.leap?.();
      playAnim("attack", 1.0);
      slow(0, 0.75);
      invulnUntil = clock + 0.75;
      if (target) push(forward(), Math.min(4, Math.hypot(target.pos.x - pPos.x, target.pos.z - pPos.z)), 0.5);
      after(0.6, () => {
        if (!canAct()) return;
        const at = pPos.clone();
        at.y = groundAt(at.x, at.z);
        vfx.push(createShockwave(scene, at, { radius: 3.2, color: "#f59e0b", low }));
        vfx.push(createRingPulse(scene, at.clone().setY(at.y + 0.1), { radius: 3.2, color: "#fde68a", dur: 0.5, width: 0.08 }));
        vfx.push(createDebris(scene, at, { count: 24, radius: 2, groundAt, low }));
        burst(at.clone().setY(at.y + 0.3), "#a8a29e", 26, 5, 0.22);
        flash(at.clone().setY(at.y + 0.4), "#fbbf24", 3, 60);
        darken = Math.max(darken, 0.3);
        shake = Math.max(shake, 1);
        damageArea(at, 3.4, atk * 4.2, { knock: 2, stun: 0.6, cast });
      });
    },
    // ======================================================== Ranger — Sniper
    piercing_rail: (cast) => {
      const target = pickTarget(30);
      aimAt(target, 0.45);
      playAnim("cast", 0.35);
      slow(0.4, 0.3);
      after(0.1, () => {
        if (!canAct()) return;
        const from = chest().add(new THREE.Vector3(Math.sin(pFacing) * 0.6, 0.15, Math.cos(pFacing) * 0.6));
        const dir = (target ? foeChest(target).sub(from) : aimOn ? aimPoint().sub(from) : fwd3()).normalize();
        const len = 30;
        vfx.push(createBeam(scene, from, from.clone().addScaledVector(dir, len), { color: "#38bdf8", low }));
        flash(from, "#7dd3fc", 1.6, 30);
        for (const f of alive()) {
          const v = foeChest(f).sub(from);
          const along = v.dot(dir);
          if (along < 0 || along > len) continue;
          if (v.addScaledVector(dir, -along).length() < 0.9 + (BIG.has(f.id) ? 0.5 : 0)) {
            const d = Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z);
            damageFoe(f, atk * 2.4, { forceCrit: d > 10, knock: 0.5, cast });
            burst(foeChest(f), "#7dd3fc", 12, 3.5);
          }
        }
        shake = Math.max(shake, 0.25);
      });
    },
    orbital_snipe: (cast) => {
      const target = pickTarget(28);
      aimAt(target, 0.6);
      const spot = aimSpot(target, 26);
      playAnim("cast", 0.6);
      slow(0.3, 0.5);
      vfx.push(createRuneCircle(scene, spot, { radius: 2, color: "#38bdf8", dur: 0.8, spin: 2.4, low }));
      after(0.55, () => {
        if (!active) return;
        const at = target && target.state !== "dead" ? target.pos.clone() : spot;
        at.y = groundAt(at.x, at.z);
        vfx.push(createSkyBeam(scene, at, { radius: 1.3, color: "#38bdf8", dur: 0.6, low }));
        darken = Math.max(darken, 0.25);
        damageArea(at, 1.9, atk * 6, { knock: 1, cast });
      });
    },
    // ======================================================== Ranger — Acrobat
    backflip_trap: (cast) => {
      const target = pickTarget(16);
      aimAt(target, 0.5);
      const at = pPos.clone();
      at.y = groundAt(at.x, at.z) + 0.02;
      const crystal = createTrapCrystal("#ef4444");
      crystal.obj.position.copy(at);
      scene.add(crystal.obj);
      traps.push({ pos: at, crystal, armAt: clock + 0.35, until: clock + 6, cast });
      ctx.backflip();
      push(forward().multiplyScalar(-1), 3.4, 0.38);
      invulnUntil = clock + 0.45;
      for (let i = 0; i < 6; i++) after(i * 0.04, () => spark(chest(), "#fb923c", { life: 0.3, size: 0.45 }));
    },
    starfall: (cast) => {
      const target = pickTarget(20);
      aimAt(target, 0.6);
      const spot = aimSpot(target, 18);
      playAnim("cast", 0.5);
      const tele = circleTele(spot, 5, "#fde68a");
      tele.set(1);
      vfx.push(createStarfall(scene, spot, { radius: 5, dur: 3, color: "#fde68a", groundAt, low }));
      areas.push({ at: spot, r: 5, until: clock + 3, next: clock + 0.35, every: 0.25, dmg: atk * 0.55, cast, end: () => tele.dispose() });
    },
    // ======================================================== Arcanist — Void Calamity
    void_nova: (cast) => {
      playAnim("spell", 0.7);
      slow(0.2, 0.5);
      after(0.15, () => {
        if (!canAct()) return;
        vfx.push(createDarkAuraExplosion(scene, chest(), { groundY: pPos.y, low, scale: 1.2 }));
        vfx.push(createShockwave(scene, pPos.clone(), { radius: 4.2, color: "#818cf8", low }));
        damageArea(pPos, 3.8, atk * 1.8, { knock: 2.2, cast });
        echo(pPos.clone(), 3.8, atk * 1.8, cast);
      });
    },
    eclipse: (cast) => {
      const target = pickTarget(18);
      aimAt(target, 1);
      const spot = aimSpot(target, 16);
      playAnim("spell", 1.3);
      slow(0.15, 1.1);
      vfx.push(createVortex(scene, spot, { radius: 6, dur: 0.9, low }));
      pulls.push({ at: spot, r: 6.5, until: clock + 0.9 });
      after(0.9, () => {
        if (!active) return;
        vfx.push(createDarkAuraExplosion(scene, spot.clone().setY(spot.y + 1), { groundY: spot.y, low, scale: 2.2 }));
        vfx.push(createShockwave(scene, spot, { radius: 6, color: "#7c3aed", low }));
        flash(spot.clone().setY(spot.y + 1.2), "#a855f7", 4, 90);
        darken = Math.max(darken, 0.8);
        shake = Math.max(shake, 1);
        damageArea(spot, 4.8, atk * 6, { knock: 2.4, cast });
        echo(spot, 4.8, atk * 6, cast);
      });
    },
    // ======================================================== Arcanist — Hex Enchanter
    shadow_chains: (cast) => {
      const target = pickTarget(16);
      aimAt(target, 0.5);
      const spot = aimSpot(target, 14);
      playAnim("spell", 0.6);
      slow(0.3, 0.4);
      vfx.push(createRingPulse(scene, spot.clone().setY(spot.y + 0.08), { radius: 3, color: "#9333ea", dur: 0.5, width: 0.1 }));
      after(0.2, () => {
        if (!canAct()) return;
        const caught = alive()
          .map((f) => ({ f, d: Math.hypot(f.pos.x - spot.x, f.pos.z - spot.z) }))
          .filter((x) => x.d < 3 + (BIG.has(x.f.id) ? 0.5 : 0))
          .sort((a, b) => a.d - b.d)
          .slice(0, 4);
        for (const { f } of caught) {
          damageFoe(f, atk * 0.6, { stun: 2, cast, label: "TERIKAT" });
          bleed(f, atk * 0.45, 2, "#a855f7", cast);
          vfx.push(createChains(scene, () => (f.state === "dead" ? null : f.pos), { dur: 2, color: "#9333ea", height: Math.max(1, f.height) }));
        }
        if (caught.length) echo(spot, 3, atk * 1.5, cast);
      });
    },
    astral_meteor: (cast) => {
      const target = pickTarget(20);
      aimAt(target, 0.8);
      const spot = aimSpot(target, 18);
      playAnim("spell", 0.9);
      slow(0.25, 0.7);
      const tele = circleTele(spot, 3, "#d946ef");
      let p = 0;
      const grow = () => {
        p += 0.1;
        tele.set(Math.min(1, p));
        if (p < 1) after(0.06, grow);
      };
      grow();
      vfx.push(
        createMeteor(scene, spot.clone().setY(spot.y + 0.4), {
          dur: 0.75,
          color: "#d946ef",
          low,
          onImpact: () => {
            tele.dispose();
            if (!active) return;
            vfx.push(createExplosionBall(scene, spot.clone().setY(spot.y + 0.5), { radius: 3.2, inner: "#f0abfc", outer: "#a855f7", low }));
            vfx.push(createShockwave(scene, spot, { radius: 3.4, color: "#d946ef", low }));
            shake = Math.max(shake, 0.8);
            darken = Math.max(darken, 0.3);
            damageArea(spot, 3, atk * 3.5, { knock: 1.5, cast });
            vfx.push(createRuneCircle(scene, spot, { radius: 2.8, color: "#d946ef", dur: 5, spin: 0.5, fire: true, low }));
            areas.push({ at: spot, r: 2.8, until: clock + 5, next: clock + 0.5, every: 0.5, dmg: atk * 0.4, cast });
            echo(spot, 3, atk * 3.5, cast);
          },
        }),
      );
    },
  };

  /** Jalankan skill di slot [E] / [R] / [Q] sesuai loadout. */
  const castSlot = (slot: "E" | "R" | "Q") => {
    if (!canAct()) return;
    const top = pPos.clone().add(new THREE.Vector3(0, ctx.playerTop() + 0.3, 0));
    const n = skillById(loadout[slot]);
    if (!n) {
      pop(top, `Slot ${slot} kosong · Profil [C]`, "info");
      return;
    }
    if (clock < slotReady[slot]) return;
    if (mana < n.mana) {
      pop(top, "Mana kurang", "info");
      return;
    }
    const run = SKILLS[n.id.split(".")[1]];
    if (!run) return;
    mana -= n.mana;
    slotReady[slot] = clock + n.cd * (1 - cdr);
    if (n.kind === "ult") pop(top.clone().setY(top.y + 0.2), n.name.toUpperCase(), "info");
    run(++castSeq);
  };
  const dash = () => {
    if (!canAct() || stamina < 25 || clock < dashReady) return;
    stamina -= 25;
    staminaWait = clock + 0.7;
    dashReady = clock + 0.35;
    const dir = moveDir.lengthSq() > 0.01 ? new THREE.Vector2(moveDir.x, moveDir.z) : forward();
    push(dir, 4.2, 0.3);
    invulnUntil = clock + 0.4;
    pFacing = Math.atan2(dir.x, dir.y);
    face(pFacing, 0.3);
    playAnim("roll", 0.45);
    for (let i = 0; i < 6; i++) after(i * 0.04, () => spark(chest(), COMBAT_STYLES[style].color, { life: 0.3, size: 0.45 }));
    if (passive("quickstep")) {
      quickUntil = clock + 3;
      after(0.3, () => pop(pPos.clone().add(new THREE.Vector3(0, ctx.playerTop() + 0.4, 0)), "QUICKSTEP", "info"));
    }
  };

  // ---------------------------------------------------------------- API (React)
  const clearAll = () => {
    foeToken++;
    queue.length = 0;
    for (const f of foes) disposeFoe(f);
    foes.length = 0;
    while (projs.length) removeProj(projs.length - 1);
    while (enemyShots.length) removeShot(enemyShots.length - 1);
    while (traps.length) {
      const tr = traps.pop()!;
      scene.remove(tr.crystal.obj);
      tr.crystal.dispose();
    }
    for (const a of areas) a.end?.();
    areas.length = 0;
    dots.length = 0;
    waves.length = 0;
    pulls.length = 0;
    sweeps.length = 0;
    pushes.length = 0;
    faceAngle = null;
    moveScale = 1;
    animLoop = "";
    anim = "";
    animSeq++;
    target = null;
    down = false;
  };
  const slotHud = (slot: "E" | "R" | "Q") => {
    const n = skillById(loadout[slot]);
    return n ? { id: n.id, name: n.name, color: n.color, left: Math.max(0, slotReady[slot] - clock), cd: n.cd * (1 - cdr), mana: n.mana } : null;
  };
  const combat: FieldCombat = {
    setFighter(fi) {
      if (!fi) {
        if (active) clearAll();
        active = false;
        return;
      }
      style = fi.style;
      const ratio = maxHp > 0 ? hp / maxHp : 1;
      maxHp = fi.stats.hp;
      hp = active ? Math.max(1, Math.round(maxHp * ratio)) : maxHp;
      atk = fi.stats.atk;
      critMul = fi.critMul ?? 1.5;
      critRate = fi.stats.critRate ?? 0.15;
      def = fi.stats.def ?? 0;
      const lvChanged = fi.level !== playerLevel;
      playerLevel = clampLevel(fi.level);
      defK = defenseK(playerLevel);
      // Naik level: monster yang belum bertarung ikut menyesuaikan.
      if (lvChanged) for (const f of foes) if (f.state !== "dead" && f.hp >= f.max) {
        levelFoe(f);
        f.hp = f.max;
        drawBar(f);
      }
      precision = fi.stats.precision ?? 0.82;
      cdr = fi.stats.cdr ?? 0;
      skillDmg = fi.stats.skillDmg ?? 0;
      lifesteal = fi.stats.lifesteal ?? 0;
      theme = fi.vfx ?? null;
      loadout = fi.loadout ?? { E: null, R: null, Q: null, P: null };
      const manaRatio = maxMana > 0 ? mana / maxMana : 1;
      maxMana = fi.stats.mp ?? MANA_MAX;
      mana = Math.min(maxMana, Math.round(maxMana * manaRatio));
      if (!active) {
        active = true;
        mana = maxMana;
        stamina = 100;
        spawnField();
      }
    },
    hud() {
      const tg = target && target.state !== "dead" ? target : null;
      return {
        style,
        hp: Math.round(hp),
        maxHp,
        mana: Math.round(mana),
        maxMana,
        stamina: Math.round(stamina),
        slots: {
          E: slotHud("E"),
          R: slotHud("R"),
          Q: slotHud("Q"),
        },
        passive: (() => {
          const n = skillById(loadout.P);
          return n ? { id: n.id, name: n.name, color: n.color } : null;
        })(),
        engaged: clock < engagedUntil,
        down,
        target: tg ? { name: tg.name, hp: Math.round(tg.hp), max: tg.max } : null,
      };
    },
    input(a) {
      if (a === "attack") attack();
      else if (a === "skill") castSlot("E");
      else if (a === "skill2") castSlot("R");
      else if (a === "ult") castSlot("Q");
      else dash();
    },
    foeDots() {
      return foes.filter((f) => f.state !== "dead").map((f) => ({ x: f.pos.x, z: f.pos.z, boss: f.id === "golem" || f.id === "treant" || f.id === "skel_warrior" }));
    },
    drainKills() {
      const out = { ...kills };
      for (const k of Object.keys(kills)) delete kills[k];
      return out;
    },
    restoreKills(k) {
      for (const [id, n] of Object.entries(k)) kills[id] = (kills[id] ?? 0) + n;
    },
  };

  // ---------------------------------------------------------------- Update per frame
  const disp = new THREE.Vector2();
  const updateFoe = (f: Foe, dt: number, t: number) => {
    const m = f.model;
    const ai = AI[f.id] ?? AI.slime;
    const spec = FOES[f.id] ?? FOES.slime;
    f.t += dt;
    f.flash = Math.max(0, f.flash - dt * 5);

    // Mati → tunggu bangkit lagi di sarang.
    if (f.state === "dead" && f.dying >= 1) {
      if (clock >= f.respawnAt && Math.hypot(pPos.x - f.home.x, pPos.z - f.home.z) > 14) revive(f);
      if (m) m.root.visible = false;
      return;
    }
    // Jauh dari pemain: diam & tidak digambar (hemat).
    const far = Math.hypot(pPos.x - f.pos.x, pPos.z - f.pos.z) > (low ? 42 : 58);
    if (far && f.state !== "chase" && f.state !== "return") {
      if (m) m.root.visible = false;
      f.bar.sprite.visible = false;
      return;
    }

    // Terdorong (knockback), tidak masuk zona aman / air.
    const ox = f.pos.x;
    const oz = f.pos.z;
    f.pos.x += f.kv.x * dt;
    f.pos.z += f.kv.y * dt;
    f.kv.multiplyScalar(Math.exp(-dt * 6));
    // Tidak saling tumpuk.
    for (const o of foes) {
      if (o === f || o.state === "dead") continue;
      const dx = f.pos.x - o.pos.x;
      const dz = f.pos.z - o.pos.z;
      if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
      const d = Math.hypot(dx, dz);
      const min = BIG.has(f.id) || BIG.has(o.id) ? 2 : 1.3;
      if (d < min && d > 1e-3) {
        f.pos.x += (dx / d) * (min - d) * 0.5;
        f.pos.z += (dz / d) * (min - d) * 0.5;
      }
    }
    let hop = 0;
    const toP = new THREE.Vector2(pPos.x - f.pos.x, pPos.z - f.pos.z);
    const distP = toP.length();
    const pSafe = Math.hypot(pPos.x - ctx.safe.x, pPos.z - ctx.safe.z) < ctx.safe.r;
    const fromHome = Math.hypot(f.pos.x - f.home.x, f.pos.z - f.home.z);
    const turnTo = (a: number, rate: number) => {
      const diff = Math.atan2(Math.sin(a - f.facing), Math.cos(a - f.facing));
      f.facing += diff * (1 - Math.exp(-dt * rate));
    };
    const walkTo = (x: number, z: number, sp: number) => {
      const dx = x - f.pos.x;
      const dz = z - f.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) return d;
      turnTo(Math.atan2(dx, dz), 6);
      const k = Math.min(d, sp * dt) / d;
      f.pos.x += dx * k;
      f.pos.z += dz * k;
      return d;
    };
    const slimeHop = HOPPY.has(f.id) ? 0.6 + Math.abs(Math.sin(t * 3.2 + f.home.x)) * 0.8 : 1;
    const canSee = active && !down && !pSafe;

    if (f.state === "dead") {
      f.dying = Math.min(1, f.dying + dt / 1.1);
    } else if (f.state === "spawn") {
      f.spawn = Math.min(1, f.spawn + dt * 1.5);
      if (f.spawn >= 1) {
        f.state = "idle";
        f.t = 0;
      }
    } else if (f.state === "idle") {
      // Mengembara pelan di sekitar sarang.
      if (f.t > 0 && walkTo(f.wander.x, f.wander.z, ai.speed * 0.3 * slimeHop) < 0.2) {
        f.t = -rand(1.5, 4);
        const a = Math.random() * Math.PI * 2;
        const d = rand(0.5, 3.5);
        f.wander.set(f.home.x + Math.cos(a) * d, 0, f.home.z + Math.sin(a) * d);
        if (ctx.blocked(f.wander.x, f.wander.z)) f.wander.copy(f.home);
      }
      if (canSee && distP < spec.aggro) {
        f.state = "chase";
        f.t = 0;
        f.cdUntil = clock + rand(0.5, 1.1);
        pop(f.pos.clone().add(new THREE.Vector3(0, f.height + 0.4, 0)), "!", "crit");
        engage();
      }
    } else if (f.state === "return") {
      // Kembali ke sarang & pulih penuh.
      if (walkTo(f.home.x, f.home.z, ai.speed * 1.3) < 0.4) {
        f.state = "idle";
        f.t = -1;
        f.hp = f.max;
        drawBar(f);
      }
    } else if (f.state === "stun") {
      if (clock >= f.stunUntil) {
        f.state = "chase";
        f.t = 0;
        drawBar(f);
      }
    } else if (f.state === "chase") {
      if (!canSee || fromHome > 22 || distP > spec.aggro * 2.6) {
        f.state = "return";
        f.t = 0;
      } else {
        engage(2);
        turnTo(Math.atan2(toP.x, toP.y), 8);
        if (distP > ai.range * 0.75) {
          const sp = ai.speed * slimeHop;
          f.pos.x += (toP.x / distP) * sp * dt;
          f.pos.z += (toP.y / distP) * sp * dt;
        }
        if (distP <= ai.range && clock >= f.cdUntil) {
          // Mulai ancang-ancang + indikator merah di tanah.
          f.state = "windup";
          f.t = 0;
          f.dir.copy(toP).normalize();
          m?.play?.("attack");
          if (ai.kind === "slam" || ai.kind === "hex") {
            f.target.set(pPos.x, 0, pPos.z);
            f.tele = circleTele(f.target, ai.radius);
          } else if (ai.kind === "smash") {
            f.target.set(f.pos.x + f.dir.x * 1.7, 0, f.pos.z + f.dir.y * 1.7);
            f.tele = circleTele(f.target, ai.radius);
          } else {
            f.tele = lineTele(f.pos, Math.atan2(f.dir.x, f.dir.y), ai.length, ai.width);
          }
        }
      }
    } else if (f.state === "windup") {
      const p = Math.min(1, f.t / ai.windup);
      f.tele?.set(p);
      if (ai.kind !== "lunge" && ai.kind !== "bolt") turnTo(Math.atan2(f.target.x - f.pos.x, f.target.z - f.pos.z), 8);
      else turnTo(Math.atan2(f.dir.x, f.dir.y), 12);
      if (p >= 1) {
        f.state = "strike";
        f.t = 0;
        f.hitDone = false;
        f.from.copy(f.pos);
      }
    } else if (f.state === "strike") {
      const k = Math.min(1, f.t / ai.strike);
      if (ai.kind === "hex") {
        // Penyihir: kutukan meledak di titik sasaran (ia tetap di tempat).
        if (k >= 0.5 && !f.hitDone) {
          f.hitDone = true;
          const tp = f.target.clone().setY(groundAt(f.target.x, f.target.z));
          burst(tp.clone().setY(tp.y + 0.3), ENEMY_COLOR[f.id] ?? "#a78bfa", 26, 4.5, 0.16);
          flash(tp.clone().setY(tp.y + 0.6), "#c4b5fd", 2, 30);
          if (Math.hypot(pPos.x - f.target.x, pPos.z - f.target.z) <= ai.radius) hurtPlayer(f.atk * ai.mult, tp);
        }
      } else if (ai.kind === "slam") {
        // Slime melompat & menimpa titik sasaran.
        f.pos.x = THREE.MathUtils.lerp(f.from.x, f.target.x, k);
        f.pos.z = THREE.MathUtils.lerp(f.from.z, f.target.z, k);
        hop = Math.sin(k * Math.PI) * 1.4;
        if (k >= 1 && !f.hitDone) {
          f.hitDone = true;
          const tp = f.target.clone().setY(groundAt(f.target.x, f.target.z));
          burst(tp.clone().setY(tp.y + 0.2), ENEMY_COLOR[f.id] ?? "#a855f7", 14, 3);
          if (Math.hypot(pPos.x - f.target.x, pPos.z - f.target.z) <= ai.radius) hurtPlayer(f.atk * ai.mult, tp);
        }
      } else if (ai.kind === "lunge") {
        // Serigala menerjang lurus sepanjang garis.
        const e = 1 - Math.pow(1 - k, 2);
        f.pos.x = f.from.x + f.dir.x * ai.length * e;
        f.pos.z = f.from.z + f.dir.y * ai.length * e;
        if (!f.hitDone && Math.hypot(pPos.x - f.pos.x, pPos.z - f.pos.z) < 1.05) {
          f.hitDone = true;
          hurtPlayer(f.atk * ai.mult, f.pos);
        }
      } else if (ai.kind === "bolt") {
        // Roh Api melontarkan bola api lurus di sepanjang garis.
        if (!f.hitDone) {
          f.hitDone = true;
          const from = foeChest(f).add(new THREE.Vector3(f.dir.x * 0.4, 0, f.dir.y * 0.4));
          const orb = makeOrb(ENEMY_COLOR[f.id] ?? "#f97316", 0.75);
          orb.obj.position.copy(from);
          scene.add(orb.obj);
          enemyShots.push({ obj: orb.obj, mats: orb.mats, pos: from, vel: new THREE.Vector3(f.dir.x, 0, f.dir.y).multiplyScalar(15), life: ai.length / 15, dmg: f.atk * ai.mult, color: ENEMY_COLOR[f.id] ?? "#f97316" });
          flash(from, "#fdba74", 1, 14);
        }
      } else if (k >= 0.5 && !f.hitDone) {
        // Golem / Treant menghantam tanah di depannya.
        f.hitDone = true;
        const tp = f.target.clone().setY(groundAt(f.target.x, f.target.z));
        vfx.push(createShockwave(scene, tp, { radius: ai.radius, color: ENEMY_COLOR[f.id] ?? "#fb923c", low }));
        if (Math.hypot(pPos.x - f.target.x, pPos.z - f.target.z) <= ai.radius) hurtPlayer(f.atk * ai.mult, tp);
      }
      if (k >= 1) {
        f.tele?.dispose();
        f.tele = null;
        f.state = "recover";
        f.t = 0;
      }
    } else if (f.state === "recover") {
      if (f.t >= ai.recover) {
        f.state = "chase";
        f.t = 0;
        f.cdUntil = clock + rand(0.3, 1.1);
      }
    }
    // Batas: tidak masuk zona aman & air dalam.
    const ds = Math.hypot(f.pos.x - ctx.safe.x, f.pos.z - ctx.safe.z);
    if (ds < ctx.safe.r + 1) {
      const k = (ctx.safe.r + 1) / Math.max(ds, 1e-3);
      f.pos.x = ctx.safe.x + (f.pos.x - ctx.safe.x) * k;
      f.pos.z = ctx.safe.z + (f.pos.z - ctx.safe.z) * k;
    }
    if (ctx.blocked(f.pos.x, f.pos.z)) {
      f.pos.x = ox;
      f.pos.z = oz;
    }
    // Tidak menembus pohon & bangunan (yang terbang melewati).
    if (f.id !== "bat" && f.id !== "wisp") {
      const rad = BIG.has(f.id) ? 0.8 : 0.45;
      for (const o of ctx.obstacles) {
        const dx = f.pos.x - o.x;
        const dz = f.pos.z - o.z;
        const min = o.r + rad;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          f.pos.x = o.x + (dx / d) * min;
          f.pos.z = o.z + (dz / d) * min;
        }
      }
    }

    // Model: posisi, skala muncul/hilang, kilatan putih saat terkena.
    if (!m) return;
    const r = m.root;
    r.position.set(f.pos.x, groundAt(f.pos.x, f.pos.z) + hop, f.pos.z);
    f.pos.y = r.position.y - hop;
    r.rotation.y = f.facing;
    const s0 = 1 - Math.pow(1 - f.spawn, 3);
    let s = Math.max(0.0001, s0 * (1 + (f.spawn < 1 ? Math.sin(f.spawn * Math.PI) * 0.15 : 0)));
    if (f.state === "windup") {
      // Ancang-ancang: slime memipih, serigala merunduk, golem membesar sedikit.
      const p = Math.min(1, f.t / ai.windup);
      if (ai.kind === "slam") r.scale.set(s * (1 + p * 0.25), s * (1 - p * 0.3), s * (1 + p * 0.25));
      else if (!m?.mixer) r.scale.setScalar(s * (1 + p * (BIG.has(f.id) ? 0.08 : ai.kind === "bolt" ? 0.18 : 0.04)));
      else r.scale.setScalar(s);
      if (ai.kind === "lunge" && !m?.mixer) r.position.y -= p * 0.15;
    } else {
      if (f.dying > 0) {
        s *= 1 - f.dying;
        r.position.y -= f.dying * 0.3;
      }
      r.scale.setScalar(Math.max(0.0001, s));
    }
    r.visible = f.dying < 1;
    if (f.state === "spawn") {
      // Muncul dari tanah.
      const k = 1 - Math.pow(1 - f.spawn, 3);
      r.scale.setScalar(Math.max(0.0001, k));
    }
    if (f.state !== "dead" && f.state !== "stun") m.idle(t);
    m.mixer?.update(dt);
    for (const mat of m.mats) {
      mat.emissive.copy(mat.userData.baseEmissive as THREE.Color);
      if (f.flash > 0) mat.emissive.lerp(WHITE, f.flash * 0.85);
      mat.emissiveIntensity = (mat.userData.baseIntensity as number) + f.flash * 1.5;
    }
    const sp = dt > 0 ? Math.hypot(f.pos.x - ox, f.pos.z - oz) / dt : 0;
    m.tick?.({ t, dt, state: f.state, windup: f.state === "windup" ? Math.min(1, f.t / ai.windup) : 0, flash: f.flash, moving: sp > 0.25 && f.state !== "strike", speed: sp });
    // Bar HP tampil setelah musuh muncul.
    f.bar.sprite.visible = f.state !== "dead" && f.spawn > 0.6 && (f.state !== "idle" || f.hp < f.max) && distP < 30;
    f.bar.sprite.position.set(r.position.x, r.position.y + f.height * s0 + 0.35, r.position.z);
    if (f.state === "stun") r.rotation.z = Math.sin(t * 30) * 0.05;
    else r.rotation.z = 0;
  };

  const update = (dt: number, t: number, player: { pos: THREE.Vector3; facing: number; move: THREE.Vector3 }) => {
    clock += dt;
    pPos.copy(player.pos);
    if (clock >= faceUntil) faceAngle = null;
    if (faceAngle === null) pFacing = player.facing;
    if (player.move.lengthSq() > 0.01) moveDir.copy(player.move).setY(0).normalize();
    if (queue.length) {
      const due = queue.filter((q) => q.at <= clock);
      if (due.length) {
        for (const q of due) queue.splice(queue.indexOf(q), 1);
        for (const q of due) q.fn();
      }
    }
    if (clock >= moveScaleUntil) moveScale = 1;
    // Sedang ngeker: jalan pelan, badan menghadap arah bidikan.
    if (drawStart >= 0) {
      if (!canAct() || style !== "ranged") drawStart = -1;
      else {
        moveScale = 0.45;
        moveScaleUntil = clock + 0.1;
        engage(2);
        if (aimOn) {
          pFacing = Math.atan2(aimDir.x, aimDir.z);
          face(pFacing, 0.15);
        }
      }
    }
    if (anim !== animLoop && animUntil && clock > animUntil) {
      anim = animLoop;
      animUntil = 0;
      animSeq++;
    }
    if (active && !down) {
      if (clock > staminaWait) stamina = Math.min(100, stamina + 30 * dt);
      // Mana pulih terus (lebih cepat di luar pertarungan); HP pulih 4 dtk setelah terakhir terkena, di luar pertarungan.
      const calm = clock >= engagedUntil;
      mana = Math.min(maxMana, mana + (calm ? 9 : 3.5) * (maxMana / MANA_MAX) * dt);
      if (calm && clock - hurtAt > 4) hp = Math.min(maxHp, hp + maxHp * 0.05 * dt);
      // Sapuan Dash Strike.
      for (let i = sweeps.length - 1; i >= 0; i--) {
        const sw = sweeps[i];
        for (const f of alive()) {
          if (sw.hit.has(f)) continue;
          if (Math.hypot(f.pos.x - pPos.x, f.pos.z - pPos.z) < sw.radius + (BIG.has(f.id) ? 0.5 : 0)) {
            sw.hit.add(f);
            sw.onHit(f);
          }
        }
        if (clock > sw.until) sweeps.splice(i, 1);
      }
    }
    for (const f of foes) updateFoe(f, dt, t);

    // Proyektil: gerak, homing, deteksi kena (jarak < radius), jejak partikel.
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.life -= dt;
      if (p.kind === "orb") {
        if (p.homing && p.homing.state === "dead") p.homing = aimOn ? null : nearest(16);
        if (p.homing) {
          const want = foeChest(p.homing).sub(p.pos).normalize().multiplyScalar(p.speed);
          p.vel.lerp(want, 1 - Math.exp(-dt * p.turn)).setLength(p.speed);
        }
      }
      if (p.kind === "rain") p.vel.y -= 30 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.obj.position.copy(p.pos);
      if (p.kind !== "orb") p.obj.lookAt(p.pos.clone().add(p.vel));
      // SSR: jejak rasi bintang yang bertahan; Common Ranger: garis angin.
      if (p.themed && theme && theme.tier === 3 && Math.random() < (low ? 0.3 : 0.7)) spark(jitter(p.pos, 0.3), Math.random() < 0.5 ? "#ffffff" : theme.colorSecondary, { life: 0.8, size: 0.09 });
      if (p.themed && theme && theme.impactType === "wind" && Math.random() < 0.5) spark(jitter(p.pos, 0.4), "#e5e7eb", { life: 0.25, size: 0.07 });
      if (Math.random() < (low ? 0.4 : 0.9)) spark(p.pos, p.color, { life: p.kind === "orb" ? 0.4 : 0.18, size: p.kind === "orb" ? 0.32 : 0.16, v: new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5) });
      let done = p.life <= 0 || p.pos.y < groundAt(p.pos.x, p.pos.z);
      if (p.kind === "rain") {
        if (done) burst(p.pos.clone().setY(groundAt(p.pos.x, p.pos.z) + 0.1), p.color, 3, 2, 0.1);
      } else if (!done && active) {
        for (const f of alive()) {
          if (p.pos.distanceTo(foeChest(f)) < p.radius + (BIG.has(f.id) ? 0.4 : 0)) {
            const crit = damageFoe(f, p.dmg, { from: p.pos, knock: p.kind === "orb" ? 0.35 : 0.15 });
            if (p.themed) themeImpact(p.pos.clone(), { crit });
            burst(p.pos, p.color, p.kind === "orb" ? 14 : 6, p.kind === "orb" ? 3.5 : 2.5);
            flash(p.pos, p.color, p.kind === "orb" ? 1.3 : 0.8, p.kind === "orb" ? 20 : 10);
            done = true;
            break;
          }
        }
      }
      if (done) removeProj(i);
    }

    // Bola api musuh: kena bila dekat pemain (dodge = kebal).
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const p = enemyShots[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.obj.position.copy(p.pos);
      if (Math.random() < (low ? 0.5 : 1)) spark(p.pos, p.color, { life: 0.35, size: 0.3, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.8, (Math.random() - 0.5) * 0.6) });
      let done = p.life <= 0;
      if (!done && Math.hypot(p.pos.x - pPos.x, p.pos.z - pPos.z) < 0.85 && Math.abs(p.pos.y - (pPos.y + 1)) < 1.3) {
        hurtPlayer(p.dmg, p.pos);
        burst(p.pos, p.color, 14, 3.5);
        done = true;
      }
      if (done) removeShot(i);
    }

    // Ranjau: aktif setelah 0,35 dtk, meledak saat musuh mendekat (atau habis waktu).
    for (let i = traps.length - 1; i >= 0; i--) {
      const tr = traps[i];
      tr.crystal.update(t, clock >= tr.armAt);
      const near = clock >= tr.armAt && alive().some((f) => Math.hypot(f.pos.x - tr.pos.x, f.pos.z - tr.pos.z) < 1.9);
      if (near || clock >= tr.until) explodeTrap(i);
    }

    // Area skill (Starfall, api rune Astral Meteor): damage berkala.
    for (let i = areas.length - 1; i >= 0; i--) {
      const ar = areas[i];
      if (clock >= ar.next && active) {
        ar.next += ar.every;
        damageArea(ar.at, ar.r, ar.dmg, { cast: ar.cast, dot: true });
      }
      if (clock >= ar.until || !active) {
        ar.end?.();
        areas.splice(i, 1);
      }
    }
    // DoT per musuh (bleed Crimson Dash, kuras Shadow Chains).
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      if (!active || d.f.state === "dead" || clock >= d.until) {
        dots.splice(i, 1);
        continue;
      }
      if (clock >= d.next) {
        d.next += d.every;
        damageFoe(d.f, d.dmg, { dot: true, crit: 0, cast: d.cast });
        burst(foeChest(d.f), d.color, 5, 1.5, 0.1);
      }
    }
    // Gelombang Ragnarok Cleave: kena sekali per musuh saat dilewati.
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.t += dt;
      const d = Math.min(w.length, w.speed * w.t);
      const px = w.from.x + w.dir.x * d;
      const pz = w.from.z + w.dir.z * d;
      if (active) {
        for (const f of alive()) {
          if (w.hit.has(f)) continue;
          if (Math.hypot(f.pos.x - px, f.pos.z - pz) < w.width + (BIG.has(f.id) ? 0.5 : 0)) {
            w.hit.add(f);
            damageFoe(f, w.dmg, { from: new THREE.Vector3(px - w.dir.x * 2, 0, pz - w.dir.z * 2), knock: 1.4, cast: w.cast });
            burst(foeChest(f), "#ef4444", 16, 4);
          }
        }
      }
      if (w.speed * w.t > w.length + 0.5) waves.splice(i, 1);
    }
    // Pusaran Eclipse: tarik musuh ke tengah.
    for (let i = pulls.length - 1; i >= 0; i--) {
      const pl = pulls[i];
      for (const f of alive()) {
        if (pl.small && BIG.has(f.id)) continue;
        const dx = pl.at.x - f.pos.x;
        const dz = pl.at.z - f.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < pl.r && dist > 0.7) f.kv.set(dx, dz).setLength(Math.min(7, dist * 2.5) * (BIG.has(f.id) ? 0.5 : 1));
      }
      if (clock >= pl.until) pulls.splice(i, 1);
    }

    // Partikel & lampu.
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) {
        scene.remove(p.s);
        p.s.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.v.y -= p.gravity * dt;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(p.size + p.grow * k);
      p.s.material.opacity = 1 - k * k;
    }
    if (light) light.intensity *= Math.exp(-dt * 12);

    // Angka melayang.
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.life += dt;
      const k = p.life / 1;
      if (k >= 1) {
        scene.remove(p.s);
        p.s.material.dispose();
        p.tex.dispose();
        pops.splice(i, 1);
        continue;
      }
      const popIn = k < 0.12 ? k / 0.12 : 1;
      const punch = 1 + Math.max(0, 1 - k / 0.25) * (p.big ? 0.6 : 0.3);
      const w = (p.big ? 0.17 : 0.12) * popIn * punch;
      p.s.scale.set(w, w * 0.375, 1);
      p.s.position.copy(p.base).setY(p.base.y + (1 - Math.pow(1 - k, 2)) * 0.7);
      p.s.material.opacity = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
    }

    // Efek besar (ledakan, gelombang, pilar): gelap sejenak + getar.
    let dk = darken * Math.exp(-dt * 3);
    for (let i = vfx.length - 1; i >= 0; i--) {
      const v = vfx[i];
      if (!v.update(dt)) {
        v.dispose();
        vfx.splice(i, 1);
        continue;
      }
      dk = Math.max(dk, v.darken);
      shake = Math.max(shake, v.shake * 0.9);
    }
    darken = dk;
    shake *= Math.exp(-dt * 7);
  };

  return {
    combat,
    get enabled() {
      return active;
    },
    get engaged() {
      return active && clock < engagedUntil;
    },
    get down() {
      return down;
    },
    get style() {
      return style;
    },
    get shake() {
      return shake;
    },
    get darken() {
      return darken;
    },
    get anim() {
      return anim;
    },
    get animSeq() {
      return animSeq;
    },
    get idleAnim() {
      return style === "melee" ? "guard" : style === "mage" ? "spell" : "idle";
    },
    get faceAngle() {
      return faceAngle;
    },
    get moveScale() {
      return down ? 0 : moveScale;
    },
    displacement(dt) {
      disp.set(0, 0);
      for (let i = pushes.length - 1; i >= 0; i--) {
        const p = pushes[i];
        const step = Math.min(dt, p.dur - p.t);
        p.t += dt;
        // Cepat di awal, melambat di akhir.
        const speed = (p.dist / p.dur) * 1.6 * (1 - Math.min(1, p.t / p.dur) * 0.75);
        disp.addScaledVector(p.dir, speed * Math.max(0, step));
        if (p.t >= p.dur) pushes.splice(i, 1);
      }
      return disp;
    },
    update,
    bowDraw,
    bowRelease,
    get drawCharge() {
      return drawCharge();
    },
    setAim(origin, dir) {
      aimOn = !!origin && !!dir;
      if (origin && dir) {
        aimOrigin.copy(origin);
        aimDir.copy(dir).normalize();
      }
    },
    dispose() {
      clearAll();
      for (const v of vfx) v.dispose();
      for (const p of particles) {
        scene.remove(p.s);
        p.s.material.dispose();
      }
      for (const p of pops) {
        scene.remove(p.s);
        p.s.material.dispose();
        p.tex.dispose();
      }
      arrowGeo.dispose();
      disposeSkillLights(scene);
      for (const m of teleMats) m.dispose();
      if (light) {
        scene.remove(light);
        light.dispose();
      }
    },
  };
}
