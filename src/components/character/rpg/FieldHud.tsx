"use client";

import { createElement, useEffect, useState } from "react";
import { Plus, Skull, Swords, Wind } from "lucide-react";
import { COMBAT_STYLES, type CombatHud, type CombatInput, type FieldCombat } from "@/lib/character/arena";
import { skillIcon } from "./skillIcons";
import { cn } from "@/lib/format";

/**
 * HUD pertarungan lapangan (kaca): HP & mana, bingkai musuh yang dilawan, tombol skill dengan cooldown & biaya mana.
 * Panel memakai latar gelap tembus pandang yang tetap terbaca walau backdrop-blur mati, plus garis tepi halus.
 */
const GLASS = "bg-[rgba(12,14,24,0.58)] ring-1 ring-inset ring-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-md";

export default function FieldHud({ getCombat, name, level, touch }: { getCombat: () => FieldCombat | null; name: string; level: number; touch: boolean }) {
  const [hud, setHud] = useState<CombatHud | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setHud(getCombat()?.hud() ?? null), 100);
    return () => clearInterval(id);
  }, [getCombat]);

  if (!hud) return null;
  const info = COMBAT_STYLES[hud.style];
  const input = (a: CombatInput) => getCombat()?.input(a);
  const hpK = hud.hp / Math.max(1, hud.maxHp);
  // Tombol slot [E] [R] [Q] mengikuti skill yang dipasang di skill tree (kosong = "+").
  const slotBtn = (slot: "E" | "R" | "Q", action: CombatInput, big = false) => {
    const sk = hud.slots[slot];
    const ready = !!sk && sk.left <= 0 && hud.mana >= sk.mana;
    return (
      <SkillButton
        label={slot}
        hint={sk ? sk.name : "Kosong"}
        title={sk ? `${sk.name} · ${sk.mana} MP` : "Slot kosong — pasang skill di Profil (C)"}
        icon={sk ? createElement(skillIcon(sk.id), { className: big ? "size-6" : "size-5", style: { color: sk.color }, "aria-hidden": true }) : <Plus className="size-4 opacity-60" aria-hidden />}
        onPress={() => input(action)}
        ready={ready}
        fill={sk ? 1 - sk.left / Math.max(0.01, sk.cd) : 0}
        color={sk?.color ?? "#ffffff"}
        text={sk && sk.left > 0 ? sk.left.toFixed(sk.left >= 10 ? 0 : 1) : undefined}
        big={big}
      />
    );
  };
  const names = (["E", "R", "Q"] as const).map((k) => hud.slots[k]?.name ?? "kosong");

  return (
    <>
      {/* Atas tengah: musuh yang sedang dilawan */}
      {hud.target && (
        <div className={cn("pointer-events-none absolute left-1/2 top-28 w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl px-3 py-2 sm:top-20", GLASS)}>
          <p className="flex items-center justify-between text-[11px] font-semibold text-white">
            <span className="truncate">{hud.target.name}</span>
            <span className="tabular-nums text-white/75">
              {hud.target.hp}/{hud.target.max}
            </span>
          </p>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-linear-to-r from-rose-500 to-red-400 transition-[width] duration-150" style={{ width: `${(hud.target.hp / hud.target.max) * 100}%` }} />
          </div>
        </div>
      )}

      {/* Pingsan */}
      {hud.down && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
          <p className={cn("flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white", GLASS)}>
            <Skull className="size-4" aria-hidden /> Kamu pingsan… bangkit di Campfire Plaza
          </p>
        </div>
      )}

      {/* Bawah tengah: HP, mana, stamina */}
      <div className={cn("pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1.5 px-3", touch ? "bottom-3" : "bottom-4")}>
        {!touch && hud.engaged && (
          <p className={cn("rounded-full px-3 py-1 text-[10px] text-white/85", GLASS)}>
            <b>Klik kiri</b> serang · <b>E</b> {names[0]} · <b>R</b> {names[1]} · <b>Q</b> {names[2]} · <b>F / klik kanan</b> dodge
          </p>
        )}
        <div className={cn("rounded-2xl px-3 py-2", GLASS, touch ? "w-[min(20rem,calc(100vw-14rem))]" : "w-[min(26rem,calc(100vw-2rem))]")}>
          <p className="flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
            <span className="truncate">
              {name} <span className="font-normal text-white/65">· Lv {level} · </span>
              <span style={{ color: info.color }}>{info.label}</span>
              {hud.passive && (
                <span className="ml-1.5 rounded-full px-1.5 py-px text-[9px] font-semibold ring-1 ring-inset ring-current/40" style={{ color: hud.passive.color }} title="Skill pasif aktif">
                  {hud.passive.name}
                </span>
              )}
            </span>
            <span className="tabular-nums text-white/85">
              {hud.hp}/{hud.maxHp}
            </span>
          </p>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="HP" aria-valuemin={0} aria-valuemax={hud.maxHp} aria-valuenow={hud.hp}>
            <div className={cn("h-full rounded-full bg-linear-to-r transition-[width] duration-150", hpK < 0.3 ? "from-rose-500 to-orange-400" : "from-emerald-400 to-lime-300")} style={{ width: `${hpK * 100}%` }} />
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Mana" aria-valuemin={0} aria-valuemax={hud.maxMana} aria-valuenow={hud.mana}>
              <div className="h-full rounded-full bg-linear-to-r from-sky-500 to-indigo-400 transition-[width] duration-150" style={{ width: `${(hud.mana / Math.max(1, hud.maxMana)) * 100}%` }} />
            </div>
            <span className="w-12 text-right text-[10px] tabular-nums text-sky-200">{hud.mana} MP</span>
          </div>
          <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-amber-200/90 transition-[width] duration-100" style={{ width: `${hud.stamina}%` }} />
          </div>
        </div>
      </div>

      {/* Tombol skill: desktop = indikator kecil di kanan bawah; layar sentuh = tombol besar */}
      {touch ? (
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
      ) : (
        <div className="pointer-events-none absolute bottom-6 right-5 flex gap-4">
          <SkillButton label="F" hint="Dodge" icon={<Wind className="size-5" aria-hidden />} onPress={() => input("dash")} ready={hud.stamina >= 25} fill={hud.stamina / 100} color="#fde68a" />
          {slotBtn("E", "skill")}
          {slotBtn("R", "skill2")}
          {slotBtn("Q", "ult", true)}
        </div>
      )}
    </>
  );
}

/** Tombol aksi bundar dengan cincin isi (cooldown / stamina). */
function SkillButton({ label, hint, title, icon, onPress, ready, fill, color, text, big = false }: { label: string; hint: string; title?: string; icon: React.ReactNode; onPress: () => void; ready: boolean; fill: number; color: string; text?: string; big?: boolean }) {
  const size = big ? 64 : 52;
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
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
      title={title}
      className={cn("pointer-events-auto relative grid place-items-center rounded-full text-white transition focus-visible:outline-2 focus-visible:outline-white active:scale-95", GLASS, !ready && "opacity-55")}
      style={{ width: size, height: size, boxShadow: ready && big ? `0 0 18px ${color}` : undefined }}
    >
      <svg className="absolute inset-0 -rotate-90" width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="3" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fill)))} strokeLinecap="round" />
      </svg>
      {text ? <span className="text-xs font-bold tabular-nums">{text}</span> : icon}
      {label && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-white text-[10px] font-bold text-black">{label}</span>}
      <span className="absolute -bottom-4 max-w-20 truncate whitespace-nowrap text-[9px] text-white/85 drop-shadow">{hint}</span>
    </button>
  );
}
