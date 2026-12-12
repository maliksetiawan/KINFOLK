"use client";

// Latar layar login "KINFOLK: Realms of the Abyss" — imersif & menyatu dengan logo:
// kabut berpusar ungu/merah darah, pendaran Gerhana Merah + badai energi di belakang logo, siluet pilar berukir,
// rantai raksasa & kastil abyssal di kejauhan, plus satu canvas partikel (serpihan obsidian/kristal, bara naik,
// rune berpendar). Ringan: ±110 partikel, berhenti saat tab tersembunyi, statis bila prefers-reduced-motion.

import { useEffect, useRef } from "react";
import Image from "next/image";

const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ";

type Shard = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; pts: number[]; hue: number };
type Ember = { x: number; y: number; vy: number; sway: number; phase: number; size: number; life: number; red: boolean };
type Rune = { x: number; y: number; ch: string; size: number; phase: number; speed: number };

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function ParticleCanvas({ embersOnly = false }: { embersOnly?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const area = Math.max(0.4, Math.min(1.6, (w * h) / (1440 * 900)));
    const makeShard = (): Shard => {
      const n = 4 + Math.floor(Math.random() * 3);
      const size = rand(4, 13);
      const pts: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
        const r = size * rand(0.5, 1);
        pts.push(Math.cos(a) * r, Math.sin(a) * r * rand(1, 1.8));
      }
      return { x: rand(0, w), y: rand(0, h), vx: rand(-6, 6), vy: rand(-8, -2), rot: rand(0, 6.28), vr: rand(-0.4, 0.4), size, pts, hue: Math.random() < 0.6 ? 270 : 345 };
    };
    const makeEmber = (spawnBottom: boolean): Ember => ({
      x: rand(0, w),
      y: spawnBottom ? h + rand(0, 60) : rand(0, h),
      vy: rand(14, 42),
      sway: rand(6, 22),
      phase: rand(0, 6.28),
      size: rand(0.8, 2.4),
      life: 1,
      red: Math.random() < 0.65,
    });
    const makeRune = (): Rune => ({ x: rand(0.05, 0.95) * w, y: rand(0.1, 0.92) * h, ch: RUNES[Math.floor(Math.random() * RUNES.length)], size: rand(14, 30), phase: rand(0, 6.28), speed: rand(0.25, 0.6) });
    const shards = embersOnly ? [] : Array.from({ length: Math.round(26 * area) }, makeShard);
    const embers = Array.from({ length: Math.round((embersOnly ? 60 : 70) * area) }, () => makeEmber(false));
    const runes = embersOnly ? [] : Array.from({ length: Math.round(14 * area) }, makeRune);

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      g.clearRect(0, 0, w, h);
      // Rune kuno berpendar samar (muncul-hilang pelan).
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (const r of runes) {
        const a = Math.max(0, Math.sin(t * r.speed + r.phase)) * 0.22;
        if (a < 0.01) {
          if (Math.sin(t * r.speed + r.phase) < -0.98) Object.assign(r, makeRune());
          continue;
        }
        g.font = `${r.size}px serif`;
        g.shadowColor = "rgba(168,85,247,0.9)";
        g.shadowBlur = 14;
        g.fillStyle = `rgba(196,150,255,${a})`;
        g.fillText(r.ch, r.x, r.y);
      }
      g.shadowBlur = 0;
      // Serpihan obsidian & kristal gelap yang mengambang & berputar pelan.
      for (const s of shards) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vr * dt;
        if (s.y < -30 || s.x < -30 || s.x > w + 30) Object.assign(s, makeShard(), { y: h + 20 });
        g.save();
        g.translate(s.x, s.y);
        g.rotate(s.rot);
        g.beginPath();
        g.moveTo(s.pts[0], s.pts[1]);
        for (let i = 2; i < s.pts.length; i += 2) g.lineTo(s.pts[i], s.pts[i + 1]);
        g.closePath();
        g.fillStyle = s.hue === 270 ? "rgba(24,10,40,0.85)" : "rgba(32,6,14,0.85)";
        g.fill();
        g.strokeStyle = s.hue === 270 ? "rgba(168,85,247,0.55)" : "rgba(244,63,94,0.5)";
        g.lineWidth = 0.8;
        g.stroke();
        g.restore();
      }
      // Bara api / percikan energi naik dari bawah.
      g.globalCompositeOperation = "lighter";
      for (const e of embers) {
        e.y -= e.vy * dt;
        e.x += Math.sin(t * 1.3 + e.phase) * e.sway * dt;
        if (e.y < -10) Object.assign(e, makeEmber(true));
        const flick = 0.55 + 0.45 * Math.sin(t * 9 + e.phase * 3);
        const fade = Math.min(1, e.y / (h * 0.35));
        const r = e.size * 3;
        const grad = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
        grad.addColorStop(0, e.red ? `rgba(255,170,90,${0.9 * flick * fade})` : `rgba(216,180,254,${0.9 * flick * fade})`);
        grad.addColorStop(0.4, e.red ? `rgba(239,68,68,${0.45 * flick * fade})` : `rgba(168,85,247,${0.45 * flick * fade})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad;
        g.fillRect(e.x - r, e.y - r, r * 2, r * 2);
      }
      g.globalCompositeOperation = "source-over";
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [embersOnly]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}

/** Siluet sisi layar: pilar gerbang berukir + rantai raksasa menggantung. `flip` = sisi kanan. */
function SidePillar({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 260 900"
      preserveAspectRatio="xMinYMax slice"
      className="pointer-events-none absolute bottom-0 h-full w-[30vw] max-w-[340px] opacity-90"
      style={{
        ...(flip ? { right: 0, transform: "scaleX(-1)" } : { left: 0 }),
        maskImage: "linear-gradient(to bottom, transparent, black 35%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent, black 35%)",
      }}
      aria-hidden
    >
      <defs>
        <linearGradient id="abyss-stone" x1="0" x2="1">
          <stop offset="0" stopColor="#0a0510" />
          <stop offset="0.65" stopColor="#1f1030" />
          <stop offset="1" stopColor="#3a1d52" />
        </linearGradient>
      </defs>
      <g>
        {/* Pilar utama berukir + kapital patah */}
        <path d="M18 900 V250 L10 230 H120 L112 250 V900 Z" fill="url(#abyss-stone)" stroke="#6d28d9" strokeOpacity="0.45" strokeWidth="2" />
        <path d="M6 230 L20 205 H110 L124 230 Z" fill="#0d0712" />
        <path d="M24 205 L34 170 L52 188 L70 150 L84 182 L100 160 L106 205 Z" fill="#0b0610" />
        {[300, 400, 500, 600, 700, 800].map((y) => (
          <rect key={y} x="22" y={y} width="86" height="4" fill="#24122e" />
        ))}
        {/* Rune menyala di pilar */}
        {[340, 455, 575, 690].map((y, i) => (
          <text key={y} x="65" y={y} textAnchor="middle" fontSize="26" fill="#a855f7" opacity={0.55 + (i % 2) * 0.2} style={{ filter: "drop-shadow(0 0 6px #a855f7)" }}>
            {RUNES[i * 5]}
          </text>
        ))}
        {/* Pilar kedua (lebih jauh, lebih pudar) */}
        <path d="M150 900 V420 L144 405 H210 L204 420 V900 Z" fill="#1a0d26" stroke="#7f1d1d" strokeOpacity="0.5" strokeWidth="1.5" opacity="0.85" />
        {/* Rantai raksasa menggantung */}
        <g className="abyss-chain" style={{ transformOrigin: "200px 0px" }}>
          {Array.from({ length: 16 }, (_, i) => (
            <ellipse key={i} cx="200" cy={20 + i * 34} rx={i % 2 ? 7 : 12} ry="19" fill="none" stroke={i % 2 ? "#2a1d36" : "#3b2a4d"} strokeWidth="7" />
          ))}
          <path d="M186 560 L200 600 L214 560 Z" fill="#1f1626" />
        </g>
      </g>
    </svg>
  );
}

/**
 * Latar login bergambar: /images/login-bg.jpeg layar penuh dengan "napas" zoom sangat halus (1 → 1,04, 20 dtk
 * bolak-balik) + bara api merah-ungu tipis yang melayang naik + gradasi gelap supaya form tetap terbaca.
 */
export function AbyssImageBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#08030d]" aria-hidden>
      <div className="abyss-breathe absolute inset-0">
        <Image src="/images/login-bg.jpeg" alt="" fill priority sizes="100vw" className="object-cover object-center" />
      </div>
      {/* Gradasi bawah & vignette untuk keterbacaan form */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_42%,transparent_35%,rgba(5,2,10,0.65)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_top,rgba(6,2,10,0.85),transparent)]" />
      <ParticleCanvas embersOnly />
    </div>
  );
}

export function AbyssBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#08030d]" aria-hidden>
      {/* Kabut volumetrik berpusar (ungu gelap & merah darah) */}
      <div className="abyss-swirl absolute -inset-[25%] bg-[radial-gradient(ellipse_40%_30%_at_30%_40%,#4c1d9588,transparent_70%),radial-gradient(ellipse_35%_30%_at_70%_60%,#3b0712aa,transparent_70%),radial-gradient(ellipse_50%_40%_at_50%_80%,#1f0e35cc,transparent_75%)] blur-2xl" />
      <div className="abyss-swirl-rev absolute -inset-[25%] bg-[radial-gradient(ellipse_30%_25%_at_65%_30%,#4c1d9566,transparent_70%),radial-gradient(ellipse_40%_30%_at_25%_70%,#18020999,transparent_70%)] blur-3xl" />
      {/* Kastil/benteng abyssal di kejauhan, tertutup kabut */}
      <svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-[18%] h-[34%] w-full opacity-60">
        <path
          d="M0 300 V230 L80 220 L120 180 L140 200 L190 150 L210 175 L260 120 L280 160 L330 140 L360 180 L420 170 L450 110 L470 60 L480 110 L520 90 L540 20 L560 90 L600 70 L620 0 L640 70 L680 90 L700 20 L720 90 L760 110 L770 60 L790 110 L820 170 L880 180 L910 140 L960 160 L980 120 L1030 175 L1050 150 L1100 200 L1120 180 L1160 220 L1200 230 V300 Z"
          fill="#160a20"
          stroke="#7c3aed"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        {[540, 620, 700].map((x) => (
          <rect key={x} x={x - 3} y="100" width="6" height="12" fill="#e11d48" opacity="0.8" style={{ filter: "drop-shadow(0 0 4px #e11d48)" }} />
        ))}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-[45%] bg-[linear-gradient(to_top,#08030d,#08030dcc_35%,transparent)]" />
      {/* Gerhana Bulan Merah + badai energi ungu di belakang logo */}
      <div className="abyss-eclipse absolute left-1/2 top-[6%] size-[min(58vw,620px)] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,#00000000_34%,#e11d4855_40%,#7c1d3a33_52%,#4c1d9522_64%,transparent_72%)]" />
      <div className="abyss-storm absolute left-1/2 top-[2%] size-[min(80vw,900px)] -translate-x-1/2 rounded-full bg-[conic-gradient(from_0deg,transparent,#a855f722,transparent_20%,#e11d4818,transparent_45%,#a855f71c,transparent_70%,#7c3aed22,transparent)] blur-xl" />
      {/* Pilar, rantai & partikel */}
      {/* Vignette (di bawah pilar supaya siluet tepi tetap terlihat) */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_70%_at_50%_45%,transparent_40%,#000000b3_100%)]" />
      <SidePillar />
      <SidePillar flip />
      <ParticleCanvas />
    </div>
  );
}
