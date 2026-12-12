"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, ArrowLeft, Castle, Flame, Hammer, Landmark, MessageCircle, ScrollText, Send, Shirt, ShoppingBag, Smile, Swords, } from "lucide-react";
import {
  accountClient,
  assignStats,
  setSkills,
  upgradeSkill,
  buyScrolls,
  buyPotions,
  drinkPotion,
  buyCostume,
  saveCostume,
  QUEST_TEXT,
  buyGear,
  openChest,
  claimQuest,
  exploreClaim,
  exploreGet,
  exploreSave,
  fieldLoot,
  gameState,
  getCharacter,
  takeQuest,
  updateLook,
  type AccountConfig,
  type GameCharacter,
  type GameState,
  type Potions, bossClaim, storyClaim, storyTalk, bossHit, bossState, bossSummon, partyBeat, partyInvite, partyLeave, partyRespond, type BossState, type PartyView } from "@/lib/character/account";
import { decodeConfig, defaultConfig, encodeConfig, getLevelTitle, lookKey, looksLabel, MAX_LEVEL, type CharacterConfig } from "@/lib/character/config";
import { apBetween, combatProfile, parseAlloc, unspentAP, type Alloc } from "@/lib/character/progression";
import { loadoutFor, parseBuild, type SkillBuild } from "@/lib/character/skills";
import { gearLook, gearTotals, parseGear, weaponKind, weaponVfx } from "@/lib/character/gear";
import { GearDropPopup } from "@/components/character/rpg/GearDropPopup";
import { GearShop } from "@/components/character/rpg/GearPanel";
import { WorldMap } from "@/components/character/rpg/WorldMap";
import { MinimapHUD } from "@/components/character/rpg/MinimapHUD";
import { RealmMap } from "@/components/character/rpg/RealmMap";
import { canEnterMap, canUseFlight, isDeveloperName, MAPS, WAYPOINTS, type MapId } from "@/lib/character/realmMaps";
import { createFogStore, FOG_COMPLETE_PCT, type FogStore } from "@/lib/character/fog";
import { CharacterProfileMenu } from "@/components/character/rpg/CharacterProfileMenu";
import { LoadingScreen } from "@/components/character/rpg/LoadingScreen";
import { TitleBadge } from "@/components/character/rpg/LevelTitle";
import type { ZoneId } from "@/lib/character/plaza";
import { combatStyleOf, FOES } from "@/lib/character/arena";
import type { Quality, World } from "@/lib/character/world";
import FieldHud, { POTION_CD } from "@/components/character/rpg/FieldHud";
import { QuestTracker, ZoneHeader } from "@/components/character/rpg/MmoHud";
import { CostumeBoutique, CostumeWardrobe } from "@/components/character/rpg/CostumePanel";
import { PartyInvites, PartyPanel } from "@/components/character/rpg/PartyPanel";
import { WorldBossBar } from "@/components/character/rpg/WorldBossBar";
import { GmPanel } from "@/components/character/rpg/GmPanel";
import { StoryDialog, StoryTracker } from "@/components/character/rpg/StoryUI";
import { parseStory, storyChapter, storyStep, type StoryChapter, type StoryState } from "@/lib/character/story";
import { costumeConfig, costumeDef, HAIR_TWO_TONE, hairDye, costumeLook, parseCostume, type CostumeState } from "@/lib/character/costumes";
import type { ProfileTab } from "@/components/character/rpg/CharacterProfileMenu";
import { HallPanel, MarketPanel, PanelShell, QuestPanel, WardrobePanel } from "@/components/character/rpg/Panels";
import { usePlaza } from "@/components/character/rpg/usePlaza";
import { cn } from "@/lib/format";
import { playSfx, setAudioScene, setCombatState } from "@/lib/character/audio";
import { MusicPanel, useGameAudio } from "@/components/character/rpg/GameMusic";
import { GameLogo } from "@/components/character/rpg/GameLogo";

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
  market: { text: "Juragan Diskon · Merchant Market", Icon: ShoppingBag },
  wardrobe: { text: "Buka Lemari", Icon: Shirt },
  forge: { text: "Penjual Scam · Toko Senjata & Enhance", Icon: Hammer },
  guard: { text: "Penjaga Sanctuary · Main Story", Icon: BookOpen },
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
  /** Notifikasi merah: level kurang untuk masuk dunia. */
  const [lockAlert, setLockAlert] = useState<{ text: string; key: number } | null>(null);
  useEffect(() => {
    if (!lockAlert) return;
    const id = window.setTimeout(() => setLockAlert(null), 3600);
    return () => window.clearTimeout(id);
  }, [lockAlert]);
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
  // ---- Peta yang dimuat (Kinfolk Realm): peta + datang dari gerbang mana / muncul di titik mana.
  const [plan, setPlan] = useState<{ map: MapId; from: MapId | null; at: { x: number; z: number } | null } | null>(null);
  const [realmOpen, setRealmOpen] = useState(false);
  // Main Story: dialog sinematik aktif & aksi NPC cerita (diisi di bawah, dipakai openPanel).
  const [storyDialog, setStoryDialog] = useState<{ chapter: StoryChapter; mode: "intro" | "outro"; onDone?: () => void } | null>(null);
  /** Bab yang dialog akhirnya ditutup ("Nanti") di sesi ini — klaim tetap lewat tracker. */
  const [outroLater, setOutroLater] = useState<number[]>([]);
  const talkGuardRef = useRef<() => void>(() => {});
  const storyForgeRef = useRef<() => boolean>(() => false);

  const respawnKey = `kinfolk:respawn:${online?.character.id ?? "local"}`;
  /** Posisi terakhir karakter ini (peta + titik) — tiap karakter punya posisinya sendiri. */
  const lastPosKey = `kinfolk:lastpos:${online?.character.id ?? "local"}`;
  /** Notifikasi "LEVEL UP!" (+ gelar baru bila melewati kelipatan 10). */
  const [levelUp, setLevelUp] = useState<{ level: number; newTitle: boolean; ap: number; key: number } | null>(null);
  /** Menu Profil Karakter (tombol C / ikon profil). */
  const [profileOpen, setProfileOpen] = useState(false);
  /** Alokasi AP yang baru disimpan (lebih baru dari game_state). */
  const [allocSaved, setAllocSaved] = useState<Alloc | null>(null);
  const [buildSaved, setBuildSaved] = useState<SkillBuild | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const level = game?.level ?? online?.character.level ?? 1;
  /** Akun DEVELOPER bebas masuk semua dunia. */
  const devBypass = !!online && isDeveloperName(online.character.name);
  /** Terbang: sekarang khusus DEVELOPER (FLIGHT_PUBLIC di realmMaps.ts membuka untuk semua). */
  const flyAllowed = !!online && canUseFlight(online.character.name);
  const [flying, setFlying] = useState(false);
  /** Titik respawn tersimpan (waypoint terakhir yang disentuh). */
  const readRespawn = useCallback((): { map: MapId; x: number; z: number; id?: string } | null => {
    try {
      const v = JSON.parse(localStorage.getItem(respawnKey) ?? "null") as { map: MapId; x: number; z: number; id?: string } | null;
      return v && MAPS[v.map] ? v : null;
    } catch {
      return null;
    }
  }, [respawnKey]);
  // Buka game → mulai di posisi terakhir KARAKTER INI; kalau tidak ada, di waypoint respawn terakhirnya
  // (bila level masih cukup), selain itu Sanctuary Plaza.
  useEffect(() => {
    if (plan || !baseConfig) return;
    let last: { map: MapId; x: number; z: number } | null = null;
    try {
      const v = JSON.parse(localStorage.getItem(lastPosKey) ?? "null") as { map: MapId; x: number; z: number } | null;
      last = v && MAPS[v.map] && Number.isFinite(v.x) && Number.isFinite(v.z) ? v : null;
    } catch {
      last = null;
    }
    if (last && canEnterMap(last.map, level, devBypass)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tentukan peta awal sekali, setelah karakter diketahui
      setPlan({ map: last.map, from: null, at: { x: last.x, z: last.z } });
      return;
    }
    const saved = readRespawn();
    const ok = saved && canEnterMap(saved.map, level, devBypass);
    setPlan(ok ? { map: saved.map, from: null, at: { x: saved.x, z: saved.z + 3 } } : { map: "plaza", from: null, at: null });
  }, [plan, baseConfig, readRespawn, level, devBypass, lastPosKey]);
  // Simpan posisi terakhir karakter ini tiap 2 detik + saat keluar/tutup tab.
  useEffect(() => {
    if (progress !== null) return;
    const save = () => {
      const st = worldRef.current?.mapState();
      if (!st) return;
      try {
        localStorage.setItem(lastPosKey, JSON.stringify({ map: st.map, x: Math.round(st.player.x * 10) / 10, z: Math.round(st.player.z * 10) / 10 }));
      } catch {
        // penyimpanan diblokir: abaikan
      }
    };
    const id = window.setInterval(save, 2000);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      clearInterval(id);
      window.removeEventListener("pagehide", save);
    };
  }, [progress, lastPosKey]);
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
    if (!canvas || !baseConfig || !quality || !plan) return;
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
        onNotice: setNotice,
        onLocked: (text) => {
          playSfx("fail");
          setLockAlert({ text, key: Date.now() });
        },
        bypassLevel: devBypass,
        canFly: flyAllowed,
        onFlight: setFlying,
        onInteract: interact,
        map: plan.map,
        spawnFrom: plan.from,
        spawnAt: plan.at,
        // Masuk gerbang → layar loading → muncul di gerbang pasangannya di peta tujuan.
        onGate: (to) => setPlan((p) => ({ map: to, from: p?.map ?? null, at: null })),
      });
    });
    return () => {
      disposed = true;
      worldRef.current?.dispose();
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- level awal saja; berikutnya lewat setLevel
  }, [baseConfig, quality, interact, plan, devBypass]);
  useEffect(() => {
    if (progress === null) worldRef.current?.setCanFly(flyAllowed);
  }, [flyAllowed, progress]);

  // Dunia siap → pasang titik respawn tersimpan bila ada di peta ini.
  useEffect(() => {
    if (progress !== null || !plan) return;
    const saved = readRespawn();
    worldRef.current?.setRespawn(saved && saved.map === plan.map ? saved : null);
  }, [progress, plan, readRespawn]);
  const travelToMap = useCallback((id: MapId) => {
    setRealmOpen(false);
    setMapOpen(false);
    const wp = WAYPOINTS.find((w) => w.map === id);
    setPlan({ map: id, from: null, at: wp ? { x: wp.x, z: wp.z + 3 } : null });
  }, []);

  // Naik level → nameplate di atas kepala ikut berubah.
  useEffect(() => {
    if (online && progress === null) worldRef.current?.setLevel(level);
  }, [online, level, progress]);

  // Dunia dibuat ulang (ganti grafis) → pakai lagi tampilan terbaru dari lemari.
  // Tampilan yang dirender = look + kostum outfit/headwear (dipasang di bawah, setelah state kostum).



  // ---- Panel
  const openPanel = (z: ZoneId) => {
    if (z === "guard") {
      talkGuardRef.current();
      return;
    }
    if (z === "forge" && storyForgeRef.current()) return;
    if (z === "campfire") {
      worldRef.current?.emote(sitting ? null : "sit");
      setSitting(!sitting);
      return;
    }
    document.exitPointerLock?.();
    setPanelError(null);
    setChatOpen(false);
    setPanel(z);
    playSfx("open");
  };
  useEffect(() => {
    interactRef.current = openPanel;
  });
  useEffect(() => {
    worldRef.current?.setControls(entered && panel === null && !chatOpen && !profileOpen && !mapOpen && !realmOpen && !storyDialog);
  }, [entered, panel, chatOpen, profileOpen, mapOpen, realmOpen, progress, storyDialog]);
  const closePanel = () => {
    playSfx("close");
    setPanel(null);
    setTryOn(null);
  };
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
    w.combat.setFighter({ stats: fighter, style: combatStyleOf(look), critMul: fighter.critMul, level, loadout: loadout ?? undefined, vfx: weaponTheme, skillLevels: build.levels, kind: weaponKind(gearLook(gearItems, look.role).weapon) });
  }, [online, look, progress, fighter, loadout, level, weaponTheme, build.levels, gearItems]);
  useEffect(() => {
    const w = worldRef.current;
    if (!w || progress !== null) return;
    w.setAura(online ? weaponTheme : null);
  }, [online, progress, weaponTheme]);
  const lookRole = look?.role;
  // ---- Costume (vanity): tampilan saja, stat tetap dari gear. tryOn = preview "Coba Pakai" di Boutique.
  const [costumeSaved, setCostumeSaved] = useState<CostumeState | null>(null);
  const costumeState = useMemo(() => costumeSaved ?? parseCostume(game?.costume), [costumeSaved, game?.costume]);
  const ownedCostumes = useMemo(() => game?.costumes ?? [], [game?.costumes]);
  const [tryOn, setTryOn] = useState<string | null>(null);
  const shownCostume = useMemo(() => {
    const base = costumeLook(costumeState, ownedCostumes);
    const def = costumeDef(tryOn);
    // Preview pewarna rambut: hanya terlihat bila sedang memakai rambut kostum.
    if (!def && hairDye(tryOn) && base?.headwear && HAIR_TWO_TONE.includes(base.headwear)) return { ...base, hairBlack: false, hairDye: tryOn as string };
    return def ? { ...(base ?? {}), [def.slot]: def.id } : base;
  }, [costumeState, ownedCostumes, tryOn]);
  const lookFem = look?.gender === "f";
  const wornGear = useMemo(() => (lookRole ? { ...gearLook(gearItems, lookRole), costume: shownCostume, costumeFem: lookFem } : null), [gearItems, lookRole, shownCostume, lookFem]);
  // Outfit & headwear kostum mengganti baju/rambut modular → config tampilan (stat tetap dari config asli + gear).
  const displayLook = useMemo(() => (look ? costumeConfig(look, online ? shownCostume : null) : null), [look, online, shownCostume]);
  const appliedLook = useRef("");
  useEffect(() => {
    if (progress !== null) {
      appliedLook.current = baseConfig ? lookKey(baseConfig) : "";
      return;
    }
    if (!displayLook) return;
    const k = lookKey(displayLook);
    if (k === appliedLook.current) return;
    appliedLook.current = k;
    worldRef.current?.setLook(displayLook);
  }, [displayLook, progress, baseConfig]);

  // ---- Multiplayer
  const me = useMemo(
    () => (online && look ? { id: `${online.userId.slice(0, 8)}-${online.character.id}`, name: online.character.name, code: encodeConfig(displayLook ?? look), level, charId: online.character.id } : null),
    [online, look, displayLook, level],
  );
  const { online: count, messages, sendChat, players } = usePlaza(online?.cfg ?? null, me, worldRef, progress === null && !!online, plan?.map ?? "plaza");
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

  // ---- Party: detak tiap 3 detik (peta, posisi, hidup) → status party & undangan. Anggota yang menerima bagian
  // EXP/koin dari kill teman → saldo disegarkan tiap 15 detik selama ber-party.
  const [party, setParty] = useState<PartyView | null>(null);
  const [partyBusy, setPartyBusy] = useState(false);
  const [partyError, setPartyError] = useState<string | null>(null);
  const partyOff = useRef(false);
  const planMap = plan?.map ?? "plaza";
  useEffect(() => {
    if (!online || progress !== null || partyOff.current) return;
    let alive = true;
    const beat = () => {
      const st = worldRef.current?.mapState();
      const down = worldRef.current?.combat.hud().down ?? false;
      partyBeat(online.cfg, online.character.id, planMap, st?.player.x ?? 0, st?.player.z ?? 0, !down)
        .then((v) => alive && setParty(v))
        .catch((e: Error) => {
          // SQL party belum dijalankan → matikan diam-diam.
          if (/function|does not exist|tidak ditemukan/i.test(e.message)) partyOff.current = true;
        });
    };
    beat();
    const id = window.setInterval(beat, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [online, progress, planMap]);
  const inParty = !!party?.party && party.party.members.length > 1;
  useEffect(() => {
    if (!online || !inParty) return;
    const id = window.setInterval(() => gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined), 15000);
    return () => clearInterval(id);
  }, [online, inParty]);
  const partyAct = useCallback(
    (fn: () => Promise<PartyView>) => {
      setPartyBusy(true);
      setPartyError(null);
      fn()
        .then((v) => {
          setParty(v);
          playSfx("click");
        })
        .catch((e: Error) => setPartyError(e.message))
        .finally(() => setPartyBusy(false));
    },
    [],
  );

  // ---- World Boss bersama: status tiap 5 dtk (2 dtk saat aktif & di Abyss), damage dikirim tiap ±2 dtk.
  const [boss, setBoss] = useState<BossState | null>(null);
  const [bossBusy, setBossBusy] = useState(false);
  const bossOff = useRef(false);
  const bossEvent = boss?.event ?? null;
  const bossHere = !!bossEvent?.active && planMap === bossEvent.map;
  useEffect(() => {
    if (!online || progress !== null || bossOff.current) return;
    let alive = true;
    const poll = () =>
      bossState(online.cfg, online.character.id)
        .then((b) => alive && setBoss(b))
        .catch((e: Error) => {
          if (/function|does not exist/i.test(e.message)) bossOff.current = true;
        });
    poll();
    const id = window.setInterval(poll, bossHere ? 2000 : 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [online, progress, bossHere]);
  // HP bersama → monster Demon Overlord di peta bos (selain itu bos kembali pribadi).
  useEffect(() => {
    const c = worldRef.current?.combat;
    if (!c || progress !== null) return;
    if (bossEvent && planMap === bossEvent.map && (bossEvent.active || bossEvent.killed) && new Date(bossEvent.endsAt).getTime() > Date.now() - 60000)
      c.setSharedBoss({ id: bossEvent.boss, event: bossEvent.id, hp: bossEvent.hp, max: bossEvent.max });
    else c.setSharedBoss(null);
  }, [bossEvent, planMap, progress]);
  // Pengirim damage: hanya dibuat ulang saat event/peta berganti (BUKAN tiap status bos diperbarui —
  // dulu interval 2 dtk selalu tereset oleh polling 2 dtk sehingga damage tidak pernah terkirim).
  const bossEventId = bossEvent?.id ?? null;
  const bossName = bossEvent?.boss ?? null;
  useEffect(() => {
    if (!online || !bossHere || bossEventId === null || !bossName) return;
    let sending = false;
    const id = window.setInterval(() => {
      const c = worldRef.current?.combat;
      if (!c || sending) return;
      const dmg = c.drainBossDamage();
      if (dmg <= 0) return;
      sending = true;
      bossHit(online.cfg, online.character.id, bossEventId, dmg)
        .then((r) => {
          // Balasan kiriman damage = HP server terbaru (otoritatif).
          worldRef.current?.combat.setSharedBoss({ id: bossName, event: bossEventId, hp: r.hp, max: r.max }, true);
          setBoss((b) => (b?.event ? { ...b, event: { ...b.event, hp: r.hp, max: r.max, killed: r.killed, active: !r.killed && b.event.active, mine: b.event.mine + dmg } } : b));
        })
        .catch(() => worldRef.current?.combat.restoreBossDamage(dmg))
        .finally(() => {
          sending = false;
        });
    }, 1500);
    return () => clearInterval(id);
  }, [online, bossHere, bossEventId, bossName]);
  const claimBoss = useCallback(() => {
    if (!online || !bossEvent) return;
    setBossBusy(true);
    bossClaim(online.cfg, online.character.id, bossEvent.id, roleRef.current)
      .then((r) => {
        setGame((g) => (g ? { ...g, coins: r.wallet, shards: r.walletShards ?? g.shards, enh: r.walletEnh ?? g.enh, scrolls: r.walletScrolls ?? g.scrolls, cores: r.walletCores ?? g.cores, level: r.level, exp: r.levelExp } : g));
        gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined);
        setLoot(`World Boss! +${r.coins} koin · +${r.exp} EXP · +${r.cores} Abyssal Core · +${r.enh} Enhancement Shards${r.drop ? " · gear SSR!" : ""}`);
        playSfx("levelup");
        setBoss((b) => (b?.event ? { ...b, event: { ...b.event, claimed: true } } : b));
      })
      .catch((e: Error) => setNotice(e.message))
      .finally(() => setBossBusy(false));
  }, [online, bossEvent]);

  // ---- Main Story Campaign: status dari server (game_state / loot / talk / claim) + cache localStorage per karakter.
  const storyKey = `kinfolk:story:${online?.character.id ?? "local"}`;
  const [storyLocal, setStoryLocal] = useState<StoryState | null>(null);
  const [storyBusy, setStoryBusy] = useState(false);
  useEffect(() => {
    if (!online) return;
    try {
      const v = localStorage.getItem(storyKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- baca cache cerita saat karakter berganti
      if (v) setStoryLocal(parseStory(JSON.parse(v)));
    } catch {
      // abaikan cache rusak
    }
  }, [online, storyKey]);
  const serverStory = game?.story;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkron dari server (game_state)
    if (serverStory !== undefined) setStoryLocal(parseStory(serverStory));
  }, [serverStory]);
  const story = online ? storyLocal : null;
  const saveStory = useCallback(
    (raw: unknown) => {
      const st = parseStory(raw);
      setStoryLocal(st);
      try {
        localStorage.setItem(storyKey, JSON.stringify(st));
      } catch {
        // penyimpanan diblokir
      }
      return st;
    },
    [storyKey],
  );
  // Dialog otomatis: bab baru (intro, sekali per bab) & bab selesai (outro + klaim).
  const seenKey = `kinfolk:story-seen:${online?.character.id ?? "local"}`;
  useEffect(() => {
    if (!story || storyDialog || progress !== null || panel) return;
    if (story.claim !== null) {
      if (outroLater.includes(story.claim)) return;
      const ch = storyChapter(story.claim);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tampilkan dialog akhir bab sekali saat bab selesai
      if (ch) setStoryDialog({ chapter: ch, mode: "outro" });
      return;
    }
    const step = storyStep(story);
    if (!step || step.step === 0) return; // Bab 1 dibuka lewat Penjaga Sanctuary
    let seen: number[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(seenKey) ?? "[]") as number[];
    } catch {
      seen = [];
    }
    if (seen.includes(step.chapter)) return;
    try {
      localStorage.setItem(seenKey, JSON.stringify([...seen, step.chapter]));
    } catch {
      // abaikan
    }
    const ch = storyChapter(step.chapter);
    if (ch) setStoryDialog({ chapter: ch, mode: "intro" });
  }, [story, storyDialog, progress, panel, seenKey, outroLater]);
  // Penunjuk jalan misi: panah 3D + pilar cahaya; dipasang ulang tiap dunia dimuat. Mati sendiri saat sampai.
  const [navOn, setNavOn] = useState(false);
  const [navText, setNavText] = useState<string | null>(null);
  const navStep = story ? storyStep(story) : null;
  const navKey = navOn && navStep && story?.claim === null ? `${navStep.step}` : null;
  useEffect(() => {
    if (progress !== null) return;
    const w = worldRef.current;
    if (!w) return;
    if (!navKey || !navStep) {
      w.setNavTarget(null);
      return;
    }
    w.setNavTarget({ map: navStep.map, x: navStep.target.x, z: navStep.target.z });
    const id = window.setInterval(() => {
      const info = worldRef.current?.navInfo();
      if (!info) {
        // Sudah sampai di tujuan.
        setNavOn(false);
        setNavText(null);
        return;
      }
      setNavText(info.viaGate ? `→ Gerbang ${info.gateTo ? MAPS[info.gateTo].name : ""} · ${Math.round(info.dist)} m` : `→ Tujuan · ${Math.round(info.dist)} m`);
    }, 400);
    return () => clearInterval(id);
  }, [navKey, navStep, progress, planMap]);
  const claimStory = useCallback(() => {
    if (!online) return;
    setStoryBusy(true);
    storyClaim(online.cfg, online.character.id, roleRef.current)
      .then((r) => {
        saveStory(r.story);
        setGame((g) => (g ? { ...g, coins: r.wallet, shards: r.walletShards ?? g.shards, enh: r.walletEnh ?? g.enh, scrolls: r.walletScrolls ?? g.scrolls, cores: r.walletCores ?? g.cores, level: r.level, exp: r.levelExp, story: r.story } : g));
        gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined);
        setLoot(`Hadiah Bab ${r.chapter}!${r.exp ? ` +${r.exp.toLocaleString("id-ID")} EXP` : ""}${r.coins ? ` · +${r.coins.toLocaleString("id-ID")} koin` : ""}${r.shards ? ` · +${r.shards} Astral Diamonds` : ""}${r.cores ? ` · +${r.cores} Abyssal Core` : ""}${r.drop ? " · gear baru!" : ""}`);
        playSfx("levelup");
        setStoryDialog(null);
      })
      .catch((e: Error) => setNotice(e.message))
      .finally(() => setStoryBusy(false));
  }, [online, saveStory]);
  const talkStory = useCallback(
    (npc: "guard" | "forge") => {
      if (!online) return;
      setStoryBusy(true);
      storyTalk(online.cfg, online.character.id, npc)
        .then((st) => {
          saveStory(st);
          setStoryDialog(null);
          playSfx("click");
        })
        .catch((e: Error) => setNotice(e.message))
        .finally(() => setStoryBusy(false));
    },
    [online, saveStory],
  );
  // Penjaga Sanctuary (E): Bab 1 dimulai di sini; selain itu memberi petunjuk misi aktif.
  useEffect(() => {
  talkGuardRef.current = () => {
    if (!online) {
      setNotice("Penjaga Sanctuary: Masuk lewat Pilih Karakter untuk memulai Main Story.");
      return;
    }
    const st = story ?? parseStory(null);
    const step = storyStep(st);
    if (step && step.step === 0 && st.claim === null) {
      const ch = storyChapter(1);
      if (ch) setStoryDialog({ chapter: ch, mode: "intro", onDone: () => talkStory("guard") });
      return;
    }
    setNotice(st.done ? "Penjaga Sanctuary: Kinfolk berutang nyawa padamu, Savior of Kinfolk." : `Penjaga Sanctuary: ${step?.hint ?? "Lanjutkan perjalananmu, Pengembara."}`);
  };
  // Blacksmith (Toko Senjata): Bab 4 — tempa Eclipse Key. true = interaksi dipakai cerita (panel toko tidak dibuka).
  storyForgeRef.current = () => {
    const step = story ? storyStep(story) : null;
    if (!online || !step || step.kind !== "talk" || step.npc !== "forge" || story?.claim !== null) return false;
    talkStory("forge");
    return true;
  };
  });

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
          setGame((g) => (g ? { ...g, coins: r.wallet, shards: r.walletShards ?? g.shards, enh: r.walletEnh ?? g.enh, scrolls: r.walletScrolls ?? g.scrolls, cores: r.walletCores ?? g.cores, level: r.level, exp: r.levelExp } : g));
          if (r.story !== undefined) saveStory(r.story);
          gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined); // progres quest & gear baru
          setLoot(`+${r.coins} koin${r.enh ? ` · +${r.enh} Enhancement Shards` : ""}${r.scrolls ? ` · +${r.scrolls} Skill Scroll` : ""}${r.cores ? ` · +${r.cores} Abyssal Core` : ""}${r.level >= MAX_LEVEL && !r.leveledUp ? "" : ` · +${r.exp} EXP`}${r.party && r.party > 1 ? ` · Party ×${r.party}` : ""}`);
          playSfx("coin");
          if (r.enh || r.scrolls) window.setTimeout(() => playSfx("shard"), 160);
          if (r.drops?.length) {
            setDrops({ items: r.drops, key: Date.now() });
            window.setTimeout(() => playSfx("chest"), 300);
          }
          if (r.leveledUp && r.level > before) {
            window.setTimeout(() => playSfx("levelup"), 450);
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
  }, [online, saveStory]);
  useEffect(() => {
    if (!loot) return;
    const id = window.setTimeout(() => setLoot(null), 3500);
    return () => clearTimeout(id);
  }, [loot]);
  const exp = game?.exp ?? online?.character.exp ?? 0;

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


  // Daftar gear/chest/scroll: dipakai Merchant Market (tab Gear) & Toko Senjata (Penjual Scam).
  const gearShop =
    online && game && look ? (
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
            playSfx("coin");
          })
        }
        onChest={() =>
          run("chest", async () => {
            const r = await openChest(online.cfg, online.character.id, look.role);
            setGame((g) => (g ? { ...g, coins: r.wallet, gear: r.gear } : g));
            setLastChest(r.item);
            setDrops({ items: [r.item], key: Date.now() });
            playSfx("chest");
            worldRef.current?.emote("chest", true);
          })
        }
        scrolls={game.scrolls ?? 0}
        onScrolls={(q) =>
          run(`scroll${q}`, async () => {
            const r = await buyScrolls(online.cfg, q);
            setGame((g) => (g ? { ...g, coins: r.wallet, scrolls: r.scrolls } : g));
            setLoot(`+${q} Skill Scroll`);
          })
        }
        potions={game.potions ?? null}
        onPotions={
          game.potions
            ? (kind, q) =>
                run(`potion-${kind}${q}`, async () => {
                  const r = await buyPotions(online.cfg, kind, q);
                  setGame((g) => (g ? { ...g, coins: r.wallet, potions: r.potions } : g));
                  setLoot(`+${q} ${kind === "hp" ? "HP" : "MP"} Potion`);
                })
            : undefined
        }
      />
    ) : null;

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
      playSfx("open");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered, panel, chatOpen, profileOpen, mapOpen]);
  const getMapImage = useCallback(() => worldRef.current?.mapImage() ?? Promise.resolve(null), []);
  const getMapState = useCallback(() => worldRef.current?.mapState() ?? null, []);
  const getAltitude = useCallback(() => worldRef.current?.altitude() ?? 0, []);
  const closeMap = useCallback(() => {
    playSfx("close");
    setMapOpen(false);
  }, []);
  const openMap = useCallback(() => {
    playSfx("open");
    setMapOpen(true);
  }, []);

  // ---- Potion [1] HP / [2] MP: pulihkan di klien, kurangi stok di server.
  const potionCd = useRef<Record<keyof Potions, number>>({ hp: 0, mp: 0 });
  const getPotionCd = useCallback(() => potionCd.current, []);
  const drink = (kind: keyof Potions) => {
    if (!online || !game) return;
    const name = kind === "hp" ? "HP Potion" : "MP Potion";
    if (!game.potions) {
      setLoot(`${name} belum tersedia — jalankan SQL terbaru`);
      return;
    }
    const now = performance.now();
    if (now < potionCd.current[kind]) return;
    if (game.potions[kind] <= 0) {
      setLoot(`${name} habis — beli di Merchant Market`);
      return;
    }
    if (!worldRef.current?.combat.restore(kind, kind === "hp" ? 0.35 : 0.4)) {
      setLoot(kind === "hp" ? "HP masih penuh" : "MP masih penuh");
      return;
    }
    potionCd.current = { ...potionCd.current, [kind]: now + POTION_CD * 1000 };
    setGame((g) => (g?.potions ? { ...g, potions: { ...g.potions, [kind]: Math.max(0, g.potions[kind] - 1) } } : g));
    drinkPotion(online.cfg, kind)
      .then((p) => setGame((g) => (g ? { ...g, potions: p } : g)))
      .catch(() => gameState(online.cfg, online.character.id).then(setGame).catch(() => undefined));
  };
  const drinkRef = useRef(drink);
  useEffect(() => {
    drinkRef.current = drink;
  });
  const onPotion = useCallback((kind: keyof Potions) => drinkRef.current(kind), []);

  // ---- Potret wajah untuk bingkai HUD (render ulang saat tampilan berubah).
  const [portrait, setPortrait] = useState<string | null>(null);
  useEffect(() => {
    if (!entered || progress !== null || !displayLook) return;
    let tries = 0;
    let id = 0;
    const grab = () => {
      const url = worldRef.current?.portrait() ?? null;
      if (url) setPortrait(url);
      else if (++tries < 12) id = window.setTimeout(grab, 1200);
    };
    id = window.setTimeout(grab, 1800);
    return () => clearTimeout(id);
  }, [entered, progress, displayLook]);

  // ---- Log sistem (tab System di kotak chat): loot, level up, gear jatuh.
  const [sysLog, setSysLog] = useState<{ at: number; text: string }[]>([]);
  const pushSys = useCallback((text: string) => setSysLog((l) => [...l.slice(-29), { at: Date.now(), text }]), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- catat notifikasi loot ke log sistem
    if (loot) pushSys(loot);
  }, [loot, pushSys]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- catat level up ke log sistem
    if (levelUp) pushSys(`Naik ke Lv. ${levelUp.level}!${levelUp.ap ? ` +${levelUp.ap} AP` : ""}`);
  }, [levelUp, pushSys]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- catat gear jatuh ke log sistem
    if (drops) pushSys(`Gear didapat: ${drops.items.length} item`);
  }, [drops, pushSys]);
  const [chatTab, setChatTab] = useState<"all" | "party" | "system">("all");
  const [emoteOpen, setEmoteOpen] = useState(false);

  // ---- Menu cepat (action bar & tombol K / I / Esc).
  const [profileTab, setProfileTab] = useState<ProfileTab>("basic");
  const openProfile = useCallback((tab: ProfileTab) => {
    document.exitPointerLock?.();
    setProfileTab(tab);
    setPanel(null);
    setProfileOpen(true);
    playSfx("open");
  }, []);
  const openWardrobe = () => openProfile("costume");
  const toggleSettings = useCallback(() => {
    document.exitPointerLock?.();
    setMenuOpen((v) => !v);
    playSfx("click");
  }, []);
  // ---- Musik & suara: BGM ikut peta yang dimuat + status tempur (dikejar musuh / world boss).
  useGameAudio();
  const [musicOpen, setMusicOpen] = useState(false);
  const mapNow = plan?.map ?? "plaza";
  useEffect(() => {
    setAudioScene(mapNow);
  }, [mapNow]);
  useEffect(() => {
    if (!online) return;
    const id = window.setInterval(() => {
      const c = worldRef.current?.combat;
      if (!c) return;
      const h = c.hud();
      setCombatState(h.engaged && !h.down, !!h.target?.boss && h.target.dist < 30);
    }, 500);
    return () => {
      clearInterval(id);
      setCombatState(false, false);
    };
  }, [online]);
  const hudMenu = {
    profile: () => (profileOpen ? setProfileOpen(false) : openProfile("basic")),
    skills: () => openProfile("skills"),
    wardrobe: openWardrobe,
    settings: toggleSettings,
  };
  useEffect(() => {
    if (!entered || !online) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const busyUi = panel || chatOpen || mapOpen || realmOpen || helpOpen;
      if (e.code === "Escape") {
        if (!busyUi && !profileOpen) toggleSettings();
        return;
      }
      if (busyUi || profileOpen) return;
      if (e.code === "Digit1" || e.code === "Digit2") {
        e.preventDefault();
        drinkRef.current(e.code === "Digit1" ? "hp" : "mp");
      } else if (e.code === "KeyK") {
        e.preventDefault();
        openProfile("skills");
      } else if (e.code === "KeyI") {
        e.preventDefault();
        openProfile("costume");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered, online, panel, chatOpen, mapOpen, realmOpen, helpOpen, profileOpen, toggleSettings, openProfile]);

  // ---- Waypoint crystal: terbuka saat didatangi (disimpan per karakter), lalu bisa fast travel dari peta.
  const wpKey = `kinfolk:waypoints:${online?.character.id ?? "local"}`;
  const [unlocked, setUnlocked] = useState<string[]>(["plaza"]);
  const unlockedRef = useRef(unlocked);
  const respawnIdRef = useRef<string | null>(null);
  useEffect(() => {
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(wpKey) ?? "[]") as string[];
    } catch {
      saved = [];
    }
    const next = Array.from(new Set(["plaza", ...saved]));
    unlockedRef.current = next;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- baca waypoint tersimpan saat karakter berganti
    setUnlocked(next);
  }, [wpKey]);
  useEffect(() => {
    if (progress !== null) return;
    const id = window.setInterval(() => {
      const st = worldRef.current?.mapState();
      if (!st) return;
      // Menyentuh waypoint = simpan titik respawn (peta + waypoint ini).
      for (const w of st.waypoints) {
        if (Math.hypot(st.player.x - w.x, st.player.z - w.z) > 4.5 || respawnIdRef.current === `${st.map}:${w.id}`) continue;
        respawnIdRef.current = `${st.map}:${w.id}`;
        const rec = { map: st.map, x: w.x, z: w.z, id: w.id };
        try {
          localStorage.setItem(respawnKey, JSON.stringify(rec));
        } catch {
          // penyimpanan diblokir: tetap berlaku selama sesi ini
        }
        worldRef.current?.setRespawn(rec);
        setNotice(`Titik respawn disimpan di ${w.name}.`);
      }
      for (const w of st.waypoints) {
        if (unlockedRef.current.includes(w.id) || Math.hypot(st.player.x - w.x, st.player.z - w.z) > 6) continue;
        const next = [...unlockedRef.current, w.id];
        unlockedRef.current = next;
        setUnlocked(next);
        try {
          localStorage.setItem(wpKey, JSON.stringify(next));
        } catch {
          // penyimpanan penuh/diblokir: tetap terbuka selama sesi ini
        }
        setNotice(`Waypoint ${w.name} terbuka — fast travel lewat peta [M].`);
      }
    }, 500);
    return () => clearInterval(id);
  }, [progress, wpKey, respawnKey]);
  const travel = useCallback((w: { x: number; z: number }) => {
    worldRef.current?.teleport(w.x, w.z + 3.5, Math.PI);
    setMapOpen(false);
  }, []);

  // ---- Banner zona: muncul di tengah atas tiap masuk wilayah baru.
  const [banner, setBanner] = useState<{ title: string; sub: string; key: number } | null>(null);
  useEffect(() => {
    if (!area) return;
    const [title, sub] = area.split(" · ");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tampilkan banner saat area berganti
    setBanner({ title: title.toUpperCase(), sub: sub ?? "", key: Date.now() });
    const id = window.setTimeout(() => setBanner(null), 3400);
    return () => clearTimeout(id);
  }, [area]);

  // ---- Fog of War: kabut eksplorasi per karakter (localStorage + Supabase bila login & SQL sudah dijalankan).
  const fogKey = `kinfolk:fog:${online?.character.id ?? "local"}`;
  const [fog, setFog] = useState<FogStore | null>(null);
  /** Supabase siap menyimpan progres eksplorasi (false = SQL belum dijalankan / offline → hanya lokal). */
  const fogServerRef = useRef(false);
  const fogClaimingRef = useRef(false);
  /** Zona yang klaim hadiahnya gagal di sesi ini (dicoba lagi sesi berikutnya, tidak diulang terus). */
  const fogFailedRef = useRef(new Set<MapId>());
  useEffect(() => {
    const store = createFogStore(fogKey);
    fogServerRef.current = false;
    fogFailedRef.current = new Set();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- store kabut dibuat ulang saat karakter berganti
    setFog(store);
    if (!online) return;
    let alive = true;
    exploreGet(online.cfg, online.character.id)
      .then((r) => {
        if (!alive) return;
        store.merge(r.maps, r.claimed);
        store.persist();
        fogServerRef.current = true;
      })
      .catch(() => undefined); // SQL belum dijalankan / offline → tetap jalan dengan data lokal
    const flush = () => {
      store.persist();
      if (fogServerRef.current && store.serverDirty()) {
        store.markServerSynced();
        exploreSave(online.cfg, online.character.id, store.exportMaps()).catch(() => undefined);
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      alive = false;
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [fogKey, online]);
  const showExploreBanner = useCallback((sub: string) => {
    const key = Date.now();
    setBanner({ title: "ZONA TERJELAJAHI 100%!", sub, key });
    playSfx("levelup");
    window.setTimeout(() => setBanner((b) => (b && b.key === key ? null : b)), 4800);
  }, []);
  useEffect(() => {
    if (progress !== null || !fog) return;
    let lastLocal = 0;
    let lastServer = performance.now();
    const id = window.setInterval(() => {
      const st = worldRef.current?.mapState();
      if (!st) return;
      fog.reveal(st.map, st.player.x, st.player.z);
      const now = performance.now();
      if (now - lastLocal > 2000) {
        lastLocal = now;
        fog.persist();
      }
      if (online && fogServerRef.current && fog.serverDirty() && now - lastServer > 30000) {
        lastServer = now;
        fog.markServerSynced();
        exploreSave(online.cfg, online.character.id, fog.exportMaps()).catch(() => undefined);
      }
      // Zona terbuka ≥ 95% → tandai selesai (100%) + hadiah sekali per zona per karakter.
      const map = st.map;
      if (fog.claimed(map) || fogClaimingRef.current || fogFailedRef.current.has(map) || fog.percent(map) < FOG_COMPLETE_PCT) return;
      const name = MAPS[map].name;
      if (!online) {
        fog.markClaimed(map);
        fog.persist();
        showExploreBanner(`${name} · masuk akun untuk hadiah`);
        return;
      }
      fogClaimingRef.current = true;
      exploreClaim(online.cfg, online.character.id, map, fog.exportMaps())
        .then((r) => {
          fog.markClaimed(map);
          fog.markServerSynced();
          fog.persist();
          setGame((g) => (g ? { ...g, coins: r.wallet, shards: r.walletShards ?? g.shards } : g));
          showExploreBanner(`${name} · +5.000 Koin · +5 Astral Diamonds`);
          setLoot(`Eksplorasi ${name} selesai · +${r.coins.toLocaleString("id-ID")} koin · +${r.shards} Astral Diamonds`);
        })
        .catch((e: Error) => {
          if (/sudah diklaim/i.test(e.message)) {
            fog.markClaimed(map);
            fog.persist();
            return;
          }
          fogFailedRef.current.add(map);
          if (!fog.celebrated(map)) {
            fog.markCelebrated(map);
            fog.persist();
            showExploreBanner(`${name} · hadiah diklaim saat server siap`);
          }
          if (/SQL|belum disiapkan/i.test(e.message)) setLoot("Hadiah eksplorasi belum tersedia — jalankan SQL terbaru");
        })
        .finally(() => {
          fogClaimingRef.current = false;
        });
    }, 250);
    return () => clearInterval(id);
  }, [progress, fog, online, showExploreBanner]);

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
        aria-label="KINFOLK: Realms of the Abyss — gerakkan karakter dengan WASD dan mouse"
      />

      {/* ---------------------------------------------------------------- HUD atas */}
      {/* Kiri atas: tamu = nama & tombol kembali (pemain online memakai bingkai potret di FieldHud). */}
      {!online && (
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-2 sm:left-5 sm:top-5">
          <Link
            href="/karakter"
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/35 px-4 py-2 text-xs font-medium tracking-wide backdrop-blur-md transition hover:bg-black/50"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Ganti karakter
          </Link>
          {look && <p className="rounded-full bg-black/35 px-4 py-2 text-xs font-semibold backdrop-blur-md">{look.name.trim() || looksLabel(look)}</p>}
        </div>
      )}

      {/* Kanan atas: header channel/zona → minimap radar → quest tracker */}
      <div className="pointer-events-none absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        <ZoneHeader
          zone={(area || (plan ? MAPS[plan.map].name : "Sanctuary Plaza")).split(" · ")[0]}
          online={online ? count : null}
          onMap={() => {
            document.exitPointerLock?.();
            openMap();
          }}
          onRealm={
            entered && progress === null
              ? () => {
                  document.exitPointerLock?.();
                  setRealmOpen(true);
                }
              : null
          }
          onSettings={toggleSettings}
          settingsOpen={menuOpen}
          onMusic={() => {
            document.exitPointerLock?.();
            setMusicOpen((v) => !v);
            playSfx("click");
          }}
          musicOpen={musicOpen}
        />
        {musicOpen && <MusicPanel onClose={() => setMusicOpen(false)} />}

        {menuOpen && graphics && (
          <div role="menu" className="pointer-events-auto w-60 rounded-2xl bg-black/70 p-1.5 text-xs ring-1 ring-[#c9a24a]/40 backdrop-blur-md">
            <GameLogo sizes="240px" className="mx-auto -my-1 w-full" />
            <p className="px-3 pb-1 pt-1.5 text-[10px] uppercase tracking-[0.3em] text-amber-200/80">Grafis</p>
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
            <div className="my-1 h-px bg-white/10" />
            <Link href="/karakter" role="menuitem" className="flex items-center gap-2 rounded-xl px-3 py-2 transition hover:bg-white/10">
              <ArrowLeft className="size-3.5" aria-hidden /> Ganti karakter
            </Link>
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
        {entered && progress === null && !menuOpen && <MinimapHUD getImage={getMapImage} getState={getMapState} onOpenMap={openMap} fog={devBypass ? null : fog} />}
        {online && entered && progress === null && !panel && (
          <QuestTracker
            getState={getMapState}
            unlocked={unlocked}
            daily={game ? { title: game.quest ? (QUEST_TEXT[game.quest.quest] ?? game.quest.quest) : null, progress: game.quest?.progress ?? 0, target: game.quest?.target ?? 0, claimed: !!game.quest?.claimed } : null}
            level={level}
            exp={exp}
          />
        )}
        {online && entered && progress === null && !panel && story && (
          <StoryTracker
            story={story}
            currentMap={planMap}
            canGo={(m) => canEnterMap(m, level, devBypass)}
            onGo={(m) => travelToMap(m)}
            onClaim={claimStory}
            busy={storyBusy}
            navOn={navOn}
            navText={navText}
            onNav={() => {
              setNavOn((v) => !v);
              setNavText(null);
              playSfx("click");
            }}
          />
        )}
        {online && entered && progress === null && !panel && !menuOpen && (
          <PartyPanel
            view={party}
            myId={online.character.id}
            myMap={planMap}
            myPos={() => {
              const st = worldRef.current?.mapState();
              return st ? { x: st.player.x, z: st.player.z } : null;
            }}
            players={players}
            busy={partyBusy}
            error={partyError}
            onInvite={(target) => partyAct(() => partyInvite(online.cfg, online.character.id, target))}
            onLeave={() => partyAct(() => partyLeave(online.cfg, online.character.id))}
            onKick={(target) => partyAct(() => partyLeave(online.cfg, online.character.id, target))}
          />
        )}
        {online && entered && progress === null && !panel && bossEvent && (bossEvent.active || (bossEvent.killed && !bossEvent.claimed && bossEvent.mine >= bossEvent.max * 0.05)) && (
          <WorldBossBar
            event={bossEvent}
            here={bossHere}
            canEnter={canEnterMap(bossEvent.map as MapId, level, devBypass)}
            busy={bossBusy}
            onClaim={claimBoss}
            onGo={() => travelToMap(bossEvent.map as MapId)}
          />
        )}
        {online && devBypass && entered && progress === null && !panel && !menuOpen && (
          <GmPanel
            flying={flying}
            canFly={flyAllowed}
            onToggleFly={() => worldRef.current?.toggleFly()}
            players={players}
            onTeleport={(p) => worldRef.current?.teleport(p.x + 1.5, p.z + 1.5)}
            altitude={getAltitude}
          />
        )}
        {online && devBypass && entered && progress === null && !panel && !bossEvent?.active && (
          <button
            type="button"
            onClick={() => bossSummon(online.cfg, online.character.id).then(setBoss).catch((e: Error) => setNotice(e.message))}
            className="pointer-events-auto rounded-full bg-rose-500/70 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-400"
          >
            DEV: Panggil World Boss
          </button>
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

      {/* ---------------------------------------------------------------- Prompt zona */}
      {zone && !panel && ZoneIcon && progress === null && (
        <button
          type="button"
          onClick={() => openPanel(zone)}
          className={cn("pointer-events-auto absolute left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 py-2 pl-2 pr-4 text-sm font-medium text-black shadow-lg backdrop-blur-md transition hover:bg-white", touch ? "bottom-24" : online ? "bottom-36" : "bottom-20")}
        >
          {!touch && <kbd className="rounded-md bg-black px-2 py-0.5 text-xs font-bold text-white">E</kbd>}
          <ZoneIcon className="size-4" aria-hidden />
          {zone === "campfire" && sitting ? "Berdiri" : ZONE_LABEL[zone].text}
        </button>
      )}

      {/* ---------------------------------------------------------------- Chat & System Log (kiri bawah) */}
      {online && !panel && progress === null && (
        <div className={cn("pointer-events-none absolute left-3 flex w-[min(19rem,calc(100vw-1.5rem))] flex-col sm:left-5", touch ? "bottom-36" : "bottom-36 xl:bottom-4")}>
          <div className="pointer-events-auto rounded-t-xl bg-[linear-gradient(180deg,rgba(10,8,16,0.15),rgba(10,8,16,0.6))] pt-1">
            <div className="flex items-center gap-0.5 px-1.5" role="tablist" aria-label="Kanal chat">
              {(
                [
                  ["all", "All"],
                  ["party", "Party"],
                  ["system", "System"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={chatTab === id}
                  onClick={() => setChatTab(id)}
                  className={cn(
                    "rounded-t-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition",
                    chatTab === id ? "bg-[#c9a24a]/25 text-amber-100 ring-1 ring-inset ring-[#c9a24a]/50" : "text-white/55 hover:text-white",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <ul className="flex max-h-36 flex-col gap-0.5 overflow-y-auto border-t border-[#c9a24a]/30 px-2.5 py-1.5 text-[11.5px] leading-snug [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]" aria-live="polite">
              {chatTab === "party" ? (
                <li className="text-white/50">Belum ada party — fitur party menyusul.</li>
              ) : (
                (chatTab === "system"
                  ? sysLog.map((l) => ({ key: `s${l.at}${l.text}`, at: l.at, sys: true as const, text: l.text, name: "", me: false }))
                  : [
                      ...recent.map((m) => ({ key: `${m.at}-${m.id}`, at: m.at, sys: false as const, text: m.text, name: m.name, me: m.me })),
                      ...sysLog.slice(-4).map((l) => ({ key: `s${l.at}${l.text}`, at: l.at, sys: true as const, text: l.text, name: "", me: false })),
                    ].sort((x, y) => x.at - y.at)
                )
                  .slice(-8)
                  .map((m) => (
                    <li key={m.key} className="break-words">
                      {m.sys ? (
                        <span className="text-amber-200/90">[Sistem] {m.text}</span>
                      ) : (
                        <>
                          <b className={m.me ? "text-amber-200" : "text-sky-200"}>{m.name}:</b> <span className="text-white/90">{m.text}</span>
                        </>
                      )}
                    </li>
                  ))
              )}
              {chatTab === "system" && sysLog.length === 0 && <li className="text-white/50">Belum ada notifikasi.</li>}
            </ul>
          </div>
          <div className="pointer-events-auto relative rounded-b-xl bg-[rgba(10,8,16,0.6)] px-1.5 pb-1.5">
            {chatOpen ? (
              <form
                className="flex items-center gap-1.5"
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
                  className="min-w-0 flex-1 rounded-full bg-black/60 px-3.5 py-1.5 text-xs text-white ring-1 ring-[#c9a24a]/40 placeholder:text-white/45 focus:outline-none"
                />
                <button type="submit" aria-label="Kirim" className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-200 text-black">
                  <Send className="size-3.5" aria-hidden />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openChat}
                  className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-left text-[11px] text-white/60 ring-1 ring-white/10 hover:text-white"
                >
                  <MessageCircle className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{touch ? "Ketuk untuk chat" : "Tekan Enter untuk chat"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEmoteOpen((v) => !v)}
                  aria-expanded={emoteOpen}
                  aria-label="Emote cepat"
                  title="Emote cepat"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-black/45 text-sm ring-1 ring-[#c9a24a]/40 hover:bg-white/10"
                >
                  <Smile className="size-3.5 text-amber-200" aria-hidden />
                </button>
              </div>
            )}
            {emoteOpen && !chatOpen && (
              <div className="absolute bottom-full right-0 mb-1 flex flex-wrap justify-end gap-1 rounded-xl bg-black/70 p-1.5 ring-1 ring-[#c9a24a]/40 backdrop-blur-md">
                {EMOTES.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => {
                      worldRef.current?.emote(e.id);
                      setSitting(e.id === "sit");
                      setEmoteOpen(false);
                    }}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/20"
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            )}
          </div>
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
            error={panelError}
            onClose={closePanel}
            gearTab={gearShop ?? undefined}
            costumeTab={
              game.costumes ? (
                <CostumeBoutique
                  base={look}
                  coins={game.coins}
                  owned={ownedCostumes}
                  busy={busy}
                  tryOn={tryOn}
                  onTry={setTryOn}
                  onBuy={(id) =>
                    run(`costume-${id}`, async () => {
                      const r = await buyCostume(online.cfg, online.character.id, id);
                      setGame((g) => (g ? { ...g, coins: r.wallet, costumes: r.costumes } : g));
                      setLoot(`Kostum dibeli · pakai di Profil → Costume [I]`);
                    })
                  }
                />
              ) : (
                <p className="text-sm text-white/70">Costume Boutique belum aktif — jalankan SQL terbaru (rpg-dunia.sql).</p>
              )
            }
          />
        ) : (
          <PanelShell title="Merchant Market" icon={<ShoppingBag className="size-4" aria-hidden />} onClose={closePanel}>
            {online ? <p className="text-sm text-white/75">{notice ?? "Memuat toko…"}</p> : needAccount}
          </PanelShell>
        ))}
      {panel === "forge" && (
        <PanelShell title="Penjual Scam · Toko Senjata" icon={<Hammer className="size-4" aria-hidden />} onClose={closePanel} wide>
          {gearShop ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-xs text-amber-100/90">
                <p>&ldquo;Semua barang asli, garansi 1 detik. Mau enhance? Bawa gear-mu ke sini.&rdquo;</p>
                <button
                  type="button"
                  onClick={() => {
                    closePanel();
                    setProfileOpen(true);
                  }}
                  className="shrink-0 rounded-full border border-amber-300/40 px-3 py-1.5 font-semibold text-amber-200 transition hover:bg-amber-300/15"
                >
                  Enhance Gear
                </button>
              </div>
              {gearShop}
            </div>
          ) : (
            <p className="text-sm text-white/75">{online ? (notice ?? "Memuat toko…") : needAccount}</p>
          )}
        </PanelShell>
      )}
      {panel === "wardrobe" && look && (
        <WardrobePanel
          original={look}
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
                <b className="text-white">Sanctuary Plaza</b>: pusat kotanya zona aman, padang di sekelilingnya berisi monster pemula (Lv. 1–4) untuk pemain baru. Lewat gerbang portal di tepinya kamu masuk ke 5 dunia monster berjenjang: <b className="text-emerald-200">Whispering Woods</b> (Lv. 5–15), <b className="text-orange-200">Shattered Ruins</b> (Lv. 16–30), <b className="text-cyan-200">Frostpeak Glacier</b> (Lv. 31–45), <b className="text-orange-300">Ignis Caldera</b> (Lv. 46–55) & <b className="text-rose-300">Abyssal Demon Realm</b> (Lv. 56–60+, tempat Demon Overlord World Boss yang menjatuhkan Abyssal Core untuk enhance gear MYTHIC). Tiap dunia butuh level minimal untuk dimasuki. Sentuh waypoint crystal di tiap dunia untuk membuka fast travel di peta [M].
              </p>
              <p>
                <b className="text-sky-200">Party (maks 4)</b>: undang pemain di peta yang sama lewat panel Party (kanan). EXP & koin tiap kill dibagi rata + bonus 10% per anggota ke anggota dalam 40 m (peta sama, hidup, selisih level ≤ 15). Drop gear & material tetap milik pembunuh.{" "}
                <b className="text-rose-300">World Boss</b>: Demon Overlord muncul di Abyssal Demon Realm tiap hari 12.00 & 20.00 WIB (30 menit) dengan HP bersama semua pemain. Sumbang ≥ 5% HP-nya → hadiah penuh (3.000 koin, 8.000 EXP, 3 Abyssal Core, 30 Enhancement Shards, 2 Skill Scroll, gear SSR).
              </p>
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.3em] text-silver-500">Kontrol</p>
                <ul className="space-y-0.5 text-[11px] text-silver-300">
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
                {Object.entries(FOES)
                  .filter(([, f]) => f.map)
                  .map(([id, f]) => (
                  <li key={id} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2">
                    <span>
                      <b className="text-white">{f.name}</b> <span className="text-silver-400">· Lv. {f.lv}{f.boss === "world" ? " · World Boss" : f.boss === "mini" ? " · Mini-Boss" : ""} · {MAPS[f.map as MapId]?.name}</span>
                    </span>
                    <span className="text-amber-200">
                      +{f.coins} koin <span className="text-sky-200">+{f.exp} EXP</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-silver-500">Lingkaran/garis merah di tanah = serangan musuh, segera dodge. HP pulih sendiri saat tidak bertarung. Mana pulih pelan (lebih cepat di luar pertarungan) dan terisi tiap serangan dasar yang kena; biaya mana skill naik sesuai level karakter & level skill.</p>
            </div>
          ) : (
            needAccount
          )}
        </PanelShell>
      )}

      {/* ---------------------------------------------------------------- HUD pertarungan */}
      {online && look && !panel && progress === null && <FieldHud
          getCombat={getCombat}
          name={online.character.name}
          level={level}
          exp={exp}
          touch={touch}
          portrait={portrait}
          unspent={unspent}
          wallet={game ? { coins: game.coins, shards: game.shards ?? null, enh: game.enh ?? null, scrolls: game.scrolls ?? null } : null}
          potions={game?.potions ?? null}
          getPotionCd={getPotionCd}
          onPotion={onPotion}
          menu={hudMenu}
        />}
      {levelUp && <LevelUpBanner key={levelUp.key} level={levelUp.level} newTitle={levelUp.newTitle} ap={levelUp.ap} onDone={() => setLevelUp(null)} />}
      {profileOpen && online && look && (
        <CharacterProfileMenu
          account={online.cfg}
          current={{ id: online.character.id, slot: online.character.slot, name: online.character.name, config: look, level, exp, alloc, build, gear: game ? gearItems : null }}
          coins={game?.coins ?? null}
          shards={game?.shards ?? null}
          enh={game?.enh ?? (game ? 0 : null)}
          cores={game?.cores ?? null}
          onGearUpdate={(id, gear, wallet) => {
            if (id !== online.character.id) {
              if (wallet.coins !== undefined || wallet.enh !== undefined) setGame((g) => (g ? { ...g, coins: wallet.coins ?? g.coins, enh: wallet.enh ?? g.enh, cores: wallet.cores ?? g.cores } : g));
              return;
            }
            setGame((g) => (g ? { ...g, gear, coins: wallet.coins ?? g.coins, enh: wallet.enh ?? g.enh, cores: wallet.cores ?? g.cores } : g));
          }}
          onClose={() => {
            playSfx("close");
            setProfileOpen(false);
          }}
          onSaveAlloc={async (id, next) => {
            const r = await assignStats(online.cfg, id, next);
            if (id === online.character.id) setAllocSaved(parseAlloc(r.alloc));
          }}
          onSaveBuild={async (id, next) => {
            const saved = parseBuild(await setSkills(online.cfg, id, next));
            if (id === online.character.id) setBuildSaved(saved);
            return saved;
          }}
          scrolls={game?.scrolls ?? (game ? 0 : null)}
          onUpgradeSkill={async (id, skill) => {
            const r = await upgradeSkill(online.cfg, id, skill);
            const saved = parseBuild(r.build);
            if (id === online.character.id) setBuildSaved(saved);
            setGame((g) => (g ? { ...g, coins: r.wallet, scrolls: r.scrolls } : g));
            return saved;
          }}
          initialTab={profileTab}
          costume={shownCostume}
          costumeTab={
            game?.costumes ? (
              <CostumeWardrobe
                base={look}
                owned={ownedCostumes}
                state={costumeState}
                saving={busy === "costume"}
                error={panelError}
                onChange={(next) =>
                  run("costume", async () => {
                    const r = await saveCostume(online.cfg, online.character.id, next);
                    const saved = parseCostume(r);
                    setCostumeSaved(saved);
                    setGame((g) => (g ? { ...g, costume: r } : g));
                  })
                }
              />
            ) : (
              <p className="arise-panel p-4 text-sm text-white/70">Costume belum aktif — jalankan SQL terbaru (rpg-dunia.sql).</p>
            )
          }
        />
      )}
      {banner && entered && (
        <div key={banner.key} className="zone-banner pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4">
          {(() => {
            // Banner kartu elegan (bukan teks raksasa di atas medan): aman = emas, zona monster = merah.
            const safe = /aman/i.test(banner.sub);
            const Icon = safe ? Castle : Swords;
            return (
              <div
                className={cn(
                  "flex items-center gap-3 rounded-2xl border px-4 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur-md",
                  safe ? "border-amber-300/45 bg-[rgba(22,16,8,0.66)]" : "border-rose-400/45 bg-[rgba(28,8,12,0.66)]",
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl border", safe ? "border-amber-300/50 bg-amber-300/15 text-amber-200" : "border-rose-400/50 bg-rose-500/15 text-rose-200")}>
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <div className="text-left">
                  <p className="font-display text-sm font-semibold tracking-[0.22em] text-white sm:text-base">{banner.title}</p>
                  {banner.sub && <p className={cn("mt-0.5 text-[10px] font-semibold uppercase tracking-[0.28em]", safe ? "text-amber-200/90" : "text-rose-200/90")}>{banner.sub}</p>}
                </div>
              </div>
            );
          })()}
        </div>
      )}
      {realmOpen && plan && <RealmMap current={plan.map} level={online ? level : 1} bypass={devBypass} onTravel={travelToMap} onClose={() => setRealmOpen(false)} />}
      {storyDialog && (
        <StoryDialog
          key={`${storyDialog.chapter.chapter}-${storyDialog.mode}`}
          chapter={storyDialog.chapter}
          mode={storyDialog.mode}
          busy={storyBusy}
          onDone={() => {
            if (storyDialog.onDone) return storyDialog.onDone();
            if (storyDialog.mode === "outro") setOutroLater((l) => [...l, storyDialog.chapter.chapter]);
            setStoryDialog(null);
          }}
          onClaim={storyDialog.mode === "outro" ? claimStory : undefined}
        />
      )}
      {online && <PartyInvites view={party} busy={partyBusy} onRespond={(inv, ok) => partyAct(() => partyRespond(online.cfg, online.character.id, inv, ok))} />}
      {lockAlert && (
        <div key={lockAlert.key} className="pointer-events-none fixed inset-x-0 top-[22%] z-[94] flex justify-center px-4">
          <p className="rounded-xl border border-red-400/70 bg-red-950/85 px-5 py-2.5 text-center text-sm font-bold text-red-100 shadow-[0_0_30px_rgba(239,68,68,0.45)] backdrop-blur-md sm:text-base">
            ⛔ {lockAlert.text}
          </p>
        </div>
      )}
      {mapOpen && <WorldMap getImage={getMapImage} getState={getMapState} onClose={closeMap} unlocked={devBypass ? WAYPOINTS.map((w) => w.id) : unlocked} onTravel={travel} fog={devBypass ? null : fog} onTeleportAt={
            devBypass
              ? (x, z) => {
                  worldRef.current?.teleport(x, z);
                  setMapOpen(false);
                }
              : undefined
          } />}
      {drops && <GearDropPopup key={drops.key} items={drops.items} onDone={() => setDrops(null)} />}
      {loot && (
        <p className="pointer-events-none absolute left-1/2 top-40 -translate-x-1/2 rounded-full bg-[rgba(12,14,24,0.6)] px-4 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-inset ring-white/15 backdrop-blur-md sm:top-32">{loot}</p>
      )}

      {/* ---------------------------------------------------------------- Petunjuk kontrol: tombol [?] → modal */}
      {!touch && !panel && (
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="Panduan kontrol"
          title="Panduan kontrol"
          className={`absolute right-5 grid size-7 place-items-center rounded-full bg-[rgba(12,14,24,0.6)] text-xs font-bold text-white/85 ring-1 ring-inset ring-white/20 backdrop-blur-md transition hover:bg-white/15 bottom-5`}
        >
          ?
        </button>
      )}
      {helpOpen && <ControlsHelp online={!!online} role={look?.role ?? null} onClose={() => setHelpOpen(false)} />}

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
            {flyAllowed && flying && (
              <>
                {([1, -1] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      worldRef.current?.setFlyLift(v);
                    }}
                    onTouchEnd={() => worldRef.current?.setFlyLift(0)}
                    onTouchCancel={() => worldRef.current?.setFlyLift(0)}
                    className="size-12 rounded-full bg-sky-300/80 text-[11px] font-bold text-black active:bg-sky-200"
                  >
                    {v > 0 ? "Naik" : "Turun"}
                  </button>
                ))}
              </>
            )}
            {flyAllowed && (
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  worldRef.current?.toggleFly();
                }}
                className={cn("size-12 rounded-full text-[11px] font-bold backdrop-blur-md", flying ? "bg-rose-400/80 text-black" : "bg-sky-400/70 text-black")}
              >
                {flying ? "Turun ↓" : "Fly"}
              </button>
            )}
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

/** Modal panduan kontrol (dibuka lewat tombol [?]). Esc / klik luar = tutup. */
function ControlsHelp({ online, role, onClose }: { online: boolean; role: string | null; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const rows: [string, string][] = [
    ["Seret mouse", "Putar kamera · roda = zoom"],
    ["W A S D", "Jalan"],
    ["Shift", "Lari / dash renang"],
    ["Spasi", "Lompat"],
    ["E", "Interaksi"],
    ["V", "Sudut pandang orang pertama"],
    ["M", "Peta dunia"],
    ["Enter", "Chat"],
    ...(online
      ? ([
          ["Klik kiri", role === "ranged" ? "Serang · tahan = ngeker" : "Serang (ke arah kursor)"],
          ["F / klik kanan", "Dodge"],
          ["E · R · Q", "Skill & Ultimate (atur di Profil)"],
          ["C", "Profil, gear & skill tree"],
          ["K", "Skill tree"],
          ["I", "Lemari / wardrobe"],
          ["1 · 2", "HP Potion · MP Potion"],
          ["Esc", "Pengaturan"],
        ] as [string, string][])
      : []),
  ];
  return (
    <div className="absolute inset-0 z-[70] grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Panduan kontrol"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[rgba(12,14,24,0.92)] p-5 text-white shadow-2xl ring-1 ring-inset ring-white/15"
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-bold tracking-[0.2em]">PANDUAN KONTROL</p>
          <button type="button" onClick={onClose} className="rounded-full px-2 text-white/70 hover:bg-white/10" aria-label="Tutup">
            ✕
          </button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white ring-1 ring-inset ring-white/15">{k}</kbd>
              </dt>
              <dd className="self-center text-white/75">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
