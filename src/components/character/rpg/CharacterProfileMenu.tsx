"use client";

// Menu Profil Karakter (tombol C / ikon profil di HUD): stat pentagon + AP, skill, Blessing Stones,
// karakter 3D yang bisa diputar, pindah slot 01|02|03, Total Power, gelar & gear.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ChevronLeft,
  Coins,
  Feather,
  Gem,
  HelpCircle,
  Loader2,
  Lock,
  Sparkles,
  X,
} from "lucide-react";
import { listSlots, type AccountConfig, type GameCharacter } from "@/lib/character/account";
import { clampLevel, decodeConfig, getLevelTitle, MAX_LEVEL, type CharacterConfig } from "@/lib/character/config";
import {
  ATTRS,
  BLESSING_STONES,
  combatProfile,
  parseAlloc,
  ROLE_NAMES,
  totalAP,
  unspentAP,
  type Alloc,
  type AttrId,
} from "@/lib/character/progression";
import { freeSP, loadoutFor, parseBuild, totalSP, type SkillBuild } from "@/lib/character/skills";
import { LoadoutStrip, SkillTreePanel } from "./SkillTreePanel";
import { GearCard, GearDrawer } from "./GearPanel";
import { equippedBySlot, fmt, GEAR_SLOTS, gearLook, gearTotals, parseGear, type GearItem, type GearLook, type GearSlot } from "@/lib/character/gear";
import { costumeConfig, type CostumeLook } from "@/lib/character/costumes";
import { playSfx } from "@/lib/character/audio";
import { enhanceGear, equipGear, gameState } from "@/lib/character/account";
import type { Stage } from "@/lib/character/scene";
import { ExpBar, LevelName, TitleBadge } from "./LevelTitle";
import { AssignStatPointsModal } from "./AssignStatPointsModal";
import { cn } from "@/lib/format";

export interface ProfileCharacter {
  id: number | null;
  slot: number;
  name: string;
  config: CharacterConfig;
  level: number;
  exp: number;
  alloc: Alloc;
  build: SkillBuild;
  /** Inventory gear (null = belum dimuat). */
  gear: GearItem[] | null;
}

export type ProfileTab = "basic" | "skills" | "costume";
type Tab = ProfileTab;

export function CharacterProfileMenu({
  account,
  current,
  coins,
  shards,
  enh,
  cores = null,
  onClose,
  onSaveAlloc,
  onSaveBuild,
  onUpgradeSkill,
  scrolls = null,
  onGearUpdate,
  initialTab,
  costumeTab,
  costume = null,
}: {
  account: AccountConfig | null;
  /** Karakter yang sedang dimainkan (data terbaru dari dunia). */
  current: ProfileCharacter;
  coins: number | null;
  shards: number | null;
  /** Enhancement Shards. */
  enh: number | null;
  cores?: number | null;
  onClose: () => void;
  /** Gear / saldo berubah (enhance, pasang) — perbarui state dunia bila karakter yang dimainkan. */
  onGearUpdate: (characterId: number, gear: unknown, wallet: { coins?: number; enh?: number; cores?: number }) => void;
  /** Simpan alokasi AP karakter `id` ke server. */
  onSaveAlloc: (id: number, alloc: Alloc) => Promise<void>;
  /** Simpan skill build karakter `id` ke server; mengembalikan build yang tersimpan. */
  onSaveBuild: (id: number, build: SkillBuild) => Promise<SkillBuild>;
  /** Naikkan level skill karakter `id`; mengembalikan build terbaru. */
  onUpgradeSkill?: (id: number, skill: string) => Promise<SkillBuild>;
  /** Skill Scroll di dompet akun. */
  scrolls?: number | null;
  /** Tab yang dibuka pertama (K = langsung ke Skill Tree). */
  initialTab?: ProfileTab;
  /** Isi tab Costume (wardrobe kostum karakter yang dimainkan). */
  costumeTab?: React.ReactNode;
  /** Kostum yang terlihat pada karakter yang dimainkan (showcase 3D). */
  costume?: CostumeLook | null;
}) {
  const [roster, setRoster] = useState<GameCharacter[] | null>(null);
  const [viewSlot, setViewSlot] = useState(current.slot);
  const [tab, setTab] = useState<Tab>(initialTab ?? "basic");
  const [assignOpen, setAssignOpen] = useState(false);
  const [help, setHelp] = useState(false);
  /** Alokasi slot lain yang baru disimpan di menu ini (sebelum roster dimuat ulang). */
  const [savedOther, setSavedOther] = useState<Record<number, Alloc>>({});
  const [savedBuilds, setSavedBuilds] = useState<Record<number, SkillBuild>>({});
  /** Gear slot lain (dimuat saat dilihat). */
  const [otherGear, setOtherGear] = useState<Record<number, GearItem[]>>({});
  const [drawer, setDrawer] = useState<GearSlot | null>(null);

  useEffect(() => {
    if (!account) return;
    let alive = true;
    listSlots(account)
      .then((list) => alive && setRoster(list))
      .catch(() => alive && setRoster([]));
    return () => {
      alive = false;
    };
  }, [account]);

  // Slot yang sedang dilihat: karakter aktif memakai data langsung dari dunia.
  const viewed: ProfileCharacter | null = useMemo(() => {
    if (viewSlot === current.slot) return current;
    const row = roster?.find((r) => r.slot === viewSlot);
    const cfg = row && decodeConfig(row.code);
    if (!row || !cfg) return null;
    return {
      id: row.id,
      slot: row.slot,
      name: row.name,
      config: { ...cfg, name: row.name },
      level: clampLevel(row.level ?? 1),
      exp: row.exp ?? 0,
      alloc: savedOther[row.id] ?? parseAlloc(row.stat_alloc),
      build: savedBuilds[row.id] ?? parseBuild(row.skill_build),
      gear: otherGear[row.id] ?? null,
    };
  }, [viewSlot, current, roster, savedOther, savedBuilds, otherGear]);

  // Muat gear slot lain sekali saat dilihat.
  const needGearFor = viewed && viewed.id !== null && viewed.gear === null && viewed.slot !== current.slot ? viewed.id : null;
  useEffect(() => {
    if (!account || needGearFor === null) return;
    let alive = true;
    gameState(account, needGearFor)
      .then((st) => alive && setOtherGear((m) => ({ ...m, [needGearFor]: parseGear(st.gear) })))
      .catch(() => alive && setOtherGear((m) => ({ ...m, [needGearFor]: [] })));
    return () => {
      alive = false;
    };
  }, [account, needGearFor]);

  const view = viewed ?? current;
  const gearList = view.gear ?? [];
  const totals = useMemo(() => gearTotals(view.gear ?? [], view.config.role), [view.gear, view.config.role]);
  const profile = useMemo(() => combatProfile(view.config, view.level, view.alloc, totals), [view, totals]);
  const equipped = equippedBySlot(gearList);
  const isCurrent = viewSlot === current.slot;
  const showConfig = useMemo(() => (isCurrent ? costumeConfig(view.config, costume) : view.config), [isCurrent, view.config, costume]);
  const look = useMemo<GearLook>(() => ({ ...gearLook(view.gear ?? [], view.config.role), costume: isCurrent ? costume : null, costumeFem: view.config.gender === "f" }), [view.gear, view.config.role, view.config.gender, isCurrent, costume]);
  const unspent = unspentAP(view.level, view.alloc);
  const role = view.config.role;
  const roleName = ROLE_NAMES[role];
  const loadout = loadoutFor(view.build, role);
  const sp = freeSP(view.build, role, view.level);
  const title = getLevelTitle(view.level);

  // Esc menutup menu (modal menangani Esc-nya sendiri lebih dulu).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !assignOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, assignOpen]);

  const slots = [1, 2, 3].map((slot) => ({
    slot,
    filled: slot === current.slot || !!roster?.some((r) => r.slot === slot),
  }));

  return (
    <div className="arise-bg fixed inset-0 z-[90] flex flex-col overflow-hidden text-white" role="dialog" aria-modal="true" aria-label="Profil karakter">
      {/* ------------------------------------------------------------ Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={onClose} className="inline-flex min-w-0 items-center gap-1 rounded-md px-2 py-1.5 text-base font-semibold tracking-wide transition hover:bg-white/10 sm:text-lg">
            <ChevronLeft className="size-5 shrink-0" aria-hidden />
            <span className="truncate">{view.name}</span>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setHelp((v) => !v)}
              aria-expanded={help}
              aria-label="Info profil"
              className="grid size-8 place-items-center rounded-full border border-white/20 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <HelpCircle className="size-4" aria-hidden />
            </button>
            {help && (
              <div className="arise-panel absolute left-0 top-10 z-20 w-[min(22rem,calc(100vw-2rem))] p-4 text-xs leading-relaxed text-white/85">
                <p className="mb-2 font-bold tracking-wide text-amber-300">Attribute Points (AP)</p>
                <p>
                  Tiap naik level kamu dapat AP: <b>Lv 2–20 +3</b>, <b>Lv 21–40 +4</b>, <b>Lv 41–60 +5</b> (total {totalAP(MAX_LEVEL)} di Lv 60). Tekan tombol <b>↑</b> di tengah
                  pentagon untuk membaginya. Poin bisa diatur ulang kapan saja.
                </p>
                <ul className="mt-2 space-y-0.5 text-white/75">
                  {ATTRS.map((a) => (
                    <li key={a.id}>
                      <b className="text-amber-200">{a.name}</b> · {a.affects}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-white/60">
                  Stat dasar naik eksponensial tiap level & dikali gelar (×1.0 → ×4.0 di Kinfolk Mythic). Gear (Common/R/SR/SSR) didapat dari bos zona monster, Merchant Market &
                  Mystery Chest, lalu di-enhance sampai Lv. 20 pakai Koin + Enhancement Shards. Blessing Stones aktif di Lv 15/30/45/60.
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {shards !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-fuchsia-300/25 bg-fuchsia-400/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-fuchsia-100" title="Shards">
              <Gem className="size-3.5 text-fuchsia-300" aria-hidden /> {fmt(shards)}
            </span>
          )}
          {enh !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-cyan-300/25 bg-cyan-400/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-cyan-100" title="Enhancement Shards">
              <Sparkles className="size-3.5 text-cyan-300" aria-hidden /> {fmt(enh)}
            </span>
          )}
          {coins !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-amber-300/25 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-100" title="Koin">
              <Coins className="size-3.5 text-amber-300" aria-hidden /> {fmt(coins)}
            </span>
          )}
          <button type="button" onClick={onClose} aria-label="Tutup profil" className="grid size-9 place-items-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      {/* ------------------------------------------------------------ Isi */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-3 pb-4 sm:px-6 lg:grid-cols-[minmax(17rem,22rem)_1fr_minmax(18rem,24rem)] lg:overflow-hidden">
        {/* ---- Kiri: pentagon, skill, blessing */}
        <section className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <div className="arise-panel p-4">
            <PanelTitle>Stats</PanelTitle>
            <StatPentagon attrs={profile.attrs} unspent={unspent} onAssign={() => setAssignOpen(true)} />
          </div>

          <div className="arise-panel p-4">
            <PanelTitle>Skills</PanelTitle>
            <LoadoutStrip loadout={loadout} onPick={() => setTab("skills")} />
            <button
              type="button"
              onClick={() => setTab("skills")}
              className={cn("mt-3 w-full rounded-sm px-2 py-1.5 text-[11px] font-semibold transition", sp > 0 ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/40 hover:bg-amber-400/25" : "bg-white/5 text-white/60 hover:bg-white/10")}
            >
              {sp > 0 ? `${sp} SP belum dipakai · buka Skill Tree` : `Skill Tree · SP ${totalSP(view.level) + view.build.bonusSP} total (+1 tiap 5 level)`}
            </button>
          </div>

          <div className="arise-panel p-4">
            <PanelTitle>Blessing Stones</PanelTitle>
            <div className="grid grid-cols-4 gap-2">
              {BLESSING_STONES.map((b) => {
                const on = view.level >= b.unlock;
                return (
                  <div key={b.unlock} className="flex flex-col items-center gap-1 text-center" title={`${b.name}: ${b.effect}${on ? "" : ` (terbuka di Lv. ${b.unlock})`}`}>
                    <span
                      className="arise-hex grid size-14 place-items-center"
                      style={{ background: on ? `radial-gradient(circle at 50% 40%, ${b.color}cc, ${b.color}33 60%, rgba(10,16,32,0.9))` : "rgba(255,255,255,0.05)", filter: on ? `drop-shadow(0 0 8px ${b.color}88)` : undefined }}
                    >
                      {on ? <Gem className="size-5 text-white drop-shadow" aria-hidden /> : <Lock className="size-4 text-white/45" aria-hidden />}
                    </span>
                    <span className={cn("text-[10px] font-semibold", on ? "text-white/85" : "text-white/40")}>{on ? b.effect : `Lv. ${b.unlock}`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---- Tengah: karakter 3D + pindah slot */}
        <section className="relative order-first flex min-h-[26rem] flex-col items-center lg:order-none lg:min-h-0">
          <Showcase config={showConfig} gear={look} />
          <div className="relative z-10 -mt-2 mb-1 flex items-center gap-0 overflow-hidden rounded-sm border border-sky-300/25 bg-black/40 backdrop-blur" role="tablist" aria-label="Slot karakter">
            {slots.map((s, i) => (
              <button
                key={s.slot}
                type="button"
                role="tab"
                aria-selected={viewSlot === s.slot}
                disabled={!s.filled}
                onClick={() => setViewSlot(s.slot)}
                className={cn(
                  "w-16 py-2 text-sm font-bold tabular-nums tracking-[0.2em] transition disabled:cursor-not-allowed disabled:text-white/25",
                  i > 0 && "border-l border-sky-300/20",
                  viewSlot === s.slot ? "bg-sky-400/25 text-white shadow-[inset_0_-2px_0_#7dd3fc]" : "text-white/70 hover:bg-white/10",
                )}
              >
                {String(s.slot).padStart(2, "0")}
              </button>
            ))}
          </div>
          {viewSlot !== current.slot && <p className="text-[11px] text-white/55">Melihat slot lain — karakter yang dimainkan tetap {current.name}.</p>}
        </section>

        {/* ---- Kanan: identitas, power, gear / skill detail */}
        <section className="flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pl-1">
          {tab === "costume" && costumeTab ? (
            isCurrent ? (
              costumeTab
            ) : (
              <p className="arise-panel p-4 text-sm text-white/70">Costume hanya bisa diatur untuk karakter yang sedang dimainkan.</p>
            )
          ) : tab === "basic" ? (
            <>
              <div className="arise-panel p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sky-200/70">
                  {roleName.name} · {roleName.alt}
                </p>
                <LevelName level={view.level} name={view.name} className="mt-1 text-xl" />
                <p className="mt-1 text-sm text-white/70">
                  Lv. <b className="text-white">{view.level}</b> / {MAX_LEVEL}
                </p>
                <ExpBar level={view.level} exp={view.exp} className="mt-2" />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <TitleBadge level={view.level} size="md" />
                  <span className="text-[11px] text-white/55">{title.bonusLabel}</span>
                </div>
              </div>

              <div className="arise-panel p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/55">Total Power</p>
                <p className="arise-power font-display text-4xl font-bold tabular-nums sm:text-5xl">{fmt(profile.power)}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <PowerStat label="HP" value={profile.hp} color="#4ade80" />
                  <PowerStat label={role === "mage" ? "Magic" : "Attack"} value={profile.atk} color="#f87171" />
                  <PowerStat label="Defense" value={profile.def} color="#60a5fa" />
                </dl>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-white/70">
                  <MiniStat label="MP" value={fmt(profile.mp)} />
                  <MiniStat label="Crit Rate" value={pct(profile.critRate)} />
                  <MiniStat label="Crit Damage" value={pct(1 + profile.critDmg)} />
                  <MiniStat label="Precision" value={pct(profile.precision)} />
                  <MiniStat label="Cooldown Red." value={pct(profile.cdr)} />
                  <MiniStat label="SPD" value={String(profile.spd)} />
                  {profile.skillDmg > 0 && <MiniStat label="Skill Damage" value={`+${pct(profile.skillDmg)}`} />}
                  {profile.lifesteal > 0 && <MiniStat label="Lifesteal" value={pct(profile.lifesteal)} />}
                </dl>
              </div>

              <div className="flex flex-col gap-2">
                {GEAR_SLOTS.map((sl) => (
                  <GearCard key={sl} slot={sl} item={equipped[sl]} onOpen={() => setDrawer(sl)} />
                ))}
                {view.gear === null && view.id !== null && <p className="text-[11px] text-white/45">Memuat gear…</p>}
              </div>
            </>
          ) : (
            <>
              <SkillTreePanel
                key={view.slot}
                role={role}
                level={view.level}
                build={view.build}
                cdr={profile.cdr}
                readOnly={view.id === null}
                coins={coins}
                scrolls={scrolls}
                onChange={async (next) => {
                  if (view.id === null) return;
                  const saved = await onSaveBuild(view.id, next);
                  if (view.slot !== current.slot) setSavedBuilds((m) => ({ ...m, [view.id as number]: saved }));
                }}
                onUpgrade={
                  onUpgradeSkill
                    ? async (skill) => {
                        if (view.id === null) return;
                        const saved = await onUpgradeSkill(view.id, skill);
                        if (view.slot !== current.slot) setSavedBuilds((m) => ({ ...m, [view.id as number]: saved }));
                      }
                    : undefined
                }
              />
              <p className="text-[11px] text-white/50">Klik kiri = serangan dasar · F / klik kanan = dodge{role === "ranged" ? " · tahan klik kiri = ngeker" : ""}</p>
            </>
          )}

          {/* Sub-tab (rata kiri) */}
          <div className="mt-auto flex justify-start gap-1 pt-1" role="tablist" aria-label="Tampilan profil">
            <SubTab active={tab === "basic"} onClick={() => setTab("basic")}>
              Basic
            </SubTab>
            <SubTab active={tab === "skills"} onClick={() => setTab("skills")}>
              Skills
            </SubTab>
            {costumeTab && (
              <SubTab active={tab === "costume"} onClick={() => setTab("costume")}>
                <Feather className="size-3.5" aria-hidden /> Costume
              </SubTab>
            )}
          </div>
        </section>
      </div>

      {assignOpen && (
        <AssignStatPointsModal
          key={`${view.slot}-${view.level}`}
          config={view.config}
          level={view.level}
          saved={view.alloc}
          gear={totals}
          readOnly={view.id === null}
          onClose={() => setAssignOpen(false)}
          onConfirm={async (alloc) => {
            if (view.id === null) return;
            await onSaveAlloc(view.id, alloc);
            if (view.slot !== current.slot) setSavedOther((m) => ({ ...m, [view.id as number]: alloc }));
          }}
        />
      )}
      {drawer && (
        <GearDrawer
          key={`${view.slot}-${drawer}`}
          slot={drawer}
          role={role}
          items={gearList}
          coins={coins}
          enh={enh}
          cores={cores}
          readOnly={view.id === null || !account}
          onClose={() => setDrawer(null)}
          onEquip={async (gearId) => {
            if (view.id === null || !account) return;
            const r = await equipGear(account, view.id, gearId, drawer);
            const list = parseGear(r.gear);
            if (view.slot !== current.slot) setOtherGear((m) => ({ ...m, [view.id as number]: list }));
            onGearUpdate(view.id, r.gear, {});
          }}
          onEnhance={async (gearId) => {
            if (view.id === null || !account) return;
            const before = (view.gear ?? []).find((g) => g.id === gearId)?.level ?? 0;
            const r = await enhanceGear(account, gearId);
            const list = parseGear(r.gear);
            playSfx((list.find((g) => g.id === gearId)?.level ?? 0) > before ? "enhance" : "fail");
            if (view.slot !== current.slot) setOtherGear((m) => ({ ...m, [view.id as number]: list }));
            onGearUpdate(view.id, r.gear, { coins: r.wallet, enh: r.enh, cores: r.cores });
          }}
        />
      )}
    </div>
  );
}

const pct = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, "")}%`;

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-sky-100/85">
      <span className="h-3 w-0.5 bg-sky-300 shadow-[0_0_8px_#7dd3fc]" aria-hidden />
      {children}
    </h3>
  );
}

function PowerStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-sm border border-white/10 bg-white/[0.03] px-2 py-2">
      <dt className="text-[10px] uppercase tracking-[0.2em] text-white/55">{label}</dt>
      <dd className="text-lg font-bold tabular-nums" style={{ color }}>
        {fmt(value)}
      </dd>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/[0.06] py-0.5">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums text-white">{value}</dd>
    </div>
  );
}

function SubTab({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "arise-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold tracking-[0.15em] transition disabled:cursor-not-allowed disabled:opacity-35",
        active ? "border-sky-300/70 bg-sky-400/25 text-white shadow-[0_0_14px_rgba(56,189,248,0.35)]" : "border-white/15 bg-black/30 text-white/75 hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ Pentagon stat
/** Urutan sudut searah jarum jam dari atas: Strength, Agility, Perception, Intelligence, Vitality. */
const PENTA_ORDER: AttrId[] = ["str", "agi", "per", "int", "vit"];

function StatPentagon({ attrs, unspent, onAssign }: { attrs: Alloc; unspent: number; onAssign: () => void }) {
  const S = 260;
  const c = S / 2;
  const R = 84;
  const max = Math.max(20, ...PENTA_ORDER.map((k) => attrs[k])) * 1.1;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const;
  };
  const ring = (k: number) => PENTA_ORDER.map((_, i) => pt(i, R * k).join(",")).join(" ");
  const shape = PENTA_ORDER.map((id, i) => pt(i, R * Math.max(0.08, attrs[id] / max)).join(",")).join(" ");
  const names = Object.fromEntries(ATTRS.map((a) => [a.id, a.name])) as Record<AttrId, string>;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[17rem]">
      <svg viewBox={`0 0 ${S} ${S}`} className="h-full w-full overflow-visible" role="img" aria-label={PENTA_ORDER.map((id) => `${names[id]} ${attrs[id]}`).join(", ")}>
        <defs>
          <radialGradient id="penta-fill" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.55" />
          </radialGradient>
        </defs>
        {[1, 0.75, 0.5, 0.25].map((k) => (
          <polygon key={k} points={ring(k)} fill={k === 1 ? "rgba(10,20,40,0.55)" : "none"} stroke="rgba(148,197,255,0.22)" strokeWidth={k === 1 ? 1.4 : 0.8} />
        ))}
        {PENTA_ORDER.map((_, i) => {
          const [x, y] = pt(i, R);
          return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="rgba(148,197,255,0.18)" strokeWidth="0.8" />;
        })}
        <polygon points={shape} fill="url(#penta-fill)" stroke="#7dd3fc" strokeWidth="1.6" style={{ filter: "drop-shadow(0 0 6px rgba(125,211,252,0.7))" }} />
        {PENTA_ORDER.map((id, i) => {
          const [x, y] = pt(i, R * Math.max(0.08, attrs[id] / max));
          return <circle key={id} cx={x} cy={y} r="2.6" fill="#e0f2fe" />;
        })}
        {PENTA_ORDER.map((id, i) => {
          const [x, y] = pt(i, R + 26);
          return (
            <g key={id}>
              <text x={x} y={y - 4} textAnchor="middle" className="fill-white/60 text-[9px] font-semibold uppercase tracking-[0.12em]">
                {names[id]}
              </text>
              <text x={x} y={y + 11} textAnchor="middle" className="fill-amber-200 text-[14px] font-bold">
                {attrs[id]}
              </text>
            </g>
          );
        })}
      </svg>
      <button
        type="button"
        onClick={onAssign}
        aria-label={unspent > 0 ? `Bagikan ${unspent} AP` : "Atur Attribute Points"}
        className={cn(
          "absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-sky-200/70 bg-sky-500/30 text-white backdrop-blur transition hover:bg-sky-400/50",
          unspent > 0 && "arise-pulse",
        )}
      >
        <ArrowUp className="size-6" strokeWidth={2.6} aria-hidden />
        {unspent > 0 && (
          <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums shadow-[0_0_10px_rgba(244,63,94,0.9)]">{unspent}</span>
        )}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Karakter 3D
function Showcase({ config, gear }: { config: CharacterConfig; gear: GearLook }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const configRef = useRef(config);
  const gearRef = useRef(gear);
  useEffect(() => {
    gearRef.current = gear;
    stageRef.current?.setGear(gear);
  }, [gear]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    configRef.current = config;
    stageRef.current?.setConfig({ ...config, pose: "stand" });
  }, [config]);

  useEffect(() => {
    let disposed = false;
    let stage: Stage | null = null;
    import("@/lib/character/scene")
      .then(({ createStage }) => {
        if (disposed || !canvasRef.current) return;
        // Pose berdiri di tengah tanpa latar adegan supaya menyatu dengan menu gelap.
        stage = createStage(canvasRef.current, { ...configRef.current, pose: "stand" }, "full", {
          onLoading: (p) => setLoading(p !== null),
          onError: () => setFailed(true),
        });
        stage.setGear(gearRef.current);
        stageRef.current = stage;
      })
      .catch(() => !disposed && setFailed(true));
    return () => {
      disposed = true;
      stage?.dispose();
      stageRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full flex-1">
      {/* Lingkaran sihir di bawah kaki */}
      <div className="arise-floor pointer-events-none absolute bottom-[9%] left-1/2 h-14 w-64 -translate-x-1/2" aria-hidden />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" aria-label={`Karakter ${config.name} — seret untuk memutar`} />
      {loading && !failed && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 className="size-6 animate-spin text-sky-200" aria-hidden />
        </div>
      )}
      {failed && <p className="absolute inset-0 grid place-items-center text-sm text-white/60">Karakter gagal dimuat.</p>}
      <p className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap text-[10px] tracking-[0.2em] text-white/35">SERET UNTUK MEMUTAR 360°</p>
    </div>
  );
}
