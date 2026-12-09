"use client";
// Pilih kelas bertarung (Vanguard / Ranger / Arcanist) — dipakai di Studio & di dunia.
import { roles, type RoleId } from "@/lib/character/config";
import { COMBAT_STYLES } from "@/lib/character/arena";
import { cn } from "@/lib/format";

export function RolePicker({ value, onChange, disabled }: { value: RoleId; onChange: (role: RoleId) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-2" role="radiogroup" aria-label="Kelas">
      {roles.map((r) => {
        const on = value === r.id;
        const s = COMBAT_STYLES[r.id];
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(r.id)}
            className={cn(
              "flex items-start gap-3 rounded-2xl border px-3 py-2.5 text-left transition disabled:opacity-50",
              on ? "bg-white/[0.12]" : "border-white/10 bg-white/[0.03] hover:border-white/25",
            )}
            style={on ? { borderColor: r.color, boxShadow: `0 0 24px -10px ${r.color}` } : undefined}
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl text-xl"
              style={{ background: `${r.color}22`, border: `1px solid ${r.color}55` }}
              aria-hidden
            >
              {r.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-white">
                  {r.label} <span className="font-normal text-silver-400">· {r.tag}</span>
                </span>
                <span className="shrink-0 text-[10px] font-medium" style={{ color: r.color }}>
                  {r.bonus}
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-silver-400">{r.desc}</span>
              {on && (
                <span className="mt-1.5 block text-[10px] leading-relaxed text-silver-300">
                  Serang: {s.attack} · E: {s.skill} · R: {s.ult}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
