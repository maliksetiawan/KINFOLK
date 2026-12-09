"use client";

// Modal "Assign Stat Points": bagi Attribute Points (AP) ke 5 atribut dengan pratinjau langsung.
// Draft baru disimpan ke server saat Confirm (game_assign_stats memvalidasi totalnya).

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Loader2, Minus, Plus, RotateCcw, X } from "lucide-react";
import type { CharacterConfig } from "@/lib/character/config";
import { ATTRS, attrDetails, combatProfile, spentAP, totalAP, type Alloc, type AttrId } from "@/lib/character/progression";
import { fmt, type GearTotals } from "@/lib/character/gear";
import { cn } from "@/lib/format";

export function AssignStatPointsModal({
  config,
  level,
  saved,
  gear,
  readOnly = false,
  onClose,
  onConfirm,
}: {
  config: CharacterConfig;
  level: number;
  /** Alokasi yang tersimpan saat ini. */
  saved: Alloc;
  /** Bonus gear terpasang (supaya Total Power sama dengan menu profil). */
  gear?: GearTotals;
  /** Lihat saja (mis. tanpa akun). */
  readOnly?: boolean;
  onClose: () => void;
  onConfirm: (alloc: Alloc) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Alloc>(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = totalAP(level);
  const savedLeft = Math.max(0, total - spentAP(saved));
  const left = total - spentAP(draft);
  const before = useMemo(() => combatProfile(config, level, saved, gear), [config, level, saved, gear]);
  const after = useMemo(() => combatProfile(config, level, draft, gear), [config, level, draft, gear]);
  const changed = (Object.keys(draft) as AttrId[]).some((k) => draft[k] !== saved[k]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const set = (id: AttrId, value: number) => {
    setError(null);
    setDraft((d) => {
      const others = spentAP(d) - d[id];
      return { ...d, [id]: Math.max(0, Math.min(value, total - others)) };
    });
  };

  const confirm = async () => {
    if (!changed || busy || left < 0) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(draft);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="assign-title" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="arise-panel relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sky-300/15 px-5 py-4">
          <h2 id="assign-title" className="font-display text-lg font-bold tracking-[0.14em] text-sky-50 sm:text-xl">
            Assign Stat Points
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-md text-white/70 transition hover:bg-white/10 hover:text-white">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* 5 baris atribut */}
        <ul className="flex-1 divide-y divide-white/[0.06] overflow-y-auto px-3 sm:px-5">
          {ATTRS.map((a) => {
            const now = after.attrs[a.id];
            const was = before.attrs[a.id];
            const up = now > was;
            const down = now < was;
            const detNow = attrDetails(a.id, after);
            const detWas = attrDetails(a.id, before);
            return (
              <li key={a.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[minmax(0,1.3fr)_5.5rem_auto]">
                <div className="min-w-0">
                  <p className="text-sm font-bold tracking-wide text-amber-300">{a.name}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-white/85">
                    {detNow.map((d, i) => (
                      <span key={d.label} className="whitespace-nowrap">
                        {d.label}{" "}
                        <b className={cn("tabular-nums", d.value !== detWas[i].value ? "text-emerald-300" : "text-white")}>{d.value}</b>
                        {d.value !== detWas[i].value && <span className="text-white/40 line-through decoration-white/30"> {detWas[i].value}</span>}
                      </span>
                    ))}
                  </p>
                </div>
                {/* Nilai atribut (pratinjau langsung) */}
                <p
                  className={cn(
                    "order-first col-span-2 text-center font-display text-3xl font-bold tabular-nums transition-colors sm:order-none sm:col-span-1",
                    up ? "text-emerald-400 [text-shadow:0_0_14px_rgba(52,211,153,0.6)]" : down ? "text-amber-300 [text-shadow:0_0_12px_rgba(251,191,36,0.5)]" : "text-white",
                  )}
                  aria-label={`${a.name} ${now}`}
                >
                  {now}
                </p>
                {/* Kontrol */}
                <div className="col-span-2 flex items-center justify-end gap-1.5 sm:col-span-1">
                  <CtrlButton label={`Reset ${a.name}`} onClick={() => set(a.id, 0)} disabled={readOnly || draft[a.id] === 0}>
                    <RotateCcw className="size-3.5" aria-hidden />
                  </CtrlButton>
                  <CtrlButton label={`Kurangi ${a.name}`} onClick={() => set(a.id, draft[a.id] - 1)} disabled={readOnly || draft[a.id] === 0}>
                    <Minus className="size-4" aria-hidden />
                  </CtrlButton>
                  <span className="w-10 text-center text-sm font-bold tabular-nums text-sky-100" title="Poin yang dialokasikan">
                    {draft[a.id]}
                  </span>
                  <CtrlButton label={`Tambah ${a.name}`} onClick={() => set(a.id, draft[a.id] + 1)} disabled={readOnly || left <= 0} accent>
                    <Plus className="size-4" aria-hidden />
                  </CtrlButton>
                  <CtrlButton label={`Tambah 10 ${a.name}`} onClick={() => set(a.id, draft[a.id] + 10)} disabled={readOnly || left <= 0} accent wide>
                    +10
                  </CtrlButton>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Footer */}
        <div className="border-t border-sky-300/15 bg-black/30 px-5 py-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm">
              <span className="rounded-sm bg-sky-400/15 px-2 py-0.5 text-xs font-bold tracking-[0.2em] text-sky-200">AP</span>
              <span className="tabular-nums text-white/70">{savedLeft}</span>
              <ArrowRight className="size-3.5 text-white/40" aria-hidden />
              <b className={cn("tabular-nums", left !== savedLeft ? "text-emerald-300" : "text-white")}>{left}</b>
            </p>
            <p className="text-right text-[11px] text-white/55">
              Total Power{" "}
              <b className="tabular-nums text-amber-200">{fmt(before.power)}</b>
              {after.power !== before.power && (
                <>
                  {" "}
                  → <b className="tabular-nums text-emerald-300">{fmt(after.power)}</b>
                </>
              )}
            </p>
          </div>
          {error && <p className="mb-2 text-xs text-rose-300">{error}</p>}
          {readOnly && <p className="mb-2 text-xs text-white/60">Masuk dengan akun untuk mengatur poin.</p>}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setDraft({ str: 0, vit: 0, agi: 0, int: 0, per: 0 });
              }}
              disabled={readOnly || spentAP(draft) === 0}
              className="arise-btn h-12 border-white/20 bg-white/[0.04] text-sm font-bold tracking-[0.2em] text-white/85 hover:bg-white/10 disabled:opacity-40"
            >
              RESET
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={readOnly || !changed || busy || left < 0}
              className="arise-btn inline-flex h-12 items-center justify-center gap-2 border-sky-300/60 bg-sky-500/80 text-sm font-bold tracking-[0.2em] text-white shadow-[0_0_24px_rgba(56,189,248,0.45)] hover:bg-sky-400 disabled:opacity-40 disabled:shadow-none"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              CONFIRM
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CtrlButton({ label, onClick, disabled, accent = false, wide = false, children }: { label: string; onClick: () => void; disabled?: boolean; accent?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-8 place-items-center rounded-md border text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-30",
        wide ? "w-11" : "w-8",
        accent ? "border-sky-300/40 bg-sky-400/15 text-sky-100 hover:bg-sky-400/30" : "border-white/15 bg-white/[0.04] text-white/80 hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}
