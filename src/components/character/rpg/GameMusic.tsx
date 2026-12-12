"use client";

// Pemutar musik game: BGM prosedural (otomatis ikut zona) / lagu lokal pemain, volume BGM & SFX, upload .mp3/.wav.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Music2, Pause, Play, SkipBack, SkipForward, Trash2, Upload, Volume2, X } from "lucide-react";
import {
  addUserTracks,
  audioServerSnapshot,
  audioSnapshot,
  initAudio,
  modeLabel,
  playSfx,
  removeUserTrack,
  setBgmVolume,
  setMode,
  setSfxVolume,
  stepTrack,
  subscribeAudio,
  togglePlay,
  type MusicMode,
} from "@/lib/character/audio";
import { cn } from "@/lib/format";

export function useGameAudio() {
  useEffect(() => initAudio(), []);
  return useSyncExternalStore(subscribeAudio, audioSnapshot, audioServerSnapshot);
}

const PROC: { mode: MusicMode; label: string }[] = [
  { mode: "auto", label: "Otomatis" },
  { mode: "plaza", label: "Plaza" },
  { mode: "adventure", label: "Hutan" },
  { mode: "battle", label: "Tempur" },
  { mode: "dance", label: "Lobi" },
];

/** Isi panel pemutar (dipakai di Pilih Karakter & HUD dunia). */
export function MusicPanel({ onClose, className }: { onClose?: () => void; className?: string }) {
  const a = useGameAudio();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const btn = "grid size-8 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20";
  return (
    <div
      className={cn("pointer-events-auto w-72 rounded-2xl bg-black/75 p-3 text-xs text-white ring-1 ring-[#c9a24a]/40 backdrop-blur-md", className)}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center gap-2">
        <Music2 className="size-4 text-amber-200" aria-hidden />
        <p className="flex-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/80">Musik & Suara</p>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Tutup pemutar musik" className="grid size-6 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-3.5" aria-hidden />
          </button>
        )}
      </div>

      <p className="truncate rounded-xl bg-white/[0.06] px-3 py-2 text-sm font-semibold" title={a.nowLabel} aria-live="polite">
        {a.ready ? a.nowLabel : "Klik di mana saja untuk menyalakan suara"}
      </p>

      <div className="mt-2 flex items-center justify-center gap-2">
        <button type="button" className={btn} onClick={() => stepTrack(-1)} aria-label="Lagu sebelumnya">
          <SkipBack className="size-3.5" aria-hidden />
        </button>
        <button type="button" className="grid size-10 place-items-center rounded-full bg-amber-300 text-black transition hover:bg-amber-200" onClick={togglePlay} aria-label={a.playing ? "Jeda musik" : "Putar musik"}>
          {a.playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
        </button>
        <button type="button" className={btn} onClick={() => stepTrack(1)} aria-label="Ganti lagu">
          <SkipForward className="size-3.5" aria-hidden />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Pilih musik">
        {PROC.map((p) => (
          <button
            key={p.mode}
            type="button"
            role="radio"
            aria-checked={a.mode === p.mode}
            onClick={() => setMode(p.mode)}
            className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold transition", a.mode === p.mode ? "bg-sky-300 text-black" : "bg-white/[0.06] text-white/75 hover:bg-white/15")}
          >
            {p.label}
          </button>
        ))}
      </div>

      <label className="mt-3 flex items-center gap-2">
        <Music2 className="size-3.5 shrink-0 text-white/60" aria-hidden />
        <span className="w-9 shrink-0 text-white/70">BGM</span>
        <input type="range" min={0} max={100} value={Math.round(a.bgm * 100)} onChange={(e) => setBgmVolume(Number(e.target.value) / 100)} className="w-full accent-amber-300" aria-label="Volume musik" />
        <span className="w-8 text-right tabular-nums text-white/60">{Math.round(a.bgm * 100)}</span>
      </label>
      <label className="mt-1.5 flex items-center gap-2">
        <Volume2 className="size-3.5 shrink-0 text-white/60" aria-hidden />
        <span className="w-9 shrink-0 text-white/70">SFX</span>
        <input type="range" min={0} max={100} value={Math.round(a.sfx * 100)} onChange={(e) => setSfxVolume(Number(e.target.value) / 100)} className="w-full accent-sky-300" aria-label="Volume efek suara" />
        <span className="w-8 text-right tabular-nums text-white/60">{Math.round(a.sfx * 100)}</span>
      </label>

      <div className="mt-3 border-t border-white/10 pt-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">Lagu kamu</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-white/20 disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Upload className="size-3" aria-hidden />} Upload .mp3/.wav
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav"
            multiple
            hidden
            onChange={async (e) => {
              const list = e.target.files;
              if (!list?.length) return;
              setBusy(true);
              setErr(await addUserTracks(list));
              setBusy(false);
              e.target.value = "";
            }}
          />
        </div>
        {err && <p className="mt-1 text-[11px] text-rose-300">{err}</p>}
        {a.files.length === 0 ? (
          <p className="mt-1 text-[11px] text-white/45">Lagu tersimpan di browser ini saja (tidak diunggah ke server).</p>
        ) : (
          <ul className="mt-1 max-h-32 space-y-1 overflow-y-auto pr-1">
            {a.files.map((f) => {
              const on = a.mode === `file:${f.id}`;
              return (
                <li key={f.id} className={cn("flex items-center gap-1 rounded-lg px-2 py-1", on ? "bg-sky-300/15" : "bg-white/[0.04]")}>
                  <button type="button" onClick={() => setMode(`file:${f.id}`)} className="min-w-0 flex-1 truncate text-left" title={f.name}>
                    {on && a.playing ? "♪ " : ""}
                    {f.name}
                  </button>
                  <button type="button" onClick={() => void removeUserTrack(f.id)} aria-label={`Hapus ${f.name}`} className="grid size-6 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-rose-300">
                    <Trash2 className="size-3" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-2 text-[10px] text-white/40">Sedang dipilih: {modeLabel(a.mode)}</p>
    </div>
  );
}

/** Tombol musik melayang (layar Pilih Karakter): klik = buka panel. */
export function MusicDock({ className }: { className?: string }) {
  const a = useGameAudio();
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2 sm:bottom-6 sm:right-6", className)}>
      {open && <MusicPanel onClose={() => setOpen(false)} />}
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          playSfx(open ? "close" : "open");
        }}
        aria-expanded={open}
        className="flex max-w-64 items-center gap-2 rounded-full border border-white/15 bg-ink-950/70 py-1.5 pl-1.5 pr-4 text-left text-xs text-white backdrop-blur-xl transition hover:bg-ink-950/90"
      >
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-amber-300 text-black", a.playing && a.ready && "animate-pulse")}>
          <Music2 className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{a.ready ? a.nowLabel : "Musik game"}</span>
          <span className="block text-[10px] text-white/55">{a.ready ? "Ketuk untuk atur musik" : "Klik di mana saja untuk suara"}</span>
        </span>
      </button>
    </div>
  );
}
