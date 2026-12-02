"use client";

import { Play } from "lucide-react";
import { OPEN_MUSIC_EVENT } from "@/components/MusicPlayer";

/** Tombol yang membuka mini player soundtrack di pojok kanan bawah. */
export default function OpenMusicButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_MUSIC_EVENT))}
      className="group inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-7 py-3 text-sm font-semibold text-ink-950 shadow-[0_0_30px_rgba(255,255,255,0.15)] transition hover:shadow-[0_0_40px_rgba(255,255,255,0.3)]"
    >
      <Play className="size-4 fill-current" aria-hidden />
      Putar playlist
    </button>
  );
}
