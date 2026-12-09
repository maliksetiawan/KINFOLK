"use client";

import { Crown } from "lucide-react";
import { MAX_LEVEL, expProgress, expToNext, getLevelTitle, type LevelTitle } from "@/lib/character/config";
import { cn } from "@/lib/format";

/** Gaya teks gelar: warna tier, glow, dan gradien beranimasi untuk Kinfolk Mythic. */
export function titleTextStyle(t: LevelTitle): React.CSSProperties {
  if (t.gradient) {
    return {
      backgroundImage: `linear-gradient(90deg, ${[...t.gradient, t.gradient[0]].join(", ")})`,
      backgroundSize: "200% 100%",
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
      filter: `drop-shadow(${t.glow})`,
    };
  }
  return { color: t.color, textShadow: t.glow === "none" ? undefined : t.glow };
}

/** Badge gelar (mis. "Rift Vanguard") berwarna sesuai tier level. */
export function TitleBadge({ level, className, size = "sm" }: { level: number; className?: string; size?: "xs" | "sm" | "md" }) {
  const t = getLevelTitle(level);
  return (
    <span
      title={`${t.name} · Lv ${t.min}–${t.max} · ${t.bonusLabel}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold uppercase tracking-[0.14em]",
        size === "xs" ? "px-2 py-0.5 text-[9px]" : size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[10px]",
        className,
      )}
      style={{
        borderColor: `${t.color}66`,
        background: `${t.color}1f`,
        boxShadow: t.glow === "none" ? undefined : t.glow,
      }}
    >
      {t.crown && <Crown className={size === "md" ? "size-3.5" : "size-3"} style={{ color: "#FBBF24" }} aria-hidden />}
      <span className={cn(t.gradient && "level-title-shimmer")} style={titleTextStyle(t)}>
        {t.name}
      </span>
    </span>
  );
}

/** Nama dengan level: "[Lv. 23] Nama" (+ mahkota untuk Kinfolk Mythic). */
export function LevelName({ level, name, className }: { level: number; name: string; className?: string }) {
  const t = getLevelTitle(level);
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="font-semibold tabular-nums" style={{ color: t.color }}>
        [Lv. {level}]
      </span>
      <span className={cn("font-semibold", t.showcase && t.gradient && "level-title-shimmer")} style={t.showcase ? titleTextStyle(t) : undefined}>
        {name}
      </span>
      {t.crown && <Crown className="size-3.5" style={{ color: "#FBBF24" }} aria-hidden />}
    </span>
  );
}

/** Bar EXP; di level maksimal bertuliskan "MAX LEVEL". */
export function ExpBar({ level, exp, className, showNumbers = true }: { level: number; exp: number; className?: string; showNumbers?: boolean }) {
  const t = getLevelTitle(level);
  const max = level >= MAX_LEVEL;
  const pct = expProgress(level, exp) * 100;
  return (
    <div className={cn("flex items-center gap-2 text-[10px]", className)} title={max ? "MAX LEVEL" : `EXP ${exp}/${expToNext(level)}`}>
      <span className="shrink-0 text-white/70">{max ? "MAX" : "EXP"}</span>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
        <div
          className={cn("h-full rounded-full transition-[width] duration-500", t.gradient && "level-title-shimmer")}
          style={{
            width: `${pct}%`,
            background: t.gradient ? `linear-gradient(90deg, ${[...t.gradient, t.gradient[0]].join(", ")})` : t.color,
            backgroundSize: t.gradient ? "200% 100%" : undefined,
            boxShadow: t.glow === "none" ? undefined : t.glow,
          }}
        />
      </div>
      {showNumbers && (
        <span className="shrink-0 tabular-nums text-white/70">{max ? <span className="font-semibold tracking-[0.12em] text-amber-200">MAX LEVEL</span> : `${exp}/${expToNext(level)}`}</span>
      )}
    </div>
  );
}
