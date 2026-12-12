"use client";

// Costume Boutique (beli + "Coba Pakai") & Wardrobe kostum (pasang/lepas, toggle tampil, Collection Bonus).
// Kostum hanya mengubah tampilan — stat, Power & efek pasif tetap dari gear.

import { useEffect, useState } from "react";
import { Check, Coins, Crown, Eye, EyeOff, Feather, Loader2, Palette, Shirt, Sparkles, Sword } from "lucide-react";
import { collectionBonus, costumeConfig, COSTUME_CATALOG, COSTUME_SLOT_NAME, COSTUME_SLOTS, HAIR_DYES, HAIR_TWO_TONE, RARITY_LABEL, type CostumeDef, type CostumeLook, type CostumeRarity, type CostumeSlot, type CostumeState } from "@/lib/character/costumes";
import { hairColors, type CharacterConfig } from "@/lib/character/config";
import { fmt } from "@/lib/character/gear";
import { cn } from "@/lib/format";

/** Gambar kostum: karaktermu sendiri memakai kostum itu (render offscreen, di-cache). Ikon = placeholder. */
function CostumeArt({ def, base, className, black = false, dye = null }: { def: CostumeDef; base?: CharacterConfig | null; className?: string; black?: boolean; dye?: string | null }) {
  const [img, setImg] = useState<{ key: string; url: string } | null>(null);
  const key = base ? `${def.id}|${black}|${dye}|${JSON.stringify(base)}` : "";
  useEffect(() => {
    if (!base) return;
    let alive = true;
    const look: CostumeLook = { [def.slot]: def.id, ...(black ? { hairBlack: true } : {}), ...(dye ? { hairDye: dye } : {}) };
    const frame = def.slot === "wings" ? "back" : def.slot === "headwear" ? "face" : "full";
    import("@/lib/character/thumbs")
      .then(({ getThumbnailer }) => getThumbnailer().render({ ...costumeConfig(base, look), pose: "stand" }, frame, look))
      .then((url) => alive && setImg({ key, url }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [base, def, key, black, dye]);
  const Icon = def.slot === "wings" ? Feather : def.slot === "outfit" ? Shirt : def.slot === "headwear" ? Crown : Sword;
  return (
    <span
      className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-inset ring-white/15", className)}
      style={{ background: `radial-gradient(circle at 50% 35%, ${def.accent}55, rgba(10,10,20,0.85) 70%)`, color: def.accent }}
      aria-hidden
    >
      {img && img.key === key ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL hasil render WebGL
        <img src={img.url} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        <Icon className={cn("size-6 drop-shadow-[0_0_8px_currentColor]", base && "animate-pulse")} />
      )}
    </span>
  );
}

const RARITY_STYLE: Record<CostumeRarity, string> = {
  A: "bg-slate-300/20 text-slate-100 ring-slate-300/40",
  S: "bg-sky-400/20 text-sky-100 ring-sky-300/50",
  Mythic: "bg-[linear-gradient(90deg,#f59e0b,#d946ef)] text-white ring-amber-200/60 shadow-[0_0_10px_rgba(245,158,11,0.45)]",
};
function RarityBadge({ rarity }: { rarity: CostumeRarity }) {
  return <span className={cn("rounded-full px-2 py-px text-[9px] font-black uppercase tracking-wider ring-1 ring-inset", RARITY_STYLE[rarity])}>{RARITY_LABEL[rarity]}</span>;
}

export function CostumeBoutique({
  coins,
  owned,
  busy,
  tryOn,
  onTry,
  onBuy,
  base = null,
}: {
  /** Tampilan karakter (tanpa kostum) untuk gambar kartu. */
  base?: CharacterConfig | null;
  coins: number;
  owned: readonly string[];
  busy: string | null;
  /** Kostum yang sedang dicoba (preview di karakter). */
  tryOn: string | null;
  onTry: (id: string | null) => void;
  onBuy: (id: string) => void;
}) {
  const [filter, setFilter] = useState<CostumeSlot | "all">("all");
  // Kostum eksklusif (mis. Umbral Sovereign) tidak dijual — hanya diberikan admin.
  const shop = COSTUME_CATALOG.filter((d) => !d.exclusive);
  const list = shop.filter((d) => filter === "all" || d.slot === filter);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1 rounded-full bg-white/[0.05] p-1" role="tablist" aria-label="Kategori kostum">
        {(["all", ...COSTUME_SLOTS] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn("flex-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition", filter === f ? "bg-sky-300 text-ink-950" : "text-silver-300 hover:bg-white/10")}
          >
            {f === "all" ? "Semua" : COSTUME_SLOT_NAME[f]}
            <span className="ml-1 opacity-60">{f === "all" ? shop.length : shop.filter((d) => d.slot === f).length}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-silver-300">Kostum = tampilan saja (stat tetap dari gear). Dimiliki per karakter — dipakai lewat Profil → Costume [I].</p>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
          <Coins className="size-3.5" aria-hidden /> {fmt(coins)}
        </span>
      </div>
      {(filter === "all" || filter === "headwear") && (
        <div className="rounded-2xl border border-fuchsia-300/30 bg-[linear-gradient(135deg,rgba(217,70,239,0.1),rgba(255,255,255,0.02))] p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.25em] text-fuchsia-200/80">
            <Palette className="size-3.5" aria-hidden /> Pewarna Rambut Kostum
          </p>
          <p className="mt-0.5 text-[11px] text-silver-300">Khusus Monarch Messy Spiky Hair & Empress Long Layered Hair. Beli sekali per karakter, lalu pilih warnanya di Profil → Costume [I] (di sebelah Asli / Hitam). Preview butuh salah satu rambut itu sedang dipakai.</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {HAIR_DYES.map((d) => {
              const have = owned.includes(d.id);
              const trying = tryOn === d.id;
              return (
                <div key={d.id} className={cn("flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2", trying ? "border-sky-300/70 bg-sky-300/10" : "border-white/10 bg-white/[0.03]")}>
                  <button
                    type="button"
                    onClick={() => onTry(trying ? null : d.id)}
                    title={trying ? "Lepas preview" : "Coba warna ini (preview)"}
                    className="size-9 rounded-full ring-2 ring-white/30 transition hover:scale-110"
                    style={{ background: `radial-gradient(circle at 35% 30%, #ffffff66, ${d.swatch} 55%)`, boxShadow: `0 0 12px ${d.swatch}88` }}
                    aria-label={`Preview ${d.name}`}
                  />
                  <span className="text-center text-[10px] font-semibold leading-tight text-white">{d.name}</span>
                  {have ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-200">
                      <Check className="size-3" aria-hidden /> Dimiliki
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null || coins < d.price}
                      onClick={() => onBuy(d.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-black transition hover:bg-amber-200 disabled:opacity-40"
                    >
                      {busy === `costume-${d.id}` ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Coins className="size-3" aria-hidden />}
                      {fmt(d.price)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {list.map((def) => {
        const have = owned.includes(def.id);
        const trying = tryOn === def.id;
        return (
          <div key={def.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-3.5" style={{ borderColor: `${def.accent}55`, background: `linear-gradient(135deg, ${def.accent}14, rgba(255,255,255,0.02))` }}>
            <CostumeArt def={def} base={base} className="size-24" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-[0.25em] text-silver-400">
                {COSTUME_SLOT_NAME[def.slot]} · Set {def.set}
              </p>
              <p className="flex flex-wrap items-center gap-2 font-semibold text-white">
                {def.name}
                <RarityBadge rarity={def.rarity} />
              </p>
              <p className="text-[11px] text-silver-300">{def.desc}</p>
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => onTry(trying ? null : def.id)}
                className={cn("rounded-full px-3 py-1.5 text-xs font-semibold transition", trying ? "bg-sky-300 text-black" : "bg-white/10 text-white hover:bg-white/20")}
              >
                {trying ? "Lepas Preview" : "Coba Pakai (Preview)"}
              </button>
              {have ? (
                <span className="inline-flex items-center justify-center gap-1 rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                  <Check className="size-3.5" aria-hidden /> Dimiliki
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy !== null || coins < def.price}
                  onClick={() => onBuy(def.id)}
                  className="inline-flex items-center justify-center gap-1 rounded-full bg-amber-300 px-3 py-1.5 text-xs font-bold text-black transition hover:bg-amber-200 disabled:opacity-40"
                >
                  {busy === `costume-${def.id}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Coins className="size-3.5" aria-hidden />}
                  {fmt(def.price)}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CostumeWardrobe({
  owned,
  state,
  saving,
  error,
  onChange,
  base = null,
}: {
  base?: CharacterConfig | null;
  owned: readonly string[];
  state: CostumeState;
  saving: boolean;
  error: string | null;
  onChange: (next: CostumeState) => void;
}) {
  const bonus = collectionBonus(owned);
  return (
    <div className="space-y-3">
      <div className="arise-panel flex items-center justify-between gap-3 p-3.5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sky-200/70">Vanity Layer</p>
          <p className="text-sm font-semibold text-white">Tampilkan Costume</p>
          <p className="text-[11px] text-white/55">Mati = tampilan kembali ke armor/helm/sayap dari gear.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={state.show}
          disabled={saving}
          onClick={() => onChange({ ...state, show: !state.show })}
          className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50", state.show ? "bg-sky-300 text-black" : "bg-white/10 text-white/80")}
        >
          {state.show ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
          {state.show ? "Aktif" : "Mati"}
        </button>
      </div>

      <div className="arise-panel p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-100">
          <Sparkles className="size-3.5" aria-hidden /> Collection Bonus: +{bonus}% All Stats
        </p>
        <p className="mt-0.5 text-[11px] text-white/50">
          {bonus}/{COSTUME_CATALOG.length} kostum terkoleksi · bonus koleksi bersifat tampilan (stat & Power tetap dari gear).
        </p>
      </div>

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

      {COSTUME_SLOTS.map((slot) => {
        const mine = COSTUME_CATALOG.filter((d) => d.slot === slot && owned.includes(d.id));
        return (
          <div key={slot}>
            <p className="mb-1.5 text-[10px] uppercase tracking-[0.3em] text-silver-500">{COSTUME_SLOT_NAME[slot]}</p>
            {mine.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-[11px] text-white/45">Belum punya — beli di Costume Boutique (Merchant Market).</p>
            ) : (
              <div className="space-y-1.5">
                {mine.map((def) => {
                  const on = state.equip[slot] === def.id;
                  return (
                    <div key={def.id} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", on ? "border-sky-300/50 bg-sky-300/10" : "border-white/10 bg-white/[0.03]")}>
                      <CostumeArt
                        def={def}
                        base={base}
                        black={!!state.hairBlack && HAIR_TWO_TONE.includes(def.id)}
                        dye={HAIR_TWO_TONE.includes(def.id) && state.hairDye && owned.includes(state.hairDye) ? state.hairDye : null}
                        className="size-14"
                      />
                      <div className="min-w-0 flex-1 text-sm font-semibold text-white">
                        <span className="block truncate">{def.name}</span>
                        <span className="flex flex-wrap items-center gap-2">
                          <RarityBadge rarity={def.rarity} />
                          {HAIR_TWO_TONE.includes(def.id) && (
                            <span className="flex flex-wrap gap-1" role="group" aria-label="Warna rambut">
                              {[
                                { id: "asli", name: "Asli", swatch: hairColors.find((c) => c.id === base?.hairColor)?.swatch ?? "#888" },
                                { id: "hitam", name: "Hitam", swatch: "#1d1a19" },
                                ...HAIR_DYES.filter((d) => owned.includes(d.id)).map((d) => ({ id: d.id, name: d.name, swatch: d.swatch })),
                              ].map((opt) => {
                                const current = state.hairDye && owned.includes(state.hairDye) ? state.hairDye : state.hairBlack ? "hitam" : "asli";
                                const active = state.equip[slot] === def.id ? current === opt.id : opt.id === "asli";
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={saving}
                                    aria-pressed={active}
                                    title={opt.id === "asli" ? "Pakai warna rambut karaktermu" : `Warna ${opt.name}`}
                                    onClick={() => {
                                      const next: CostumeState = { ...state, equip: { ...state.equip, [slot]: def.id } };
                                      delete next.hairDye;
                                      next.hairBlack = opt.id === "hitam";
                                      if (opt.id !== "asli" && opt.id !== "hitam") {
                                        next.hairBlack = false;
                                        next.hairDye = opt.id;
                                      }
                                      onChange(next);
                                    }}
                                    className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset transition disabled:opacity-50", active ? "bg-sky-300/20 text-white ring-sky-300/70" : "text-white/60 ring-white/15 hover:bg-white/10")}
                                  >
                                    <span className="size-2.5 rounded-full ring-1 ring-white/40" style={{ background: opt.swatch }} aria-hidden />
                                    {opt.name}
                                  </button>
                                );
                              })}
                            </span>
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          const equip = { ...state.equip };
                          if (on) delete equip[slot];
                          else equip[slot] = def.id;
                          onChange({ ...state, equip });
                        }}
                        className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50", on ? "bg-white/10 text-white hover:bg-white/20" : "bg-sky-300 text-black hover:bg-sky-200")}
                      >
                        {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : on ? "Unequip" : "Equip"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
