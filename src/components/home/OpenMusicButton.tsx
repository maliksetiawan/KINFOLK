"use client";

import { Play } from "lucide-react";
import { OPEN_MUSIC_EVENT } from "@/components/MusicPlayer";

/** Tombol yang membuka mini player soundtrack di pojok kanan bawah. */
export default function OpenMusicButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_MUSIC_EVENT))}
      className="group inline-flex items-center gap-2 bg-brick-bright px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-coal transition hover:bg-silver-50"
    >
      <Play className="size-4 fill-current" aria-hidden />
      Putar playlist
    </button>
  );
}
