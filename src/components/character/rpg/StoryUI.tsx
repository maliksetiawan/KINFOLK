"use client";

// Main Story Campaign: tracker emas di HUD ("[MAIN STORY] Bab X: Judul" + objektif & petunjuk/navigasi) dan
// dialog sinematik bergaya RPG klasik (potret NPC/Boss, narasi per halaman dengan efek ketik, Lanjutkan / Klaim Hadiah Bab).

import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, Crown, Gift, Loader2, Navigation, Sparkles } from "lucide-react";
import { MAPS, type MapId } from "@/lib/character/realmMaps";
import { objectiveProgress, storyChapter, storyStep, type StoryChapter, type StoryState } from "@/lib/character/story";
import { cn } from "@/lib/format";

export function StoryTracker({
  story,
  currentMap,
  canGo,
  onGo,
  onClaim,
  busy,
  navOn,
  navText,
  onNav,
}: {
  /** Penunjuk jalan aktif untuk misi ini. */
  navOn: boolean;
  /** Teks jarak penunjuk (mis. "→ 120 m" atau "→ Gerbang Frostpeak · 80 m"). */
  navText: string | null;
  /** Nyalakan/matikan panah penunjuk jalan ke tujuan misi. */
  onNav: () => void;
  story: StoryState;
  currentMap: MapId;
  canGo: (map: MapId) => boolean;
  onGo: (map: MapId) => void;
  onClaim: () => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const step = storyStep(story);
  const ch = step ? storyChapter(step.chapter) : null;
  if (story.done) {
    return (
      <div className="pointer-events-auto w-56 rounded-xl border border-amber-300/50 bg-[linear-gradient(135deg,rgba(120,80,10,0.55),rgba(10,8,4,0.75))] px-2.5 py-2 text-white backdrop-blur-md">
        <p className="text-[9px] font-black uppercase tracking-[0.25em] text-amber-300">[Main Story] Tamat</p>
        <p className="mt-0.5 flex items-center gap-1 text-[12px] font-bold text-amber-100">
          <Crown className="size-3.5 text-amber-300" aria-hidden /> {story.title ?? "Savior of Kinfolk"}
        </p>
        <p className="text-[10px] text-white/60">Gerhana Bulan Merah telah berakhir. Terima kasih, Pahlawan.</p>
      </div>
    );
  }
  if (!step || !ch) return null;
  const target = step.map;
  return (
    <div className="pointer-events-auto w-56 rounded-xl border border-amber-300/50 bg-[linear-gradient(135deg,rgba(120,80,10,0.5),rgba(10,8,4,0.78))] px-2.5 py-2 text-white shadow-[0_0_18px_rgba(251,191,36,0.18)] backdrop-blur-md">
      <button type="button" onClick={() => setOpen((v) => !v)} className="block w-full text-left">
        <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.25em] text-amber-300">
          <BookOpen className="size-3" aria-hidden /> [Main Story] Bab {ch.chapter}
        </p>
        <p className="text-[12px] font-bold leading-tight text-amber-50">{ch.title}</p>
        <p className="mt-0.5 text-[11px] font-semibold text-white/85">{step.title}</p>
        {story.claim !== null ? (
          <p className="mt-0.5 text-[10px] font-semibold text-emerald-300">✓ Bab selesai — klaim hadiahnya!</p>
        ) : step.kind === "talk" ? (
          <p className="mt-0.5 text-[10px] text-white/65">Bicara (E) · {step.npc === "guard" ? "Penjaga Sanctuary" : "Blacksmith"}</p>
        ) : (
          <ul className="mt-0.5 space-y-0.5">
            {step.objectives.map((o, i) => {
              const n = Math.min(o.need, objectiveProgress(story, i));
              return (
                <li key={o.label} className={cn("flex justify-between gap-2 text-[10px]", n >= o.need ? "text-emerald-300" : "text-white/70")}>
                  <span className="truncate">{o.label}</span>
                  <span className="shrink-0 tabular-nums">
                    ({n}/{o.need})
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </button>
      {story.claim !== null && (
        <button
          type="button"
          disabled={busy}
          onClick={onClaim}
          className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-md bg-amber-300 px-2 py-1 text-[11px] font-bold text-black hover:bg-amber-200 disabled:opacity-40"
        >
          {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Gift className="size-3" aria-hidden />} Klaim Hadiah Bab {story.claim}
        </button>
      )}
      {story.claim === null && (
        <button
          type="button"
          onClick={onNav}
          className={cn(
            "mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition",
            navOn ? "bg-amber-300 text-black" : "bg-amber-300/15 text-amber-100 ring-1 ring-amber-300/40 hover:bg-amber-300/25",
          )}
        >
          <Navigation className={cn("size-3", navOn && "animate-pulse")} aria-hidden /> {navOn ? (navText ?? "Penunjuk jalan aktif") : "Tunjukkan Jalan"}
        </button>
      )}
      {open && story.claim === null && (
        <div className="mt-1.5 border-t border-amber-200/20 pt-1.5">
          <p className="text-[10px] leading-snug text-white/70">{step.hint}</p>
          {target !== currentMap ? (
            <button
              type="button"
              disabled={!canGo(target)}
              onClick={() => onGo(target)}
              className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-md bg-amber-300/90 px-2 py-1 text-[10px] font-bold text-black hover:bg-amber-200 disabled:opacity-40"
              title={canGo(target) ? undefined : `Butuh Lv. ${MAPS[target].lv}`}
            >
              <Navigation className="size-3" aria-hidden /> {canGo(target) ? `Pergi ke ${MAPS[target].name}` : `Butuh Lv. ${MAPS[target].lv} untuk ${MAPS[target].name}`}
            </button>
          ) : (
            <p className="mt-1 text-[10px] font-semibold text-amber-200">Kamu sudah di {MAPS[target].name}.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Dialog cerita sinematik: potret pembicara + narasi per halaman (efek ketik) + tombol aksi di halaman terakhir. */
export function StoryDialog({
  chapter,
  mode,
  busy,
  onDone,
  onClaim,
}: {
  chapter: StoryChapter;
  /** intro = mulai bab; outro = bab selesai (klaim hadiah). */
  mode: "intro" | "outro";
  busy: boolean;
  onDone: () => void;
  onClaim?: () => void;
}) {
  const pages = mode === "intro" ? chapter.intro : chapter.outro;
  const [page, setPage] = useState(0);
  const [typed, setTyped] = useState(0);
  const text = pages[page] ?? "";
  useEffect(() => {
    if (typed >= text.length) return;
    const id = window.setTimeout(() => setTyped((n) => Math.min(text.length, n + 2)), 18);
    return () => clearTimeout(id);
  }, [typed, text]);
  const last = page >= pages.length - 1;
  const full = typed >= text.length;
  const next = () => {
    if (!full) return setTyped(text.length);
    if (!last) {
      setPage((p) => p + 1);
      setTyped(0);
    }
  };
  const { speaker } = chapter;
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-3 pb-10 backdrop-blur-[2px] sm:items-center sm:pb-3" role="dialog" aria-modal="true" aria-label={`Bab ${chapter.chapter}: ${chapter.title}`}>
      <div className="relative w-[min(44rem,100%)] overflow-hidden rounded-2xl border-2 border-amber-300/60 bg-[linear-gradient(180deg,#1a1408,#0b0904)] text-white shadow-[0_0_60px_rgba(251,191,36,0.25)]">
        <div className="flex items-center justify-between border-b border-amber-300/25 bg-black/30 px-4 py-2">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-300">
            Main Story · Bab {chapter.chapter} · {chapter.range}
          </p>
          <p className="font-display text-sm font-semibold text-amber-100">{chapter.title}</p>
        </div>
        <div className="flex gap-4 p-4">
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <div
              className="grid size-20 place-items-center rounded-full text-4xl ring-2 sm:size-24 sm:text-5xl"
              style={{ background: `radial-gradient(circle at 50% 35%, ${speaker.color}66, #0b0904 75%)`, boxShadow: `0 0 24px ${speaker.color}55`, borderColor: speaker.color, ["--tw-ring-color" as string]: speaker.color }}
              aria-hidden
            >
              {speaker.glyph}
            </div>
            <p className="max-w-24 text-center text-[11px] font-bold leading-tight" style={{ color: speaker.color }}>
              {speaker.name}
            </p>
            <p className="max-w-24 text-center text-[9px] text-white/50">{speaker.role}</p>
          </div>
          <div className="min-h-28 flex-1">
            <p className="text-[15px] leading-relaxed text-amber-50/95 [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]">
              {text.slice(0, typed)}
              {!full && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-amber-200/80 align-middle" />}
            </p>
            {mode === "outro" && last && full && (
              <div className="mt-3 rounded-lg border border-amber-300/30 bg-amber-300/10 p-2">
                <p className="flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                  <Sparkles className="size-3" aria-hidden /> Hadiah Bab {chapter.chapter}
                </p>
                <ul className="mt-1 grid gap-0.5 text-[12px] text-amber-50 sm:grid-cols-2">
                  {chapter.rewards.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-amber-300/20 bg-black/30 px-4 py-2.5">
          <span className="text-[10px] tabular-nums text-white/40">
            {page + 1}/{pages.length}
          </span>
          {!last || !full ? (
            <button type="button" onClick={next} className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-4 py-1.5 text-xs font-bold text-black hover:bg-amber-200">
              Lanjutkan <ChevronRight className="size-3.5" aria-hidden />
            </button>
          ) : mode === "outro" && onClaim ? (
            <span className="flex gap-2">
            <button type="button" disabled={busy} onClick={onDone} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-40">
              Nanti
            </button>
            <button type="button" disabled={busy} onClick={onClaim} className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-4 py-1.5 text-xs font-bold text-black hover:bg-amber-200 disabled:opacity-40">
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Gift className="size-3.5" aria-hidden />} Klaim Hadiah Bab
            </button>
            </span>
          ) : (
            <button type="button" disabled={busy} onClick={onDone} className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-4 py-1.5 text-xs font-bold text-black hover:bg-amber-200 disabled:opacity-40">
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null} {mode === "intro" ? "Terima Misi" : "Tutup"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
