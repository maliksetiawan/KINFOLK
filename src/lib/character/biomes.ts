/**
 * Tema bioma per dunia: kubah langit (gradasi 3 warna + benda langit), kabut FogExp2, cahaya matahari &
 * hemisfer, tanah, rumput, pohon dan partikel cuaca. Dipakai createWorld (world.ts) — satu dunia aktif sekaligus.
 */
import type { MapId } from "./realmMaps";

/** Mode shader tanah: 0 hijau (rumput/tanah), 1 salju & es, 2 basalt + lava, 3 obsidian + rune, 4 pasir senja. */
export type GroundMode = 0 | 1 | 2 | 3 | 4;
/** Benda langit ikonik di kubah. */
export type Celestial = "sun" | "dusk" | "aurora" | "volcano" | "eclipse";
/** Partikel cuaca di sekitar pemain. */
export type Weather = "pollen" | "motes" | "dust" | "snow" | "embers" | "ash";

export interface Biome {
  /** Kubah langit: zenit, cakrawala, dan dasar (= warna kabut supaya medan jauh menyatu). */
  zenith: string;
  horizon: string;
  fog: string;
  fogDensity: number;
  celestial: Celestial;
  /** Awan bergerak (0 = tanpa awan) & warnanya. */
  clouds: number;
  cloudColor: string;
  /** Bintang (0..1). */
  stars: number;
  /** Arah matahari/bulan (x, y, z — dinormalkan) dan warnanya. */
  sunDir: [number, number, number];
  sun: string;
  sunIntensity: number;
  /** Hemisphere light: langit & pantulan tanah (Ignis: oranye dari bawah). */
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** Cahaya ambient rumput (shader rumput). */
  ambient: string;
  exposure: number;
  /** Intensitas pantulan HDRI pada material PBR. */
  env: number;
  ground: GroundMode;
  /** Kerapatan rumput & bunga (0 = tanpa rumput). */
  grass: number;
  flowers: number;
  grassBase: string;
  grassTip: string;
  grassDry: string;
  /** Pengali jumlah pohon (0 = tanpa pohon) & warna daun. */
  trees: number;
  leaf: string;
  /** Semak, pakis & bunga liar (false = tanah tandus). */
  shrubs: boolean;
  /** Warna batu/boulder (dikali ke material model). */
  rock: string;
  /** Warna air sungai (dangkal, dalam). */
  water: [string, string];
  weather: Weather;
  /** Rim-light (cahaya tepi) pada karakter; null = tanpa. */
  rim: string | null;
  /** Kilatan petir jauh di langit. */
  lightning: boolean;
}

export const BIOMES: Record<MapId, Biome> = {
  // Siang biru cerah hangat, awan lembut bergerak.
  plaza: {
    // Golden hour: matahari keemasan rendah (bayangan panjang), cakrawala hangat, kabut keemasan tipis.
    zenith: "#3a68b8",
    horizon: "#f3c99b",
    fog: "#e7d2b8",
    fogDensity: 0.0038,
    celestial: "sun",
    clouds: 0.5,
    cloudColor: "#ffe6c7",
    stars: 0,
    sunDir: [-0.62, 0.46, 0.52],
    sun: "#ffc98a",
    sunIntensity: 3.1,
    hemiSky: "#ffe3c2",
    hemiGround: "#6b5236",
    hemiIntensity: 0.95,
    ambient: "#d9b994",
    exposure: 1.05,
    env: 0.75,
    ground: 0,
    grass: 1,
    flowers: 1,
    grassBase: "#2f5a2a",
    grassTip: "#6f9e45",
    grassDry: "#a8a256",
    trees: 1,
    leaf: "#9bbf7c",
    shrubs: true,
    rock: "#ffffff",
    water: ["#3aa7b5", "#14586e"],
    weather: "pollen",
    rim: null,
    lightning: false,
  },
  // Siang cerah, sinar matahari menembus hutan.
  woods: {
    zenith: "#3a78cf",
    horizon: "#b8dcef",
    fog: "#a9c7b4",
    fogDensity: 0.0062,
    celestial: "sun",
    clouds: 0.35,
    cloudColor: "#ffffff",
    stars: 0,
    sunDir: [-0.38, 0.86, 0.34],
    sun: "#ffe9c2",
    sunIntensity: 2.4,
    hemiSky: "#b4d6ff",
    hemiGround: "#3f4d2a",
    hemiIntensity: 0.95,
    ambient: "#8fae9c",
    exposure: 1.0,
    env: 0.65,
    ground: 0,
    grass: 1,
    flowers: 0.8,
    grassBase: "#24502a",
    grassTip: "#5d9a3e",
    grassDry: "#93a04a",
    trees: 1.25,
    leaf: "#8fbf6a",
    shrubs: true,
    rock: "#ffffff",
    water: ["#2f9aa3", "#0f4f5c"],
    weather: "motes",
    rim: null,
    lightning: false,
  },
  // Senja jingga-ungu, matahari sore miring.
  ruins: {
    zenith: "#3b1d6e",
    horizon: "#f0894a",
    fog: "#7a4a5e",
    fogDensity: 0.0068,
    celestial: "dusk",
    clouds: 0.45,
    cloudColor: "#ffb27a",
    stars: 0.35,
    sunDir: [-0.82, 0.2, 0.53],
    sun: "#ffb070",
    sunIntensity: 2.2,
    hemiSky: "#c48ab8",
    hemiGround: "#5a3a26",
    hemiIntensity: 0.8,
    ambient: "#8a6a86",
    exposure: 1.05,
    env: 0.45,
    ground: 4,
    grass: 0.55,
    flowers: 0.2,
    grassBase: "#4a4a24",
    grassTip: "#a08a4a",
    grassDry: "#c9a35a",
    trees: 0.45,
    leaf: "#b39a5c",
    shrubs: true,
    rock: "#e8d2b4",
    water: ["#7a6a8a", "#2a1f3e"],
    weather: "dust",
    rim: "#ff9a5a",
    lightning: false,
  },
  // Malam biru dingin (#09152b → #1e3a5f) dengan Aurora Borealis; salju lembut.
  frost: {
    zenith: "#09152b",
    horizon: "#1e3a5f",
    fog: "#1b3150",
    fogDensity: 0.0078,
    celestial: "aurora",
    clouds: 0,
    cloudColor: "#9fb7d8",
    stars: 1,
    sunDir: [0.35, 0.62, -0.7],
    sun: "#b9d6ff",
    sunIntensity: 1.35,
    hemiSky: "#5f8fd0",
    hemiGround: "#cfe6ff",
    hemiIntensity: 0.85,
    ambient: "#6f8fbf",
    exposure: 1.15,
    env: 0.55,
    ground: 1,
    grass: 0,
    flowers: 0,
    grassBase: "#cfe3f5",
    grassTip: "#ffffff",
    grassDry: "#e6f0ff",
    trees: 0,
    leaf: "#e8f3ff",
    shrubs: false,
    rock: "#cfe0f2",
    water: ["#7fc8e8", "#1d4f7a"],
    weather: "snow",
    rim: "#7dd3fc",
    lightning: false,
  },
  // Langit kelam berjelaga merah-oranye (#1c0a00 → #7c2d12), gunung berapi di cakrawala.
  ignis: {
    zenith: "#1c0a00",
    horizon: "#7c2d12",
    fog: "#3a1406",
    fogDensity: 0.0085,
    celestial: "volcano",
    clouds: 0.7,
    cloudColor: "#3a1a10",
    stars: 0,
    sunDir: [0.5, 0.55, 0.66],
    sun: "#ff8a4a",
    sunIntensity: 1.5,
    hemiSky: "#7a2a12",
    hemiGround: "#ea580c",
    hemiIntensity: 1.05,
    ambient: "#7a3a22",
    exposure: 1.1,
    env: 0.12,
    ground: 2,
    grass: 0,
    flowers: 0,
    grassBase: "#2a1a10",
    grassTip: "#4a2a18",
    grassDry: "#5a3a20",
    trees: 0,
    leaf: "#3a2a20",
    shrubs: false,
    rock: "#3a302c",
    water: ["#ff6a1a", "#9a2a04"],
    weather: "embers",
    rim: "#ff7a2a",
    lightning: false,
  },
  // Malam ungu-merah darah (#09030f → #3b0712), Gerhana Bulan Merah + petir ungu.
  crater: {
    zenith: "#09030f",
    horizon: "#3b0712",
    fog: "#1c0614",
    fogDensity: 0.0095,
    celestial: "eclipse",
    clouds: 0.35,
    cloudColor: "#2a0a1e",
    stars: 0.6,
    sunDir: [-0.3, 0.42, 0.86],
    sun: "#ff3a5a",
    sunIntensity: 1.0,
    hemiSky: "#5a1a5e",
    hemiGround: "#3b0712",
    hemiIntensity: 0.6,
    ambient: "#5a2a5a",
    exposure: 1.15,
    env: 0.12,
    ground: 3,
    grass: 0,
    flowers: 0,
    grassBase: "#1a0a14",
    grassTip: "#2a0a1e",
    grassDry: "#2a0a1e",
    trees: 0,
    leaf: "#2a0a1e",
    shrubs: false,
    rock: "#2a2030",
    water: ["#5a0a2a", "#1a0210"],
    weather: "ash",
    rim: "#ff2a6a",
    lightning: true,
  },
};
