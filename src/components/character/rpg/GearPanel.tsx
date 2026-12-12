"use client";

// Kartu slot gear (menu profil) + drawer "Inventory & Enhance Gear".

import { useMemo, useState } from "react";
import { Coins, Droplets, Flame, Loader2, Plus, ScrollText, Sparkles, X } from "lucide-react";
import { SCROLL_PRICE } from "@/lib/character/skills";
import type { RoleId } from "@/lib/character/config";
import {
  canEquip,
  CHEST,
  enhanceCost,
  fmt,
  GEAR_CATALOG,
  GEAR_SLOTS,
  gearDef,
  itemLines,
  MAX_GEAR_LEVEL,
  maxGearLevel,
  RARITY_STYLE,
  ROLE_GEAR,
  SLOT_NAME,
  STAT_LABEL,
  statText,
  weaponVfx,
  type GearDef,
  type GearItem,
  type GearSlot,
  type Rarity,
} from "@/lib/character/gear";
import { cn } from "@/lib/format";
import { GearIcon } from "./GearIcon";
import { SkillIcon } from "./SkillIcon";

const RANK: Record<Rarity, number> = { MYTHIC: -1, SSR: 0, SR: 1, R: 2, Common: 3 };

/** Badge "Element" & "Aura" untuk senjata utama (efek serangan & aura tubuh). */
export function VfxBadges({ def, compact }: { def: GearDef; compact?: boolean }) {
  const v = weaponVfx(def);
  if (!v) return null;
  const chip = "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-semibold";
  return (
    <div className={cn("flex flex-wrap gap-1", compact ? "mt-1 text-[9px]" : "mt-2 text-[10px]")}>
      <span className={chip} style={{ color: v.colorPrimary, borderColor: `${v.colorPrimary}66`, background: `${v.colorPrimary}1a` }}>
        <span className="size-1.5 rounded-full" style={{ background: v.colorPrimary, boxShadow: `0 0 6px ${v.colorPrimary}` }} aria-hidden />
        Element: {v.element}
      </span>
      {v.tier > 0 && (
        <span className={chip} style={{ color: v.colorSecondary === "#1E1B4B" ? v.colorPrimary : v.colorSecondary, borderColor: `${v.colorPrimary}55`, background: `linear-gradient(90deg, ${v.colorPrimary}22, ${v.colorSecondary}22)` }}>
          Aura: {v.aura}
        </span>
      )}
    </div>
  );
}

/** Kartu satu slot di kolom kanan profil. */
export function GearCard({ slot, item, onOpen }: { slot: GearSlot; item: GearItem | null; onOpen: () => void }) {
  const def = item ? gearDef(item.item) : null;
  const r = def ? RARITY_STYLE[def.rarity] : null;
  const main = def && item ? itemLines(def, item.level)[0] : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("arise-panel flex w-full items-center gap-3 p-3 text-left transition hover:brightness-125", !def && "opacity-75", def?.rarity === "MYTHIC" && "mythic-frame")}
      style={r ? { borderColor: r.color, boxShadow: `inset 0 0 22px ${r.glow}` } : undefined}
    >
      <span className="relative grid size-12 shrink-0 place-items-center rounded-sm" style={{ background: r ? `linear-gradient(135deg, ${r.color}55, rgba(0,0,0,0.4))` : "rgba(255,255,255,0.05)" }}>
        {def ? <GearIcon sprite={def.sprite} className="absolute inset-0 h-full w-full" /> : <Plus className="size-5 text-white/40" aria-hidden />}
        {item && item.level > 1 && <span className="absolute -bottom-1 -right-1 rounded-sm bg-black/80 px-1 text-[9px] font-bold tabular-nums text-amber-200">+{item.level - 1}</span>}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">{SLOT_NAME[slot]}</p>
        <p className="truncate text-sm font-semibold">{def ? def.name : "Kosong"}</p>
        <p className="text-[11px] text-white/65">{main ? `${STAT_LABEL[main.stat]} ${statText(main)} · Lv. ${item!.level}` : "Klik untuk memasang gear"}</p>
        {def && <VfxBadges def={def} compact />}
      </div>
      {def && r && (
        <span className="shrink-0 rounded-sm px-2 py-0.5 text-xs font-black italic tracking-wider" style={{ color: r.color, border: `1px solid ${r.color}`, textShadow: `0 0 8px ${r.glow}` }} title={r.label}>
          {def.rarity}
        </span>
      )}
    </button>
  );
}

/** Drawer inventory untuk satu slot: pilih, pasang/lepas, enhance. */
export function GearDrawer({
  slot,
  role,
  items,
  coins,
  enh,
  cores = null,
  readOnly,
  onClose,
  onEquip,
  onEnhance,
}: {
  slot: GearSlot;
  role: RoleId;
  items: GearItem[];
  coins: number | null;
  enh: number | null;
  /** Abyssal Core (null = belum dimuat / SQL lama). */
  cores?: number | null;
  readOnly: boolean;
  onClose: () => void;
  onEquip: (gearId: number | null) => Promise<void>;
  onEnhance: (gearId: number) => Promise<void>;
}) {
  const list = useMemo(
    () =>
      items
        .filter((it) => gearDef(it.item)?.slot === slot)
        .sort((a, b) => {
          const da = gearDef(a.item)!, db = gearDef(b.item)!;
          return Number(!!b.equipped) - Number(!!a.equipped) || RANK[da.rarity] - RANK[db.rarity] || b.level - a.level || a.id - b.id;
        }),
    [items, slot],
  );
  const [pick, setPick] = useState<number | null>(() => list.find((x) => x.equipped)?.id ?? list[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sel = list.find((x) => x.id === pick) ?? null;
  const def = sel ? gearDef(sel.item) : null;
  const fits = def ? canEquip(def, role) : false;

  const act = async (fn: () => Promise<void>) => {
    if (busy || readOnly) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cost = def && sel && sel.level < maxGearLevel(def.rarity) ? enhanceCost(def.rarity, sel.level) : null;
  const canPay = cost && (coins ?? 0) >= cost.coins && (enh ?? 0) >= cost.shards && (cores ?? 0) >= cost.cores;
  const now = def && sel ? itemLines(def, sel.level) : [];
  const next = def && sel && sel.level < maxGearLevel(def.rarity) ? itemLines(def, sel.level + 1) : null;

  return (
    <div className="fixed inset-0 z-[96] flex justify-end bg-black/55 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="arise-bg flex h-full w-[min(30rem,100vw)] flex-col border-l border-sky-300/20 text-white shadow-[0_0_60px_rgba(0,0,0,0.6)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Inventory ${SLOT_NAME[slot]}`}
      >
        <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sky-200/70">Inventory & Enhance Gear</p>
            <p className="text-lg font-bold">{SLOT_NAME[slot]}</p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 text-amber-100" title="Koin">
              <Coins className="size-3.5 text-amber-300" aria-hidden /> {fmt(coins ?? 0)}
            </span>
            <span className="inline-flex items-center gap-1 text-cyan-100" title="Enhancement Shards">
              <Sparkles className="size-3.5 text-cyan-300" aria-hidden /> {fmt(enh ?? 0)}
            </span>
            {cores !== null && cores > 0 && (
              <span className="inline-flex items-center gap-1 text-rose-100" title="Abyssal Core — enhance MYTHIC +20 → +30">
                <Flame className="size-3.5 text-rose-400" aria-hidden /> {fmt(cores)}
              </span>
            )}
            <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-8 place-items-center rounded-md text-white/75 hover:bg-white/10">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </header>

        {/* Daftar item */}
        <div className="grid max-h-[40%] grid-cols-4 gap-2 overflow-y-auto border-b border-white/10 p-3 sm:grid-cols-5">
          {list.length === 0 && <p className="col-span-full py-6 text-center text-xs text-white/55">Belum punya gear {SLOT_NAME[slot]}. Kalahkan bos di zona monster, beli di Merchant Market, atau buka Astral Summon Chest.</p>}
          {list.map((it) => {
            const d = gearDef(it.item)!;
            const r = RARITY_STYLE[d.rarity];
            const ok = canEquip(d, role);
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setPick(it.id)}
                aria-pressed={pick === it.id}
                title={`${d.name} [${d.rarity}] Lv. ${it.level}${ok ? "" : ` · khusus ${d.role}`}`}
                className={cn("relative grid aspect-square place-items-center rounded-sm border transition", pick === it.id ? "ring-2 ring-white" : "hover:brightness-125", !ok && "opacity-40 grayscale", d.rarity === "MYTHIC" && "mythic-frame")}
                style={{ borderColor: r.color, background: `linear-gradient(135deg, ${r.color}44, rgba(0,0,0,0.5))`, boxShadow: `inset 0 0 12px ${r.glow}` }}
              >
                {<GearIcon sprite={d.sprite} className="absolute inset-0 h-full w-full" />}
                <span className="absolute left-0.5 top-0.5 text-[9px] font-black italic" style={{ color: r.color }}>
                  {d.rarity}
                </span>
                <span className="absolute bottom-0.5 right-1 text-[9px] font-bold tabular-nums text-white/85">Lv.{it.level}</span>
                {it.equipped && <span className="absolute -right-1 -top-1 rounded-sm bg-emerald-400 px-1 text-[8px] font-bold text-black">E</span>}
              </button>
            );
          })}
        </div>

        {/* Detail */}
        <div className="flex-1 overflow-y-auto p-4">
          {def && sel ? (
            <>
              <div className="flex items-start gap-3">
                <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-sm border" style={{ borderColor: RARITY_STYLE[def.rarity].color, background: `linear-gradient(135deg, ${RARITY_STYLE[def.rarity].color}55, rgba(0,0,0,0.4))` }}>
                  {<GearIcon sprite={def.sprite} className="absolute inset-0 h-full w-full" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: RARITY_STYLE[def.rarity].color }}>
                    {RARITY_STYLE[def.rarity].label} · {def.role === "All" ? "Semua kelas" : def.role}
                  </p>
                  <p className="text-lg font-bold leading-tight">{def.name}</p>
                  <p className="text-xs text-white/65">
                    Lv. <b className="text-white">{sel.level}</b> / {def ? maxGearLevel(def.rarity) : MAX_GEAR_LEVEL}
                  </p>
                  <VfxBadges def={def} />
                </div>
              </div>
              {!fits && <p className="mt-2 rounded-sm bg-rose-500/15 px-2 py-1 text-[11px] text-rose-200">Khusus {def.role} — kelasmu {ROLE_GEAR[role]}, jadi tidak bisa dipasang.</p>}

              <table className="mt-3 w-full text-xs">
                <tbody>
                  {now.map((l, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className={cn("py-1", i === 0 ? "font-semibold text-white" : "text-white/70")}>{STAT_LABEL[l.stat]}</td>
                      <td className="py-1 text-right tabular-nums text-white">{statText(l)}</td>
                      {next && <td className="w-24 py-1 text-right tabular-nums text-emerald-300">{next[i].value !== l.value ? `→ ${statText(next[i])}` : ""}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {def.passive && (
                <p className="mt-2 rounded-sm border border-amber-300/25 bg-amber-400/10 px-2 py-1.5 text-[11px] text-amber-100">
                  <b>Pasif · {def.passive.name}:</b> {def.passive.desc}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {sel.equipped ? (
                  <button type="button" disabled={busy || readOnly} onClick={() => act(() => onEquip(null))} className="arise-btn border-white/25 bg-white/[0.06] px-4 py-2 text-xs font-bold tracking-wide hover:bg-white/10 disabled:opacity-40">
                    Lepas
                  </button>
                ) : (
                  <button type="button" disabled={busy || readOnly || !fits} onClick={() => act(() => onEquip(sel.id))} className="arise-btn border-sky-300/60 bg-sky-500/70 px-4 py-2 text-xs font-bold tracking-wide hover:bg-sky-400 disabled:opacity-40">
                    Pasang
                  </button>
                )}
                {cost ? (
                  <button
                    type="button"
                    disabled={busy || readOnly || !canPay}
                    onClick={() => act(() => onEnhance(sel.id))}
                    className="arise-btn inline-flex items-center gap-2 border-amber-300/60 bg-amber-500/70 px-4 py-2 text-xs font-bold tracking-wide text-black hover:bg-amber-400 disabled:opacity-40"
                    title={canPay ? undefined : cost.cores ? "Koin / Enhancement Shards / Abyssal Core tidak cukup (Abyssal Core: drop Demon Overlord)" : "Koin / Enhancement Shards tidak cukup"}
                  >
                    Enhance → Lv. {sel.level + 1}
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Coins className="size-3" aria-hidden /> {fmt(cost.coins)} · <Sparkles className="size-3" aria-hidden /> {cost.shards}
                      {cost.cores > 0 && (
                        <>
                          {" "}· <Flame className="size-3" aria-hidden /> {cost.cores} Core
                        </>
                      )}
                    </span>
                  </button>
                ) : (
                  <span className="self-center text-xs font-bold text-amber-200">MAX LEVEL</span>
                )}
                {busy && <Loader2 className="size-4 animate-spin self-center text-sky-200" aria-hidden />}
              </div>
              {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
              <p className="mt-3 text-[11px] text-white/45">Enhance: +15% stat datar per level (maks Lv. {MAX_GEAR_LEVEL}, MYTHIC Lv. 30). Enhancement Shards didapat dari monster di luar plaza.</p>
            </>
          ) : (
            <p className="text-xs text-white/55">Pilih gear di atas.</p>
          )}
          {readOnly && <p className="mt-2 text-[11px] text-white/50">Masuk dengan akun untuk mengatur gear.</p>}
        </div>
      </aside>
    </div>
  );
}

/** Tab "Weapons & Artifacts" di Merchant Market: beli gear R/SR/Common + Astral Summon Chest (peluang SSR). */
/** Harga potion (koin) — SAMA dengan price di game_buy_potions (rpg-dunia.sql). */
export const POTION_PRICE = 60;

export function GearShop({
  role,
  coins,
  busy,
  lastChest,
  onBuy,
  onChest,
  scrolls = null,
  onScrolls,
  potions = null,
  onPotions,
}: {
  role: RoleId;
  /** Skill Scroll yang dimiliki (null = tidak ditampilkan). */
  scrolls?: number | null;
  onScrolls?: (qty: number) => void;
  /** Stok potion (null = tidak ditampilkan). */
  potions?: { hp: number; mp: number } | null;
  onPotions?: (kind: "hp" | "mp", qty: number) => void;
  coins: number;
  busy: string | null;
  /** Hasil Astral Summon Chest terakhir (id katalog). */
  lastChest: string | null;
  onBuy: (item: string) => void;
  onChest: () => void;
}) {
  const items = GEAR_CATALOG.filter((d) => d.price !== null).sort(
    (a, b) => Number(canEquip(b, role)) - Number(canEquip(a, role)) || GEAR_SLOTS.indexOf(a.slot) - GEAR_SLOTS.indexOf(b.slot) || RANK[a.rarity] - RANK[b.rarity],
  );
  const won = lastChest ? gearDef(lastChest) : null;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-silver-300">Gear masuk ke inventory karakter yang sedang dimainkan. Pasang & enhance lewat Profil [C].</p>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
          <Coins className="size-3.5" aria-hidden /> {fmt(coins)}
        </span>
      </div>

      {/* Skill Scroll */}
      {onScrolls && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-300/30 bg-sky-400/[0.07] p-4">
          <span className="grid size-12 place-items-center rounded-xl bg-black/30 text-sky-200">
            <ScrollText className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">Skill Scroll</p>
            <p className="text-xs text-silver-300">Bahan upgrade level skill (Lv. 1–5) di Profil [C] → Skills. Juga drop dari bos & elite. Punya: {scrolls ?? 0}</p>
          </div>
          {[1, 5].map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy !== null || coins < SCROLL_PRICE * q}
              onClick={() => onScrolls(q)}
              className="inline-flex items-center gap-1 rounded-full bg-sky-300/20 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-300/30 disabled:opacity-40"
            >
              {busy === `scroll${q}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Coins className="size-3.5" aria-hidden />}
              ×{q} · {fmt(SCROLL_PRICE * q)}
            </button>
          ))}
        </div>
      )}

      {/* Potion HP / MP — slot [1] & [2] di action bar */}
      {onPotions && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["hp", "mp"] as const).map((k) => (
            <div key={k} className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-4", k === "hp" ? "border-rose-300/30 bg-rose-400/[0.07]" : "border-sky-300/30 bg-sky-400/[0.07]")}>
              <span className={cn("grid size-12 place-items-center overflow-hidden rounded-xl bg-black/30", k === "hp" ? "text-rose-300" : "text-sky-300")}>
                <SkillIcon icon={k === "hp" ? "hp_potion" : "mp_potion"} size={48} fallback={<Droplets className="size-6" aria-hidden />} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">{k === "hp" ? "HP Potion" : "MP Potion"}</p>
                <p className="text-[11px] text-silver-300">
                  {k === "hp" ? "Pulihkan 35% HP" : "Pulihkan 40% MP"} · tombol [{k === "hp" ? "1" : "2"}] · punya {potions?.[k] ?? 0}
                </p>
              </div>
              {[1, 5].map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy !== null || coins < POTION_PRICE * q}
                  onClick={() => onPotions(k, q)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-40"
                >
                  {busy === `potion-${k}${q}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Coins className="size-3.5" aria-hidden />}
                  ×{q} · {fmt(POTION_PRICE * q)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Astral Summon Chest */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-300/40 bg-[linear-gradient(135deg,rgba(251,191,36,0.18),rgba(168,85,247,0.15))] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-black/30 text-amber-200">
            <Sparkles className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-white">Astral Summon Chest</p>
            <p className="text-[11px] text-silver-300">
              Gear acak untuk kelasmu: <b style={{ color: RARITY_STYLE.SSR.color }}>SSR {CHEST.rates.SSR * 100}%</b> · <b style={{ color: RARITY_STYLE.SR.color }}>SR {CHEST.rates.SR * 100}%</b> ·{" "}
              <b style={{ color: RARITY_STYLE.R.color }}>R {CHEST.rates.R * 100}%</b>
            </p>
          </div>
          <button
            type="button"
            onClick={onChest}
            disabled={busy !== null || coins < CHEST.coins}
            className="flex items-center gap-1.5 rounded-full bg-amber-300 px-4 py-2 text-xs font-bold text-ink-950 disabled:opacity-40"
          >
            {busy === "chest" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Coins className="size-3.5" aria-hidden />} Buka · {fmt(CHEST.coins)}
          </button>
        </div>
        {won && (
          <p className="mt-3 rounded-xl bg-black/30 px-3 py-2 text-xs text-white">
            Kamu dapat <b style={{ color: RARITY_STYLE[won.rarity].color }}>[{won.rarity}] {won.name}</b>!
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((d) => {
          const r = RARITY_STYLE[d.rarity];
          const ok = canEquip(d, role);
          const main = itemLines(d, 1)[0];
          return (
            <div key={d.id} className={cn("flex items-center gap-3 rounded-xl border bg-white/[0.04] p-2.5", !ok && "opacity-55")} style={{ borderColor: `${r.color}66` }}>
              <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg" style={{ background: `linear-gradient(135deg, ${r.color}55, rgba(0,0,0,0.35))` }}>
                {<GearIcon sprite={d.sprite} className="absolute inset-0 h-full w-full" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  <span className="font-black italic" style={{ color: r.color }}>
                    {d.rarity}
                  </span>{" "}
                  {d.name}
                </p>
                <p className="truncate text-[11px] text-silver-400">
                  {SLOT_NAME[d.slot]} · {STAT_LABEL[main.stat]} {statText(main)}
                  {d.passive ? ` · ${d.passive.desc}` : ""}
                  {!ok && ` · khusus ${d.role}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onBuy(d.id)}
                disabled={busy !== null || coins < (d.price ?? 0)}
                className="flex shrink-0 items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-semibold text-ink-950 disabled:opacity-40"
              >
                {busy === d.id ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Coins className="size-3" aria-hidden />}
                {fmt(d.price ?? 0)}
              </button>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-silver-500">Gear SSR tidak dijual — hanya dari Astral Summon Chest & bos zona monster (Treant Lv. 45+ = SR/SSR; Golem & Kerangka Ksatria = R/SR).</p>
    </div>
  );
}
