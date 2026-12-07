"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const WORD = "KINFOLK";
const CURTAIN_ID = "kf-intro";

interface IntroState {
  el: Element;
  cancelled: boolean;
  finished: Promise<void>;
  cancel: () => void;
}

declare global {
  interface Window {
    __kfIntro?: IntroState;
  }
}

/**
 * Tahap 2 intro: kata "terbang" mengecil tepat ke wordmark navbar sementara tirai
 * memudar, lalu tirai disembunyikan.
 *
 * Fungsi ini ikut di HTML sebagai skrip kecil (lihat <script> di bawah), jadi sudah
 * jalan saat halaman baru diurai — tidak menunggu JavaScript React yang besar selesai
 * dimuat (di HP itu bisa 2–4 detik). Saat pindah ke Beranda dari halaman lain,
 * React yang memanggilnya. Harus mandiri: tidak boleh memakai variabel dari luar.
 */
function runIntro(): void {
  const curtain = document.getElementById("kf-intro");
  if (!curtain || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const existing = window.__kfIntro;
  if (existing && existing.el === curtain && !existing.cancelled) return;

  const word = curtain.querySelector<HTMLElement>("[data-intro-word]");
  const bg = curtain.querySelector<HTMLElement>("[data-intro-bg]");
  if (!word || !bg) return;

  // JavaScript sudah aktif → matikan pengaman CSS (hanya untuk browser tanpa JavaScript).
  curtain.getAnimations().forEach((a) => a.cancel());

  const anims: Animation[] = [];
  let resolve: () => void = () => {};
  const state: IntroState = {
    el: curtain,
    cancelled: false,
    finished: new Promise<void>((r) => (resolve = r)),
    cancel: () => {
      state.cancelled = true;
      anims.forEach((a) => a.cancel());
    },
  };
  window.__kfIntro = state;

  // Huruf mulai muncul lewat CSS; kata terbang 1,7 dtk setelahnya.
  const letter = word.getAnimations({ subtree: true })[0];
  const startedAt = letter && typeof letter.startTime === "number" ? letter.startTime : performance.now();
  const wait = Math.max(0, startedAt + 1700 - performance.now());

  const fly = () => {
    if (state.cancelled) return;
    const box = word.getBoundingClientRect();
    // Tujuan: wordmark teks di navbar (font & jarak huruf sama). Cadangan: pojok kiri atas.
    const target = document.querySelector("[data-intro-target]")?.getBoundingClientRect();
    const ok = !!target && target.width > 0;
    const scale = ok ? target.width / box.width : Math.min(window.innerWidth * 0.3, 140) / box.width;
    const dx = (ok ? target.left : 16) - box.left;
    const dy = (ok ? target.top + (target.height - box.height * scale) / 2 : 16) - box.top;
    const glide = "cubic-bezier(0.76, 0, 0.24, 1)";
    const sine = "cubic-bezier(0.37, 0, 0.63, 1)";
    const opts = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({
      delay,
      duration,
      easing,
      fill: "both",
    });

    anims.push(
      word.animate(
        [{ transform: "translate3d(0, 0, 0) scale(1)" }, { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` }],
        opts(0, 1100, glide),
      ),
      word.animate([{ opacity: 1 }, { opacity: 0 }], opts(780, 700, sine)),
      bg.animate([{ opacity: 1 }, { opacity: 0 }], opts(150, 1150, sine)),
    );
    void Promise.all(anims.map((a) => a.finished))
      .then(() => {
        if (state.cancelled) return;
        // Sembunyikan tirai (tanpa mengubah atribut — aman untuk hidrasi React).
        curtain.animate([{ visibility: "hidden" }, { visibility: "hidden" }], { duration: 1, fill: "forwards" });
        resolve();
      })
      .catch(() => {});
  };

  // Tunggu font Cinzel (maks. 1,2 dtk) agar ukuran kata terukur benar.
  void Promise.all([
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]),
    new Promise((r) => setTimeout(r, wait)),
  ]).then(fly);
}

const INLINE_SCRIPT = `try{(${runIntro.toString()})()}catch(e){}`;

function subscribe(): () => void {
  return () => {};
}

/** false bila pengunjung memilih "reduce motion". */
function motionAllowed(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Intro Beranda — dipasang langsung di halaman Beranda (bukan di layout), jadi selalu
 * ikut di HTML Beranda dan diputar setiap kali pengunjung masuk ke Beranda.
 *
 * Tahap 1 (CSS murni, langsung jalan begitu layar pertama tampil): huruf K-I-N-F-O-L-K
 * muncul satu per satu dengan cahaya biru. Tahap 2: `runIntro` (lihat di atas).
 * Klik/tap untuk lewati. Bila JavaScript mati total, pengaman CSS `.intro-failsafe`
 * menyembunyikan tirai.
 */
export default function IntroSplash() {
  const allowed = useSyncExternalStore(subscribe, motionAllowed, () => true);
  const [done, setDone] = useState(false);
  const visible = allowed && !done;
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible) return;
    // Pada kunjungan pertama skrip di HTML sudah jalan; saat pindah halaman, jalankan di sini.
    runIntro();
    const state = window.__kfIntro;
    if (!state || state.el !== overlayRef.current) {
      setDone(true);
      return;
    }
    let active = true;
    void state.finished.then(() => active && setDone(true));
    return () => {
      active = false;
      state.cancel();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      id={CURTAIN_ID}
      ref={overlayRef}
      role="presentation"
      onClick={() => setDone(true)}
      className="intro-failsafe fixed inset-0 z-[150] cursor-pointer"
    >
      <div
        data-intro-bg
        className="absolute inset-0 will-change-[opacity] bg-[radial-gradient(ellipse_80%_60%_at_50%_35%,#13265a_0%,#0a1630_45%,#050b1a_100%)]"
      />
      <div
        aria-hidden
        className="intro-glow absolute left-1/2 top-1/2 h-[30vh] w-[80vw] max-w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-400/35 blur-[90px] will-change-[opacity]"
      />
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          data-intro-word
          aria-label="KINFOLK"
          className="flex origin-top-left whitespace-nowrap font-display text-[min(14vw,20vh,170px)] font-semibold leading-none tracking-[0.08em] will-change-[transform,opacity]"
        >
          {WORD.split("").map((letter, i) => (
            <span
              key={i}
              aria-hidden
              className="intro-letter inline-block text-chrome"
              style={{ animationDelay: `${200 + i * 75}ms`, ["--tilt" as string]: `${i % 2 ? 6 : -6}deg` }}
            >
              {letter}
            </span>
          ))}
        </div>
      </div>
      {/* Jalan saat HTML diurai, sebelum React siap. Di navigasi sisi-klien tidak dieksekusi (ditangani useEffect). */}
      <script dangerouslySetInnerHTML={{ __html: INLINE_SCRIPT }} />
    </div>
  );
}
