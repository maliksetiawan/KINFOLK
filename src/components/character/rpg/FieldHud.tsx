"use client";

import { createElement, useEffect, useState, type ReactNode } from "react";
import {
  Coins,
  Droplets,
  Flame,
  Footprints,
  Gem,
  Ghost,
  Hammer,
  Leaf,
  Mountain,
  Network,
  Plus,
  ScrollText,
  Settings2,
  Shirt,
  Skull,
  Snowflake, Sparkles,
  Swords,
  UserRound,
  Wind,
} from "lucide-react";
import { COMBAT_STYLES, type CombatHud, type CombatInput, type FieldCombat, type FoeElement } from "@/lib/character/arena";
import { expProgress, MAX_LEVEL } from "@/lib/character/config";
import type { Potions } from "@/lib/character/account";
import { SkillArt, SkillIcon } from "./SkillIcon";
import { TitleBadge } from "./LevelTitle";
import { cn } from "@/lib/format";

/**
 * HUD lapangan gaya MMORPG (Dark-Fantasy Obsidian & Gold):
 * - kiri atas: potret bulat + nama/level/gelar, bar HP & MP, mata uang, jam;
 * - atas tengah: bingkai HP musuh yang dilawan;
 * - tengah bawah (desktop): action bar [LMB] [F] [E] [R] [Q] [1] [2] [Shift] + bar EXP & stamina + tombol menu.
 * Layar sentuh tetap memakai tombol bundar besar di kanan bawah.
 */
const GLASS = "bg-[rgba(12,14,24,0.58)] ring-1 ring-inset ring-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-md";
/** Panel obsidian berbingkai emas. */
const OBSIDIAN = "bg-[linear-gradient(180deg,rgba(24,20,34,0.88),rgba(9,8,14,0.86))] ring-1 ring-inset ring-[#c9a24a]/55 shadow-[0_10px_30px_rgba(0,0,0,0.5)]";

/** Ikon, warna & nama elemen monster. */
const ELEMENT: Record<FoeElement, { icon: typeof Flame; color: string; label: string }> = {
  fire: { icon: Flame, color: "#fb923c", label: "Api" },
  earth: { icon: Mountain, color: "#d6a76c", label: "Tanah" },
  nature: { icon: Leaf, color: "#4ade80", label: "Alam" },
  shadow: { icon: Ghost, color: "#a78bfa", label: "Bayangan" },
  arcane: { icon: Sparkles, color: "#e879f9", label: "Arcane" },
  poison: { icon: Droplets, color: "#a3e635", label: "Racun" },
  wind: { icon: Wind, color: "#7dd3fc", label: "Angin" },
  ice: { icon: Snowflake, color: "#a5f3fc", label: "Es" },
};
/** Warna lapisan HP world boss (multi-bar): lapisan teratas dulu. */
const BAR_LAYERS = ["#e11d48", "#f97316", "#eab308", "#a855f7", "#3b82f6", "#10b981"];

/** Cooldown potion (detik) — sama untuk HP & MP. */
export const POTION_CD = 8;

export interface HudWallet {
  coins: number;
  shards: number | null;
  enh: number | null;
  scrolls: number | null;
}

export interface HudMenu {
  profile: () => void;
  skills: () => void;
  wardrobe: () => void;
  settings: () => void;
}

export default function FieldHud({
  getCombat,
  name,
  level,
  exp,
  touch,
  portrait,
  unspent,
  wallet,
  potions,
  getPotionCd,
  onPotion,
  menu,
}: {
  getCombat: () => FieldCombat | null;
  name: string;
  level: number;
  exp: number;
  touch: boolean;
  /** Data URL potret wajah (null = belum siap). */
  portrait: string | null;
  /** Attribute Points yang belum dibagi (badge di potret). */
  unspent: number;
  wallet: HudWallet | null;
  potions: Potions | null;
  /** Waktu (performance.now ms) potion boleh dipakai lagi. */
  getPotionCd: () => Record<keyof Potions, number>;
  onPotion: (kind: keyof Potions) => void;
  menu: HudMenu;
}) {
  const [hud, setHud] = useState<CombatHud | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHud(getCombat()?.hud() ?? null);
      setNow(performance.now());
    }, 100);
    return () => clearInterval(id);
  }, [getCombat]);

  if (!hud) return null;
  const input = (a: CombatInput) => getCombat()?.input(a);
  const cd = getPotionCd();
  const potionLeft = (k: keyof Potions) => Math.max(0, (cd[k] - now) / 1000);

  // Tombol slot [E] [R] [Q] mengikuti skill yang dipasang di skill tree (kosong = "+").
  const slotBtn = (slot: "E" | "R" | "Q", action: CombatInput, big = false) => {
    const sk = hud.slots[slot];
    const ready = !!sk && sk.left <= 0 && hud.mana >= sk.mana;
    return (
      <SkillButton
        label={slot}
        hint={sk ? sk.name : "Kosong"}
        title={sk ? `${sk.name} · ${sk.mana} MP` : "Slot kosong — pasang skill di Profil (C)"}
        icon={sk ? <SkillArt id={sk.id} size={big ? 50 : 40} color={sk.color} iconClass={big ? "size-6" : "size-5"} inset={0.1} round /> : <Plus className="size-4 opacity-60" aria-hidden />}
        onPress={() => input(action)}
        ready={ready}
        fill={sk ? 1 - sk.left / Math.max(0.01, sk.cd) : 0}
        color={sk?.color ?? "#ffffff"}
        text={sk && sk.left > 0 ? sk.left.toFixed(sk.left >= 10 ? 0 : 1) : undefined}
        big={big}
        showHint={touch}
      />
    );
  };

  return (
    <>
      <PlayerFrame name={name} level={level} hud={hud} portrait={portrait} unspent={unspent} wallet={wallet} onPortrait={menu.profile} />

      {/* Atas tengah: musuh yang sedang dilawan — bingkai RPG ringkas (level, elemen, jarak) */}
      {hud.target && <TargetFrame target={hud.target} />}

      {/* Pingsan */}
      {hud.down && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
          <p className={cn("flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white", GLASS)}>
            <Skull className="size-4" aria-hidden /> Kamu pingsan… bangkit di Sanctuary Plaza
          </p>
        </div>
      )}

      {touch ? (
        <>
          {/* Layar sentuh: tombol besar di kanan bawah + potion kecil */}
          <div className="absolute bottom-28 right-24 flex items-end gap-3">
            <div className="flex flex-col items-center gap-5">
              {slotBtn("Q", "ult")}
              {slotBtn("R", "skill2")}
              {slotBtn("E", "skill")}
            </div>
            <div className="flex flex-col items-center gap-5">
              <SkillButton label="" hint="Dodge" icon={<Wind className="size-5" aria-hidden />} onPress={() => input("dash")} ready={hud.stamina >= 25} fill={hud.stamina / 100} color="#fde68a" />
              <SkillButton label="" hint="Serang" icon={<Swords className="size-6" aria-hidden />} onPress={() => input("attack")} ready fill={1} color="#ffffff" big />
            </div>
          </div>
          {potions && (
            <div className="absolute bottom-28 right-5 flex flex-col gap-2">
              <PotionButton kind="hp" count={potions.hp} left={potionLeft("hp")} onPress={() => onPotion("hp")} touch />
              <PotionButton kind="mp" count={potions.mp} left={potionLeft("mp")} onPress={() => onPotion("mp")} touch />
            </div>
          )}
        </>
      ) : (
        <ActionBar
          hud={hud}
          level={level}
          exp={exp}
          slotBtn={slotBtn}
          onAttack={() => input("attack")}
          onDash={() => input("dash")}
          potions={potions}
          potionLeft={potionLeft}
          onPotion={onPotion}
          menu={menu}
          unspent={unspent}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ Kiri atas: potret & status

function PlayerFrame({
  name,
  level,
  hud,
  portrait,
  unspent,
  wallet,
  onPortrait,
}: {
  name: string;
  level: number;
  hud: CombatHud;
  portrait: string | null;
  unspent: number;
  wallet: HudWallet | null;
  onPortrait: () => void;
}) {
  const info = COMBAT_STYLES[hud.style];
  const hpK = hud.hp / Math.max(1, hud.maxHp);
  const mpK = hud.mana / Math.max(1, hud.maxMana);
  return (
    <div className="pointer-events-none absolute left-3 top-3 flex items-start gap-2.5 sm:left-5 sm:top-5">
      {/* Potret bulat: bingkai emas-ungu + badge kelas di bawah */}
      <button
        type="button"
        onClick={onPortrait}
        title="Profil karakter (C)"
        aria-label={unspent > 0 ? `Profil karakter — ${unspent} AP belum dibagi` : "Profil karakter"}
        className="pointer-events-auto relative size-[4.6rem] shrink-0 rounded-full p-[3px] shadow-[0_6px_22px_rgba(0,0,0,0.55)] transition hover:brightness-110"
        style={{ background: "conic-gradient(from 210deg, #f3d98b, #8b5cf6, #c9a24a, #6d28d9, #f3d98b)" }}
      >
        <span className="block size-full overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#2a2240,#0b0912)] ring-2 ring-black/70">
          {portrait ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL hasil render WebGL
            <img src={portrait} alt="" className="size-full scale-110 object-cover" draggable={false} />
          ) : (
            <span className="grid size-full place-items-center font-display text-2xl font-semibold text-amber-100/90">{name.slice(0, 1).toUpperCase()}</span>
          )}
        </span>
        <span
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-px text-[8.5px] font-bold uppercase tracking-wider text-black ring-1 ring-black/60"
          style={{ background: info.color }}
          title={`Kelas: ${info.label}`}
        >
          {info.label}
        </span>
        {unspent > 0 && (
          <span className="arise-badge absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums text-white">{unspent}</span>
        )}
      </button>

      <div className={cn("w-[min(15.5rem,calc(100vw-8rem))] rounded-xl px-2.5 py-1.5", OBSIDIAN)}>
        <Clock />
        <p className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold leading-tight text-white">
          <span className="shrink-0 rounded-sm bg-amber-300 px-1 text-[9.5px] font-bold tabular-nums text-black">Lv. {level}</span>
          <span className="truncate">{name}</span>
        </p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <TitleBadge level={level} size="xs" />
          {hud.passive && (
            <span className="truncate rounded-full px-1.5 py-px text-[9px] font-semibold ring-1 ring-inset ring-current/40" style={{ color: hud.passive.color }} title="Skill pasif aktif">
              {hud.passive.name}
            </span>
          )}
        </div>
        <StatBar label="HP" value={hud.hp} max={hud.maxHp} k={hpK} className={hpK < 0.3 ? "from-rose-600 to-orange-400" : "from-emerald-600 via-emerald-400 to-lime-300"} tall />
        <StatBar label="MP" value={hud.mana} max={hud.maxMana} k={mpK} className="from-sky-600 via-sky-400 to-cyan-200" />
        {wallet && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 text-amber-200" title="Koin">
              <Coins className="size-3" aria-hidden /> {wallet.coins.toLocaleString("id-ID")}
            </span>
            {wallet.shards !== null && (
              <span className="inline-flex items-center gap-1 text-fuchsia-200" title="Astral Diamonds">
                <Gem className="size-3" aria-hidden /> {wallet.shards}
              </span>
            )}
            {wallet.enh !== null && (
              <span className="inline-flex items-center gap-1 text-orange-200" title="Enhancement Shards">
                <Hammer className="size-3" aria-hidden /> {wallet.enh}
              </span>
            )}
            {wallet.scrolls !== null && (
              <span className="inline-flex items-center gap-1 text-sky-200" title="Skill Scroll">
                <ScrollText className="size-3" aria-hidden /> {wallet.scrolls}
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function StatBar({ label, value, max, k, className, tall = false }: { label: string; value: number; max: number; k: number; className: string; tall?: boolean }) {
  return (
    <div className="mt-1" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={cn("relative overflow-hidden rounded-[3px] bg-black/60 ring-1 ring-inset ring-white/10", tall ? "h-3.5" : "h-2.5")}>
        <div className={cn("absolute inset-y-0 left-0 bg-linear-to-r transition-[width] duration-150", className)} style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%` }} />
        <span className="absolute inset-y-0 left-1.5 flex items-center text-[8.5px] font-bold text-white/90 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">{label}</span>
        <span className="absolute inset-y-0 right-1.5 flex items-center text-[8.5px] font-semibold tabular-nums text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
          {value.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}

/** Jam lokal (diperbarui tiap 15 detik). */
function Clock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setT(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <p className="mb-0.5 text-right text-[9px] tabular-nums tracking-wider text-white/50" title="Waktu lokal">
      {t.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
    </p>
  );
}

// ------------------------------------------------------------------ Tengah bawah: action bar

function ActionBar({
  hud,
  level,
  exp,
  slotBtn,
  onAttack,
  onDash,
  potions,
  potionLeft,
  onPotion,
  menu,
  unspent,
}: {
  hud: CombatHud;
  level: number;
  exp: number;
  slotBtn: (slot: "E" | "R" | "Q", action: CombatInput, big?: boolean) => ReactNode;
  onAttack: () => void;
  onDash: () => void;
  potions: Potions | null;
  potionLeft: (k: keyof Potions) => number;
  onPotion: (k: keyof Potions) => void;
  menu: HudMenu;
  unspent: number;
}) {
  const expPct = level >= MAX_LEVEL ? 100 : expProgress(level, exp) * 100;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
      <div className={cn("relative flex items-end gap-3 rounded-2xl px-3 pb-2 pt-2.5", OBSIDIAN)}>
        {/* Ornamen sudut emas */}
        {["left-1 top-1 border-l border-t", "right-1 top-1 border-r border-t", "left-1 bottom-1 border-l border-b", "right-1 bottom-1 border-r border-b"].map((c) => (
          <span key={c} className={cn("absolute size-2.5 border-[#f3d98b]/70", c)} aria-hidden />
        ))}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <SkillButton label="LMB" hint="Serang" icon={<Swords className="size-5" aria-hidden />} onPress={onAttack} ready fill={1} color="#f3d98b" showHint={false} />
            <SkillButton label="F" hint="Dodge" icon={<Wind className="size-5" aria-hidden />} onPress={onDash} ready={hud.stamina >= 25} fill={hud.stamina / 100} color="#fde68a" showHint={false} />
            <span className="mx-0.5 h-8 w-px bg-[#c9a24a]/35" aria-hidden />
            {slotBtn("E", "skill")}
            {slotBtn("R", "skill2")}
            {slotBtn("Q", "ult", true)}
            <span className="mx-0.5 h-8 w-px bg-[#c9a24a]/35" aria-hidden />
            <PotionButton kind="hp" count={potions?.hp ?? null} left={potionLeft("hp")} onPress={() => onPotion("hp")} />
            <PotionButton kind="mp" count={potions?.mp ?? null} left={potionLeft("mp")} onPress={() => onPotion("mp")} />
            <SkillButton label="⇧" hint="Sprint" title="Sprint (tahan Shift)" icon={<SkillIcon icon="swift_boots" size={40} inset={0.1} round fallback={<Footprints className="size-5" aria-hidden />} />} onPress={() => undefined} ready={hud.stamina > 5} fill={hud.stamina / 100} color="#2dd4bf" showHint={false} />
          </div>
          {/* Bar EXP (emas-oranye) & stamina (toska) */}
          <div className="flex flex-col gap-1 px-0.5">
            <ThinBar k={expPct / 100} className="from-amber-500 via-orange-400 to-yellow-200" label="EXP" right={level >= MAX_LEVEL ? "MAX" : `${expPct.toFixed(2)}%`} />
            <ThinBar k={hud.stamina / 100} className="from-teal-500 to-cyan-300" label="STA" right={`${hud.stamina} / 100`} />
          </div>
        </div>
        <span className="h-14 w-px self-center bg-[#c9a24a]/35" aria-hidden />
        <div className="grid grid-cols-2 gap-1.5 self-center">
          <MenuButton k="C" label="Profil" icon={UserRound} onClick={menu.profile} badge={unspent} />
          <MenuButton k="K" label="Skills" icon={Network} onClick={menu.skills} />
          <MenuButton k="I" label="Wardrobe" icon={Shirt} onClick={menu.wardrobe} />
          <MenuButton k="ESC" label="Pengaturan" icon={Settings2} onClick={menu.settings} />
        </div>
      </div>
    </div>
  );
}

function ThinBar({ k, className, label, right }: { k: number; className: string; label: string; right: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[8.5px] font-semibold tabular-nums">
      <span className="w-6 text-white/55">{label}</span>
      <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-black/60 ring-1 ring-inset ring-white/10">
        <div className={cn("absolute inset-y-0 left-0 rounded-full bg-linear-to-r transition-[width] duration-300", className)} style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%` }} />
      </div>
      <span className="w-14 text-right text-white/75">{right}</span>
    </div>
  );
}

function MenuButton({ k, label, icon, onClick, badge = 0 }: { k: string; label: string; icon: typeof Swords; onClick: () => void; badge?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${label} (${k})`}
      aria-label={`${label} (${k})`}
      className="pointer-events-auto relative grid size-8 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_30%,#2b2340,#0d0b14)] text-amber-100 ring-1 ring-[#c9a24a]/60 transition hover:text-white hover:ring-[#f3d98b]"
    >
      {createElement(icon, { className: "size-3.5", "aria-hidden": true })}
      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm bg-black/85 px-0.5 text-[7px] font-bold leading-tight text-amber-200">{k}</span>
      {badge > 0 && <span className="absolute -right-1 -top-1 grid size-3.5 place-items-center rounded-full bg-rose-500 text-[8px] font-bold text-white">{badge}</span>}
    </button>
  );
}

function PotionButton({ kind, count, left, onPress, touch = false }: { kind: keyof Potions; count: number | null; left: number; onPress: () => void; touch?: boolean }) {
  const hp = kind === "hp";
  const color = hp ? "#f43f5e" : "#38bdf8";
  const empty = count === null || count <= 0;
  return (
    <SkillButton
      label={touch ? "" : hp ? "1" : "2"}
      hint={hp ? "HP Potion" : "MP Potion"}
      title={`${hp ? "HP Potion — pulihkan 35% HP" : "MP Potion — pulihkan 40% MP"}${count === null ? "" : ` · sisa ${count}`}${empty ? " (beli di Merchant Market)" : ""}`}
      icon={<SkillIcon icon={hp ? "hp_potion" : "mp_potion"} size={touch ? 44 : 40} inset={0.1} round fallback={<Droplets className="size-5" style={{ color }} aria-hidden />} />}
      count={count ?? 0}
      onPress={onPress}
      ready={!empty && left <= 0}
      fill={left > 0 ? 1 - left / POTION_CD : empty ? 0 : 1}
      color={color}
      text={left > 0 ? left.toFixed(left >= 10 ? 0 : 1) : undefined}
      showHint={false}
    />
  );
}

/** Tombol aksi bundar dengan sapuan cooldown gelap + cincin isi (cooldown / stamina). */
function SkillButton({ label, hint, title, icon, onPress, ready, fill, color, text, count, big = false, showHint = true }: { label: string; hint: string; title?: string; icon: React.ReactNode; onPress: () => void; ready: boolean; fill: number; color: string; text?: string; count?: number; big?: boolean; showHint?: boolean }) {
  const size = big ? 56 : 46;
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fill));
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
      }}
      onTouchStart={(e) => e.stopPropagation()}
      aria-label={`${title ?? hint}${label ? ` (${label})` : ""}`}
      title={title ?? hint}
      className={cn("pointer-events-auto relative grid shrink-0 place-items-center rounded-full text-white transition focus-visible:outline-2 focus-visible:outline-white active:scale-95", GLASS, !ready && "opacity-60")}
      style={{ width: size, height: size, boxShadow: ready && big ? `0 0 18px ${color}` : undefined }}
    >
      {icon}
      {/* Sapuan cooldown gelap (searah jarum jam) */}
      {f < 1 && <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: `conic-gradient(rgba(0,0,0,0) ${f * 360}deg, rgba(0,0,0,0.62) ${f * 360}deg)` }} aria-hidden />}
      <svg className="pointer-events-none absolute inset-0 -rotate-90" width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(201,162,74,0.35)" strokeWidth="2.5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={c} strokeDashoffset={c * (1 - f)} strokeLinecap="round" />
      </svg>
      {text && <span className="absolute inset-0 grid place-items-center text-xs font-bold tabular-nums [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]">{text}</span>}
      {count !== undefined && <span className="absolute -left-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-black/85 px-1 text-[8.5px] font-bold tabular-nums text-white ring-1 ring-white/25">{count}</span>}
      {label && <span className="absolute -bottom-1 -right-1 grid h-4 min-w-4 place-items-center rounded-[4px] bg-[#f3d98b] px-0.5 text-[8.5px] font-bold text-black shadow">{label}</span>}
      {showHint && <span className="absolute -bottom-4 max-w-20 truncate whitespace-nowrap text-[9px] text-white/85 drop-shadow">{hint}</span>}
    </button>
  );
}

/** Bingkai HP target: nama + level, elemen, jarak; bos/elite diberi bingkai emas. */
function TargetFrame({ target }: { target: NonNullable<CombatHud["target"]> }) {
  const el = ELEMENT[target.element];
  // World boss: HP dibagi beberapa bar berwarna (×N = sisa lapisan).
  const bars = Math.max(1, target.bars ?? 1);
  const per = target.max / bars;
  const layer = Math.max(1, Math.min(bars, Math.ceil(target.hp / Math.max(1, per))));
  const k = bars > 1 ? Math.max(0, Math.min(1, (target.hp - (layer - 1) * per) / Math.max(1, per))) : Math.max(0, Math.min(1, target.hp / Math.max(1, target.max)));
  const layerColor = BAR_LAYERS[(bars - layer) % BAR_LAYERS.length];
  const underColor = layer > 1 ? BAR_LAYERS[(bars - layer + 1) % BAR_LAYERS.length] : null;
  const name = target.name.replace(/^Lv\.\d+\s*/, "");
  const frame = target.boss ? "#e9b949" : "rgba(255,255,255,0.28)";
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 w-[min(16rem,calc(100vw-2rem))] -translate-x-1/2 sm:top-16">
      <div
        className="relative rounded-md bg-[linear-gradient(180deg,rgba(18,16,28,0.88),rgba(8,8,14,0.82))] px-2.5 pb-1.5 pt-1 shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
        style={{ border: `1px solid ${frame}`, boxShadow: target.boss ? "0 0 14px rgba(233,185,73,0.35), inset 0 0 0 1px rgba(0,0,0,0.6)" : undefined }}
      >
        {/* Ornamen sudut */}
        {["left-0 top-0 border-l border-t", "right-0 top-0 border-r border-t", "left-0 bottom-0 border-l border-b", "right-0 bottom-0 border-r border-b"].map((c) => (
          <span key={c} className={cn("absolute size-2", c)} style={{ borderColor: target.boss ? "#fde68a" : "rgba(255,255,255,0.6)" }} aria-hidden />
        ))}
        <p className="flex items-center gap-1.5 text-[10.5px] font-semibold leading-tight text-white">
          <span className="grid size-4 shrink-0 place-items-center rounded-sm" style={{ background: `${el.color}26`, color: el.color }} title={`Elemen ${el.label}`}>
            {createElement(el.icon, { className: "size-3", "aria-hidden": true })}
          </span>
          <span className={cn("shrink-0 rounded-sm px-1 text-[9px] font-bold tabular-nums", target.boss ? "bg-amber-300 text-black" : "bg-white/15 text-white/90")}>Lv.{target.lv}</span>
          <span className={cn("min-w-0 flex-1 truncate", target.boss && "text-amber-100")}>{name}</span>
          <span className="shrink-0 text-[9px] font-normal tabular-nums text-white/60">{target.dist.toFixed(0)} m</span>
        </p>
        {bars > 1 ? (
          <div className="mt-1 flex items-center gap-1.5">
            <div className="relative h-2.5 flex-1 overflow-hidden rounded-[2px] bg-black/60 ring-1 ring-inset ring-white/10" style={underColor ? { background: underColor } : undefined}>
              <div className="absolute inset-y-0 left-0 transition-[width] duration-150" style={{ width: `${k * 100}%`, background: layerColor, boxShadow: `0 0 8px ${layerColor}` }} />
            </div>
            <span className="shrink-0 rounded-sm bg-black/60 px-1 text-[10px] font-black tabular-nums text-amber-200 ring-1 ring-amber-300/40">×{layer}</span>
          </div>
        ) : (
          <div className="relative mt-1 h-1.5 overflow-hidden rounded-[2px] bg-black/60 ring-1 ring-inset ring-white/10">
            <div className="absolute inset-y-0 left-0 bg-white/30 transition-[width] duration-700 ease-out" style={{ width: `${k * 100}%` }} />
            <div className="absolute inset-y-0 left-0 bg-linear-to-r from-rose-600 to-red-400 transition-[width] duration-150" style={{ width: `${k * 100}%` }} />
          </div>
        )}
        <p className="mt-0.5 flex justify-between text-[9px] tabular-nums text-white/55">
          <span style={{ color: el.color }}>{el.label}</span>
          <span>
            {target.hp.toLocaleString("en-US")} / {target.max.toLocaleString("en-US")}
          </span>
        </p>
      </div>
    </div>
  );
}
