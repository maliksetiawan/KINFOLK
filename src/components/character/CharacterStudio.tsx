"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  LogOut,
  Save,
  Trash2,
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
  characters,
  cleanName,
  decodeConfig,
  defaultConfig,
  encodeConfig,
  finishes,
  glows,
  groups,
  labelOf,
  NAME_MAX,
  poses,
  randomConfig,
  sceneBackgrounds,
  scenes,
  type CharacterConfig,
  type CharacterId,
  type Option,
} from "@/lib/character/config";
import type { SavedCharacter } from "@/lib/character/account";
import type { Stage, View } from "@/lib/character/scene";
import { cn } from "@/lib/format";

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
  { id: "character", label: "Karakter" },
  { id: "pose", label: "Gaya" },
  { id: "finish", label: "Finishing" },
  { id: "glow", label: "Aura" },
  { id: "scene", label: "Suasana" },
  { id: "profile", label: "Nama" },
  { id: "saved", label: "Simpanan" },
] as const;
type Tab = (typeof tabs)[number]["id"];

type Status = "loading" | "ready" | "error";

/** Akun game yang sedang login (diisi KarakterGate). */
export interface StudioAccount {
  username: string;
  signOut: () => Promise<void>;
  list: () => Promise<SavedCharacter[]>;
  save: (code: string, label: string, id?: number) => Promise<unknown>;
  remove: (id: number) => Promise<void>;
  /** Nama karakter belum dipakai pemain lain? */
  nameAvailable: (name: string) => Promise<boolean>;
  max: number;
}

/**
 * Studio "Create Your Character": layar 3D penuh (three.js, dimuat dinamis) dengan
 * panel kaca di kiri bawah. Konfigurasi disimpan di URL (?c=…) supaya bisa dibagikan.
 */
export default function CharacterStudio({ account }: { account?: StudioAccount } = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [config, setConfig] = useState<CharacterConfig>(defaultConfig);
  const [view, setView] = useState<View>("portrait");
  const [status, setStatus] = useState<Status>("loading");
  const [azimuth, setAzimuth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [tab, setTab] = useState<Tab>("character");
  /** Progres memuat model 3D (0..1), null = tidak sedang memuat. */
  const [loading, setLoading] = useState<number | null>(0);
  // Nilai terbaru untuk mesin 3D yang dimuat belakangan (tidak memicu render ulang).
  const configRef = useRef(config);
  const viewRef = useRef(view);
  useEffect(() => {
    configRef.current = config;
    viewRef.current = view;
  }, [config, view]);

  // Ambil konfigurasi dari link (?c=…) bila ada. Dibaca SEKALI lalu disimpan di ref:
  // efek bisa jalan dua kali (Strict Mode), sementara URL sudah ditimpa efek di bawah.
  const fromUrl = useRef<CharacterConfig | null | undefined>(undefined);
  useEffect(() => {
    if (fromUrl.current === undefined) {
      const code = new URLSearchParams(window.location.search).get("c");
      fromUrl.current = code ? decodeConfig(code) : null;
    }
    if (fromUrl.current) setConfig(fromUrl.current);
    // Di HP panel mulai tertutup supaya karakternya kelihatan dulu.
    if (window.matchMedia("(max-width: 639px)").matches) setPanelOpen(false);
  }, []);

  // Sudah login & tidak membuka link karakter (?c=) → pakai karakter terakhir dari akun.
  const loadedLatest = useRef(false);
  useEffect(() => {
    if (!account || loadedLatest.current) return;
    loadedLatest.current = true;
    if (new URLSearchParams(window.location.search).get("c")) return;
    account
      .list()
      .then((items) => {
        const latest = items[0] && decodeConfig(items[0].code);
        if (latest) setConfig(latest);
      })
      .catch(() => {});
  }, [account]);

  // Cek nama ke server (pemain lain tidak boleh memakai nama yang sama).
  const [nameStatus, setNameStatus] = useState<{ name: string; taken: boolean } | null>(null);
  const trimmedName = config.name.trim();
  useEffect(() => {
    if (!account || !trimmedName) return;
    let cancelled = false;
    const t = setTimeout(() => {
      account
        .nameAvailable(trimmedName)
        .then((ok) => !cancelled && setNameStatus({ name: trimmedName, taken: !ok }))
        .catch(() => {});
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [account, trimmedName]);
  const nameTaken = !!account && !!trimmedName && nameStatus?.name === trimmedName && nameStatus.taken;

  /** Simpan otomatis ke akun (dipanggil saat masuk dunia): lewati bila sudah ada yang sama / slot penuh. */
  const autoSave = () => {
    if (!account) return;
    const code = encodeConfig(config);
    const label = config.name.trim() || labelOf("character", config.character);
    void account
      .list()
      .then((items) => {
        const same = items.find((i) => i.code === code);
        if (same) return account.save(code, label, same.id); // perbarui waktu → jadi "terakhir"
        if (items.length < account.max) return account.save(code, label);
      })
      .catch(() => {});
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
    const url = new URL(window.location.href);
    url.searchParams.set("c", encodeConfig(config));
    window.history.replaceState(null, "", url);
  }, [config, status]);

  useEffect(() => {
    stageRef.current?.setView(view);
  }, [view, status]);

  const update = useCallback(<K extends keyof CharacterConfig>(key: K, value: CharacterConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }, []);

  const download = async () => {
    const stage = stageRef.current;
    if (!stage || busy) return;
    setBusy(true);
    try {
      const { renderCard, CARD_WIDTH, CARD_HEIGHT } = await import("@/lib/character/card");
      const png = stage.capture(CARD_WIDTH, CARD_HEIGHT, view);
      const blob = await renderCard(png, config, view);
      const a = document.createElement("a");
      const slug = (config.name.trim() || "karakter").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      a.href = URL.createObjectURL(blob);
      a.download = `kinfolk-${slug || "karakter"}-${view === "portrait" ? "portrait" : "full"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } finally {
      setBusy(false);
    }
  };

  const bg = sceneBackgrounds[config.scene];
  const onLight = bg.light;
  const title = (config.name.trim() || "KINFOLK").toUpperCase();
  const SceneIcon = sceneIcons[config.scene];
  const ready = status === "ready" && loading === null;

  return (
    <div
      ref={viewportRef}
      className="relative h-[100svh] min-h-[640px] w-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse 90% 80% at 50% 38%, ${bg.from}, ${bg.to})` }}
    >
      {/* Latar terang → gelapkan tipis bagian atas supaya navbar tetap terbaca. */}
      {onLight && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-ink-950/45 to-transparent" />}

      {/* Nama raksasa tipis di BELAKANG karakter (kanvas transparan di atasnya). */}
      <p
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 select-none whitespace-nowrap text-center font-extralight leading-none tracking-[0.04em] transition-[top] duration-700",
          onLight ? "text-ink-950/85" : "text-white/95",
          view === "portrait" ? "top-[36%]" : "top-[30%]",
        )}
        style={{ fontSize: `min(${Math.max(9, 78 / Math.max(title.length, 4))}vw, 200px)` }}
      >
        {title}
      </p>

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" aria-label="Karakter 3D — seret untuk memutar" />

      {/* Judul kiri (desktop) — disembunyikan saat sudah ada nama supaya tidak bertabrakan dengan nama besar. */}
      <h2
        hidden={!!config.name.trim()}
        className={cn(
          "pointer-events-none absolute left-6 top-[24%] hidden max-w-[22rem] text-[clamp(2rem,3.4vw,3.4rem)] font-light uppercase leading-[0.95] tracking-tight lg:block xl:left-10",
          onLight ? "text-ink-950/85" : "text-white/90",
        )}
      >
        Create your character.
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
      <div className="absolute inset-x-3 bottom-3 flex flex-col items-start gap-2 sm:inset-x-auto sm:bottom-6 sm:left-6 xl:left-10">
        {panelOpen && (
          <div
            id="studio-panel"
            className="w-full rounded-[1.4rem] border border-white/15 bg-ink-950/45 p-3 text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:w-[26rem]"
          >
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" role="tablist" aria-label="Bagian">
              {tabs.filter((t) => t.id !== "saved" || account).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-xs transition",
                    tab === t.id ? "bg-white text-ink-950" : "text-silver-300 hover:text-white",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="max-h-[min(30svh,272px)] overflow-y-auto pr-1 [scrollbar-width:thin]">
              {tab === "character" && (
                <TileGrid
                  options={characters}
                  value={config.character}
                  onChange={(id) => update("character", id as CharacterId)}
                  render={(_, i) => <span className="font-mono text-[10px] opacity-60">{String(i + 1).padStart(2, "0")}</span>}
                />
              )}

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

              {tab === "finish" && (
                <TileGrid options={finishes} value={config.finish} onChange={(v) => update("finish", v as CharacterConfig["finish"])} render={swatch} />
              )}
              {tab === "glow" && <TileGrid options={glows} value={config.glow} onChange={(v) => update("glow", v as CharacterConfig["glow"])} render={swatch} />}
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

              {tab === "saved" && account && (
                <SavedPanel account={account} config={config} onLoad={(c) => setConfig(c)} />
              )}

              {tab === "profile" && (
                <div className="space-y-4 p-1">
                  <label className="block">
                    <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Nama karakter</span>
                    <input
                      value={config.name}
                      onChange={(e) => update("name", cleanName(e.target.value))}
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
                      ) : account && trimmedName && nameStatus?.name === trimmedName ? (
                        <span className="text-emerald-300">Nama tersedia ✓</span>
                      ) : (
                        "Huruf saja, tanpa angka."
                      )}
                    </span>
                  </label>
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Grup</span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {groups.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          aria-pressed={config.group === g.id}
                          onClick={() => update("group", g.id)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs transition",
                            config.group === g.id ? "border-white bg-white text-ink-950" : "border-white/15 text-silver-300 hover:border-white/35 hover:text-white",
                          )}
                        >
                          {g.label}
                        </button>
                      ))}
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
            {labelOf("character", config.character)} <span className="text-silver-400">·</span> {labelOf("scene", config.scene)}
          </span>
          <span className="size-2 shrink-0 rounded-full" style={{ background: glows.find((g) => g.id === config.glow)?.swatch }} aria-hidden />
          <ChevronDown className={cn("size-4 shrink-0 transition", panelOpen && "rotate-180")} aria-hidden />
        </button>
      </div>

      {/* ------------------------------------------------ Kanan bawah */}
      <div className="absolute right-3 top-20 flex flex-col items-end gap-2 sm:bottom-28 sm:right-6 sm:top-auto xl:right-10">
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
          onClick={() => setView((v) => (v === "portrait" ? "full" : "portrait"))}
          className="flex items-center gap-4 rounded-full border border-white/15 bg-ink-950/45 py-1.5 pl-5 pr-1.5 text-white backdrop-blur-xl transition hover:border-white/30"
        >
          <span className="text-sm sm:text-lg">{view === "portrait" ? "Full figure" : "Portrait"}</span>
          <span className="grid size-8 place-items-center rounded-full bg-white text-ink-950 sm:size-10">
            <ArrowUpRight className="size-4" aria-hidden />
          </span>
        </button>
        <Link
          href={`/karakter/dunia?c=${encodeConfig(config)}`}
          onClick={(e) => {
            if (nameTaken) {
              e.preventDefault();
              setPanelOpen(true);
              setTab("profile");
              return;
            }
            autoSave();
          }}
          title={nameTaken ? "Nama karakter sudah dipakai pemain lain — ganti dulu" : undefined}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink-950 transition hover:bg-silver-100 sm:text-sm"
        >
          <Mountain className="size-3.5 sm:size-4" aria-hidden /> Masuk dunia
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setConfig((prev) => randomConfig(prev))}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-ink-950/45 px-4 py-2 text-xs text-silver-100 backdrop-blur-xl transition hover:border-white/30 hover:text-white"
          >
            <Shuffle className="size-3.5" aria-hidden /> Acak
          </button>
          <button
            type="button"
            onClick={download}
            disabled={!ready || busy}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-950 transition hover:shadow-[0_0_30px_rgba(255,255,255,0.35)] disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
            Download kartu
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

function swatch(o: Option) {
  return <span className="size-5 rounded-full ring-1 ring-black/25" style={{ background: o.swatch }} aria-hidden />;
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

/** Tab "Simpanan": karakter yang tersimpan di akun (Supabase). */
function SavedPanel({ account, config, onLoad }: { account: StudioAccount; config: CharacterConfig; onLoad: (c: CharacterConfig) => void }) {
  const [items, setItems] = useState<SavedCharacter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const code = encodeConfig(config);
  const label = config.name.trim() || labelOf("character", config.character);

  const refresh = useCallback(async () => {
    try {
      setItems(await account.list());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [account]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat daftar dari server saat tab dibuka
    void refresh();
  }, [refresh]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const full = (items?.length ?? 0) >= account.max;

  return (
    <div className="space-y-2.5 p-1">
      <button
        type="button"
        disabled={!items || full || busy !== null}
        onClick={() => run("new", () => account.save(code, label))}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-medium text-ink-950 transition hover:bg-silver-100 disabled:opacity-50"
      >
        {busy === "new" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
        Simpan karakter ini
      </button>
      <p className="text-center text-[11px] text-silver-500">
        {items ? `${items.length}/${account.max} slot terpakai` : "Memuat…"}
        {full && " — hapus salah satu untuk menyimpan baru"}
      </p>
      {error && <p className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

      {items?.length === 0 && <p className="py-3 text-center text-xs text-silver-400">Belum ada karakter tersimpan.</p>}
      <ul className="space-y-1.5">
        {items?.map((item) => {
          const cfg = decodeConfig(item.code);
          const current = item.code === code;
          return (
            <li key={item.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", current ? "border-white/40 bg-white/10" : "border-white/10 bg-white/[0.04]")}>
              <Bookmark className="size-4 shrink-0 text-silver-400" aria-hidden />
              <button
                type="button"
                disabled={!cfg}
                onClick={() => cfg && onLoad(cfg)}
                className="min-w-0 flex-1 text-left disabled:opacity-50"
                title="Pakai karakter ini"
              >
                <span className="block truncate text-sm">{item.label}</span>
                <span className="block truncate text-[10px] text-silver-500">
                  {cfg ? `${labelOf("character", cfg.character)} · ${labelOf("pose", cfg.pose)}` : "Kode lama tidak dikenali"}
                </span>
              </button>
              {confirmDelete === item.id ? (
                <>
                  <button type="button" onClick={() => run(`del${item.id}`, () => account.remove(item.id)).then(() => setConfirmDelete(null))} className="rounded-full bg-rose-500/80 px-2.5 py-1 text-[11px] text-white hover:bg-rose-500">
                    {busy === `del${item.id}` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : "Hapus"}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(null)} className="px-1.5 text-[11px] text-silver-400 hover:text-white">
                    Batal
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy !== null || current}
                    onClick={() => run(`upd${item.id}`, () => account.save(code, label, item.id))}
                    title="Timpa dengan karakter sekarang"
                    aria-label={`Timpa ${item.label} dengan karakter sekarang`}
                    className="grid size-7 place-items-center rounded-full text-silver-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                  >
                    {busy === `upd${item.id}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => setConfirmDelete(item.id)}
                    title="Hapus"
                    aria-label={`Hapus ${item.label}`}
                    className="grid size-7 place-items-center rounded-full text-silver-300 transition hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-30"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
