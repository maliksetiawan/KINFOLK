"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const WORD = "KINFOLK";
const S = 1000;

/* Kurva (cubic-bezier) — dijalankan browser di compositor, bukan per frame di JS. */
const SOFT_BACK = "cubic-bezier(0.34, 1.32, 0.64, 1)";
const GLIDE = "cubic-bezier(0.76, 0, 0.24, 1)";
const SINE = "cubic-bezier(0.37, 0, 0.63, 1)";

function subscribe(): () => void {
  return () => {};
}

/** false bila pengunjung memilih "reduce motion". */
function motionAllowed(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
 * Huruf K-I-N-F-O-L-K muncul satu per satu, lalu "terbang" mengecil tepat ke posisi
 * wordmark di navbar (diukur langsung, jadi pas di HP maupun desktop) sementara tirai
 * navy memudar. Klik/tap untuk lewati.
 *
 * Semua gerak memakai Web Animations API dan hanya `transform`/`opacity`, sehingga
 * berjalan di GPU dan tetap mulus walau halaman sedang sibuk memuat (hidrasi,
 * pemutar YouTube, dll.).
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
    const curtain = overlayRef.current;
    if (!curtain) return;
    // JavaScript sudah aktif → ambil alih dari pengaman CSS (Safari/iPhone sering
    // butuh beberapa detik sebelum siap). Bila pengaman telanjur menyembunyikan
    // tirai, biarkan tersembunyi daripada memutar intro yang sangat terlambat.
    if (getComputedStyle(curtain).visibility === "hidden") return;
    curtain.style.animation = "none";

    let cancelled = false;
    let timer = 0;
    const anims: Animation[] = [];
    const add = (el: Element, frames: Keyframe[], delay: number, duration: number, easing: string) => {
      anims.push(el.animate(frames, { delay: delay * S, duration: duration * S, easing, fill: "both" }));
    };

    const run = () => {
      const word = wordRef.current;
      const bg = bgRef.current;
      const glow = glowRef.current;
      if (!word || !bg || !glow) return;

      const w = window.innerWidth;
      const h = window.innerHeight;
      // Ukuran huruf mengikuti layar: kecil di HP, besar di desktop.
      const size = Math.min(w * 0.14, h * 0.2, 170);
      word.style.fontSize = `${size}px`;
      word.style.letterSpacing = `${size * 0.08}px`;
      const box = word.getBoundingClientRect();
      const startX = (w - box.width) / 2;
      const startY = (h - box.height) / 2;

      // Tujuan: wordmark teks di navbar (font & jarak huruf sama), jadi kata
      // mendarat tepat menimpanya. Cadangan: pojok kiri atas.
      const target = document.querySelector("[data-intro-target]")?.getBoundingClientRect();
      const ok = target && target.width > 0;
      const scale = ok ? target.width / box.width : Math.min(w * 0.3, 140) / box.width;
      const endX = ok ? target.left : 16;
      const endY = ok ? target.top + (target.height - box.height * scale) / 2 : 16;

      letterRefs.current.forEach((letter, i) => {
        if (!letter) return;
        const tilt = i % 2 ? 6 : -6;
        add(
          letter,
          [
            { opacity: 0, transform: `translate3d(0, ${size * 0.5}px, 0) rotate(${tilt}deg)` },
            { opacity: 1, transform: "translate3d(0, 0, 0) rotate(0deg)" },
          ],
          0.2 + i * 0.075,
          1,
          SOFT_BACK,
        );
      });

      // Cahaya biru di belakang kata: muncul, bertahan, lalu padam sebelum kata terbang.
      add(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], 0.2, 2.6, SINE);

      add(
        word,
        [
          { transform: `translate3d(${startX}px, ${startY}px, 0) scale(1)` },
          { transform: `translate3d(${endX}px, ${endY}px, 0) scale(${scale})` },
        ],
        1.95,
        1.15,
        GLIDE,
      );
      // Kata memudar perlahan saat mendarat, menyatu dengan wordmark navbar di bawahnya.
      add(word, [{ opacity: 1 }, { opacity: 0 }], 2.75, 0.75, SINE);
      add(bg, [{ opacity: 1 }, { opacity: 0 }], 2.1, 1.25, SINE);

      word.style.visibility = "visible";
      timer = window.setTimeout(() => (curtain.style.pointerEvents = "none"), 2500);
      void Promise.all(anims.map((a) => a.finished))
        .then(() => !cancelled && setDone(true))
        .catch(() => {});
    };

    // Tunggu font Cinzel siap agar ukuran kata terukur dengan benar, tapi maksimal
    // 1,2 detik (di Safari `fonts.ready` bisa lama bila ada font lain yang dimuat).
    void Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(() => {
      if (!cancelled) run();
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      anims.forEach((a) => a.cancel());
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
        className="absolute inset-0 will-change-[opacity] bg-[radial-gradient(ellipse_80%_60%_at_50%_35%,#13265a_0%,#0a1630_45%,#050b1a_100%)]"
      />
      <div
        ref={glowRef}
        aria-hidden
        className="absolute left-1/2 top-1/2 h-[30vh] w-[80vw] max-w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-400/35 opacity-0 blur-[90px] will-change-[opacity]"
      />
      <div
        ref={wordRef}
        aria-label="KINFOLK"
        className="invisible absolute left-0 top-0 flex origin-top-left whitespace-nowrap will-change-[transform,opacity] font-display font-semibold leading-none"
      >
        {WORD.split("").map((letter, i) => (
          <span
            key={i}
            ref={(el) => {
              letterRefs.current[i] = el;
            }}
            aria-hidden
            className="inline-block text-chrome opacity-0 will-change-[transform,opacity]"
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}
