"use client";

import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ExternalLink, ListMusic, Loader2, Pause, Play, Search, Shuffle, SkipForward, VolumeX, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { searchYouTube, type YouTubeResult } from "@/app/actions/youtube";
import type { SoundtrackPlaylist, SoundtrackTrack } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

/** Event global untuk membuka & memutar soundtrack dari mana saja (mis. section di Beranda). */
export const OPEN_MUSIC_EVENT = "kinfolk:open-music";

const API_SRC = "https://www.youtube.com/iframe_api";
/** "off" = pengunjung pernah menjeda → jangan putar otomatis lagi. */
const STORAGE_KEY = "kinfolk-music";
const VOLUME = 60;
/** Halaman game (Pilih Karakter & dunia 3D): musik web dimatikan di sini — game punya pemutar sendiri (GameMusic). */
const isGamePath = (path: string | null) => !!path?.startsWith("/karakter");
/** Jeda sebelum pemutar dimuat otomatis, agar tampilan awal halaman tidak melambat. */
const AUTOSTART_DELAY_MS = 1500;
/** Waktu tunggu sebelum menganggap autoplay bersuara diblokir browser. */
const AUTOPLAY_CHECK_MS = 2500;

const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2 } as const;

let apiPromise: Promise<YTNamespace> | null = null;

/** Memuat YouTube IFrame Player API sekali saja. */
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error("Gagal memuat YouTube"));
    };
    document.body.appendChild(script);
  });
  return apiPromise;
}

/** Huruf kecil & tanpa aksen, untuk pencarian yang toleran. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** Fisher–Yates: urutan acak baru setiap dipanggil. */
function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** Ikon tombol putar merah ala YouTube (lucide v1 tidak punya ikon brand). */
function YouTubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2" y="5" width="20" height="14" rx="4" fill="#ff3b5c" />
      <path d="M10 9.2v5.6l4.8-2.8z" fill="#fff" />
    </svg>
  );
}

function Equalizer({ active }: { active: boolean }) {
  const reduceMotion = useReducedMotion();
  const frames = [
    [0.35, 1, 0.5, 0.8, 0.35],
    [0.8, 0.4, 1, 0.3, 0.8],
    [0.5, 0.9, 0.35, 1, 0.5],
    [0.9, 0.3, 0.7, 0.45, 0.9],
  ];
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {frames.map((scale, index) => (
        <motion.span
          key={index}
          className="h-full w-[3px] origin-bottom rounded-full bg-white"
          animate={active && !reduceMotion ? { scaleY: scale } : { scaleY: 0.3 }}
          transition={
            active && !reduceMotion
              ? { duration: 1.1 + index * 0.15, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.3 }
          }
        />
      ))}
    </span>
  );
}

interface MusicPlayerProps {
  playlist: SoundtrackPlaylist;
  tracks: SoundtrackTrack[];
}

/**
 * Mini player soundtrack (YouTube) yang mengambang di pojok kanan bawah.
 * Dipasang di layout, jadi musik tidak terputus saat berpindah halaman.
 *
 * - Lagu penuh untuk semua pengunjung (tanpa login).
 * - Urutan diacak setiap kali website dibuka dan lanjut otomatis; video yang
 *   tidak bisa diputar di situs lain dilewati.
 * - Browser melarang suara sebelum ada interaksi, jadi musik mulai pada klik /
 *   tap / tombol keyboard pertama — kecuali pengunjung pernah menjeda.
 */
export default function MusicPlayer({ playlist, tracks }: MusicPlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const queueRef = useRef<SoundtrackTrack[]>([]);
  const startedRef = useRef(false);
  const readyRef = useRef(false);
  const playOnReadyRef = useRef(false);
  const internalPauseRef = useRef(false);
  const mutedRef = useRef(false);
  const unmutedAtRef = useRef(0);
  /** Lagu yang harus diputar pertama saat antrean dibuat (dipilih lewat pencarian). */
  const firstTrackRef = useRef<SoundtrackTrack | null>(null);

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [playing, setPlaying] = useState(false);
  const [queue, setQueue] = useState<SoundtrackTrack[]>([]);
  const [current, setCurrent] = useState(0);
  /** true = diputar tanpa suara karena browser memblokir autoplay bersuara. */
  const [muted, setMuted] = useState(false);
  const [query, setQuery] = useState("");
  const reduceMotion = useReducedMotion();
  const pathname = usePathname();
  const inGame = isGamePath(pathname);
  /** Musik sedang diputar saat masuk game → lanjutkan lagi saat keluar. */
  const resumeAfterGameRef = useRef(false);

  const currentTrack = queue[current];

  /** Acak ulang seluruh antrean dan mulai dari lagu pertama. */
  const loadShuffled = useCallback(
    (autoplay: boolean) => {
      const player = playerRef.current;
      if (!player) return;
      const shuffled = shuffle(tracks);
      // Lagu pilihan dari pencarian (bila ada) diletakkan paling depan.
      const first = firstTrackRef.current;
      firstTrackRef.current = null;
      let firstIndex = first ? shuffled.findIndex((track) => track.videoId === first.videoId) : -1;
      if (firstIndex > 0) shuffled.unshift(...shuffled.splice(firstIndex, 1));
      else if (first && firstIndex < 0) {
        // Lagu dari pencarian YouTube (di luar playlist) → jadi lagu pertama.
        shuffled.unshift(first);
        firstIndex = 0;
      }
      queueRef.current = shuffled;
      setQueue(queueRef.current);
      setCurrent(0);
      const ids = queueRef.current.map((track) => track.videoId);
      if (autoplay || firstIndex >= 0) player.loadPlaylist(ids, 0);
      else player.cuePlaylist(ids, 0);
    },
    [tracks],
  );

  const goNext = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    const index = player.getPlaylistIndex();
    if (index >= queueRef.current.length - 1) loadShuffled(true);
    else player.nextVideo();
  }, [loadShuffled]);

  /** Siapkan pemutar YouTube (sekali saja). */
  const ensurePlayer = useCallback(
    async (autoplay: boolean) => {
      if (autoplay) playOnReadyRef.current = true;
      const existing = playerRef.current;
      if (existing && readyRef.current) {
        if (autoplay) existing.playVideo();
        return;
      }
      if (startedRef.current || !hostRef.current || tracks.length === 0) return;
      startedRef.current = true;
      setStatus("loading");

      try {
        const YT = await loadYouTubeApi();
        if (!hostRef.current) return;
        // YouTube mengganti elemen target dengan iframe; pakai elemen di luar kendali React.
        const target = document.createElement("div");
        hostRef.current.appendChild(target);
        playerRef.current = new YT.Player(target, {
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3 },
          events: {
            onReady: (event) => {
              readyRef.current = true;
              setStatus("ready");
              event.target.setVolume(VOLUME);
              loadShuffled(playOnReadyRef.current);
              if (playOnReadyRef.current) {
                // Browser memblokir suara sebelum ada interaksi → putar tanpa suara dulu,
                // suara dinyalakan pada klik / tap / tombol pertama.
                window.setTimeout(() => {
                  const player = event.target;
                  if (player.getPlayerState() !== STATE.PLAYING) {
                    player.mute();
                    mutedRef.current = true;
                    setMuted(true);
                    player.playVideo();
                  }
                }, AUTOPLAY_CHECK_MS);
              }
            },
            onStateChange: (event) => {
              if (event.data === STATE.PLAYING) {
                internalPauseRef.current = false;
                setPlaying(true);
                setCurrent(event.target.getPlaylistIndex());
              } else if (event.data === STATE.PAUSED) {
                setPlaying(false);
                // Dijeda lewat kontrol YouTube → ingat agar tidak autoplay lagi.
                if (!internalPauseRef.current) localStorage.setItem(STORAGE_KEY, "off");
              } else if (event.data === STATE.ENDED) {
                setPlaying(false);
                // Akhir antrean → acak ulang dan lanjut.
                loadShuffled(true);
              }
            },
            // Video dihapus / tidak boleh diputar di situs lain → lewati.
            onError: () => goNext(),
          },
        });
      } catch {
        startedRef.current = false;
        setStatus("error");
      }
    },
    [goNext, loadShuffled, tracks.length],
  );

  /** Nyalakan suara (dipanggil saat interaksi pertama atau tombol pill). */
  const unmute = useCallback(() => {
    const player = playerRef.current;
    if (!player || !mutedRef.current) return;
    player.unMute();
    player.setVolume(VOLUME);
    mutedRef.current = false;
    unmutedAtRef.current = performance.now();
    setMuted(false);
    if (player.getPlayerState() !== STATE.PLAYING) player.playVideo();
  }, []);

  /** Putar lagu tertentu (dari playlist maupun hasil pencarian YouTube). */
  const playTrack = useCallback(
    (track: SoundtrackTrack) => {
      localStorage.setItem(STORAGE_KEY, "on");
      const player = playerRef.current;
      if (player && readyRef.current) {
        if (mutedRef.current) unmute();
        const index = queueRef.current.findIndex((item) => item.videoId === track.videoId);
        if (index >= 0) {
          player.playVideoAt(index);
        } else {
          // Sisipkan setelah lagu yang sedang diputar, lalu lanjutkan antrean.
          const position = Math.max(0, player.getPlaylistIndex()) + 1;
          const next = [...queueRef.current];
          next.splice(position, 0, track);
          queueRef.current = next;
          setQueue(next);
          setCurrent(position);
          player.loadPlaylist(next.map((item) => item.videoId), position);
        }
      } else {
        // Pemutar belum siap: lagu ini jadi yang pertama saat antrean dibuat.
        firstTrackRef.current = track;
        void ensurePlayer(true);
      }
      setQuery("");
    },
    [ensurePlayer, unmute],
  );

  // Pencarian YouTube (debounce 600 ms, hanya saat panel terbuka & kata kunci ≥ 3 huruf).
  const [ytState, setYtState] = useState<{ query: string; enabled: boolean; results: YouTubeResult[] } | null>(null);
  const [ytLoading, setYtLoading] = useState(false);
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 3) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setYtLoading(true);
      const response = await searchYouTube(trimmed).catch(() => ({ enabled: false, results: [] }));
      if (!cancelled) {
        setYtState({ query: trimmed, ...response });
        setYtLoading(false);
      }
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  // Putar otomatis saat halaman dibuka (kecuali pengunjung pernah menjeda), lalu
  // nyalakan suara pada interaksi pertama bila browser memaksa mode senyap.
  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === "off") return;
    const timer = window.setTimeout(() => {
      if (!isGamePath(window.location.pathname)) void ensurePlayer(true);
    }, AUTOSTART_DELAY_MS);
    const options = { capture: true } as const;
    const stopListening = () => {
      window.removeEventListener("pointerdown", onInteract, options);
      window.removeEventListener("keydown", onInteract, options);
    };
    // Hanya untuk interaksi PERTAMA: nyalakan suara / mulai pemutar, lalu berhenti
    // mendengarkan. Setelah itu klik di mana pun tidak boleh memutar ulang lagu
    // yang sudah dijeda pengunjung.
    function onInteract() {
      if (localStorage.getItem(STORAGE_KEY) === "off") return stopListening();
      if (isGamePath(window.location.pathname)) return;
      if (mutedRef.current) {
        unmute();
        return stopListening();
      }
      if (!playerRef.current) void ensurePlayer(true);
      else stopListening();
    }
    window.addEventListener("pointerdown", onInteract, options);
    window.addEventListener("keydown", onInteract, options);
    return () => {
      window.clearTimeout(timer);
      stopListening();
    };
    // Hanya dipasang sekali saat halaman dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Masuk game → jeda musik (tanpa dianggap "dijeda pengunjung"); keluar → lanjutkan bila tadi sedang diputar.
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;
    if (inGame) {
      if (player.getPlayerState() === STATE.PLAYING) {
        resumeAfterGameRef.current = true;
        internalPauseRef.current = true;
        player.pauseVideo();
      }
    } else if (resumeAfterGameRef.current) {
      resumeAfterGameRef.current = false;
      player.playVideo();
    }
  }, [inGame]);

  // Dibuka dari tombol lain (lihat OPEN_MUSIC_EVENT) — buka panel sekaligus putar.
  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      localStorage.setItem(STORAGE_KEY, "on");
      void ensurePlayer(true);
    };
    window.addEventListener(OPEN_MUSIC_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MUSIC_EVENT, onOpen);
  }, [ensurePlayer]);

  // Tutup panel dengan Escape.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const togglePlay = () => {
    const player = playerRef.current;
    if (muted || mutedRef.current) {
      localStorage.setItem(STORAGE_KEY, "on");
      unmute();
      return;
    }
    // Klik yang sama baru saja menyalakan suara (lewat listener global) → jangan langsung dijeda.
    if (performance.now() - unmutedAtRef.current < 800) return;
    if (!player || status !== "ready") {
      localStorage.setItem(STORAGE_KEY, "on");
      void ensurePlayer(true);
      return;
    }
    if (playing) {
      localStorage.setItem(STORAGE_KEY, "off");
      internalPauseRef.current = true;
      player.pauseVideo();
    } else {
      localStorage.setItem(STORAGE_KEY, "on");
      player.playVideo();
    }
  };

  const openPanel = () => {
    setOpen(true);
    void ensurePlayer(false);
  };

  const pillTitle = currentTrack ? currentTrack.title : playlist.shortTitle;
  const pillSubtitle = muted ? "Ketuk untuk suara" : currentTrack ? currentTrack.artist : "Soundtrack";
  const upcoming = queue.slice(current + 1, current + 31);
  const needle = normalize(query);
  const results = useMemo(() => {
    if (!needle) return [];
    const source = queue.length > 0 ? queue : tracks;
    return source
      .filter((track) => normalize(`${track.title} ${track.artist}`).includes(needle))
      .slice(0, 40);
  }, [needle, queue, tracks]);

  return (
    <div className={cn("fixed bottom-4 right-4 z-[60] flex flex-col items-end sm:bottom-6 sm:right-6", inGame && "hidden")}>
      {/* ------------------------------------------------ Panel playlist */}
      <motion.section
        aria-label="Soundtrack KINFOLK"
        aria-hidden={!open}
        inert={!open}
        initial={false}
        animate={open ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 16, scale: 0.97 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "liquid-glass liquid-glass-strong absolute bottom-full right-0 mb-3 w-[min(380px,calc(100vw-2rem))] origin-bottom-right overflow-hidden rounded-3xl p-3",
          !open && "pointer-events-none",
        )}
      >
        <div className="flex items-start justify-between gap-3 px-1 pb-3 pt-1">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.3em] text-azure-300">Soundtrack KINFOLK · Acak</p>
            <p className="mt-0.5 truncate font-display text-base font-semibold text-silver-50">
              {currentTrack ? `${currentTrack.artist} — ${currentTrack.title}` : playlist.shortTitle}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => loadShuffled(true)}
              disabled={status !== "ready"}
              aria-label="Acak ulang urutan lagu"
              title="Acak ulang"
              className="flex size-8 items-center justify-center rounded-full text-silver-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <Shuffle className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={status !== "ready"}
              aria-label="Lagu berikutnya"
              title="Lagu berikutnya"
              className="flex size-8 items-center justify-center rounded-full text-silver-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <SkipForward className="size-4" aria-hidden />
            </button>
            <a
              href={playlist.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buka playlist di YouTube (tab baru)"
              title="Buka di YouTube"
              className="flex size-8 items-center justify-center rounded-full text-silver-400 transition hover:bg-white/10 hover:text-white"
            >
              <ExternalLink className="size-4" aria-hidden />
            </a>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel musik"
              className="flex size-8 items-center justify-center rounded-full text-silver-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        {/* Pemutar YouTube */}
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-ink-900">
          <div ref={hostRef} className="absolute inset-0 [&_iframe]:block [&_iframe]:size-full" />
          {status !== "ready" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sm text-silver-400">
              {status === "error" ? (
                <>
                  <p>YouTube gagal dimuat.</p>
                  <button
                    type="button"
                    onClick={() => void ensurePlayer(true)}
                    className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-silver-200 transition hover:border-white/35"
                  >
                    Coba lagi
                  </button>
                </>
              ) : status === "loading" ? (
                <>
                  <Loader2 className="size-6 animate-spin text-azure-300" aria-hidden />
                  Memuat lagu…
                </>
              ) : (
                <p className="px-6">Tekan putar untuk memulai — urutan lagu diacak setiap kali.</p>
              )}
            </div>
          ) : null}
        </div>

        {/* Pencarian lagu */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-silver-500"
            aria-hidden
          />
          <label htmlFor="song-search" className="sr-only">
            Cari lagu di playlist
          </label>
          <input
            id="song-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.stopPropagation();
                setQuery("");
              }
            }}
            placeholder={`Cari dari ${tracks.length} lagu…`}
            autoComplete="off"
            className="w-full rounded-full border border-white/10 bg-white/[0.04] py-2 pl-10 pr-9 text-sm text-silver-100 placeholder:text-silver-600 transition focus:border-white/35 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-silver-500 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {needle ? (
          <div className="mt-3">
            <p className="px-1 text-[10px] uppercase tracking-[0.3em] text-silver-500" aria-live="polite">
              {results.length > 0 ? `${results.length} lagu ditemukan` : "Lagu tidak ditemukan"}
            </p>
            {results.length > 0 ? (
              <ul className="no-scrollbar mt-2 max-h-52 space-y-0.5 overflow-y-auto">
                {results.map((track) => {
                  const isCurrent = currentTrack?.videoId === track.videoId;
                  return (
                    <li key={track.videoId}>
                      <button
                        type="button"
                        onClick={() => playTrack(track)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/[0.06]",
                          isCurrent && "bg-white/[0.06]",
                        )}
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-silver-300">
                          {isCurrent && playing ? <Equalizer active /> : <Play className="size-3" aria-hidden />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-silver-100">{track.title}</span>
                          <span className="block truncate text-[11px] text-silver-500">{track.artist}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-1 pt-2 text-xs text-silver-500">Tidak ada di playlist — coba cari di YouTube di bawah.</p>
            )}

            {/* Hasil dari YouTube */}
            {query.trim().length >= 3 ? (
              <div className="mt-3 border-t border-white/10 pt-3">
                <p className="flex items-center gap-2 px-1 text-[10px] uppercase tracking-[0.3em] text-silver-500">
                  <YouTubeIcon className="size-3.5" />
                  Dari YouTube
                  {ytLoading ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
                </p>
                {ytState && ytState.query === query.trim() && ytState.enabled && ytState.results.length > 0 ? (
                  <ul className="no-scrollbar mt-2 max-h-52 space-y-0.5 overflow-y-auto">
                    {ytState.results.map((result) => (
                      <li key={result.videoId}>
                        <button
                          type="button"
                          onClick={() => playTrack(result)}
                          className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/[0.06]"
                        >
                          <span className="relative h-8 w-12 shrink-0 overflow-hidden rounded-md bg-ink-800">
                            <Image
                              src={`https://i.ytimg.com/vi/${result.videoId}/hqdefault.jpg`}
                              alt=""
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-silver-100">{result.title}</span>
                            <span className="block truncate text-[11px] text-silver-500">{result.artist}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : ytState && ytState.query === query.trim() && !ytState.enabled ? (
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 flex items-center justify-between gap-2 rounded-xl px-2 py-2 text-sm text-silver-200 transition hover:bg-white/[0.06]"
                  >
                    Cari &ldquo;{query.trim()}&rdquo; di YouTube
                    <ExternalLink className="size-4 shrink-0" aria-hidden />
                  </a>
                ) : ytState && ytState.query === query.trim() && !ytLoading ? (
                  <p className="px-1 pt-2 text-xs text-silver-500">Tidak ada hasil dari YouTube.</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Antrean acak */}
        {!needle && upcoming.length > 0 ? (
          <div className="mt-3">
            <p className="px-1 text-[10px] uppercase tracking-[0.3em] text-silver-500">Berikutnya</p>
            <ol className="no-scrollbar mt-2 max-h-44 space-y-0.5 overflow-y-auto">
              {upcoming.map((track, offset) => (
                <li key={`${track.videoId}-${offset}`}>
                  <button
                    type="button"
                    onClick={() => playerRef.current?.playVideoAt(current + 1 + offset)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/[0.06]"
                  >
                    <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-silver-600">
                      {offset + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-silver-100">{track.title}</span>
                      <span className="block truncate text-[11px] text-silver-500">{track.artist}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </motion.section>

      {/* Petunjuk saat diputar tanpa suara */}
      <AnimatePresence>
        {muted && !open ? (
          <motion.button
            type="button"
            onClick={unmute}
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="liquid-glass relative mb-2 flex items-center gap-2 rounded-full px-4 py-2 text-xs text-silver-100 [--glass-border:rgb(157_180_255/0.4)] [--glass-tint:0.6]"
          >
            <VolumeX className="size-3.5 text-azure-300" aria-hidden />
            Klik di mana saja untuk menyalakan musik
          </motion.button>
        ) : null}
      </AnimatePresence>

      {/* -------------------------------------------------- Mini pill */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "liquid-glass relative flex items-center gap-1 rounded-full p-1.5 [--glass-tint:0.5]",
          playing && "[--glass-border:rgb(157_180_255/0.5)]",
        )}
      >
        {muted && !reduceMotion ? (
          <span
            className="pointer-events-none absolute inset-0 animate-ping rounded-full border border-azure-300/50 [animation-duration:2s]"
            aria-hidden
          />
        ) : null}
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`${muted ? "Nyalakan suara" : playing ? "Jeda" : "Putar"}: ${pillTitle}`}
          aria-pressed={playing}
          className="flex items-center gap-3 rounded-full py-0.5 pl-0.5 pr-3 text-left"
        >
          <span
            className={cn(
              "relative size-9 shrink-0 overflow-hidden rounded-full border border-white/20 shadow-[0_0_16px_rgba(157,180,255,0.35)]",
              playing && !reduceMotion && "animate-spin [animation-duration:6s]",
            )}
          >
            <Image
              src={currentTrack ? `https://i.ytimg.com/vi/${currentTrack.videoId}/hqdefault.jpg` : playlist.cover}
              alt=""
              fill
              sizes="36px"
              className="object-cover"
            />
            <span className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-950 ring-1 ring-white/40" />
          </span>

          <span className="hidden min-w-0 flex-col sm:flex">
            <span className="max-w-40 truncate text-xs font-semibold text-silver-50">{pillTitle}</span>
            <span className="max-w-40 truncate text-[10px] uppercase tracking-[0.2em] text-silver-500">
              {pillSubtitle}
            </span>
          </span>

          <span className="flex items-center gap-2 text-silver-100">
            <Equalizer active={playing} />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={status === "loading" ? "loading" : muted ? "muted" : playing ? "pause" : "play"}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.15 }}
                className="flex"
              >
                {status === "loading" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : muted ? (
                  <VolumeX className="size-4 text-azure-300" aria-hidden />
                ) : playing ? (
                  <Pause className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
              </motion.span>
            </AnimatePresence>
          </span>
        </button>

        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openPanel())}
          aria-label={open ? "Sembunyikan daftar putar" : "Tampilkan daftar putar"}
          aria-expanded={open}
          title="Daftar putar"
          className={cn(
            "flex size-8 items-center justify-center rounded-full transition hover:bg-white/10 hover:text-white",
            open ? "bg-white/10 text-white" : "text-silver-300",
          )}
        >
          <ListMusic className="size-4" aria-hidden />
        </button>
      </motion.div>
    </div>
  );
}
