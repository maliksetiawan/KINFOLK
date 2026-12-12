/**
 * Audio game Dunia Kinfolk (Web Audio API).
 *
 * Tanpa file apa pun, semua suara dibangun secara organik — bukan nada "beep" mentah:
 * - BGM: pad synth hangat (lowpass 600–750 Hz, attack/release 1,5 dtk) + reverb ruangan (ConvolverNode),
 *   harpa/bell lembut, tekstur angin, drone sub-bass berdenyut & perkusi rendah untuk pertarungan.
 * - SFX: white noise yang dibentuk filter (tebasan), sub-bass punch (hantaman), shimmer sweep ber-reverb
 *   (sihir/skill), chime kristal & marimba lembut (loot, level up, UI).
 *
 * Opsional: file di /public/audio (lihat README.txt di sana) otomatis dipakai bila ada; daftar file diambil
 * dari /api/audio-assets sehingga game tidak pernah meminta file yang tidak ada (tanpa 404 di console).
 * Lagu lokal pemain (.mp3/.wav) disimpan di IndexedDB browser, tidak pernah diunggah ke server.
 * AudioContext baru menyala setelah interaksi pertama pemain (aturan autoplay browser).
 */

export type ProcTrack = "plaza" | "adventure" | "battle" | "dance";
export type AudioScene = "lobby" | "plaza" | "woods" | "ruins" | "frost" | "ignis" | "crater";
export type SfxName =
  | "arrowHit"
  | "ultMagic"
  | "death"
  | "kill"
  | "sword"
  | "dagger"
  | "heavy"
  | "scythe"
  | "bowDraw"
  | "bowShot"
  | "magic"
  | "hit"
  | "crit"
  | "hurt"
  | "dash"
  | "skill"
  | "ult"
  | "awaken"
  | "coin"
  | "shard"
  | "levelup"
  | "enhance"
  | "fail"
  | "click"
  | "open"
  | "close"
  | "potion"
  | "chest";

export interface UserTrack {
  id: string;
  name: string;
}

/** "auto" = ikut zona/situasi; nama track bawaan; atau "file:<id>" untuk lagu upload pemain. */
export type MusicMode = "auto" | ProcTrack | `file:${string}`;

export interface AudioSnapshot {
  ready: boolean;
  playing: boolean;
  mode: MusicMode;
  /** Track yang benar-benar terdengar sekarang. */
  nowLabel: string;
  bgm: number;
  sfx: number;
  files: UserTrack[];
}

const TRACK_LABEL: Record<ProcTrack, string> = {
  plaza: "Sanctuary Plaza",
  adventure: "Hutan & Reruntuhan",
  battle: "Pertempuran Void",
  dance: "Lobi Kinfolk",
};
const PROC_ORDER: ProcTrack[] = ["plaza", "adventure", "battle", "dance"];
const SETTINGS_KEY = "kinfolk:audio";
const DB_NAME = "kinfolk-audio";
const STORE = "tracks";
const MAX_FILE = 40 * 1024 * 1024;
const MAX_FILES = 30;
const FADE = 1.5;

/** Nama file opsional di /public/audio (tanpa ekstensi), urutan = prioritas. */
const BGM_FILES: Record<ProcTrack, string[]> = {
  plaza: ["bgm-plaza"],
  adventure: ["bgm-adventure", "bgm-woods", "bgm-explore"],
  battle: ["bgm-combat", "bgm-battle"],
  dance: ["bgm-lobby", "bgm-dance"],
};
const SFX_FILES: Record<SfxName, string[]> = {
  sword: ["sfx-slash", "sfx-sword"],
  dagger: ["sfx-dagger", "sfx-slash"],
  heavy: ["sfx-heavy", "sfx-hammer"],
  scythe: ["sfx-scythe", "sfx-slash"],
  bowDraw: ["sfx-bow-draw"],
  bowShot: ["sfx-bow", "sfx-arrow"],
  magic: ["sfx-magic"],
  hit: ["sfx-hit"],
  arrowHit: ["sfx-arrow-hit", "sfx-hit"],
  ultMagic: ["sfx-ult-magic", "sfx-ult"],
  death: ["sfx-death"],
  kill: ["sfx-kill"],
  crit: ["sfx-crit", "sfx-hit"],
  hurt: ["sfx-hurt"],
  dash: ["sfx-dash"],
  skill: ["sfx-skill"],
  ult: ["sfx-ult"],
  awaken: ["sfx-awaken", "sfx-ult"],
  coin: ["sfx-coin"],
  shard: ["sfx-shard", "sfx-coin"],
  levelup: ["sfx-levelup"],
  enhance: ["sfx-enhance", "sfx-levelup"],
  fail: ["sfx-fail"],
  click: ["sfx-click"],
  open: ["sfx-open", "sfx-click"],
  close: ["sfx-close", "sfx-click"],
  potion: ["sfx-potion"],
  chest: ["sfx-chest"],
};

/**
 * Mix file SFX (semua file sudah dipotong & dinormalisasi ke puncak −1 dB):
 * vol = level, vary = variasi nada acak (±), wet = kirim ke reverb.
 * Efek yang sering berbunyi (hit, koin, belati) lebih pelan supaya tidak melelahkan telinga.
 */
/** false = efek suara HANYA dari file /public/audio (suara sintetis bawaan tidak pernah diputar). */
const PROCEDURAL_SFX: boolean = false;
const FILE_MIX: Partial<Record<SfxName, { vol: number; vary: number; wet: number }>> = {
  sword: { vol: 0.62, vary: 0.06, wet: 0.08 },
  dagger: { vol: 0.5, vary: 0.05, wet: 0.06 },
  scythe: { vol: 0.62, vary: 0.05, wet: 0.12 },
  heavy: { vol: 0.62, vary: 0.05, wet: 0.14 },
  hit: { vol: 0.5, vary: 0.08, wet: 0.04 },
  crit: { vol: 0.66, vary: 0.03, wet: 0.1 },
  hurt: { vol: 0.55, vary: 0.06, wet: 0.04 },
  dash: { vol: 0.5, vary: 0.06, wet: 0.08 },
  skill: { vol: 0.7, vary: 0.03, wet: 0.18 },
  ult: { vol: 0.78, vary: 0, wet: 0.22 },
  awaken: { vol: 0.8, vary: 0, wet: 0.22 },
  coin: { vol: 0.4, vary: 0.05, wet: 0.12 },
  shard: { vol: 0.4, vary: 0.04, wet: 0.14 },
  chest: { vol: 0.55, vary: 0, wet: 0.16 },
  arrowHit: { vol: 0.5, vary: 0.07, wet: 0.05 },
  ultMagic: { vol: 0.72, vary: 0, wet: 0.24 },
  death: { vol: 0.7, vary: 0, wet: 0.18 },
  kill: { vol: 0.32, vary: 0.08, wet: 0.12 },
  bowDraw: { vol: 0.45, vary: 0.03, wet: 0.06 },
  bowShot: { vol: 0.55, vary: 0.06, wet: 0.08 },
  magic: { vol: 0.55, vary: 0.05, wet: 0.2 },
  levelup: { vol: 0.6, vary: 0, wet: 0.2 },
  enhance: { vol: 0.55, vary: 0, wet: 0.16 },
  fail: { vol: 0.5, vary: 0, wet: 0.06 },
  click: { vol: 0.3, vary: 0.04, wet: 0.02 },
  open: { vol: 0.3, vary: 0.03, wet: 0.04 },
  close: { vol: 0.28, vary: 0.03, wet: 0.04 },
  potion: { vol: 0.45, vary: 0.04, wet: 0.1 },
};

// ------------------------------------------------------------------ State & langganan (useSyncExternalStore)
let snap: AudioSnapshot = { ready: false, playing: true, mode: "auto", nowLabel: "Otomatis", bgm: 0.55, sfx: 0.8, files: [] };
const subs = new Set<() => void>();
const emit = () => {
  snap = { ...snap };
  for (const f of subs) f();
};
export const subscribeAudio = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
export const audioSnapshot = () => snap;
const SERVER_SNAP: AudioSnapshot = { ...snap };
export const audioServerSnapshot = () => SERVER_SNAP;

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ bgm: snap.bgm, sfx: snap.sfx, playing: snap.playing, mode: snap.mode }));
  } catch {
    /* penyimpanan penuh / mode privat */
  }
}

// ------------------------------------------------------------------ Graf audio
let ctx: AudioContext | null = null;
let master: DynamicsCompressorNode;
let bgmBus: GainNode;
let sfxBus: GainNode;
/** Kirim ke reverb musik / SFX (ruang besar sinematik vs ruang lebih kecil). */
let bgmVerb: GainNode;
let sfxVerb: GainNode;
let noise: AudioBuffer;
let meter: AnalyserNode | null = null;
let installed = false;
let scene: AudioScene = "lobby";
let combat = false;
let boss = false;
let calmAt = 0;
/** Gestur yang diizinkan browser untuk menyalakan audio (touchend = iOS Safari). */
const UNLOCK = ["pointerdown", "keydown", "click", "touchend"] as const;
const BGM_LEVEL = 1.1;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Audio game dijeda karena pemain keluar dari halaman game (/karakter) ke halaman web lain. */
let suspended = false;
/**
 * Jeda/lanjutkan seluruh audio game (musik & efek). Dipanggil saat masuk/keluar bagian /karakter supaya musik
 * game tidak terus berbunyi di Beranda, Anggota, dll.
 */
export function setGameAudioSuspended(on: boolean) {
  suspended = on;
  if (!ctx) return;
  if (on) {
    void ctx.suspend();
    if (voice?.kind === "file") voice.el.pause();
  } else if (!document.hidden) {
    void ctx.resume();
    if (voice?.kind === "file" && snap.playing) voice.el.play().catch(() => undefined);
  }
}

/** Pasang pendengar interaksi pertama + muat pengaturan. Aman dipanggil berkali-kali. */
export function initAudio() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<AudioSnapshot>;
    if (typeof s.bgm === "number") snap.bgm = clamp01(s.bgm);
    if (typeof s.sfx === "number") snap.sfx = clamp01(s.sfx);
    if (typeof s.playing === "boolean") snap.playing = s.playing;
    if (typeof s.mode === "string") snap.mode = s.mode as MusicMode;
  } catch {
    /* abaikan pengaturan rusak */
  }
  const unlock = () => {
    start();
    if (ctx?.state === "running") for (const ev of UNLOCK) window.removeEventListener(ev, unlock, true);
  };
  for (const ev of UNLOCK) window.addEventListener(ev, unlock, true);
  void loadFiles();
  void loadAssetList();
  emit();
}

/** Respons impuls reverb buatan: noise stereo yang meluruh eksponensial (tanpa file). */
function impulse(c: BaseAudioContext, seconds: number, decay: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      // Pre-delay singkat supaya suara asli tetap jelas, lalu ekor halus memudar.
      const env = i < c.sampleRate * 0.012 ? 0 : Math.pow(1 - i / len, decay);
      d[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return buf;
}
function makeVerb(c: AudioContext, out: AudioNode, seconds: number, decay: number, tone: number, level: number) {
  const send = c.createGain();
  const conv = c.createConvolver();
  conv.buffer = impulse(c, seconds, decay);
  const damp = c.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = tone;
  const ret = c.createGain();
  ret.gain.value = level;
  send.connect(conv).connect(damp).connect(ret).connect(out);
  return send;
}

function start() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: "interactive" });
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -16;
    master.knee.value = 12;
    master.ratio.value = 3;
    master.attack.value = 0.01;
    master.release.value = 0.25;
    master.connect(ctx.destination);
    bgmBus = ctx.createGain();
    sfxBus = ctx.createGain();
    bgmBus.gain.value = snap.bgm * BGM_LEVEL;
    sfxBus.gain.value = snap.sfx;
    bgmBus.connect(master);
    sfxBus.connect(master);
    bgmVerb = makeVerb(ctx, bgmBus, 4.2, 3.2, 5200, 0.9);
    sfxVerb = makeVerb(ctx, sfxBus, 1.8, 3.6, 6500, 0.7);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    window.setInterval(tick, 25);
    document.addEventListener("visibilitychange", () => {
      if (!ctx) return;
      if (document.hidden || suspended) void ctx.suspend();
      else void ctx.resume();
    });
    void decodeSfxAssets();
  }
  if (ctx.state !== "running" && !suspended) void ctx.resume();
  if (!snap.ready) {
    snap.ready = true;
    applyMode();
    emit();
  }
}

/** Level puncak keluaran saat ini (0..1) — untuk indikator/uji. */
export function audioPeak() {
  if (!ctx) return 0;
  if (!meter) {
    meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    master.connect(meter);
  }
  const buf = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(buf);
  let p = 0;
  for (const v of buf) p = Math.max(p, Math.abs(v));
  return p;
}

// ------------------------------------------------------------------ Kontrol (dipakai widget)
export function setBgmVolume(v: number) {
  snap.bgm = clamp01(v);
  if (ctx) bgmBus.gain.setTargetAtTime(snap.bgm * BGM_LEVEL, ctx.currentTime, 0.05);
  saveSettings();
  emit();
}
export function setSfxVolume(v: number) {
  snap.sfx = clamp01(v);
  if (ctx) sfxBus.gain.setTargetAtTime(snap.sfx, ctx.currentTime, 0.05);
  saveSettings();
  emit();
  playSfx("click");
}
export function togglePlay() {
  snap.playing = !snap.playing;
  saveSettings();
  applyMode();
  emit();
}
/** Daftar pilihan lagu: Otomatis → 4 track bawaan → lagu upload. */
function choices(): MusicMode[] {
  return ["auto", ...PROC_ORDER, ...snap.files.map((f) => `file:${f.id}` as const)];
}
export function stepTrack(dir: 1 | -1) {
  const list = choices();
  const i = Math.max(0, list.indexOf(snap.mode));
  setMode(list[(i + dir + list.length) % list.length]);
}
export function setMode(mode: MusicMode) {
  snap.mode = mode;
  snap.playing = true;
  saveSettings();
  applyMode();
  emit();
}
export const modeLabel = (m: MusicMode) =>
  m === "auto" ? "Otomatis (ikut zona)" : m.startsWith("file:") ? (snap.files.find((f) => `file:${f.id}` === m)?.name ?? "Lagu lokal") : TRACK_LABEL[m as ProcTrack];

/** Zona yang sedang dimainkan (BGM otomatis). */
export function setAudioScene(s: AudioScene) {
  if (s === scene) return;
  scene = s;
  if (snap.mode === "auto") applyMode();
}
/** Status tempur: dikejar musuh / melawan world boss → musik tempur (bertahan 4 dtk setelah tenang). */
export function setCombatState(engaged: boolean, isBoss: boolean) {
  const now = performance.now();
  if (engaged || isBoss) calmAt = now + 4000;
  const next = engaged || isBoss || now < calmAt;
  if (next === combat && isBoss === boss) return;
  combat = next;
  boss = isBoss;
  if (snap.mode === "auto") applyMode();
}
function autoTrack(): ProcTrack {
  if (combat || boss || scene === "crater") return "battle";
  if (scene === "lobby") return "dance";
  if (scene === "plaza") return "plaza";
  return "adventure";
}

// ------------------------------------------------------------------ File opsional /public/audio
let assetNames: Set<string> | null = null;
const assetUrl = new Map<string, string>();
const sfxBuffers = new Map<SfxName, AudioBuffer>();
async function loadAssetList() {
  try {
    const res = await fetch("/api/audio-assets", { cache: "no-store" });
    const list = res.ok ? ((await res.json()) as string[]) : [];
    assetNames = new Set();
    for (const f of list) {
      const base = f.replace(/\.(mp3|wav|ogg|m4a)$/i, "").toLowerCase();
      if (!assetUrl.has(base)) assetUrl.set(base, `/audio/${encodeURIComponent(f)}`);
      assetNames.add(base);
    }
  } catch {
    assetNames = new Set();
  }
  if (ctx) void decodeSfxAssets();
  applyMode();
}
const assetFor = (names: string[]) => names.map((n) => assetUrl.get(n)).find(Boolean) ?? null;
let decoding = false;
async function decodeSfxAssets() {
  if (!ctx || !assetNames || decoding) return;
  decoding = true;
  for (const name of Object.keys(SFX_FILES) as SfxName[]) {
    const url = assetFor(SFX_FILES[name]);
    if (!url || sfxBuffers.has(name)) continue;
    try {
      const data = await (await fetch(url)).arrayBuffer();
      sfxBuffers.set(name, await ctx.decodeAudioData(data));
    } catch {
      /* file rusak → tetap pakai suara prosedural */
    }
  }
  decoding = false;
}

// ------------------------------------------------------------------ Pemutaran BGM (prosedural / file bawaan / lagu pemain)
interface ProcVoice {
  kind: "proc";
  track: ProcTrack;
  out: GainNode;
  step: number;
  next: number;
}
interface FileVoice {
  kind: "file";
  /** Kunci: track bawaan ("asset:plaza") atau lagu pemain ("user:<id>"). */
  key: string;
  el: HTMLAudioElement;
  out: GainNode;
}
type Voice = ProcVoice | FileVoice;
let voice: Voice | null = null;
let userUrl: string | null = null;
let applySeq = 0;

function fadeOut(v: Voice) {
  if (!ctx) return;
  const t = ctx.currentTime;
  v.out.gain.cancelScheduledValues(t);
  v.out.gain.setValueAtTime(v.out.gain.value, t);
  v.out.gain.linearRampToValueAtTime(0, t + FADE);
  window.setTimeout(() => {
    if (v.kind === "file") {
      v.el.pause();
      v.el.removeAttribute("src");
      v.el.load();
    }
    v.out.disconnect();
  }, FADE * 1000 + 300);
}
function fadeIn(out: GainNode) {
  const t = ctx!.currentTime;
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(1, t + FADE);
  out.connect(bgmBus);
}
function fileVoice(key: string, url: string, loop: boolean): FileVoice {
  const el = new Audio();
  el.preload = "auto";
  el.loop = loop;
  el.src = url;
  const out = ctx!.createGain();
  ctx!.createMediaElementSource(el).connect(out);
  fadeIn(out);
  el.play().catch(() => undefined);
  return { kind: "file", key, el, out };
}

async function applyModeAsync() {
  if (!ctx || !snap.ready) {
    snap.nowLabel = modeLabel(snap.mode);
    return;
  }
  const seq = ++applySeq;
  const userId = snap.playing && snap.mode.startsWith("file:") ? snap.mode.slice(5) : null;
  const track: ProcTrack | null = !snap.playing || userId ? null : snap.mode === "auto" ? autoTrack() : (snap.mode as ProcTrack);
  const asset = track ? assetFor(BGM_FILES[track]) : null;
  const want = userId ? `user:${userId}` : asset ? `asset:${track}` : track ? `proc:${track}` : null;
  const have = !voice ? null : voice.kind === "proc" ? `proc:${voice.track}` : voice.key;
  snap.nowLabel = userId
    ? (snap.files.find((f) => f.id === userId)?.name ?? "Lagu lokal")
    : track
      ? `${snap.mode === "auto" ? "Otomatis · " : ""}${TRACK_LABEL[track]}`
      : "Dijeda";
  if (want === have) {
    if (voice?.kind === "file" && voice.el.paused) voice.el.play().catch(() => undefined);
    return;
  }
  if (voice) fadeOut(voice);
  voice = null;
  if (userId) {
    const blob = await blobOf(userId);
    // Pilihan berubah selagi memuat → abaikan hasil lama.
    if (!blob || seq !== applySeq) return;
    if (userUrl) URL.revokeObjectURL(userUrl);
    userUrl = URL.createObjectURL(blob);
    const v = fileVoice(`user:${userId}`, userUrl, snap.files.length <= 1);
    // Selesai → lanjut ke lagu pemain berikutnya.
    v.el.addEventListener("ended", () => {
      const i = snap.files.findIndex((f) => f.id === userId);
      const next = snap.files[(i + 1) % Math.max(1, snap.files.length)];
      if (next) setMode(`file:${next.id}`);
    });
    voice = v;
  } else if (asset && track) {
    voice = fileVoice(`asset:${track}`, asset, true);
  } else if (track) {
    const out = ctx.createGain();
    fadeIn(out);
    voice = { kind: "proc", track, out, step: 0, next: ctx.currentTime + 0.1 };
  }
}
function applyMode() {
  void applyModeAsync().then(emit);
}

function tick() {
  if (!ctx || !voice || voice.kind !== "proc" || ctx.state !== "running") return;
  const song = SONGS[voice.track];
  const sp = 60 / song.bpm / 4;
  // Dijadwalkan 0,2 dtk ke depan di jam audio (presisi, tidak terpengaruh frame drop).
  if (voice.next < ctx.currentTime - 0.3) voice.next = ctx.currentTime + 0.05;
  while (voice.next < ctx.currentTime + 0.2) {
    song.step(voice.step, voice.next, sp, { dry: voice.out, wet: bgmVerb });
    voice.step++;
    voice.next += sp;
  }
}

// ------------------------------------------------------------------ Blok bangunan suara organik
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
interface Route {
  dry: AudioNode;
  /** Kirim ke reverb. */
  wet: AudioNode;
}
/** Amplop: naik `a` dtk, tahan `hold`, lalu meluruh `r` dtk (eksponensial, tanpa klik). */
function env(g: GainNode, t: number, peak: number, a: number, hold: number, r: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  return t + a + hold + r + 0.05;
}
/** Sambung sumber ke jalur kering + kirim reverb sebesar `wet`. */
function route(node: AudioNode, r: Route, wet: number) {
  node.connect(r.dry);
  if (wet > 0) {
    const s = ctx!.createGain();
    s.gain.value = wet;
    node.connect(s).connect(r.wet);
  }
}

/**
 * Pad synth hangat: dua saw berselisih nada + sine sub satu oktaf di bawah, disaring lowpass 600–750 Hz,
 * attack & release 1,5 dtk, filter membuka pelan → terdengar seperti string/pad sinematik, bukan nada MIDI.
 */
function pad(r: Route, notes: number[], t: number, hold: number, o: { vol?: number; cutoff?: number; wet?: number } = {}) {
  const c = ctx!;
  const vol = o.vol ?? 0.035;
  const cutoff = o.cutoff ?? 680;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 0.4;
  f.frequency.setValueAtTime(cutoff * 0.55, t);
  f.frequency.linearRampToValueAtTime(cutoff, t + 1.5);
  f.frequency.linearRampToValueAtTime(cutoff * 0.7, t + 1.5 + hold + 1.5);
  const g = c.createGain();
  const end = env(g, t, vol, 1.5, hold, 1.5);
  f.connect(g);
  route(g, r, o.wet ?? 0.55);
  for (const n of notes) {
    for (const det of [-9, 8]) {
      const osc = c.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = mtof(n);
      osc.detune.value = det;
      osc.connect(f);
      osc.start(t);
      osc.stop(end);
    }
    const sub = c.createOscillator();
    sub.type = "sine";
    sub.frequency.value = mtof(n - 12);
    const sg = c.createGain();
    sg.gain.value = 0.6;
    sub.connect(sg).connect(f);
    sub.start(t);
    sub.stop(end);
  }
}
/** Partial sine dengan amplop sendiri (dasar bell, harpa, marimba). */
function partial(out: AudioNode, freq: number, t: number, vol: number, a: number, r: number) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const g = c.createGain();
  const end = env(g, t, vol, a, 0, r);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(end);
}
/** Bell kristal: partial tak-harmonis (1 · 2,76 · 5,4) yang meluruh cepat ke nada dasar yang panjang. */
function bell(r: Route, freq: number, t: number, vol = 0.08, wet = 0.7) {
  const g = ctx!.createGain();
  route(g, r, wet);
  partial(g, freq, t, vol, 0.004, 2.6);
  partial(g, freq * 2.76, t, vol * 0.35, 0.002, 0.9);
  partial(g, freq * 5.4, t, vol * 0.12, 0.002, 0.35);
}
/** Petikan harpa: sine + oktaf + duodesima, serangan lembut & sedikit redup (lowpass). */
function harp(r: Route, freq: number, t: number, vol = 0.05, wet = 0.6) {
  const c = ctx!;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2400;
  route(lp, r, wet);
  partial(lp, freq, t, vol, 0.006, 1.8);
  partial(lp, freq * 2, t, vol * 0.3, 0.004, 0.9);
  partial(lp, freq * 3, t, vol * 0.1, 0.003, 0.45);
}
/** Marimba lembut: nada dasar + partial ke-4 yang sangat singkat (ketukan kayu). */
function marimba(r: Route, freq: number, t: number, vol = 0.1, wet = 0.25) {
  const g = ctx!.createGain();
  route(g, r, wet);
  partial(g, freq, t, vol, 0.003, 0.55);
  partial(g, freq * 4, t, vol * 0.3, 0.001, 0.07);
  partial(g, freq * 9.9, t, vol * 0.06, 0.001, 0.03);
}
interface NoiseOpts {
  vol: number;
  /** Lama bunyi (detik). */
  dur: number;
  attack?: number;
  type?: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  wet?: number;
  rate?: number;
}
/** White noise yang dibentuk filter (angin, gesekan bilah, semburan debu). */
function shaped(r: Route, t: number, o: NoiseOpts) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = o.rate ?? 1;
  const f = c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.from, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + o.dur);
  const g = c.createGain();
  const a = o.attack ?? 0.004;
  const end = env(g, t, o.vol, a, 0, Math.max(0.02, o.dur - a));
  src.connect(f).connect(g);
  route(g, r, o.wet ?? 0);
  src.start(t, Math.random() * 1.5);
  src.stop(end);
}
/** Sub-bass punch: sine yang jatuh cepat (mis. 115 → 36 Hz) — dentuman berat, bukan nada. */
function punch(r: Route, t: number, from: number, to: number, vol: number, dur: number, wet = 0.15) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
  const g = c.createGain();
  const end = env(g, t, vol, 0.003, 0, dur);
  osc.connect(g);
  route(g, r, wet);
  osc.start(t);
  osc.stop(end);
}
/** Drone sub-bass berdenyut: sine rendah yang volumenya dimodulasi LFO mengikuti tempo. */
function pulseDrone(r: Route, freq: number, t: number, hold: number, rate: number, vol = 0.16) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const body = c.createOscillator();
  body.type = "sine";
  body.frequency.value = freq * 2;
  const bg = c.createGain();
  bg.gain.value = 0.25;
  const amp = c.createGain();
  amp.gain.value = 0.5;
  const lfo = c.createOscillator();
  lfo.frequency.value = rate;
  const depth = c.createGain();
  depth.gain.value = 0.5;
  lfo.connect(depth).connect(amp.gain);
  const g = c.createGain();
  const end = env(g, t, vol, 1.5, hold, 1.5);
  osc.connect(amp);
  body.connect(bg).connect(amp);
  amp.connect(g);
  route(g, r, 0.2);
  for (const o of [osc, body, lfo]) {
    o.start(t);
    o.stop(end);
  }
}
/** Tekstur angin hutan: noise bandpass yang frekuensinya bergeser pelan. */
function wind(r: Route, t: number, hold: number, vol = 0.02) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(380, t);
  f.frequency.linearRampToValueAtTime(820, t + (hold + 3) * 0.45);
  f.frequency.linearRampToValueAtTime(420, t + hold + 3);
  const g = c.createGain();
  const end = env(g, t, vol, 1.8, hold, 1.8);
  src.connect(f).connect(g);
  route(g, r, 0.4);
  src.start(t, Math.random());
  src.stop(end);
}
/** Perkusi rendah ber-reverb (taiko jauh). */
const lowDrum = (r: Route, t: number, vol = 0.22) => {
  punch(r, t, 95, 40, vol, 0.55, 0.45);
  shaped(r, t, { vol: vol * 0.35, dur: 0.18, type: "lowpass", from: 420, wet: 0.45 });
};

/** Hash deterministik 0..1 (variasi musik tetap sama tiap putaran). */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const at = <T>(list: T[], i: number) => list[((i % list.length) + list.length) % list.length];

interface Song {
  bpm: number;
  step: (s: number, t: number, sp: number, r: Route) => void;
}

/** Sanctuary Plaza: pad hangat & megah (C mayor), harpa dan bell sangat lembut. */
const PLAZA_CHORDS = [
  [48, 55, 60, 64],
  [45, 52, 57, 60],
  [41, 48, 53, 57],
  [43, 50, 55, 59],
];
/** Hutan & reruntuhan: akor minor atmosferik (D minor), angin, bell rendah sesekali. */
const ADV_CHORDS = [
  [50, 57, 60, 65],
  [46, 53, 58, 62],
  [43, 50, 55, 58],
  [45, 52, 57, 61],
];
const ADV_BELLS = [62, 65, 67, 69, 72, 74];
/** Pertempuran: drone sub-bass E berdenyut + pad minor gelap + perkusi rendah. */
const BAT_ROOTS = [28, 24, 26, 23];
const BAT_CHORDS = [
  [52, 55, 59],
  [48, 52, 55],
  [50, 53, 57],
  [47, 51, 54],
];
/** Lobi: pad lembut ber-groove (A minor 7) + marimba & ketukan empuk. */
const LOBBY_CHORDS = [
  [57, 60, 64, 67],
  [53, 57, 60, 64],
  [48, 52, 55, 59],
  [55, 59, 62, 66],
];
const LOBBY_MARIMBA: Record<number, number> = { 2: 1, 6: 2, 9: 3, 14: 2 };

const SONGS: Record<ProcTrack, Song> = {
  plaza: {
    bpm: 64,
    step(s, t, sp, r) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const ch = at(PLAZA_CHORDS, bar);
      if (i === 0) pad(r, ch, t, sp * 16 - 1.5, { vol: 0.03, cutoff: 720 });
      // Petikan harpa naik pelan (tiap ketukan), satu oktaf di atas akor.
      if (i % 4 === 0) harp(r, mtof(ch[(i / 4) % ch.length] + 12), t, 0.045);
      if (i === 10 && hash(bar) > 0.4) harp(r, mtof(ch[3] + 12), t, 0.035);
      // Bell kristal tiap dua birama.
      if (i === 0 && bar % 2 === 1) bell(r, mtof(ch[2] + 24), t, 0.05);
    },
  },
  adventure: {
    bpm: 70,
    step(s, t, sp, r) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const ch = at(ADV_CHORDS, bar);
      if (i === 0) pad(r, ch, t, sp * 16 - 1.5, { vol: 0.032, cutoff: 620, wet: 0.7 });
      if (i === 0 && bar % 2 === 0) wind(r, t, sp * 32 - 3.6, 0.022);
      // Bell rendah misterius, jarang & tidak teratur.
      if ((i === 6 || i === 13) && hash(bar * 16 + i) > 0.55) bell(r, mtof(at(ADV_BELLS, Math.floor(hash(bar + i) * 6))), t, 0.04, 0.85);
      // Detak jauh di awal birama.
      if (i === 0) lowDrum(r, t, 0.12);
      if (i === 8 && bar % 2 === 1) lowDrum(r, t, 0.08);
    },
  },
  battle: {
    bpm: 92,
    step(s, t, sp, r) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const root = at(BAT_ROOTS, bar);
      if (i === 0) {
        // Drone berdenyut tiap seperdelapan ketukan.
        pulseDrone(r, mtof(root), t, sp * 16 - 1.5, (92 / 60) * 2, 0.17);
        pad(r, at(BAT_CHORDS, bar), t, sp * 16 - 1.5, { vol: 0.026, cutoff: 600, wet: 0.5 });
      }
      // Perkusi rendah ber-reverb.
      if (i === 0 || i === 6 || i === 8 || i === 11) lowDrum(r, t, i === 0 ? 0.26 : 0.18);
      if (i === 14 && bar % 2 === 1) lowDrum(r, t, 0.14);
      if (i === 4 || i === 12) shaped(r, t, { vol: 0.05, dur: 0.22, type: "bandpass", from: 1400, to: 600, q: 0.8, wet: 0.6 });
      // Gemuruh naik tiap 4 birama (ketegangan).
      if (bar % 4 === 3 && i === 0) shaped(r, t, { vol: 0.03, dur: sp * 16, attack: sp * 14, type: "bandpass", from: 300, to: 2200, q: 0.7, wet: 0.6 });
    },
  },
  dance: {
    bpm: 100,
    step(s, t, sp, r) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const ch = at(LOBBY_CHORDS, bar);
      if (i === 0) pad(r, ch, t, sp * 16 - 1.5, { vol: 0.03, cutoff: 750, wet: 0.45 });
      // Ketukan empuk (bukan kick elektronik keras).
      if (i === 0 || i === 8 || (i === 10 && bar % 2 === 1)) punch(r, t, 110, 45, 0.26, 0.3, 0.1);
      if (i === 4 || i === 12) shaped(r, t, { vol: 0.06, dur: 0.16, type: "bandpass", from: 1800, q: 0.9, wet: 0.5 });
      if (i % 2 === 0) shaped(r, t, { vol: i % 4 === 2 ? 0.022 : 0.012, dur: 0.05, type: "highpass", from: 7000, wet: 0.1 });
      // Marimba memainkan nada akor, berpola tapi lembut.
      const m = LOBBY_MARIMBA[i];
      if (m !== undefined) marimba(r, mtof(ch[m] + 12), t, 0.06, 0.35);
    },
  },
};

// ------------------------------------------------------------------ Lagu lokal pemain (IndexedDB)
const memoryBlobs = new Map<string, Blob>();
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function loadFiles() {
  try {
    const d = await db();
    const rows = await new Promise<UserTrack[]>((resolve, reject) => {
      const req = d.transaction(STORE).objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as UserTrack[]).map(({ id, name }) => ({ id, name })));
      req.onerror = () => reject(req.error);
    });
    snap.files = rows;
    if (snap.mode.startsWith("file:") && !rows.some((r) => `file:${r.id}` === snap.mode)) snap.mode = "auto";
    applyMode();
  } catch {
    /* IndexedDB tidak tersedia → lagu lokal hanya untuk sesi ini */
  }
}
/** Tambah lagu lokal pemain. Mengembalikan pesan galat (atau null bila sukses). */
export async function addUserTracks(list: FileList | File[]): Promise<string | null> {
  const files = [...list].filter((f) => /\.(mp3|wav)$/i.test(f.name) || /^audio\/(mpeg|mp3|wav|x-wav|wave)$/.test(f.type));
  if (!files.length) return "Pilih file .mp3 atau .wav";
  let err: string | null = null;
  let firstId: string | null = null;
  for (const f of files) {
    if (snap.files.length >= MAX_FILES) {
      err = `Maksimal ${MAX_FILES} lagu`;
      break;
    }
    if (f.size > MAX_FILE) {
      err = `${f.name} terlalu besar (maks 40 MB)`;
      continue;
    }
    const row = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: f.name.replace(/\.(mp3|wav)$/i, ""), blob: f };
    try {
      const d = await db();
      await new Promise<void>((resolve, reject) => {
        const tx = d.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(row);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      memoryBlobs.set(row.id, f);
    }
    snap.files = [...snap.files, { id: row.id, name: row.name }];
    firstId ??= row.id;
  }
  if (firstId) setMode(`file:${firstId}`);
  else emit();
  return err;
}
export async function removeUserTrack(id: string) {
  try {
    const d = await db();
    d.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
  } catch {
    /* hanya ada di memori */
  }
  memoryBlobs.delete(id);
  snap.files = snap.files.filter((f) => f.id !== id);
  if (snap.mode === `file:${id}`) setMode("auto");
  else emit();
}
async function blobOf(id: string): Promise<Blob | null> {
  if (memoryBlobs.has(id)) return memoryBlobs.get(id)!;
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const req = d.transaction(STORE).objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as { blob?: Blob } | undefined)?.blob ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ SFX
const lastSfx: Partial<Record<SfxName, number>> = {};
/** Jeda minimum per SFX (ms) → serangan beruntun / banyak musuh kena tidak menumpuk jadi bising. */
const GAP: Partial<Record<SfxName, number>> = { hit: 45, crit: 60, hurt: 120, coin: 80, kill: 140, arrowHit: 45, shard: 120, click: 40, bowDraw: 300, open: 60, close: 60 };
let voices = 0;

/** Mainkan efek suara. `power` 0..1 (tarikan busur, langkah kombo belati 0 → 1). */
export function playSfx(name: SfxName, power = 0) {
  if (!ctx || ctx.state !== "running" || snap.sfx <= 0) return;
  const now = performance.now();
  if (now - (lastSfx[name] ?? 0) < (GAP[name] ?? 0)) return;
  if (voices > 28) return;
  if (!PROCEDURAL_SFX && !sfxBuffers.has(name)) return;
  lastSfx[name] = now;
  voices++;
  window.setTimeout(() => voices--, 450);
  const t = ctx.currentTime + 0.004;
  const r: Route = { dry: sfxBus, wet: sfxVerb };
  // File /public/audio bila ada (sedikit variasi nada supaya tidak monoton).
  const buf = sfxBuffers.get(name);
  if (buf) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const mix = FILE_MIX[name] ?? { vol: 0.8, vary: 0.04, wet: 0.1 };
    // Kombo belati makin tinggi tiap hit; hit kritikal sedikit lebih rendah & berat.
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * mix.vary + (name === "dagger" ? power * 0.07 : 0) - (name === "crit" ? 0.04 : 0);
    const g = ctx.createGain();
    g.gain.value = mix.vol * (name === "heavy" || name === "skill" ? 0.85 + Math.min(1, power) * 0.15 : 1);
    src.connect(g);
    route(g, r, mix.wet);
    src.start(t);
    return;
  }
  // Suara prosedural bawaan dimatikan: semua efek pakai file /public/audio (tanpa file = tanpa suara).
  if (!PROCEDURAL_SFX) return;
  const vary = 0.92 + Math.random() * 0.16;
  switch (name) {
    case "sword":
      // Gesekan angin tajam: bandpass noise 2600 → 280 Hz dalam 0,13 dtk.
      shaped(r, t, { vol: 0.34, dur: 0.13, from: 2600 * vary, to: 280, q: 1.4, wet: 0.12 });
      shaped(r, t + 0.01, { vol: 0.08, dur: 0.1, type: "highpass", from: 5000, wet: 0.05 });
      break;
    case "dagger": {
      // Kombo 4-hit: tiap hit sedikit lebih tinggi; hit terakhir lebih panjang.
      const k = 1 + power * 0.22;
      shaped(r, t, { vol: 0.28, dur: 0.1 + (power >= 1 ? 0.04 : 0), from: 2600 * k * vary, to: 280 * k, q: 1.7, wet: 0.1 });
      shaped(r, t + 0.008, { vol: 0.06, dur: 0.07, type: "highpass", from: 6000, wet: 0.04 });
      break;
    }
    case "heavy":
      // Ayunan berat lalu dentuman: sub-bass 115 → 36 Hz + semburan noise rendah.
      shaped(r, t, { vol: 0.2, dur: 0.22, attack: 0.06, from: 900 * vary, to: 220, q: 0.9 });
      punch(r, t + 0.13, 115, 36, 0.6, 0.42, 0.25);
      shaped(r, t + 0.13, { vol: 0.22, dur: 0.28, type: "lowpass", from: 700, to: 140, wet: 0.3 });
      break;
    case "scythe":
      // Sapuan panjang berdesir dengan ekor gema.
      shaped(r, t, { vol: 0.26, dur: 0.32, attack: 0.05, from: 1900 * vary, to: 260, q: 2.2, wet: 0.35 });
      shaped(r, t + 0.04, { vol: 0.05, dur: 0.3, type: "highpass", from: 4500, to: 2500, wet: 0.3 });
      break;
    case "bowDraw":
      // Tali ditarik: gesekan halus yang menegang.
      shaped(r, t, { vol: 0.07, dur: 0.45, attack: 0.3, from: 500, to: 1600, q: 4 });
      break;
    case "bowShot":
      // Lepasan: hentakan tali rendah + desing panah.
      punch(r, t, 180, 70, 0.18 + power * 0.1, 0.12, 0.05);
      shaped(r, t + 0.005, { vol: 0.16 + power * 0.1, dur: 0.18 + power * 0.1, type: "bandpass", from: 3500, to: 1200, q: 1.1, wet: 0.08 });
      break;
    case "magic":
      // Shimmer naik ber-reverb + dengung rendah.
      shaped(r, t, { vol: 0.12, dur: 0.38, attack: 0.08, type: "bandpass", from: 1200, to: 6000, q: 3, wet: 0.6 });
      punch(r, t, 160, 70, 0.18, 0.3, 0.3);
      bell(r, 1568 * vary, t + 0.06, 0.03, 0.8);
      break;
    case "hit":
      // Hantaman ke monster: sub-bass punch + noise rendah singkat.
      punch(r, t, 115, 40, 0.42, 0.16, 0.08);
      shaped(r, t, { vol: 0.16, dur: 0.07, type: "lowpass", from: 1600, wet: 0.05 });
      break;
    case "crit":
      punch(r, t, 125, 36, 0.55, 0.22, 0.15);
      shaped(r, t, { vol: 0.2, dur: 0.1, type: "lowpass", from: 2200, wet: 0.1 });
      bell(r, 2093 * vary, t + 0.01, 0.045, 0.5);
      break;
    case "hurt":
      punch(r, t, 90, 45, 0.32, 0.2, 0.05);
      shaped(r, t, { vol: 0.12, dur: 0.12, type: "lowpass", from: 900 });
      break;
    case "dash":
      shaped(r, t, { vol: 0.16, dur: 0.22, attack: 0.04, type: "bandpass", from: 800, to: 3200, q: 0.8, wet: 0.1 });
      break;
    case "skill":
      // Ledakan energi: bass rendah + shimmer kristal ber-reverb.
      punch(r, t, 120, 38, 0.5, 0.5, 0.35);
      shaped(r, t, { vol: 0.12, dur: 0.45, attack: 0.05, type: "bandpass", from: 900, to: 5200, q: 2, wet: 0.6 });
      for (let i = 0; i < 3; i++) bell(r, [1568, 2093, 2637][i] * vary, t + 0.05 + i * 0.05, 0.035, 0.75);
      break;
    case "ult":
    case "awaken":
      // Tarikan energi → dentuman sub-bass besar → hujan kristal.
      shaped(r, t, { vol: 0.14, dur: 0.5, attack: 0.4, type: "bandpass", from: 300, to: 3000, q: 1.2, wet: 0.5 });
      punch(r, t + 0.42, 110, 32, 0.7, 1.1, 0.5);
      shaped(r, t + 0.42, { vol: 0.24, dur: 0.7, type: "lowpass", from: 900, to: 120, wet: 0.5 });
      for (let i = 0; i < 5; i++) bell(r, [1319, 1568, 2093, 2637, 3136][i], t + 0.5 + i * 0.06, 0.035, 0.85);
      if (name === "awaken") for (let i = 0; i < 6; i++) bell(r, mtof(84 + [0, 4, 7, 12, 16, 19][i]), t + 0.8 + i * 0.07, 0.03, 0.9);
      break;
    case "coin":
      // Chime kristal lembut dua nada.
      bell(r, 1760 * vary, t, 0.06, 0.35);
      bell(r, 2349 * vary, t + 0.07, 0.05, 0.35);
      break;
    case "shard":
      for (let i = 0; i < 3; i++) bell(r, [2093, 2637, 3136][i], t + i * 0.06, 0.045, 0.6);
      break;
    case "levelup":
      // Fanfare singkat: marimba naik + akor bell bergema.
      for (let i = 0; i < 4; i++) marimba(r, mtof([72, 76, 79, 84][i]), t + i * 0.09, 0.12, 0.35);
      for (const n of [79, 84, 88]) bell(r, mtof(n), t + 0.4, 0.05, 0.8);
      shaped(r, t + 0.36, { vol: 0.04, dur: 0.9, type: "highpass", from: 6000, wet: 0.6 });
      break;
    case "enhance":
      for (let i = 0; i < 3; i++) marimba(r, mtof([76, 79, 84][i]), t + i * 0.08, 0.12, 0.35);
      bell(r, mtof(88), t + 0.26, 0.06, 0.85);
      break;
    case "fail":
      marimba(r, mtof(64), t, 0.11, 0.2);
      marimba(r, mtof(59), t + 0.16, 0.11, 0.3);
      break;
    case "click":
      marimba(r, 1046 * vary, t, 0.06, 0.05);
      break;
    case "open":
      marimba(r, 784, t, 0.07, 0.15);
      marimba(r, 1175, t + 0.05, 0.06, 0.2);
      break;
    case "close":
      marimba(r, 1175, t, 0.06, 0.15);
      marimba(r, 784, t + 0.05, 0.06, 0.15);
      break;
    case "potion":
      // Gelembung: ketukan air bernada naik.
      for (let i = 0; i < 4; i++) {
        const st = t + i * 0.06;
        const f = 420 + i * 170 + Math.random() * 60;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, st);
        osc.frequency.exponentialRampToValueAtTime(f * 1.8, st + 0.06);
        const g = ctx.createGain();
        const end = env(g, st, 0.07, 0.004, 0, 0.07);
        osc.connect(g);
        route(g, r, 0.2);
        osc.start(st);
        osc.stop(end);
      }
      break;
    case "chest":
      // Tutup peti berderit pelan lalu kilau harta.
      shaped(r, t, { vol: 0.06, dur: 0.32, attack: 0.08, from: 260, to: 520, q: 6 });
      punch(r, t + 0.3, 140, 60, 0.2, 0.2, 0.2);
      for (let i = 0; i < 4; i++) bell(r, mtof([84, 88, 91, 96][i]), t + 0.34 + i * 0.07, 0.045, 0.7);
      break;
  }
}
