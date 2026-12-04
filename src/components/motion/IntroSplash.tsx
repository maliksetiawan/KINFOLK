"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const WORD = "KINFOLK";
/** Total durasi (detik); setelah ini overlay dilepas. */
const DURATION = 3.7;

function subscribe(): () => void {
  return () => {};
}

/** false bila pengunjung memilih "reduce motion". */
function motionAllowed(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* Kurva gerak halus: back-out lembut untuk masuk, quart/sine untuk perpindahan & pudar. */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t: number, start: number, dur: number) => clamp((t - start) / dur);
const backOut = (x: number, s = 1.9) => {
  const c = s + 1;
  return 1 + c * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
};
const quartInOut = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const sineInOut = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const cubicOut = (x: number) => 1 - (1 - x) ** 3;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Intro Beranda: berjalan setiap kali pengunjung masuk ke Beranda (buka website,
 * klik logo/menu Beranda, atau tombol kembali). Komponen dipasang ulang tiap kali
 * rute berpindah ke "/", jadi intro selalu mulai dari awal.
 */
export default function IntroSplash() {
  const pathname = usePathname();
  if (pathname !== "/") return null;
  return <IntroPlayer />;
}

/**
 * Huruf K-I-N-F-O-L-K muncul satu per satu, berkilau, lalu "terbang" mengecil tepat
 * ke posisi logo di navbar (diukur langsung, jadi pas di HP maupun desktop)
 * sementara tirai navy memudar. Klik/tap untuk lewati.
 *
 * Tirai ikut dirender di server (agar Beranda tidak sempat terlihat sebelum intro),
 * dengan pengaman CSS `.intro-failsafe` bila JavaScript gagal dimuat.
 */
function IntroPlayer() {
  const allowed = useSyncExternalStore(subscribe, motionAllowed, () => true);
  const [done, setDone] = useState(false);
  const visible = allowed && !done;

  const overlayRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (!visible) return;

    let frame = 0;
    let start = 0;
    let cancelled = false;

    const run = () => {
      const overlay = overlayRef.current;
      const word = wordRef.current;
      if (!overlay || !word) return;

      const w = window.innerWidth;
      const h = window.innerHeight;
      // Ukuran huruf mengikuti layar: kecil di HP, besar di desktop.
      const size = Math.min(w * 0.14, h * 0.2, 170);
      word.style.fontSize = `${size}px`;
      word.style.letterSpacing = `${size * 0.08}px`;
      word.style.transform = "none";
      const box = word.getBoundingClientRect();
      const startX = (w - box.width) / 2;
      const startY = (h - box.height) / 2;

      // Tujuan: logo di navbar (diukur dari DOM). Cadangan: pojok kiri atas.
      const target = document.querySelector('header a[aria-label="KINFOLK — Beranda"]')?.getBoundingClientRect();
      const targetW = target && target.width > 0 ? target.width * 0.86 : Math.min(w * 0.3, 140);
      const scale = targetW / box.width;
      const endX = target ? target.left + (target.width - targetW) / 2 : 16;
      const endY = target ? target.top + (target.height - box.height * scale) / 2 : 16;

      const tick = (now: number) => {
        if (cancelled) return;
        if (!start) start = now;
        const t = (now - start) / 1000;

        letterRefs.current.forEach((letter, i) => {
          if (!letter) return;
          const k = prog(t, 0.2 + i * 0.075, 1.05);
          const e = cubicOut(k);
          letter.style.opacity = String(e);
          letter.style.filter = k < 1 ? `blur(${(1 - e) * size * 0.08}px)` : "none";
          letter.style.transform = `translate3d(0, ${(1 - backOut(k, 1.1)) * size * 0.55}px, 0) rotate(${(1 - e) * (i % 2 ? 6 : -6)}deg)`;
          letter.style.backgroundPosition = `${lerp(160, -40, sineInOut(prog(t, 1.1 + i * 0.06, 1.1)))}% 0`;
        });

        const fly = quartInOut(prog(t, 1.95, 1.15));
        word.style.transform = `translate3d(${lerp(startX, endX, fly)}px, ${lerp(startY, endY, fly)}px, 0) scale(${lerp(1, scale, fly)})`;
        // Kata memudar perlahan saat mendarat, menyatu dengan logo navbar di bawahnya.
        word.style.opacity = String(1 - sineInOut(prog(t, 2.75, 0.75)));

        if (glowRef.current) glowRef.current.style.opacity = String(sineInOut(prog(t, 0.2, 1.2)) * (1 - sineInOut(prog(t, 1.9, 0.9))));
        if (bgRef.current) bgRef.current.style.opacity = String(1 - sineInOut(prog(t, 2.1, 1.25)));
        overlay.style.pointerEvents = t > 2.5 ? "none" : "auto";

        if (t >= DURATION) {
          setDone(true);
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    // Tunggu font Cinzel siap agar ukuran kata terukur dengan benar.
    void document.fonts.ready.then(() => {
      if (!cancelled) run();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={overlayRef}
      role="presentation"
      onClick={() => setDone(true)}
      className="intro-failsafe fixed inset-0 z-[150] cursor-pointer"
    >
      <div
        ref={bgRef}
        className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_35%,#13265a_0%,#0a1630_45%,#050b1a_100%)]"
      />
      <div
        ref={glowRef}
        aria-hidden
        className="absolute left-1/2 top-1/2 h-[30vh] w-[80vw] max-w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-400/35 opacity-0 blur-[90px]"
      />
      <div
        ref={wordRef}
        aria-label="KINFOLK"
        className="absolute left-0 top-0 flex origin-top-left whitespace-nowrap will-change-[transform,opacity] font-display font-semibold leading-none"
      >
        {WORD.split("").map((letter, i) => (
          <span
            key={i}
            ref={(el) => {
              letterRefs.current[i] = el;
            }}
            aria-hidden
            className="inline-block text-chrome opacity-0 will-change-[transform,opacity,filter]"
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}
