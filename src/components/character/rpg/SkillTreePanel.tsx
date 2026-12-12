"use client";

// Diagram Skill Tree (Root → Cabang A, B & C Awakening) + loadout bebas [E] [R] [Q] & Pasif.
// Node: Terkunci (gelap + gembok) · Siap Dibuka (border berdenyut) · Terbuka (ikon menyala + level).
// Upgrade level skill 1–5 (Skill Scroll + koin), Preset loadout A/B, Reset SP.

import { useMemo, useState } from "react";
import { ArrowUpCircle, Coins, Loader2, Lock, RotateCcw, ScrollText, X } from "lucide-react";
import type { RoleId } from "@/lib/character/config";
import { skillManaCost } from "@/lib/character/progression";
import {
  BRANCHES,
  equipSkill,
  AWAKEN_TEXT,
  freeSP,
  LOADOUT_SLOTS,
  loadPreset,
  MARK_LABEL,
  savePreset,
  SKILL_MAX_LEVEL,
  skillCdCut,
  skillLevel,
  skillPower,
  skillUpgradeCost,
  loadoutFor,
  nodeState,
  resetTree,
  SKILL_TREES,
  SLOT_KIND,
  SLOT_LABEL,
  spentSP,
  totalSP,
  unequipSlot,
  unlockSkill,
  type LoadoutSlot,
  type SkillBuild,
  type SkillNode,
} from "@/lib/character/skills";
import { SkillArt } from "./SkillIcon";
import { cn } from "@/lib/format";

/** Posisi node (persen) di kanvas pohon. */
const POS: Record<string, { x: number; y: number }> = {
  root: { x: 50, y: 8 },
  A0: { x: 17, y: 43 },
  A1: { x: 17, y: 67 },
  A2: { x: 17, y: 90 },
  B0: { x: 50, y: 43 },
  B1: { x: 50, y: 67 },
  B2: { x: 50, y: 90 },
  C0: { x: 83, y: 43 },
  C1: { x: 83, y: 67 },
  C2: { x: 83, y: 90 },
};
const KIND_LABEL: Record<SkillNode["kind"], string> = { basic: "Serangan dasar", active: "Active · [E] / [R]", passive: "Passive", ult: "Ultimate · [Q]" };

export function SkillTreePanel({
  role,
  level,
  build,
  cdr,
  readOnly,
  onChange,
  coins = null,
  scrolls = null,
  onUpgrade,
}: {
  role: RoleId;
  level: number;
  build: SkillBuild;
  /** Cooldown reduction (untuk menampilkan cooldown akhir). */
  cdr: number;
  readOnly: boolean;
  /** Simpan build baru (server memvalidasi). */
  onChange: (next: SkillBuild) => Promise<void>;
  /** Saldo untuk upgrade level skill (null = belum dimuat). */
  coins?: number | null;
  scrolls?: number | null;
  /** Naikkan level skill (server memotong koin & scroll). */
  onUpgrade?: (skillId: string) => Promise<void>;
}) {
  const tree = SKILL_TREES[role];
  const [selected, setSelected] = useState<string>(tree[1].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sel = tree.find((n) => n.id === selected) ?? tree[0];
  const loadout = useMemo(() => loadoutFor(build, role), [build, role]);
  const total = totalSP(level) + build.bonusSP;
  const free = freeSP(build, role, level);
  const spent = spentSP(build, role);

  const posOf = (n: SkillNode) => {
    if (n.branch === "root") return POS.root;
    const i = tree.filter((x) => x.branch === n.branch).indexOf(n);
    return POS[`${n.branch}${i}`];
  };

  const run = async (fn: () => Promise<void>) => {
    if (readOnly || busy) return;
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
  const save = (next: SkillBuild) => (next === build ? Promise.resolve() : run(() => onChange(next)));

  // Garis penghubung: root → A0/B0, lalu berurutan di tiap cabang.
  const links: { from: SkillNode; to: SkillNode }[] = [];
  for (const n of tree) {
    if (n.branch === "root") continue;
    const parent = n.parent ? tree.find((x) => x.id === n.parent) : tree[0];
    if (parent) links.push({ from: parent, to: n });
  }
  const st = nodeState(build, sel, level);
  const selLv = skillLevel(build, sel.id);
  const upCost = skillUpgradeCost(selLv);
  const upgradable = sel.kind === "active" || sel.kind === "ult";
  const canUpgrade = st.state === "unlocked" && upgradable && selLv < SKILL_MAX_LEVEL;
  const affordable = coins !== null && scrolls !== null && coins >= upCost.coins && scrolls >= upCost.scrolls;
  const equippedIn = LOADOUT_SLOTS.filter((s) => loadout[s] === sel.id);

  return (
    <div className="arise-panel flex flex-col gap-3 p-4">
      {/* Header: SP + reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-sky-100/85">
          <span className="h-3 w-0.5 bg-sky-300 shadow-[0_0_8px_#7dd3fc]" aria-hidden />
          Skill Tree
        </h3>
        <div className="flex items-center gap-2">
          <span className={cn("rounded-sm px-2 py-0.5 text-xs font-bold tabular-nums", free > 0 ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40" : "bg-white/10 text-white/70")} title="Skill Points: +1 tiap kelipatan 5 level">
            SP {free} <span className="font-normal text-white/50">/ {total}</span>
          </span>
          {scrolls !== null && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-white/10 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-100" title="Skill Scroll: drop bos & elite, atau beli di Merchant">
              <ScrollText className="size-3" aria-hidden /> {scrolls}
            </span>
          )}
          <button
            type="button"
            onClick={() => save(resetTree(build, role))}
            disabled={readOnly || busy || spent === 0}
            title="Kembalikan semua SP kelas ini (level skill tetap tersimpan)"
            className="arise-btn inline-flex items-center gap-1 border-white/20 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-white/80 transition hover:bg-white/10 disabled:opacity-35"
          >
            <RotateCcw className="size-3" aria-hidden /> RESET SP
          </button>
        </div>
      </div>

      {/* Diagram pohon */}
      <div className="relative h-[24rem] w-full select-none">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {links.map(({ from, to }) => {
            const a = posOf(from);
            const b = posOf(to);
            const on = nodeState(build, to, level).state === "unlocked";
            const color = to.branch === "root" ? "#fff" : BRANCHES[role][to.branch as "A" | "B" | "C"].color;
            const mid = (a.y + b.y) / 2;
            return (
              <path
                key={to.id}
                d={`M ${a.x} ${a.y} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${b.y}`}
                fill="none"
                stroke={on ? color : "rgba(255,255,255,0.18)"}
                strokeWidth={on ? 0.9 : 0.5}
                strokeDasharray={on ? undefined : "1.5 1.2"}
                vectorEffect="non-scaling-stroke"
                style={on ? { filter: `drop-shadow(0 0 3px ${color})` } : undefined}
              />
            );
          })}
        </svg>
        {(["A", "B", "C"] as const).map((br) => (
          <p key={br} className="absolute -translate-x-1/2 text-center text-[10px] font-bold uppercase tracking-[0.2em]" style={{ left: `${POS[`${br}0`].x}%`, top: `${POS[`${br}0`].y - 21}%`, color: BRANCHES[role][br].color }}>
            {BRANCHES[role][br].name}
            <span className="block text-[9px] font-normal normal-case tracking-normal text-white/45">{BRANCHES[role][br].desc}</span>
          </p>
        ))}
        {tree.map((n) => {
          const p = posOf(n);
          const s = nodeState(build, n, level).state;
          const equipped = LOADOUT_SLOTS.find((k) => loadout[k] === n.id);
          const lv = skillLevel(build, n.id);
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelected(n.id)}
              aria-pressed={selected === n.id}
              aria-label={`${n.name} — ${s === "unlocked" ? "terbuka" : s === "ready" ? "siap dibuka" : "terkunci"}`}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              <span
                className={cn(
                  "arise-slot relative grid size-12 place-items-center transition",
                  s === "locked" && "opacity-45 grayscale",
                  s === "ready" && "skill-node-ready",
                  selected === n.id && "ring-2 ring-white/80 ring-offset-2 ring-offset-transparent",
                  n.kind === "ult" && "size-14",
                )}
                style={s === "unlocked" ? { borderColor: n.color, boxShadow: `inset 0 0 16px ${n.color}66, 0 0 14px ${n.color}55` } : s === "ready" ? ({ "--node": n.color } as React.CSSProperties) : undefined}
              >
                {s === "locked" ? <Lock className="size-4 text-white/70" aria-hidden /> : <SkillArt id={n.id} size={n.kind === "ult" ? 48 : 40} color={s === "unlocked" ? n.color : "rgba(255,255,255,0.75)"} inset={0.05} className={s === "unlocked" ? undefined : "opacity-75"} />}
                {equipped && <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-sm bg-white px-0.5 text-[9px] font-bold text-black">{equipped === "P" ? "P" : equipped}</span>}
                {s === "unlocked" && (n.kind === "active" || n.kind === "ult") && (
                  <span
                    className={cn("absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm px-1 text-[8px] font-black tabular-nums", lv >= SKILL_MAX_LEVEL ? "bg-amber-300 text-black shadow-[0_0_8px_#fcd34d]" : "bg-black/80 text-white/90")}
                  >
                    {lv >= SKILL_MAX_LEVEL ? "AWK" : `Lv${lv}`}
                  </span>
                )}
              </span>
              <span className={cn("max-w-[6.5rem] truncate text-[10px] font-semibold leading-tight", s === "locked" ? "text-white/40" : "text-white/90")}>{n.name}</span>
            </button>
          );
        })}
      </div>

      {/* Detail node terpilih + aksi */}
      <div className="rounded-sm border border-white/10 bg-white/[0.03] p-3">
        <div className="flex items-start gap-3">
          <span className="arise-slot grid size-11 shrink-0 place-items-center" style={{ borderColor: `${sel.color}88` }}>
            <SkillArt id={sel.id} size={38} color={sel.color} inset={0.05} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">
              {KIND_LABEL[sel.kind]}
              {sel.kind !== "basic" && ` · Lv. ${sel.req} · ${sel.cost} SP`}
            </p>
            <p className="text-sm font-bold" style={{ color: sel.color }}>
              {sel.name}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-white/80">{sel.desc}</p>
            {(sel.kind === "active" || sel.kind === "ult") && (
              <>
                <p className="mt-1 text-[11px] text-white/55">
                  {skillManaCost(sel.mana, level, selLv)} MP · cooldown {(Math.max(1, sel.cd - skillCdCut(selLv)) * (1 - cdr)).toFixed(1)} dtk · damage ×{skillPower(selLv).toFixed(2)}
                  {sel.mark && <span className="ml-1 rounded-sm bg-white/10 px-1 font-bold text-amber-200">[{MARK_LABEL[sel.mark]}]</span>}
                </p>
                {/* Tabel scaling per level */}
                <div className="mt-1.5 grid grid-cols-5 gap-1 text-center text-[9px] tabular-nums">
                  {Array.from({ length: SKILL_MAX_LEVEL }, (_, i) => i + 1).map((l) => (
                    <span key={l} className={cn("rounded-sm px-1 py-0.5", l === selLv ? "bg-sky-500/30 text-white ring-1 ring-sky-300/60" : l < selLv ? "bg-white/10 text-white/70" : "bg-white/[0.03] text-white/40")}>
                      Lv{l}
                      <br />+{Math.round((skillPower(l) - 1) * 100)}% · −{skillCdCut(l)}s
                    </span>
                  ))}
                </div>
                <p className={cn("mt-1.5 text-[11px] leading-snug", selLv >= SKILL_MAX_LEVEL ? "text-amber-200" : "text-white/45")}>{AWAKEN_TEXT[sel.kind]}</p>
              </>
            )}
            {sel.kind === "ult" && <p className="mt-1 text-[11px] text-fuchsia-200/80">Mengenai musuh bertanda [BLEED]/[VOID MARK]/[SHOCK] → COMBO SHATTER! (+180% ATK).</p>}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {sel.kind === "basic" ? (
            <p className="text-[11px] text-white/55">Selalu aktif lewat klik kiri.</p>
          ) : st.state === "locked" ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-200/90">
              <Lock className="size-3" aria-hidden /> {st.reason}
            </p>
          ) : st.state === "ready" ? (
            <ActionButton primary disabled={readOnly || busy} onClick={() => save(unlockSkill(build, sel.id, level))}>
              Buka · {sel.cost} SP
            </ActionButton>
          ) : (
            <>
              {LOADOUT_SLOTS.filter((k) => SLOT_KIND[k] === sel.kind).map((k) => (
                <ActionButton key={k} primary={loadout[k] !== sel.id} disabled={readOnly || busy || loadout[k] === sel.id} onClick={() => save(equipSkill(build, k, sel.id))}>
                  {loadout[k] === sel.id ? `Terpasang di ${k === "P" ? "Pasif" : `[${k}]`}` : k === "P" ? "Pasang Pasif" : `Equip ke Slot [${k}]`}
                </ActionButton>
              ))}
              {equippedIn.map((k) => (
                <ActionButton key={`un-${k}`} disabled={readOnly || busy} onClick={() => save(unequipSlot(build, k))}>
                  <X className="size-3" aria-hidden /> Lepas {k === "P" ? "Pasif" : `[${k}]`}
                </ActionButton>
              ))}
              {canUpgrade && onUpgrade && (
                <ActionButton primary disabled={readOnly || busy || !affordable} onClick={() => run(() => onUpgrade(sel.id))}>
                  <ArrowUpCircle className="size-3" aria-hidden /> Upgrade Lv. {selLv} → {selLv + 1}
                  <span className="ml-1 inline-flex items-center gap-0.5 font-normal opacity-90">
                    <Coins className="size-3" aria-hidden /> {upCost.coins.toLocaleString("en-US")} · <ScrollText className="size-3" aria-hidden /> {upCost.scrolls}
                  </span>
                </ActionButton>
              )}
              {st.state === "unlocked" && upgradable && selLv >= SKILL_MAX_LEVEL && <span className="text-[11px] font-bold text-amber-200">★ Awakened (Lv. 5)</span>}
            </>
          )}
          {busy && <Loader2 className="size-4 animate-spin text-sky-200" aria-hidden />}
        </div>
        {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
        {readOnly && <p className="mt-2 text-[11px] text-white/50">Masuk dengan akun untuk membuka & memasang skill.</p>}
      </div>

      {/* Loadout + Preset A/B */}
      <LoadoutStrip loadout={loadout} onPick={(id) => id && setSelected(id)} />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Preset</span>
        {(["A", "B"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <ActionButton primary disabled={readOnly || busy || !build.presets[k]} onClick={() => save(loadPreset(build, k))}>
              Pakai {k}
            </ActionButton>
            <ActionButton disabled={readOnly || busy} onClick={() => save(savePreset(build, k, role))}>
              Simpan ke {k}
            </ActionButton>
          </span>
        ))}
      </div>
    </div>
  );
}

/** 4 slot loadout: [E] [R] [Q] & Pasif. */
export function LoadoutStrip({ loadout, onPick }: { loadout: Record<LoadoutSlot, string | null>; onPick?: (id: string | null) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {LOADOUT_SLOTS.map((k) => {
        const id = loadout[k];
        const n = id ? SKILL_TREES[id.split(".")[0] as RoleId]?.find((x) => x.id === id) ?? null : null;
        return (
          <button key={k} type="button" onClick={() => onPick?.(id)} className="group flex flex-col items-center gap-1 text-center" title={n ? n.name : `${SLOT_LABEL[k]} kosong`}>
            <span
              className={cn("arise-slot relative grid size-12 place-items-center transition group-hover:brightness-125", !n && "border-dashed opacity-60")}
              style={n ? { borderColor: `${n.color}aa`, boxShadow: `inset 0 0 14px ${n.color}44` } : undefined}
            >
              {n ? <SkillArt id={n.id} size={40} color={n.color} inset={0.05} /> : <span className="text-lg text-white/30">+</span>}
              <kbd className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-sm bg-white px-0.5 text-[10px] font-bold text-black">{k === "P" ? "P" : k}</kbd>
            </span>
            <span className="text-[9px] font-semibold tracking-wide text-white/50">{SLOT_LABEL[k]}</span>
            <span className={cn("line-clamp-1 text-[10px] font-semibold", n ? "text-white/90" : "text-white/35")}>{n ? n.name : "Kosong"}</span>
          </button>
        );
      })}
    </div>
  );
}

function ActionButton({ primary = false, disabled, onClick, children }: { primary?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "arise-btn inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-45",
        primary ? "border-sky-300/60 bg-sky-500/70 text-white hover:bg-sky-400" : "border-white/20 bg-white/[0.04] text-white/85 hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}
