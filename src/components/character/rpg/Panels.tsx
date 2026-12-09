"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { BookOpen, Check, Coins, Landmark, Loader2, Lock, NotebookPen, ScrollText, Shirt, ShoppingBag, X } from "lucide-react";
import { QUEST_TEXT, type Quest } from "@/lib/character/account";
import {
  beards,
  canWear,
  extras,
  fabricColors,
  glows,
  hairColors,
  hairsFor,
  hairs,
  itemId,
  topStyles,
  bottomStyles,
  partOptions,
  priceOf,
  SHOP_SECTIONS,
  shoeStyles,
  type CharacterConfig,
  type Option,
  type PartKey,
} from "@/lib/character/config";
import { cn } from "@/lib/format";

export function PanelShell({ title, icon, onClose, children, wide = false }: { title: string; icon: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div
      role="dialog"
      aria-label={title}
      className={cn(
        "pointer-events-auto absolute inset-x-3 bottom-3 mx-auto flex max-h-[min(78svh,640px)] flex-col rounded-[1.6rem] border border-white/15 bg-ink-950/80 text-white shadow-2xl backdrop-blur-xl sm:bottom-6",
        wide ? "max-w-2xl" : "max-w-md",
      )}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <p className="flex items-center gap-2 text-sm font-semibold">
          {icon}
          {title}
        </p>
        <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-full p-1.5 text-silver-300 hover:bg-white/10 hover:text-white">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="overflow-y-auto p-5 [scrollbar-width:thin]">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Hall of Memories
export function HallPanel({ onClose, history }: { onClose: () => void; history: boolean }) {
  return (
    <PanelShell title="Hall of Memories" icon={<Landmark className="size-4" aria-hidden />} onClose={onClose}>
      <p className="text-sm text-silver-300">Aula kenangan KINFOLK. Baca perjalanan komunitas dan tinggalkan pesan untuk keluarga besar.</p>
      <div className="mt-4 grid gap-2">
        {history && (
          <Link href="/sejarah" target="_blank" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 transition hover:border-white/35">
            <BookOpen className="size-5 shrink-0 text-amber-200" aria-hidden />
            <span>
              <span className="block text-sm font-medium">Sejarah KINFOLK</span>
              <span className="block text-[11px] text-silver-400">Jejak perjalanan dari awal sampai sekarang</span>
            </span>
          </Link>
        )}
        <Link href="/buku-tamu" target="_blank" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 transition hover:border-white/35">
          <NotebookPen className="size-5 shrink-0 text-sky-200" aria-hidden />
          <span>
            <span className="block text-sm font-medium">Buku Tamu</span>
            <span className="block text-[11px] text-silver-400">Baca & tulis pesan untuk KINFOLK</span>
          </span>
        </Link>
      </div>
      <p className="mt-3 text-[11px] text-silver-500">Halaman dibuka di tab baru — kamu tetap di plaza.</p>
    </PanelShell>
  );
}

// ------------------------------------------------------------------ Papan Misi
export function QuestPanel({
  quest,
  busy,
  error,
  onTake,
  onClaim,
  onClose,
}: {
  quest: Quest | null;
  busy: boolean;
  error: string | null;
  onTake: () => void;
  onClaim: () => void;
  onClose: () => void;
}) {
  const done = !!quest && quest.progress >= quest.target;
  return (
    <PanelShell title="Papan Misi" icon={<ScrollText className="size-4" aria-hidden />} onClose={onClose}>
      {!quest ? (
        <>
          <p className="text-sm text-silver-300">Satu quest harian per akun. Reset tiap tengah malam (WIB).</p>
          <button type="button" onClick={onTake} disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-sm font-semibold text-ink-950 disabled:opacity-60">
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Ambil quest hari ini
          </button>
        </>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <p className="text-[10px] uppercase tracking-[0.3em] text-silver-500">Quest harian</p>
          <p className="mt-1 text-sm font-medium">{QUEST_TEXT[quest.quest] ?? quest.quest}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-amber-300" style={{ width: `${(quest.progress / quest.target) * 100}%` }} />
          </div>
          <p className="mt-1.5 flex justify-between text-[11px] text-silver-400">
            <span>
              {quest.progress}/{quest.target}
            </span>
            <span className="text-amber-200">Hadiah {quest.reward} koin</span>
          </p>
          {quest.claimed ? (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-emerald-300">
              <Check className="size-4" aria-hidden /> Hadiah sudah diklaim. Sampai besok!
            </p>
          ) : (
            <button
              type="button"
              onClick={onClaim}
              disabled={!done || busy}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-sm font-semibold text-ink-950 disabled:opacity-40"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {done ? `Klaim ${quest.reward} koin` : "Kalahkan monster di luar Zona Aman"}
            </button>
          )}
        </div>
      )}
      {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
    </PanelShell>
  );
}

// ------------------------------------------------------------------ Merchant Market
export function MarketPanel({
  coins,
  owned,
  busy,
  error,
  onBuy,
  onClose,
  gearTab,
}: {
  coins: number;
  owned: ReadonlySet<string>;
  busy: string | null;
  error: string | null;
  onBuy: (item: string) => void;
  onClose: () => void;
  /** Isi tab "Weapons & Artifacts" (toko gear + Mystery Chest). */
  gearTab?: ReactNode;
}) {
  const [tab, setTab] = useState<"cosmetic" | "gear">("cosmetic");
  return (
    <PanelShell title="Merchant Market" icon={<ShoppingBag className="size-4" aria-hidden />} onClose={onClose} wide>
      {gearTab && (
        <div className="mb-4 flex gap-1 rounded-full bg-white/[0.05] p-1" role="tablist" aria-label="Kategori toko">
          {(
            [
              ["cosmetic", "Kosmetik"],
              ["gear", "Weapons & Artifacts"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tab === id ? "bg-amber-300 text-ink-950" : "text-silver-300 hover:bg-white/10"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {gearTab && tab === "gear" ? (
        <>
          {error && <p className="mb-3 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
          {gearTab}
        </>
      ) : (
      <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-silver-300">Barang yang dibeli masuk ke lemari akun — bisa dipakai semua karaktermu.</p>
        <CoinBadge coins={coins} />
      </div>
      {error && <p className="mb-3 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
      <div className="space-y-4">
        {SHOP_SECTIONS.map(({ title, key }) => {
          const items = (partOptions[key] as readonly Option[]).filter((o) => priceOf(key, o.id) > 0);
          if (!items.length) return null;
          return (
            <div key={key}>
              <p className="mb-2 text-[10px] uppercase tracking-[0.3em] text-silver-500">{title}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {items.map((o) => {
                  const id = itemId(key, o.id);
                  const have = owned.has(id);
                  const price = priceOf(key, o.id);
                  return (
                    <div key={id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2">
                      {o.swatch ? <span className="size-6 shrink-0 rounded-full ring-1 ring-black/30" style={{ background: o.swatch }} aria-hidden /> : <Shirt className="size-5 shrink-0 text-silver-400" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate text-xs">{o.label}</span>
                      {have ? (
                        <span className="flex items-center gap-1 text-[11px] text-emerald-300">
                          <Check className="size-3.5" aria-hidden /> Punya
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuy(id)}
                          disabled={busy !== null || coins < price}
                          className="flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-semibold text-ink-950 disabled:opacity-40"
                        >
                          {busy === id ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Coins className="size-3" aria-hidden />}
                          {price}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}
    </PanelShell>
  );
}

export function CoinBadge({ coins }: { coins: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
      <Coins className="size-3.5" aria-hidden /> {coins}
    </span>
  );
}

// ------------------------------------------------------------------ Lemari (Wardrobe)
const WARDROBE_ROWS: { label: string; key: PartKey; list: readonly Option[]; color?: boolean }[] = [
  { label: "Gaya rambut", key: "hair", list: hairs },
  { label: "Warna rambut", key: "hairColor", list: hairColors, color: true },
  { label: "Brewok", key: "beard", list: beards },
  { label: "Atasan", key: "top", list: topStyles },
  { label: "Warna atasan", key: "topColor", list: fabricColors, color: true },
  { label: "Bawahan", key: "bottom", list: bottomStyles },
  { label: "Warna bawahan", key: "bottomColor", list: fabricColors, color: true },
  { label: "Sepatu", key: "shoes", list: shoeStyles },
  { label: "Warna sepatu", key: "shoeColor", list: fabricColors, color: true },
  { label: "Aksesori", key: "extra", list: extras },
  { label: "Aura", key: "glow", list: glows, color: true },
];

export function WardrobePanel({
  original,
  owned,
  saving,
  error,
  onPreview,
  onSave,
  onClose,
}: {
  original: CharacterConfig;
  owned: ReadonlySet<string> | null;
  saving: boolean;
  error: string | null;
  onPreview: (c: CharacterConfig) => void;
  onSave: (c: CharacterConfig) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(original);
  const changed = useMemo(() => JSON.stringify(draft) !== JSON.stringify(original), [draft, original]);
  const pick = (key: PartKey, id: string) => {
    const next = { ...draft, [key]: id } as CharacterConfig;
    setDraft(next);
    onPreview(next);
  };
  return (
    <PanelShell
      title="Lemari"
      icon={<Shirt className="size-4" aria-hidden />}
      onClose={() => {
        if (changed) onPreview(original);
        onClose();
      }}
      wide
    >
      <p className="mb-4 text-sm text-silver-300">Mix & match dari koleksi akunmu. Item terkunci bisa dibeli di Merchant Market (timur).</p>
      <div className="space-y-3.5">
        {WARDROBE_ROWS.filter((r) => r.key !== "beard" || draft.gender === "m").map((row) => (
          <div key={row.key}>
            <p className="mb-1.5 text-[10px] uppercase tracking-[0.3em] text-silver-500">{row.label}</p>
            <div className="flex flex-wrap gap-1.5">
              {(row.key === "hair" ? (hairsFor(draft.gender) as readonly Option[]) : row.list).map((o) => {
                const ok = canWear(row.key, o.id, owned, original);
                const active = draft[row.key] === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={!ok}
                    onClick={() => pick(row.key, o.id)}
                    title={ok ? o.label : `${o.label} — ${priceOf(row.key, o.id)} koin di Merchant Market`}
                    aria-pressed={active}
                    className={cn(
                      "relative flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-40",
                      active ? "border-white bg-white text-ink-950" : "border-white/15 text-silver-200 hover:border-white/40",
                    )}
                  >
                    {row.color && o.swatch && <span className="size-3.5 rounded-full ring-1 ring-black/30" style={{ background: o.swatch }} aria-hidden />}
                    {o.label}
                    {!ok && <Lock className="size-3" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
      <div className="sticky bottom-0 mt-5 flex justify-end gap-2 bg-linear-to-t from-ink-950/90 pt-3">
        <button
          type="button"
          onClick={() => {
            setDraft(original);
            onPreview(original);
          }}
          disabled={!changed || saving}
          className="rounded-full border border-white/20 px-4 py-2 text-xs disabled:opacity-40"
        >
          Reset
        </button>
        <button type="button" onClick={() => onSave(draft)} disabled={!changed || saving} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-950 disabled:opacity-40">
          {saving && <Loader2 className="size-3.5 animate-spin" aria-hidden />} Simpan gaya
        </button>
      </div>
    </PanelShell>
  );
}
