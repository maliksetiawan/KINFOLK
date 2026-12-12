"use client";

// Layar pemuatan sinematik saat masuk dunia RPG: latar hutan senja + portal (Ken Burns pelan),
// bar progres ungu yang mengikuti pemuatan aset 3D, status dinamis, tips bergilir, lalu fade-out.

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/format";
import { GameLogo } from "./GameLogo";

const TIPS = [
  "Tips: Tekan [M] untuk membuka peta dunia — titik kuning adalah bos yang bisa menjatuhkan gear.",
  "Tips: Enhance gear sampai Lv. 20 di Profil [C] pakai Koin + Enhancement Shards dari monster.",
  "Tips: Alokasikan Attribute Points (AP) lewat menu [C] setiap kali naik level untuk memperkuat karaktermu.",
  "Tips: Perhatikan lingkaran merah di bawah musuh! Tekan [F] atau [Klik Kanan] untuk menghindar.",
  "Tips: Vanguard (Melee) sangat unggul dalam pertahanan dekat, sementara Arcanist (Witch) menguasai serangan area.",
  "Tips: Enam dunia menunggu — dari Whispering Woods (Lv 1) sampai Abyssal Demon Realm (Lv 56+). Demon Overlord menjatuhkan Abyssal Core untuk enhance gear MYTHIC.",
  "Tips: Ganti gaya rambut, baju, atau sepatu di Wardrobe tanpa memengaruhi level karaktermu.",
  "Tips: Ranger menyerang dari jarak jauh. Tahan klik kiri untuk ngeker, dan pakai Backflip [E] untuk menjaga jarak.",
  "Tips: Kunjungi Hall of Memories di barat Plaza untuk membaca Sejarah komunitas KINFOLK.",
] as const;

const TIP_MS = 4000;
const FADE_MS = 400;
/** Gambar latar loading, berganti acak tiap BG_MS. */
const BACKGROUNDS = ["/images/loading-screen.jpg", "/images/loading-screen-2.jpg", "/images/loading-screen-3.jpg", "/images/loading-screen-4.jpg"];
const BG_MS = 2000;

function statusFor(pct: number): string {
  if (pct <= 20) return "Menghubungkan ke Realms of the Abyss...";
  if (pct <= 50) return "Memuat peta dunia...";
  if (pct <= 75) return "Menyiapkan model karakter...";
  if (pct <= 95) return "Menyelaraskan portal dimensi...";
  return "Memasuki dunia...";
}

export function LoadingScreen({
  progress,
  error = false,
  onDone,
}: {
  /** Progres pemuatan 0..1; null = selesai dimuat. */
  progress: number | null;
  /** Gagal memuat: bar berhenti & pesan galat ditampilkan. */
  error?: boolean;
  /** Dipanggil setelah fade-out selesai (kontrol diserahkan ke pemain). */
  onDone?: () => void;
}) {
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<"loading" | "hold" | "fading" | "gone">("loading");
  const target = progress === null ? 1 : Math.max(0, Math.min(1, progress));
  const targetRef = useRef(target);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    targetRef.current = target;
    onDoneRef.current = onDone;
  });

  // Angka berjalan halus menuju progres asli (tidak pernah mundur). Selama aset belum selesai,
  // bar merayap pelan sampai sedikit di bawah target berikutnya supaya tidak terlihat macet.
  useEffect(() => {
    if (error) return;
    let raf = 0;
    let last = performance.now();
    let value = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const goal = targetRef.current;
      const creep = goal < 1 ? Math.min(goal + 0.04, 0.95) : 1;
      const aim = value < goal ? goal : creep;
      const speed = value < goal ? 3.2 : 0.25;
      value = Math.min(1, value + Math.max(0, aim - value) * (1 - Math.exp(-dt * speed)) + (goal >= 1 ? dt * 0.35 : 0));
      if (goal >= 1 && value > 0.995) value = 1;
      setShown(value);
      if (value < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [error]);

  // 100% → jeda 0,5 dtk → fade-out 1 dtk → lepas.
  const pct = Math.round(shown * 100);
  useEffect(() => {
    if (phase !== "loading" || pct < 100 || progress !== null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- penanda jeda sebelum fade
    setPhase("hold");
  }, [pct, progress, phase]);
  useEffect(() => {
    if (phase !== "hold") return;
    const id = window.setTimeout(() => setPhase("fading"), 500);
    return () => clearTimeout(id);
  }, [phase]);
  useEffect(() => {
    if (phase !== "fading") return;
    const id = window.setTimeout(() => {
      setPhase("gone");
      onDoneRef.current?.();
    }, 1000);
    return () => clearTimeout(id);
  }, [phase]);

  // Latar bergantian acak tiap 2 detik (crossfade). Gambar awal tetap yang pertama supaya cocok dengan render server.
  const [bg, setBg] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setBg((cur) => {
        const next = Math.floor(Math.random() * (BACKGROUNDS.length - 1));
        return next >= cur ? next + 1 : next; // selalu beda dari yang sekarang
      });
    }, BG_MS);
    return () => clearInterval(id);
  }, []);

  // Tips bergilir tiap 4 detik, mulai dari tips acak (diacak setelah mount supaya cocok dengan render server).
  const [tip, setTip] = useState(0);
  const [tipVisible, setTipVisible] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tips awal acak, sekali saat dibuka
    setTip(Math.floor(Math.random() * TIPS.length));
    let swap = 0;
    const id = window.setInterval(() => {
      setTipVisible(false);
      swap = window.setTimeout(() => {
        setTip((t) => (t + 1) % TIPS.length);
        setTipVisible(true);
      }, FADE_MS);
    }, TIP_MS);
    return () => {
      clearInterval(id);
      clearTimeout(swap);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      className={cn("fixed inset-0 z-[100] overflow-hidden bg-black text-white transition-opacity duration-1000 ease-out", phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100")}
      role="status"
      aria-live="polite"
      aria-label={error ? "Dunia gagal dimuat" : `Memuat dunia ${pct}%`}
    >
      {/* Latar: Ken Burns pelan */}
      <div className="loading-kenburns absolute inset-0">
        {BACKGROUNDS.map((src, i) => (
          <Image
            key={src}
            src={src}
            alt=""
            fill
            priority={i === 0}
            sizes="100vw"
            className={cn("h-full w-full object-cover transition-opacity duration-1000 ease-in-out", i === bg ? "opacity-100" : "opacity-0")}
          />
        ))}
      </div>
      {/* Overlay: vignette + gradien gelap bawah untuk keterbacaan */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.55)_100%)]" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black via-black/40 to-transparent" aria-hidden />

      {/* Logo resmi di tengah atas (bar progres di bawah layar) */}
      <div className="absolute inset-x-0 top-4 flex justify-center px-4 sm:top-6">
        <GameLogo priority sizes="(max-width: 640px) 80vw, 520px" className="w-[min(32rem,82vw)]" />
      </div>

      {/* Bar pemuatan + tips */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-5 pb-10 sm:pb-14">
        <div className="w-full max-w-2xl">
          <div className="mb-2.5 flex items-end justify-between gap-4">
            <p className={cn("text-xs tracking-wide sm:text-sm", error ? "text-rose-300" : "text-violet-100/90")}>
              {error ? "Dunia gagal dimuat. Coba muat ulang halaman." : statusFor(pct)}
            </p>
            <p className="font-display text-3xl font-bold tabular-nums leading-none text-white drop-shadow-[0_0_12px_rgba(168,85,247,0.7)] sm:text-4xl">
              {pct}
              <span className="text-lg text-violet-200/80 sm:text-xl">%</span>
            </p>
          </div>
          <div
            className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-violet-300/25"
            style={{ boxShadow: "0 0 10px rgba(168, 85, 247, 0.5)" }}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div
              className="relative h-full rounded-full bg-gradient-to-r from-violet-700 via-fuchsia-500 to-violet-300"
              style={{ width: `${shown * 100}%`, boxShadow: "0 0 12px rgba(192, 132, 252, 0.9)" }}
            >
              {/* Kilau yang bergerak di ujung bar */}
              <span className="loading-shimmer absolute inset-y-0 right-0 w-16 bg-gradient-to-r from-transparent to-white/70" aria-hidden />
            </div>
          </div>
        </div>

        <div className="mt-7 w-full max-w-2xl border-y border-white/10 bg-black/25 px-5 py-4 backdrop-blur-[2px]">
          <p
            className={cn("min-h-[2.75rem] text-center text-[13px] leading-relaxed text-white/85 transition-opacity sm:text-sm", tipVisible ? "opacity-100" : "opacity-0")}
            style={{ transitionDuration: `${FADE_MS}ms` }}
          >
            {TIPS[tip]}
          </p>
        </div>
      </div>
    </div>
  );
}
