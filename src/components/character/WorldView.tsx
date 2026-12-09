"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Flame, Gem, Landmark, MessageCircle, ScrollText, Send, Settings2, Shirt, ShoppingBag, Swords, UserRound, Users } from "lucide-react";
import {
  accountClient,
  assignStats,
  setSkills,
  buyItem,
  buyGear,
  openChest,
  claimQuest,
  fieldLoot,
  gameState,
  getCharacter,
  takeQuest,
  updateLook,
  type AccountConfig,
  type GameCharacter,
  type GameState,
} from "@/lib/character/account";
import { decodeConfig, defaultConfig, encodeConfig, getLevelTitle, looksLabel, MAX_LEVEL, type CharacterConfig } from "@/lib/character/config";
import { apBetween, combatProfile, parseAlloc, unspentAP, type Alloc } from "@/lib/character/progression";
import { loadoutFor, parseBuild, type SkillBuild } from "@/lib/character/skills";
import { gearLook, gearTotals, parseGear, weaponVfx } from "@/lib/character/gear";
import { GearDropPopup } from "@/components/character/rpg/GearDropPopup";
import { GearShop } from "@/components/character/rpg/GearPanel";
import { WorldMap } from "@/components/character/rpg/WorldMap";
import { CharacterProfileMenu } from "@/components/character/rpg/CharacterProfileMenu";
import { LoadingScreen } from "@/components/character/rpg/LoadingScreen";
import { ExpBar, LevelName, TitleBadge } from "@/components/character/rpg/LevelTitle";
import type { ZoneId } from "@/lib/character/plaza";
import { combatStyleOf, FOES } from "@/lib/character/arena";
import { RolePicker } from "./rpg/RolePicker";
import type { Quality, World } from "@/lib/character/world";
import FieldHud from "@/components/character/rpg/FieldHud";
import { CoinBadge, HallPanel, MarketPanel, PanelShell, QuestPanel, WardrobePanel } from "@/components/character/rpg/Panels";
import { usePlaza } from "@/components/character/rpg/usePlaza";
import { cn } from "@/lib/format";

type GraphicsSetting = "auto" | Quality;
const GRAPHICS_KEY = "kinfolk-grafis";
const graphicsOptions: { id: GraphicsSetting; label: string; hint: string }[] = [
  { id: "auto", label: "Otomatis", hint: "Disesuaikan dengan perangkat" },
  { id: "low", label: "Rendah", hint: "HP/PC lama — paling ringan" },
  { id: "medium", label: "Sedang", hint: "Seimbang" },
  { id: "high", label: "Tinggi", hint: "Rumput penuh & bayangan tajam" },
];

/** "Otomatis": layar sentuh/kecil atau perangkat lemah → Sedang, selain itu Tinggi. */
function autoQuality(): Quality {
  const small = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if ((small && (cores <= 4 || memory <= 3)) || memory <= 2) return "low";
  return small || cores <= 4 || memory <= 4 ? "medium" : "high";
}

const ZONE_LABEL: Record<ZoneId, { text: string; Icon: typeof Flame }> = {
  campfire: { text: "Duduk di api unggun", Icon: Flame },
  hall: { text: "Masuk Hall of Memories", Icon: Landmark },
  quest: { text: "Buka Papan Misi", Icon: ScrollText },
  arena: { text: "Panduan Bertarung", Icon: Swords },
  market: { text: "Belanja di Merchant Market", Icon: ShoppingBag },
  wardrobe: { text: "Buka Lemari", Icon: Shirt },
};

const EMOTES = [
  { id: "sit", label: "Duduk" },
  { id: "dance", label: "Joget" },
  { id: "talk", label: "Ngobrol" },
  { id: "yes", label: "Angguk" },
  { id: "fold", label: "Lipat tangan" },
] as const;

interface Online {
  cfg: AccountConfig;
  userId: string;
  character: GameCharacter;
}

/** Layar penuh: dunia 3D (Campfire Plaza) + HUD RPG + panel + chat + multiplayer. */
export default function WorldView({ account, history }: { account: AccountConfig | null; history: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  /** Tampilan saat dunia dibuat; ganti baju lewat lemari memakai world.setLook (dunia tidak dibuat ulang). */
  const [baseConfig, setBaseConfig] = useState<CharacterConfig | null>(null);
  const [look, setLook] = useState<CharacterConfig | null>(null);
  const [online, setOnline] = useState<Online | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(0);
  /** Layar pemuatan sudah fade-out → kontrol diserahkan ke pemain. */
  const [entered, setEntered] = useState(false);
  const [error, setError] = useState(false);
  const [touch, setTouch] = useState(false);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [graphics, setGraphics] = useState<GraphicsSetting | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [zone, setZone] = useState<ZoneId | null>(null);
  const [area, setArea] = useState("");
  const [panel, setPanel] = useState<ZoneId | null>(null);
  const [sitting, setSitting] = useState(false);
  /** Hadiah monster terakhir (toast singkat). */
  const [loot, setLoot] = useState<string | null>(null);
  const [drops, setDrops] = useState<{ items: string[]; key: number } | null>(null);
  const [lastChest, setLastChest] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  /** Notifikasi "LEVEL UP!" (+ gelar baru bila melewati kelipatan 10). */
  const [levelUp, setLevelUp] = useState<{ level: number; newTitle: boolean; ap: number; key: number } | null>(null);
  /** Menu Profil Karakter (tombol C / ikon profil). */
  const [profileOpen, setProfileOpen] = useState(false);
  /** Alokasi AP yang baru disimpan (lebih baru dari game_state). */
  const [allocSaved, setAllocSaved] = useState<Alloc | null>(null);
  const [buildSaved, setBuildSaved] = useState<SkillBuild | null>(null);
  const level = game?.level ?? online?.character.level ?? 1;
  const levelRef = useRef(level);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);
  const [busy, setBusy] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState("");
  const chatInput = useRef<HTMLInputElement>(null);

  // ---- Muat karakter: ?slot=<id> (akun) atau ?c=<kode> (mode jelajah tanpa akun).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dibaca sekali saat dibuka
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    const saved = localStorage.getItem(GRAPHICS_KEY) as GraphicsSetting | null;
    setGraphics(saved && graphicsOptions.some((o) => o.id === saved) ? saved : "auto");
    const slot = Number(params.get("slot"));
    if (account && slot) {
      accountClient(account)
        .auth.getSession()
        .then(async ({ data }) => {
          const userId = data.session?.user.id;
          if (!userId) return router.replace("/karakter");
          const character = await getCharacter(account, slot);
          const cfg = character && decodeConfig(character.code);
          if (!character || !cfg) return router.replace("/karakter");
          const withName = { ...cfg, name: character.name };
          setBaseConfig(withName);
          setLook(withName);
          setOnline({ cfg: account, userId, character });
          gameState(account, character.id)
            .then(setGame)
            .catch((e: Error) => setNotice(e.message));
        })
        .catch(() => router.replace("/karakter"));
      return;
    }
    const code = params.get("c");
    const cfg = (code && decodeConfig(code)) || defaultConfig;
    setBaseConfig(cfg);
    setLook(cfg);
    if (account) setNotice("Mode jelajah: masuk lewat Pilih Karakter untuk bertarung, koin, quest & chat.");
  }, [account, router]);

  const quality: Quality | null = graphics === null ? null : graphics === "auto" ? autoQuality() : graphics;

  const chooseGraphics = (g: GraphicsSetting) => {
    localStorage.setItem(GRAPHICS_KEY, g);
    // Hanya muat ulang dunia bila kualitas yang dipakai benar-benar berubah.
    if ((g === "auto" ? autoQuality() : g) !== quality) {
      setProgress(0);
      setEntered(false);
    }
    setGraphics(g);
    setMenuOpen(false);
    setSlowHint(false);
  };

  // Tombol E di dunia → lewat ref, supaya dunia tidak dibuat ulang tiap render.
  const interactRef = useRef<(z: ZoneId) => void>(() => {});
  const interact = useCallback((z: ZoneId) => interactRef.current(z), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !baseConfig || !quality) return;
    let disposed = false;
    import("@/lib/character/world").then(({ createWorld }) => {
      if (disposed) return;
      worldRef.current = createWorld(canvas, baseConfig, {
        quality,
        level: online ? levelRef.current : null,
        // Masih berat di kualitas ini → tawarkan turun (kecuali sudah paling rendah).
        onSlow: quality === "low" ? undefined : () => setSlowHint(true),
        onLoading: setProgress,
        onError: () => setError(true),
        onZone: setZone,
        onArea: setArea,
        onInteract: interact,
      });
    });
    return () => {
      disposed = true;
      worldRef.current?.dispose();
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- level awal saja; berikutnya lewat setLevel
  }, [baseConfig, quality, interact]);

  // Naik level → nameplate di atas kepala ikut berubah.
  useEffect(() => {
    if (online && progress === null) worldRef.current?.setLevel(level);
  }, [online, level, progress]);

  // Dunia dibuat ulang (ganti grafis) → pakai lagi tampilan terbaru dari lemari.
  const lookRef = useRef(look);
  useEffect(() => {
    lookRef.current = look;
  }, [look]);
  useEffect(() => {
    if (progress === null && lookRef.current && lookRef.current !== baseConfig) worldRef.current?.setLook(lookRef.current);
  }, [progress, baseConfig]);

  // ---- Multiplayer
  const me = useMemo(
    () => (online && look ? { id: `${online.userId.slice(0, 8)}-${online.character.id}`, name: online.character.name, code: encodeConfig(look), level } : null),
    [online, look, level],
  );
  const { online: count, messages, sendChat } = usePlaza(online?.cfg ?? null, me, worldRef, progress === null && !!online);

  // ---- Panel
  const openPanel = (z: ZoneId) => {
    if (z === "campfire") {
      worldRef.current?.emote(sitting ? null : "sit");
      setSitting(!sitting);
      return;
    }
    document.exitPointerLock?.();
    setPanelError(null);
    setChatOpen(false);
    setPanel(z);
  };
  useEffect(() => {
    interactRef.current = openPanel;
  });
  useEffect(() => {
    worldRef.current?.setControls(entered && panel === null && !chatOpen && !profileOpen && !mapOpen);
  }, [entered, panel, chatOpen, profileOpen, mapOpen, progress]);
  const closePanel = () => setPanel(null);
  const getCombat = useCallback(() => worldRef.current?.combat ?? null, []);

  // ---- Atribut (AP) & statistik tempur: level + tampilan + alokasi AP + gelar + Blessing Stones.
  const rawAlloc = game?.alloc ?? online?.character.stat_alloc;
  const alloc = useMemo(() => allocSaved ?? parseAlloc(rawAlloc), [allocSaved, rawAlloc]);
  const unspent = online ? unspentAP(level, alloc) : 0;
  const gearItems = useMemo(() => parseGear(game?.gear), [game?.gear]);
  const fighter = useMemo(() => (look ? combatProfile(look, level, alloc, gearTotals(gearItems, look.role)) : null), [look, level, alloc, gearItems]);
  // Tema VFX & aura dari senjata utama yang terpasang.
  const weaponTheme = useMemo(() => (look ? weaponVfx(gearLook(gearItems, look.role).weapon) : null), [gearItems, look]);
  const rawBuild = game?.build ?? online?.character.skill_build;
  const build = useMemo(() => buildSaved ?? parseBuild(rawBuild), [buildSaved, rawBuild]);
  const role = look?.role;
  const loadout = useMemo(() => (role ? loadoutFor(build, role) : null), [build, role]);

  // ---- Pertarungan lapangan: aktif untuk karakter online.
  useEffect(() => {
    const w = worldRef.current;
    if (!w || progress !== null || !online || !look || !fighter) return;
    w.combat.setFighter({ stats: fighter, style: combatStyleOf(look), critMul: fighter.critMul, level, loadout: loadout ?? undefined, vfx: weaponTheme });
  }, [online, look, progress, fighter, loadout, level, weaponTheme]);
  useEffect(() => {
    const w = worldRef.current;
    if (!w || progress !== null) return;
    w.setAura(online ? weaponTheme : null);
  }, [online, progress, weaponTheme]);
  const lookRole = look?.role;
  const wornGear = useMemo(() => (lookRole ? gearLook(gearItems, lookRole) : null), [gearItems, lookRole]);
  useEffect(() => {
    const w = worldRef.current;
    if (!w || progress !== null) return;
    w.setGear(online ? wornGear : null);
  }, [online, progress, wornGear]);
  const roleRef = useRef<string>("melee");
  useEffect(() => {
    if (role) roleRef.current = role;
  }, [role]);
  useEffect(() => () => worldRef.current?.combat.setFighter(null), []);

  // ---- Kirim kill ke server tiap 10 detik → koin, EXP, level & progres quest.
  useEffect(() => {
    if (!online) return;
    let busyLoot = false;
    const id = window.setInterval(() => {
      const c = worldRef.current?.combat;
      if (!c || busyLoot) return;
      const kills = c.drainKills();
      if (!Object.values(kills).some((n) => n > 0)) return;
      busyLoot = true;
      fieldLoot(online.cfg, online.character.id, kills, roleRef.current)
        .then((r) => {
          const before = levelRef.current;
          setGame((g) => (g ? { ...g, coins: r.wallet, shards: r.walletShards ?? g.shards, enh: r.walletEnh ?? g.enh, level: r.level, exp: r.levelExp } : g));
          gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined); // progres quest & gear baru
          setLoot(`+${r.coins} koin${r.enh ? ` · +${r.enh} Enhancement Shards` : ""}${r.level >= MAX_LEVEL && !r.leveledUp ? "" : ` · +${r.exp} EXP`}`);
          if (r.drops?.length) setDrops({ items: r.drops, key: Date.now() });
          if (r.leveledUp && r.level > before) {
            setLevelUp({ level: r.level, newTitle: getLevelTitle(r.level).tier !== getLevelTitle(before).tier, ap: apBetween(before, r.level), key: Date.now() });
          }
        })
        .catch((e: Error) => {
          // Batas harian → buang; gangguan lain → coba lagi nanti.
          if (/Batas|SQL|belum disiapkan/i.test(e.message)) setLoot(e.message);
          else c.restoreKills(kills);
        })
        .finally(() => (busyLoot = false));
    }, 10000);
    return () => clearInterval(id);
  }, [online]);
  useEffect(() => {
    if (!loot) return;
    const id = window.setTimeout(() => setLoot(null), 3500);
    return () => clearTimeout(id);
  }, [loot]);
  const exp = game?.exp ?? online?.character.exp ?? 0;
  const owned = useMemo(() => (online ? new Set(game?.items ?? []) : null), [online, game?.items]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setPanelError(null);
    try {
      await fn();
    } catch (e) {
      setPanelError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };


  const openChat = () => {
    document.exitPointerLock?.();
    setChatOpen(true);
    requestAnimationFrame(() => chatInput.current?.focus());
  };

  // ---- Tombol M: peta dunia.
  useEffect(() => {
    if (!entered) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== "KeyM" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (panel || chatOpen || profileOpen || mapOpen) return; // peta menutup dirinya sendiri
      e.preventDefault();
      document.exitPointerLock?.();
      setMapOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered, panel, chatOpen, profileOpen, mapOpen]);
  const getMapImage = useCallback(() => worldRef.current?.mapImage() ?? Promise.resolve(null), []);
  const getMapState = useCallback(() => worldRef.current?.mapState() ?? null, []);
  const closeMap = useCallback(() => setMapOpen(false), []);

  // ---- Tombol C: buka/tutup Profil Karakter.
  useEffect(() => {
    if (!online) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== "KeyC" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (panel || chatOpen) return;
      e.preventDefault();
      setProfileOpen((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [online, panel, chatOpen]);

  // ---- Chat: Enter membuka kolom chat.
  useEffect(() => {
    if (!online) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "Enter" || panel || profileOpen || el?.tagName === "INPUT" || el?.tagName === "TEXTAREA") return;
      e.preventDefault();
      document.exitPointerLock?.();
      setChatOpen(true);
      requestAnimationFrame(() => chatInput.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [online, panel, profileOpen]);

  const onTouchStart = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth / 2 && !stick.current) {
        stick.current = { id: t.identifier, x: t.clientX, y: t.clientY };
        setKnob({ x: t.clientX, y: t.clientY, dx: 0, dy: 0 });
      } else if (!lookTouch.current) lookTouch.current = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (stick.current?.id === t.identifier) {
        const dx = t.clientX - stick.current.x;
        const dy = t.clientY - stick.current.y;
        const len = Math.min(1, Math.hypot(dx, dy) / 55);
        const a = Math.atan2(dy, dx);
        worldRef.current?.setMove(Math.cos(a) * len, -Math.sin(a) * len);
        setKnob({ x: stick.current.x, y: stick.current.y, dx: Math.cos(a) * len * 40, dy: Math.sin(a) * len * 40 });
      } else if (lookTouch.current?.id === t.identifier) {
        worldRef.current?.look((t.clientX - lookTouch.current.x) * 1.6, (t.clientY - lookTouch.current.y) * 1.6);
        lookTouch.current = { ...lookTouch.current, x: t.clientX, y: t.clientY };
      }
    }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (stick.current?.id === t.identifier) {
        stick.current = null;
        setKnob(null);
        worldRef.current?.setMove(0, 0);
      }
      if (lookTouch.current?.id === t.identifier) lookTouch.current = null;
    }
  };

  const needAccount = (
    <p className="text-sm leading-relaxed text-white/75">
      Fitur ini butuh akun. Buka{" "}
      <Link href="/karakter" className="underline">
        Pilih Karakter
      </Link>
      , lalu tekan <b>Masuk dunia</b> dari slot karaktermu.
    </p>
  );
  const ZoneIcon = zone ? ZONE_LABEL[zone].Icon : null;
  const recent = messages.slice(-6);

  return (
    <div className="fixed inset-0 z-[70] bg-[#cfe4f6] text-white select-none">
      <canvas
        // Kanvas baru tiap ganti kualitas: konteks WebGL (mis. anti-aliasing) ikut dibuat ulang.
        key={quality ?? "init"}
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none outline-none"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        aria-label="Dunia KINFOLK — gerakkan karakter dengan WASD dan mouse"
      />

      {/* ---------------------------------------------------------------- HUD atas */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
        <div className="flex flex-col items-start gap-2">
          <Link
            href="/karakter"
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/35 px-4 py-2 text-xs font-medium tracking-wide backdrop-blur-md transition hover:bg-black/50"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Ganti karakter
          </Link>
          {area && <p className="rounded-full bg-black/25 px-3 py-1 text-[11px] text-white/85 backdrop-blur-md">{area}</p>}
          {game?.quest && !game.quest.claimed && (
            <p className="rounded-2xl bg-black/30 px-3 py-1.5 text-[11px] backdrop-blur-md">
              <ScrollText className="mr-1 inline size-3" aria-hidden />
              Quest {Math.min(game.quest.progress, game.quest.target)}/{game.quest.target}
              {game.quest.progress >= game.quest.target && <span className="text-amber-200"> · lapor ke Papan Misi</span>}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {look && (
              <div className="flex flex-col items-end gap-1 rounded-2xl bg-black/35 px-4 py-2 text-right text-xs backdrop-blur-md">
                {online ? <LevelName level={level} name={look.name.trim() || looksLabel(look)} /> : <span className="font-semibold">{look.name.trim() || looksLabel(look)}</span>}
                {online && <TitleBadge level={level} size="xs" />}
              </div>
            )}
            {online && (
              <button
                type="button"
                onClick={() => {
                  setPanel(null);
                  setProfileOpen(true);
                }}
                aria-label={unspent > 0 ? `Profil karakter — ${unspent} AP belum dibagi` : "Profil karakter"}
                title="Profil karakter (C)"
                className="pointer-events-auto relative inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-2 text-xs backdrop-blur-md transition hover:bg-black/50"
              >
                <UserRound className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Profil</span>
                {!touch && <kbd className="hidden rounded bg-white/15 px-1 text-[10px] sm:inline">C</kbd>}
                {unspent > 0 && (
                  <span className="arise-badge absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums">{unspent}</span>
                )}
              </button>
            )}
            {online && game && <CoinBadge coins={game.coins} />}
            {online && game?.shards !== undefined && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-fuchsia-300/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-100" title="Shards">
                <Gem className="size-3.5" aria-hidden /> {game.shards}
              </span>
            )}
            {online && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-3 py-2 text-xs backdrop-blur-md" title="Pemain online di plaza">
                <Users className="size-3.5" aria-hidden /> {count}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                document.exitPointerLock?.();
                setMenuOpen((v) => !v);
              }}
              aria-expanded={menuOpen}
              aria-label="Pengaturan grafis"
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-2 text-xs backdrop-blur-md transition hover:bg-black/50"
            >
              <Settings2 className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Grafis</span>
            </button>
          </div>
          {online && (
            <ExpBar level={level} exp={exp} className="w-60 rounded-full bg-black/30 px-3 py-1.5 backdrop-blur-md" />
          )}

          {menuOpen && graphics && (
            <div role="menu" className="pointer-events-auto w-60 rounded-2xl bg-black/60 p-1.5 text-xs backdrop-blur-md">
              {graphicsOptions.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={graphics === o.id}
                  onClick={() => chooseGraphics(o.id)}
                  className={cn("block w-full rounded-xl px-3 py-2 text-left transition", graphics === o.id ? "bg-white text-black" : "hover:bg-white/10")}
                >
                  <span className="font-semibold">{o.label}</span>
                  {o.id === "auto" && quality && graphics === "auto" && <span className="opacity-60"> · {graphicsOptions.find((x) => x.id === quality)?.label}</span>}
                  <span className={cn("block text-[10px]", graphics === o.id ? "text-black/60" : "text-white/60")}>{o.hint}</span>
                </button>
              ))}
            </div>
          )}

          {slowHint && !menuOpen && (
            <div className="pointer-events-auto flex max-w-72 items-center gap-2 rounded-2xl bg-black/60 py-2 pl-3.5 pr-2 text-xs backdrop-blur-md">
              <span>Terasa patah-patah? Coba grafis lebih ringan.</span>
              <button type="button" onClick={() => chooseGraphics(quality === "high" ? "medium" : "low")} className="shrink-0 rounded-full bg-white px-3 py-1 font-semibold text-black">
                Turunkan
              </button>
              <button type="button" onClick={() => setSlowHint(false)} aria-label="Tutup" className="shrink-0 px-1 text-white/60 hover:text-white">
                ✕
              </button>
            </div>
          )}
          {notice && (
            <div className="pointer-events-auto flex max-w-80 items-start gap-2 rounded-2xl bg-black/55 py-2 pl-3.5 pr-2 text-[11px] backdrop-blur-md">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Tutup" className="shrink-0 px-1 text-white/60 hover:text-white">
                ✕
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ---------------------------------------------------------------- Prompt zona */}
      {zone && !panel && ZoneIcon && progress === null && (
        <button
          type="button"
          onClick={() => openPanel(zone)}
          className="pointer-events-auto absolute bottom-24 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 py-2 pl-2 pr-4 text-sm font-medium text-black shadow-lg backdrop-blur-md transition hover:bg-white sm:bottom-20"
        >
          {!touch && <kbd className="rounded-md bg-black px-2 py-0.5 text-xs font-bold text-white">E</kbd>}
          <ZoneIcon className="size-4" aria-hidden />
          {zone === "campfire" && sitting ? "Berdiri" : ZONE_LABEL[zone].text}
        </button>
      )}

      {/* ---------------------------------------------------------------- Chat & emote */}
      {online && !panel && progress === null && (
        <div className={cn("pointer-events-none absolute left-3 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-1.5 sm:left-5", touch ? "bottom-36" : "bottom-16")}>
          <ul className="space-y-1" aria-live="polite">
            {recent.map((m) => (
              <li key={`${m.at}-${m.id}`} className="w-fit max-w-full break-words rounded-xl bg-black/35 px-2.5 py-1 text-xs backdrop-blur-md">
                <b className={m.me ? "text-amber-200" : "text-sky-200"}>{m.name}</b> {m.text}
              </li>
            ))}
          </ul>
          {chatOpen ? (
            <form
              className="pointer-events-auto flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                sendChat(chatText);
                setChatText("");
                setChatOpen(false);
                chatInput.current?.blur();
              }}
            >
              <input
                ref={chatInput}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setChatOpen(false);
                    setChatText("");
                  }
                }}
                onBlur={() => !chatText && setChatOpen(false)}
                maxLength={120}
                enterKeyHint="send"
                placeholder="Ketik pesan… (Enter kirim, Esc batal)"
                className="min-w-0 flex-1 rounded-full bg-black/55 px-4 py-2 text-sm text-white placeholder:text-white/50 focus:outline-none"
              />
              <button type="submit" aria-label="Kirim" className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-black">
                <Send className="size-4" aria-hidden />
              </button>
            </form>
          ) : (
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={openChat}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-xs backdrop-blur-md hover:bg-black/50"
              >
                <MessageCircle className="size-3.5" aria-hidden /> Chat{!touch && <span className="text-white/60"> (Enter)</span>}
              </button>
              {EMOTES.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    worldRef.current?.emote(e.id);
                    setSitting(e.id === "sit");
                  }}
                  className="rounded-full bg-black/25 px-2.5 py-1.5 text-[11px] backdrop-blur-md hover:bg-black/45"
                >
                  {e.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- Panel */}
      {panel === "hall" && <HallPanel onClose={closePanel} history={history} />}
      {panel === "quest" &&
        (online ? (
          <QuestPanel
            quest={game?.quest ?? null}
            busy={busy !== null}
            error={panelError}
            onClose={closePanel}
            onTake={() =>
              run("quest", async () => {
                const q = await takeQuest(online.cfg);
                setGame((g) => (g ? { ...g, quest: q } : g));
              })
            }
            onClaim={() =>
              run("claim", async () => {
                const r = await claimQuest(online.cfg);
                setGame((g) => (g && g.quest ? { ...g, coins: r.wallet, quest: { ...g.quest, claimed: true } } : g));
                worldRef.current?.emote("chest", true);
              })
            }
          />
        ) : (
          <PanelShell title="Papan Misi" icon={<ScrollText className="size-4" aria-hidden />} onClose={closePanel}>
            {needAccount}
          </PanelShell>
        ))}
      {panel === "market" &&
        (online && game ? (
          <MarketPanel
            coins={game.coins}
            owned={owned ?? new Set()}
            busy={busy}
            error={panelError}
            onClose={closePanel}
            onBuy={(item) =>
              run(item, async () => {
                const r = await buyItem(online.cfg, item);
                setGame((g) => (g ? { ...g, coins: r.wallet, items: [...g.items, item] } : g));
                worldRef.current?.emote("chest", true);
              })
            }
            gearTab={
              look ? (
                <GearShop
                  role={look.role}
                  coins={game.coins}
                  busy={busy}
                  lastChest={lastChest}
                  onBuy={(item) =>
                    run(item, async () => {
                      const r = await buyGear(online.cfg, online.character.id, item);
                      setGame((g) => (g ? { ...g, coins: r.wallet, gear: r.gear } : g));
                      setLoot(`Gear dibeli · cek Profil [C]`);
                    })
                  }
                  onChest={() =>
                    run("chest", async () => {
                      const r = await openChest(online.cfg, online.character.id, look.role);
                      setGame((g) => (g ? { ...g, coins: r.wallet, gear: r.gear } : g));
                      setLastChest(r.item);
                      setDrops({ items: [r.item], key: Date.now() });
                      worldRef.current?.emote("chest", true);
                    })
                  }
                />
              ) : undefined
            }
          />
        ) : (
          <PanelShell title="Merchant Market" icon={<ShoppingBag className="size-4" aria-hidden />} onClose={closePanel}>
            {online ? <p className="text-sm text-white/75">{notice ?? "Memuat toko…"}</p> : needAccount}
          </PanelShell>
        ))}
      {panel === "wardrobe" && look && (
        <WardrobePanel
          original={look}
          owned={owned}
          saving={busy === "look"}
          error={panelError}
          onClose={closePanel}
          onPreview={(c) => worldRef.current?.setLook(c)}
          onSave={(c) =>
            run("look", async () => {
              if (online) await updateLook(online.cfg, online.character.id, encodeConfig(c));
              setLook(c);
              closePanel();
            })
          }
        />
      )}
      {panel === "arena" && (
        <PanelShell title="Panduan Bertarung" icon={<Swords className="size-4" aria-hidden />} onClose={closePanel}>
          {online && look ? (
            <div className="space-y-3 text-xs text-silver-200">
              <p>
                Monster berkeliaran di seluruh dunia di luar <b className="text-white">Zona Aman</b> plaza. Makin jauh dari plaza, makin kuat. Kalahkan untuk koin & EXP — mereka bangkit lagi di sarangnya.
              </p>
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.3em] text-silver-500">Kelas</p>
                <RolePicker
                  value={look.role}
                  disabled={busy === "role"}
                  onChange={(role) => {
                    if (role === look.role) return;
                    const c = { ...look, role };
                    run("role", async () => {
                      await updateLook(online.cfg, online.character.id, encodeConfig(c));
                      setLook(c);
                    });
                  }}
                />
                {panelError && <p className="mt-2 text-[11px] text-rose-300">{panelError}</p>}
                <ul className="mt-2.5 space-y-0.5 text-[11px] text-silver-300">
                  <li>
                    <b className="text-white">{touch ? "Serang" : "Klik kiri"}</b> · serangan dasar
                  </li>
                  <li>
                    <b className="text-white">E</b> / <b className="text-white">R</b> · skill aktif · <b className="text-white">Q</b> · ultimate — buka & pasang di Skill Tree (profil <b className="text-white">C</b>). 1 SP tiap 5 level; aktif Lv. 10, pasif Lv. 25, ultimate Lv. 45.
                  </li>
                  <li>
                    <b className="text-white">{touch ? "Dodge" : "F / klik kanan"}</b> · menghindar (kebal sesaat) · <b className="text-white">C</b> · profil & atribut · <b className="text-white">M</b> · peta dunia
                  </li>
                </ul>
              </div>
              <ul className="space-y-1">
                {Object.entries(FOES).map(([id, f]) => (
                  <li key={id} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2">
                    <span>
                      <b className="text-white">{f.name}</b> <span className="text-silver-400">· HP {f.hp}</span>
                    </span>
                    <span className="text-amber-200">
                      +{f.coins} koin <span className="text-sky-200">+{f.exp} EXP</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-silver-500">Lingkaran/garis merah di tanah = serangan musuh, segera dodge. Mana & HP pulih sendiri saat tidak bertarung.</p>
            </div>
          ) : (
            needAccount
          )}
        </PanelShell>
      )}

      {/* ---------------------------------------------------------------- HUD pertarungan */}
      {online && look && !panel && progress === null && <FieldHud getCombat={getCombat} name={online.character.name} level={level} touch={touch} />}
      {levelUp && <LevelUpBanner key={levelUp.key} level={levelUp.level} newTitle={levelUp.newTitle} ap={levelUp.ap} onDone={() => setLevelUp(null)} />}
      {profileOpen && online && look && (
        <CharacterProfileMenu
          account={online.cfg}
          current={{ id: online.character.id, slot: online.character.slot, name: online.character.name, config: look, level, exp, alloc, build, gear: game ? gearItems : null }}
          coins={game?.coins ?? null}
          shards={game?.shards ?? null}
          enh={game?.enh ?? (game ? 0 : null)}
          onGearUpdate={(id, gear, wallet) => {
            if (id !== online.character.id) {
              if (wallet.coins !== undefined || wallet.enh !== undefined) setGame((g) => (g ? { ...g, coins: wallet.coins ?? g.coins, enh: wallet.enh ?? g.enh } : g));
              return;
            }
            setGame((g) => (g ? { ...g, gear, coins: wallet.coins ?? g.coins, enh: wallet.enh ?? g.enh } : g));
          }}
          onClose={() => setProfileOpen(false)}
          onSaveAlloc={async (id, next) => {
            const r = await assignStats(online.cfg, id, next);
            if (id === online.character.id) setAllocSaved(parseAlloc(r.alloc));
          }}
          onSaveBuild={async (id, next) => {
            const saved = parseBuild(await setSkills(online.cfg, id, next));
            if (id === online.character.id) setBuildSaved(saved);
            return saved;
          }}
          onWardrobe={() => {
            setProfileOpen(false);
            openPanel("wardrobe");
          }}
        />
      )}
      {mapOpen && <WorldMap getImage={getMapImage} getState={getMapState} onClose={closeMap} />}
      {drops && <GearDropPopup key={drops.key} items={drops.items} onDone={() => setDrops(null)} />}
      {loot && (
        <p className="pointer-events-none absolute left-1/2 top-40 -translate-x-1/2 rounded-full bg-[rgba(12,14,24,0.6)] px-4 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-inset ring-white/15 backdrop-blur-md sm:top-32">{loot}</p>
      )}

      {/* ---------------------------------------------------------------- Petunjuk kontrol */}
      {!touch && !panel && !online && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-2xl bg-black/35 px-4 py-2.5 text-[11px] leading-relaxed text-white/85 backdrop-blur-md">
          <span>
            <b>Seret mouse</b> putar kamera · <b>WASD</b> jalan · <b>Shift</b> lari · <b>Spasi</b> lompat · <b>E</b> interaksi · <b>V</b> sudut pandang
          </span>
        </div>
      )}
      {!touch && !panel && online && (
        <p className="pointer-events-none absolute bottom-[7.5rem] right-5 max-w-64 text-right text-[10px] leading-relaxed text-white/80 drop-shadow">
Seret mouse = putar kamera · Klik = serang (ke arah kursor) · F / klik kanan = dodge · WASD jalan · Shift lari · E interaksi · C profil · Enter chat
        </p>
      )}

      {touch && !panel && (
        <>
          {knob && (
            <div className="pointer-events-none absolute size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40 bg-white/10" style={{ left: knob.x, top: knob.y }}>
              <div
                className="absolute left-1/2 top-1/2 size-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70"
                style={{ transform: `translate(calc(-50% + ${knob.dx}px), calc(-50% + ${knob.dy}px))` }}
              />
            </div>
          )}
          <div className="absolute bottom-6 right-5 flex flex-col gap-3">
            <button type="button" onClick={() => worldRef.current?.toggleView()} className="size-12 rounded-full bg-black/35 text-[11px] font-semibold backdrop-blur-md active:bg-black/55">
              V
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                worldRef.current?.jump();
              }}
              className="size-16 rounded-full bg-white/80 text-xs font-semibold text-black active:bg-white"
            >
              Lompat
            </button>
          </div>
          {!knob && !online && <p className="pointer-events-none absolute bottom-8 left-6 text-[11px] text-white/80 drop-shadow">Sentuh kiri untuk jalan · geser kanan untuk kamera</p>}
        </>
      )}

      {(!entered || error) && <LoadingScreen key={`loader-${quality ?? "init"}`} progress={baseConfig ? progress : 0} error={error} onDone={() => setEntered(true)} />}
    </div>
  );
}

/** Notifikasi besar "LEVEL UP!" di tengah layar; gelar baru ditampilkan saat melewati kelipatan 10. */
function LevelUpBanner({ level, newTitle, ap, onDone }: { level: number; newTitle: boolean; ap: number; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 3600);
    return () => clearTimeout(id);
  }, [onDone]);
  const t = getLevelTitle(level);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[22%] z-30 flex justify-center" role="status" aria-live="polite">
      <div className="level-up-pop flex flex-col items-center gap-2 text-center">
        <p
          className={cn("font-display text-5xl font-bold tracking-[0.18em] sm:text-6xl", t.gradient && "level-title-shimmer")}
          style={{
            backgroundImage: `linear-gradient(90deg, ${t.gradient ? [...t.gradient, t.gradient[0]].join(", ") : `#FDE68A, ${t.color}, #FDE68A`})`,
            backgroundSize: "200% 100%",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            filter: `drop-shadow(0 0 14px ${t.glowColor ?? "rgba(253,230,138,0.6)"})`,
          }}
        >
          LEVEL UP!
        </p>
        <p className="text-sm font-semibold text-white/90">
          Level {level}
          {level >= MAX_LEVEL && <span className="text-amber-200"> · MAX LEVEL</span>}
        </p>
        {ap > 0 && (
          <p className="rounded-full bg-sky-500/25 px-3 py-1 text-xs font-bold tracking-[0.15em] text-sky-100 ring-1 ring-sky-300/40">
            +{ap} AP · tekan C untuk membagi
          </p>
        )}
        {newTitle && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] uppercase tracking-[0.3em] text-white/70">Gelar baru</span>
            <TitleBadge level={level} size="md" />
            <span className="text-[11px] text-white/75">{t.bonusLabel}</span>
          </div>
        )}
      </div>
    </div>
  );
}
