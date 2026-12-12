"use client";

import type { CostumeLook } from "@/lib/character/costumes";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  LogOut,
  Save,
  Mountain,
  ChevronDown,
  Circle,
  CloudFog,
  CloudRain,
  Download,
  ArrowDownToLine,
  Footprints,
  Grab,
  HandFist,
  MessageCircle,
  Phone,
  ShieldHalf,
  Skull,
  ThumbsDown,
  ThumbsUp,
  Bot,
  Coffee,
  Dumbbell,
  HandHeart,
  PartyPopper,
  Rocket,
  RotateCw,
  Swords,
  WandSparkles,
  Flame,
  Flower2,
  Hand,
  PersonArmsSpread,
  PersonRunning,
  PersonWalking,
  Shield,
  Star,
  User,
  Lamp,
  Loader2,
  Moon,
  MoveHorizontal,
  Shuffle,
  Snowflake,
  Sparkles,
  Sun,
  Sunset,
  Zap,
  type LucideProps,
} from "lucide-react";
import {
  beards,
  canWear,
  shapeSliders,
  SHAPE_MAX,
  SHAPE_MIN,
  LOOK_KEYS,
  lookKey,
  cleanName,
  decodeConfig,
  defaultConfig,
  encodeConfig,
  extras,
  HAIR_BY_GENDER,
  hairsFor,
  eyeColors,
  fabricColors,
  genders,
  glows,
  groups,
  hairColors,
  labelOf,
  looksLabel,
  NAME_MAX,
  topStyles,
  bottomStyles,
  poses,
  randomConfig,
  sceneBackgrounds,
  scenes,
  shoeStyles,
  skins,
  statsOf,
  type CharacterConfig,
  type Option,
  type PartKey,
} from "@/lib/character/config";
import type { GameCharacter } from "@/lib/character/account";
import type { GearItem } from "@/lib/character/gear";
import type { Stage, View } from "@/lib/character/scene";
import { cn } from "@/lib/format";
import { RolePicker } from "./rpg/RolePicker";
import type { ThumbFrame } from "@/lib/character/thumbs";
import { GladeBackdrop } from "./rpg/GladeBackdrop";

const sceneIcons: Record<CharacterConfig["scene"], ComponentType<LucideProps>> = {
  rain: CloudRain,
  night: Moon,
  mist: CloudFog,
  studio: Lamp,
  snow: Snowflake,
  sunset: Sunset,
  neon: Zap,
  desert: Sun,
  ember: Flame,
  sakura: Flower2,
  aurora: Sparkles,
  void: Circle,
};

const poseIcons: Record<CharacterConfig["pose"], ComponentType<LucideProps>> = {
  stand: User,
  relaxed: Coffee,
  hips: Star,
  hero: Shield,
  wave: Hand,
  victory: PersonArmsSpread,
  dance: PartyPopper,
  clap: HandHeart,
  flex: Dumbbell,
  jump: Rocket,
  robot: Bot,
  spin: RotateCw,
  hype: Sparkles,
  walk: PersonWalking,
  run: PersonRunning,
  talk: MessageCircle,
  fold: Grab,
  yes: ThumbsUp,
  no: ThumbsDown,
  phone: Phone,
  spell: WandSparkles,
  guard: ShieldHalf,
  combo: Swords,
  punch: HandFist,
  hook: Zap,
  crouch: ArrowDownToLine,
  zombie: Skull,
  strut: Footprints,
};

const tabs = [
  { id: "role", label: "Kelas" },
  { id: "body", label: "Tubuh" },
  { id: "face", label: "Wajah" },
  { id: "hair", label: "Rambut" },
  { id: "top", label: "Atasan" },
  { id: "bottom", label: "Bawahan" },
  { id: "shoes", label: "Sepatu" },
  { id: "extra", label: "Aksesori" },
  { id: "glow", label: "Aura" },
  { id: "pose", label: "Gaya" },
  { id: "scene", label: "Suasana" },
  { id: "profile", label: "Nama & Stat" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const FACE_KEYS = new Set<string>(["eyes", "eyeSize", "eyeGap", "faceWidth", "headSize", "hair", "hairColor", "beard"]);
const BODY_KEYS = new Set<string>(["height", "top", "topColor", "bottom", "bottomColor", "shoes", "shoeColor", "extra", "role", "gender", "skin"]);

type Status = "loading" | "ready" | "error";

/** Akun game yang sedang login (diisi KarakterGate). */
export interface GameAccount {
  username: string;
  signOut: () => Promise<void>;
  listSlots: () => Promise<GameCharacter[]>;
  saveSlot: (input: { slot: number; code: string; name: string; id?: number }) => Promise<GameCharacter>;
  deleteSlot: (id: number) => Promise<void>;
  /** Nama karakter belum dipakai siapa pun? `except` = id karakter sendiri yang sedang diedit. */
  nameAvailable: (name: string, except?: number) => Promise<boolean>;
  maxSlots: number;
  /** Item toko yang sudah dibeli akun (lemari bersama). */
  listItems?: () => Promise<string[]>;
  /** Gear & kostum yang terlihat milik satu karakter (tampilan & stat di layar Pilih Karakter = sama dengan in-game). */
  gearOf?: (characterId: number) => Promise<{ gear: GearItem[]; costume: CostumeLook | null }>;
}

/** Mode pembuat karakter untuk satu slot akun. */
export interface SlotTarget {
  account: GameAccount;
  slot: number;
  /** Karakter yang sedang diedit (kosong = buat baru). */
  existing?: GameCharacter;
  onDone: (saved: GameCharacter | null) => void;
}

/**
 * Pembuat karakter modular: layar 3D penuh (three.js, dimuat dinamis) dengan panel kaca di kiri bawah.
 * Tanpa akun (`target` kosong): konfigurasi disimpan di URL (?c=…) & bisa langsung masuk dunia.
 * Dengan akun: hasilnya disimpan ke slot yang dipilih di layar Pilih Karakter.
 */
export default function CharacterStudio({ target }: { target?: SlotTarget } = {}) {
  const account = target?.account;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [original] = useState(() => (target?.existing && decodeConfig(target.existing.code)) || null);
  const [config, setConfig] = useState<CharacterConfig>(() => original || defaultConfig);
  /** Dengan akun: item toko terkunci sampai dibeli di Merchant Market. null = mode lokal, semua terbuka. */
  const [owned, setOwned] = useState<ReadonlySet<string> | null>(() => (account ? new Set() : null));
  useEffect(() => {
    account?.listItems?.().then((items) => setOwned(new Set(items)));
  }, [account]);
  const wearable = useCallback(
    (key: PartKey, list: readonly Option[]) => list.filter((o) => canWear(key, o.id, owned, original ?? undefined)),
    [owned, original],
  );
  /** Acak tanpa memakai item yang belum dibeli. */
  const randomOwned = (prev: CharacterConfig): CharacterConfig => {
    const next = randomConfig(prev);
    for (const key of LOOK_KEYS) if (!canWear(key, next[key], owned, original ?? undefined)) (next as unknown as Record<string, string>)[key] = defaultConfig[key];
    return next;
  };
  const [view, setView] = useState<View>("full");
  const [status, setStatus] = useState<Status>("loading");
  const [azimuth, setAzimuth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  // Mode akun (ala layar Create Character): kelas di panel kiri tersendiri pada layar lebar.
  const dn = !!target;
  const [wide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  const [tab, setTab] = useState<Tab>(() => (dn && wide ? "body" : "role"));
  /** Progres memuat model 3D (0..1), null = tidak sedang memuat. */
  const [loading, setLoading] = useState<number | null>(0);
  // Nilai terbaru untuk mesin 3D yang dimuat belakangan (tidak memicu render ulang).
  const configRef = useRef(config);
  const viewRef = useRef(view);
  useEffect(() => {
    configRef.current = config;
    viewRef.current = view;
  }, [config, view]);

  // Tanpa akun: ambil konfigurasi dari link (?c=…). Dibaca SEKALI lalu disimpan di ref:
  // efek bisa jalan dua kali (Strict Mode), sementara URL sudah ditimpa efek di bawah.
  const fromUrl = useRef<CharacterConfig | null | undefined>(undefined);
  useEffect(() => {
    if (!target) {
      if (fromUrl.current === undefined) {
        const code = new URLSearchParams(window.location.search).get("c");
        fromUrl.current = code ? decodeConfig(code) : null;
      }
      if (fromUrl.current) setConfig(fromUrl.current);
    }
    // Di HP panel mulai tertutup supaya karakternya kelihatan dulu.
    if (window.matchMedia("(max-width: 639px)").matches) setPanelOpen(false);
  }, [target]);

  // Cek nama ke server (nama karakter unik antar semua pemain).
  const [nameStatus, setNameStatus] = useState<{ name: string; taken: boolean } | null>(null);
  const trimmedName = config.name.trim();
  const editingId = target?.existing?.id;
  useEffect(() => {
    if (!account || trimmedName.length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      account
        .nameAvailable(trimmedName, editingId)
        .then((ok) => !cancelled && setNameStatus({ name: trimmedName, taken: !ok }))
        .catch(() => {});
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [account, trimmedName, editingId]);
  const nameTaken = !!account && !!trimmedName && nameStatus?.name === trimmedName && nameStatus.taken;

  const save = async () => {
    if (!target || saving) return;
    if (trimmedName.length < 2 || nameTaken) {
      setPanelOpen(true);
      setTab("profile");
      setSaveError(nameTaken ? "Nama ini sudah dipakai pemain lain." : "Beri nama karaktermu dulu (minimal 2 huruf).");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await target.account.saveSlot({ slot: target.slot, code: encodeConfig(config), name: trimmedName, id: editingId });
      target.onDone(saved);
    } catch (e) {
      setSaveError((e as Error).message);
      setPanelOpen(true);
      setTab("profile");
    } finally {
      setSaving(false);
    }
  };

  // Muat mesin 3D (three.js) hanya di halaman ini.
  useEffect(() => {
    let disposed = false;
    let stage: Stage | null = null;
    import("@/lib/character/scene")
      .then(({ createStage }) => {
        if (disposed || !canvasRef.current) return;
        stage = createStage(canvasRef.current, configRef.current, viewRef.current, {
          onAzimuth: setAzimuth,
          onLoading: setLoading,
          onError: () => setStatus("error"),
        });
        stageRef.current = stage;
        setStatus("ready");
      })
      .catch(() => !disposed && setStatus("error"));
    return () => {
      disposed = true;
      stage?.dispose();
      stageRef.current = null;
    };
  }, []);

  // Hentikan animasi saat studio tidak terlihat / tab disembunyikan.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let visible = true;
    const sync = () => stageRef.current?.setActive(visible && !document.hidden);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [status]);

  useEffect(() => {
    stageRef.current?.setConfig(config);
    if (target) return;
    const url = new URL(window.location.href);
    url.searchParams.set("c", encodeConfig(config));
    window.history.replaceState(null, "", url);
  }, [config, status, target]);

  useEffect(() => {
    stageRef.current?.setView(view);
  }, [view, status]);

  const update = useCallback(<K extends keyof CharacterConfig>(key: K, value: CharacterConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      // Brewok hanya untuk cowok.
      if (key === "gender" && value === "f") next.beard = "none";
      // Ganti gender → gaya rambut ikut ke daftar gender itu (cewek tidak memakai rambut cowok & sebaliknya).
      if (key === "gender" && !HAIR_BY_GENDER[next.gender].includes(next.hair)) next.hair = next.gender === "f" ? "long" : "short";
      return next;
    });
    // Mengubah bagian muka → kamera otomatis close-up ke wajah; tinggi badan / pakaian → seluruh badan.
    if (FACE_KEYS.has(key)) setView("face");
    else if (BODY_KEYS.has(key)) setView("full");
  }, []);

  const download = async () => {
    const stage = stageRef.current;
    if (!stage || busy) return;
    setBusy(true);
    try {
      const { renderCard, CARD_WIDTH, CARD_HEIGHT } = await import("@/lib/character/card");
      const cardView = view === "full" ? "full" : "portrait"; // kartu: close-up muka pakai bingkai portrait
      const png = stage.capture(CARD_WIDTH, CARD_HEIGHT, cardView);
      const blob = await renderCard(png, config, cardView, target?.existing ? { level: target.existing.level ?? 1 } : null);
      const a = document.createElement("a");
      const slug = (config.name.trim() || "karakter").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      a.href = URL.createObjectURL(blob);
      a.download = `kinfolk-${slug || "karakter"}-${cardView}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } finally {
      setBusy(false);
    }
  };

  const bg = sceneBackgrounds[config.scene];
  const onLight = !dn && bg.light;
  const title = (config.name.trim() || "KINFOLK").toUpperCase();
  const SceneIcon = sceneIcons[config.scene];
  const ready = status === "ready" && loading === null;
  const stats = statsOf(config);

  const colorRow = <K extends keyof CharacterConfig>(label: string, key: K, list: readonly Option[]) => (
    <Field label={label}>
      <Swatches options={wearable(key as PartKey, list)} value={config[key] as string} onChange={(v) => update(key, v as CharacterConfig[K])} />
    </Field>
  );
  const thumbRow = (label: string, key: PartKey, list: readonly Option[], frame: ThumbFrame) => (
    <Field label={label}>
      <ThumbChoices options={wearable(key, list)} partKey={key} config={config} frame={frame} onChange={(v) => update(key, v as never)} />
    </Field>
  );

  return (
    <div
      ref={viewportRef}
      className="relative h-[100svh] min-h-[640px] w-full overflow-hidden"
      style={dn ? undefined : { background: `radial-gradient(ellipse 90% 80% at 50% 38%, ${bg.from}, ${bg.to})` }}
    >
      {dn && <GladeBackdrop />}
      {dn && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-ink-950/50 to-transparent" />}
      {/* Latar terang → gelapkan tipis bagian atas supaya navbar tetap terbaca. */}
      {onLight && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-ink-950/45 to-transparent" />}

      {/* Nama raksasa tipis di BELAKANG karakter (kanvas transparan di atasnya). */}
      <p
        hidden={dn}
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 select-none whitespace-nowrap text-center font-extralight leading-none tracking-[0.04em] transition-[top] duration-700",
          onLight ? "text-ink-950/85" : "text-white/95",
          view !== "full" ? "top-[36%]" : "top-[30%]",
        )}
        style={{ fontSize: `min(${Math.max(9, 78 / Math.max(title.length, 4))}vw, 200px)` }}
      >
        {title}
      </p>

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" aria-label="Karakter 3D — seret untuk memutar" />

      {/* Judul kiri (desktop) — disembunyikan saat sudah ada nama supaya tidak bertabrakan dengan nama besar. */}
      {dn && (
        <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center">
          <h2 className="rounded-full border border-amber-200/40 bg-ink-950/55 px-7 py-2 text-sm font-medium uppercase tracking-[0.3em] text-amber-50 shadow-[0_0_30px_-8px_rgba(251,191,36,0.5)] backdrop-blur-xl">
            {target?.existing ? "Edit Karakter" : "Buat Karakter"}
          </h2>
        </div>
      )}

      {/* Panel kelas (kiri, layar lebar) — pilih kelas & lihat stat seperti layar pembuatan karakter RPG. */}
      {dn && (
        <div className="absolute left-6 top-24 hidden w-[22rem] rounded-[1.4rem] border border-white/15 bg-ink-950/55 p-4 text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur-xl lg:block xl:left-10">
          <p className="mb-3 text-[10px] uppercase tracking-[0.3em] text-silver-400">Pilih kelas</p>
          <RolePicker value={config.role} onChange={(v) => update("role", v)} />
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="mb-2 text-[10px] uppercase tracking-[0.3em] text-silver-400">Stat awal</p>
            <StatBars stats={stats} compact />
          </div>
        </div>
      )}

      <h2
        hidden={dn || !!config.name.trim()}
        className={cn(
          "pointer-events-none absolute left-6 top-[24%] hidden max-w-[22rem] text-[clamp(2rem,3.4vw,3.4rem)] font-light uppercase leading-[0.95] tracking-tight lg:block xl:left-10",
          onLight ? "text-ink-950/85" : "text-white/90",
        )}
      >
        {target ? (target.existing ? "Edit karaktermu." : `Slot ${target.slot}: buat karakter.`) : "Create your character."}
      </h2>

      {(status !== "ready" || loading !== null) && (
        <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center">
          <span className="liquid-glass flex items-center gap-2 rounded-full px-4 py-2 text-sm text-silver-100 [--glass-tint:0.55]">
            {status === "error" ? (
              "Maaf, karakter 3D gagal dimuat di perangkat ini."
            ) : (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Memuat karakter 3D… {loading ? `${Math.round(loading * 100)}%` : ""}
              </>
            )}
          </span>
        </div>
      )}

      {/* ------------------------------------------------ Panel kiri bawah */}
      <div
        className={cn(
          "absolute inset-x-3 bottom-3 flex flex-col items-start gap-2 sm:inset-x-auto sm:bottom-6 sm:left-6 xl:left-10",
          dn && "lg:bottom-auto lg:left-auto lg:right-6 lg:top-24 lg:items-end xl:left-auto xl:right-10",
        )}
      >
        {panelOpen && (
          <div
            id="studio-panel"
            className="w-full rounded-[1.4rem] border border-white/15 bg-ink-950/45 p-3 text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:w-[26rem]"
          >
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" role="tablist" aria-label="Bagian">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => {
                    setTab(t.id);
                    // Wajah & rambut → kamera zoom ke muka; bagian badan/pakaian → seluruh badan.
                    if (t.id === "face" || t.id === "hair") setView("face");
                    else if (t.id !== "glow" && t.id !== "scene" && t.id !== "profile") setView("full");
                  }}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-xs transition",
                    dn && t.id === "role" && "lg:hidden",
                    tab === t.id ? "bg-white text-ink-950" : "text-silver-300 hover:text-white",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={cn("max-h-[min(34svh,300px)] space-y-3.5 overflow-y-auto p-1 pr-2 [scrollbar-width:thin]", dn && "lg:max-h-[min(38svh,340px)]")}>
              {tab === "role" && <RolePicker value={config.role} onChange={(v) => update("role", v)} />}
              {tab === "body" && (
                <>
                  {thumbRow("Gender", "gender", genders, "upper")}
                  {colorRow("Warna kulit", "skin", skins)}
                  {colorRow("Warna mata", "eyes", eyeColors)}
                </>
              )}
              {tab === "face" && (
                <>
                  {shapeSliders.map((s) => (
                    <label key={s.key} className="block">
                      <span className="flex items-baseline justify-between text-[10px] uppercase tracking-[0.3em] text-silver-500">
                        {s.label}
                        <span className="tracking-normal normal-case text-silver-400">{config[s.key] === 0 ? "Bawaan" : config[s.key] > 0 ? `+${config[s.key]}` : config[s.key]}</span>
                      </span>
                      <input
                        type="range"
                        min={SHAPE_MIN}
                        max={SHAPE_MAX}
                        step={1}
                        value={config[s.key]}
                        onChange={(e) => update(s.key, Number(e.target.value))}
                        className="mt-2 w-full accent-white"
                      />
                      <span className="flex justify-between text-[10px] text-silver-500">
                        <span>{s.low}</span>
                        <span>{s.high}</span>
                      </span>
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, eyeSize: 0, eyeGap: 0, faceWidth: 0, headSize: 0, height: 0 }))}
                    className="text-[11px] text-silver-400 underline-offset-2 hover:text-white hover:underline"
                  >
                    Kembalikan ke bawaan
                  </button>
                </>
              )}
              {tab === "hair" && (
                <>
                  {thumbRow("Gaya rambut", "hair", hairsFor(config.gender), "face")}
                  {colorRow("Warna rambut & alis", "hairColor", hairColors)}
                  {config.gender === "m" && thumbRow("Brewok", "beard", beards, "face")}
                </>
              )}
              {tab === "top" && (
                <>
                  {thumbRow("Atasan", "top", topStyles, "upper")}
                  {colorRow("Warna atasan", "topColor", fabricColors)}
                </>
              )}
              {tab === "bottom" && (
                <>
                  {thumbRow("Bawahan", "bottom", bottomStyles, "legs")}
                  {colorRow("Warna bawahan", "bottomColor", fabricColors)}
                </>
              )}
              {tab === "shoes" && (
                <>
                  {thumbRow("Sepatu", "shoes", shoeStyles, "feet")}
                  {colorRow("Warna sepatu", "shoeColor", fabricColors)}
                </>
              )}
              {tab === "extra" && (
                <>
                  {thumbRow("Aksesori", "extra", extras, "upper")}
                  <p className="text-[11px] text-silver-500">Aksesori mengikuti warna atasan. Item lain (tudung, pauldron, gaya & warna spesial) bisa dibeli di Merchant Market.</p>
                </>
              )}
              {tab === "glow" && <TileGrid options={glows} value={config.glow} onChange={(v) => update("glow", v as CharacterConfig["glow"])} render={swatch} />}
              {tab === "pose" && (
                <TileGrid
                  options={poses}
                  value={config.pose}
                  onChange={(v) => update("pose", v as CharacterConfig["pose"])}
                  render={(o) => {
                    const Icon = poseIcons[o.id as CharacterConfig["pose"]];
                    return <Icon className="size-5" strokeWidth={1.5} aria-hidden />;
                  }}
                />
              )}
              {tab === "scene" && (
                <TileGrid
                  options={scenes}
                  value={config.scene}
                  onChange={(v) => update("scene", v as CharacterConfig["scene"])}
                  render={(o) => {
                    const Icon = sceneIcons[o.id as CharacterConfig["scene"]];
                    return <Icon className="size-5" strokeWidth={1.5} aria-hidden />;
                  }}
                />
              )}

              {tab === "profile" && (
                <div className="space-y-4">
                  <label className="block">
                    <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Nama karakter</span>
                    <input
                      value={config.name}
                      onChange={(e) => {
                        setSaveError(null);
                        update("name", cleanName(e.target.value));
                      }}
                      maxLength={NAME_MAX}
                      placeholder="mis. Ash Veil"
                      aria-invalid={nameTaken}
                      className={cn(
                        "mt-2 w-full rounded-xl border bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder:text-silver-600 focus:outline-none",
                        nameTaken ? "border-rose-400/60" : "border-white/15 focus:border-azure-300/60",
                      )}
                    />
                    <span className="mt-1.5 block text-[11px] text-silver-500">
                      {nameTaken ? (
                        <span className="text-rose-300">Nama ini sudah dipakai pemain lain. Coba nama lain.</span>
                      ) : account && trimmedName.length >= 2 && nameStatus?.name === trimmedName ? (
                        <span className="text-emerald-300">Nama tersedia ✓</span>
                      ) : (
                        "Huruf saja, tanpa angka. Nama tidak boleh sama dengan pemain lain."
                      )}
                    </span>
                  </label>
                  {saveError && <p className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{saveError}</p>}
                  <StatBars stats={stats} />
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Grup</span>
                    <div className="mt-2">
                      <Chips options={groups} value={config.group} onChange={(v) => update("group", v as CharacterConfig["group"])} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Ringkasan — buka/tutup panel */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          aria-controls="studio-panel"
          className="flex max-w-[calc(100vw-11rem)] items-center gap-2.5 rounded-full sm:max-w-full border border-white/15 bg-ink-950/45 px-4 py-2.5 text-sm text-white backdrop-blur-xl transition hover:border-white/30"
        >
          <SceneIcon className="size-4 shrink-0" strokeWidth={1.6} aria-hidden />
          <span className="truncate">
            {looksLabel(config)} <span className="text-silver-400">·</span> {labelOf("scene", config.scene)}
          </span>
          <span className="size-2 shrink-0 rounded-full" style={{ background: glows.find((g) => g.id === config.glow)?.swatch }} aria-hidden />
          <ChevronDown className={cn("size-4 shrink-0 transition", panelOpen && "rotate-180")} aria-hidden />
        </button>
      </div>

      {/* ------------------------------------------------ Kanan */}
      <div className={cn("absolute right-3 top-20 flex flex-col items-end gap-2 sm:bottom-28 sm:right-6 sm:top-auto xl:right-10", dn && "lg:bottom-6")}>
        {account && (
          <div className="flex items-center gap-1 rounded-full border border-white/15 bg-ink-950/45 py-1 pl-3.5 pr-1 text-xs text-white backdrop-blur-xl">
            <User className="size-3.5 text-silver-400" aria-hidden />
            <span className="max-w-[9rem] truncate">{account.username}</span>
            <button
              type="button"
              onClick={() => void account.signOut()}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="ml-1 grid size-7 place-items-center rounded-full text-silver-300 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-3.5" aria-hidden />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setView((v) => (v === "full" ? "portrait" : "full"))}
          className="flex items-center gap-4 rounded-full border border-white/15 bg-ink-950/45 py-1.5 pl-5 pr-1.5 text-white backdrop-blur-xl transition hover:border-white/30"
        >
          <span className="text-sm sm:text-lg">{view !== "full" ? "Full figure" : "Portrait"}</span>
          <span className="grid size-8 place-items-center rounded-full bg-white text-ink-950 sm:size-10">
            <ArrowUpRight className="size-4" aria-hidden />
          </span>
        </button>
        {target ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => target.onDone(null)}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-950/45 px-4 py-2 text-xs text-silver-100 backdrop-blur-xl transition hover:border-white/30 hover:text-white"
            >
              <ArrowLeft className="size-3.5" aria-hidden /> Batal
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-950 transition hover:bg-silver-100 disabled:opacity-60 sm:text-sm"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5 sm:size-4" aria-hidden />}
              Simpan ke slot {target.slot}
            </button>
          </div>
        ) : (
          <Link
            href={`/karakter/dunia?c=${encodeConfig(config)}`}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink-950 transition hover:bg-silver-100 sm:text-sm"
          >
            <Mountain className="size-3.5 sm:size-4" aria-hidden /> Masuk dunia
          </Link>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setConfig(randomOwned)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-950/45 px-4 py-2 text-xs text-silver-100 backdrop-blur-xl transition hover:border-white/30 hover:text-white"
          >
            <Shuffle className="size-3.5" aria-hidden /> Acak
          </button>
          <button
            type="button"
            onClick={download}
            disabled={!ready || busy}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-950/45 px-4 py-2 text-xs text-silver-100 backdrop-blur-xl transition hover:border-white/30 hover:text-white disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
            Kartu
          </button>
        </div>
        <p className={cn("hidden items-center gap-2 text-[11px] sm:flex", onLight ? "text-ink-950/60" : "text-white/70")}>
          <MoveHorizontal className="size-3.5" aria-hidden /> Seret untuk memutar
          <span className="tabular-nums">
            {azimuth > 0 ? "+" : ""}
            {azimuth}°
          </span>
        </p>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">{label}</span>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Chips({ options, value, onChange }: { options: readonly Option[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-xs transition",
            o.id === value ? "border-white bg-white text-ink-950" : "border-white/15 text-silver-300 hover:border-white/35 hover:text-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Swatches({ options, value, onChange }: { options: readonly Option[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.id)}
          className={cn(
            "size-8 rounded-full ring-1 ring-black/30 transition",
            o.id === value ? "outline-2 outline-offset-2 outline-white" : "hover:scale-110",
          )}
          style={{ background: o.swatch }}
        />
      ))}
    </div>
  );
}

const STAT_MAX = { hp: 170, atk: 16, spd: 18 };

export function StatBars({ stats, compact = false }: { stats: { hp: number; atk: number; spd: number }; compact?: boolean }) {
  const rows = [
    { key: "hp", label: "HP", value: stats.hp, color: "bg-emerald-400" },
    { key: "atk", label: "ATK", value: stats.atk, color: "bg-rose-400" },
    { key: "spd", label: "SPD", value: stats.spd, color: "bg-sky-400" },
  ] as const;
  return (
    <div className={cn("space-y-1.5", compact && "space-y-1")}>
      {!compact && <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Stat (dari pakaian)</span>}
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-[11px]">
          <span className="w-8 font-semibold text-silver-300">{r.label}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className={cn("h-full rounded-full", r.color)} style={{ width: `${Math.min(100, (r.value / STAT_MAX[r.key]) * 100)}%` }} />
          </div>
          <span className="w-8 text-right tabular-nums text-white">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function swatch(o: Option) {
  return <span className="size-5 rounded-full ring-1 ring-black/25" style={{ background: o.swatch }} aria-hidden />;
}

/** Pilihan bergambar: tiap kotak menampilkan karakter memakai pilihan itu (dirender offscreen, di-cache). */
function ThumbChoices({
  options,
  partKey,
  config,
  frame,
  onChange,
}: {
  options: readonly Option[];
  partKey: PartKey;
  config: CharacterConfig;
  frame: ThumbFrame;
  onChange: (id: string) => void;
}) {
  const value = config[partKey] as string;
  const [shots, setShots] = useState<Record<string, string>>({});
  const cfgRef = useRef(config);
  useEffect(() => {
    cfgRef.current = config;
  });
  const base = lookKey(config);
  const ids = options.map((o) => o.id).join(",");
  useEffect(() => {
    let off = false;
    void import("@/lib/character/thumbs").then(({ getThumbnailer }) => {
      const th = getThumbnailer();
      for (const id of ids.split(",")) {
        const v = { ...cfgRef.current, [partKey]: id } as CharacterConfig;
        if (partKey === "gender" && id === "f") v.beard = "none";
        // Aksesori kepala (topi, tudung, …) lebih jelas dengan bingkai wajah.
        th.render(v, partKey === "extra" && id !== "pauldron" && id !== "none" ? "face" : frame)
          .then((url) => !off && setShots((prev) => (prev[id] === url ? prev : { ...prev, [id]: url })))
          .catch(() => undefined);
      }
    });
    return () => {
      off = true;
    };
  }, [base, ids, partKey, frame]);
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((o) => {
        const active = o.id === value;
        const url = shots[o.id];
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "group relative overflow-hidden rounded-xl border bg-[radial-gradient(ellipse_at_50%_35%,#3b3552,#12101c_75%)] transition",
              active ? "border-amber-200/90 shadow-[0_0_18px_-4px_rgba(251,191,36,0.55)]" : "border-white/10 hover:border-white/40",
            )}
          >
            <span className="block aspect-square w-full">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element -- data URL hasil render 3D
                <img src={url} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.06]" draggable={false} />
              ) : (
                <span className="grid h-full w-full place-items-center">
                  <Loader2 className="size-4 animate-spin text-silver-500" aria-hidden />
                </span>
              )}
            </span>
            <span className={cn("absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-1 pb-1 pt-3 text-center text-[10px] leading-tight", active ? "text-amber-100" : "text-silver-200")}>
              {o.label}
            </span>
            {active && <span aria-hidden className="pointer-events-none absolute inset-1 rounded-lg border border-amber-200/40" />}
          </button>
        );
      })}
    </div>
  );
}

function TileGrid({
  options,
  value,
  onChange,
  render,
}: {
  options: readonly Option[];
  value: string;
  onChange: (id: string) => void;
  render: (o: Option, i: number) => ReactNode;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
      {options.map((o, i) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1.5 py-2 text-center text-[11px] leading-tight transition",
              active
                ? "border-white/70 bg-linear-to-b from-white to-silver-200 text-ink-950 shadow-[0_6px_20px_-8px_rgba(255,255,255,0.6)]"
                : "border-white/10 bg-white/[0.05] text-silver-200 hover:border-white/30 hover:text-white",
            )}
          >
            {render(o, i)}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

