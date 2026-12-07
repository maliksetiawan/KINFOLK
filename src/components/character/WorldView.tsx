"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { decodeConfig, defaultConfig, encodeConfig, labelOf, type CharacterConfig } from "@/lib/character/config";
import type { World } from "@/lib/character/world";

/** Layar penuh: dunia 3D + petunjuk kontrol + joystick sentuh. */
export default function WorldView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const [config, setConfig] = useState<CharacterConfig | null>(null);
  const [progress, setProgress] = useState<number | null>(0);
  const [error, setError] = useState(false);
  const [locked, setLocked] = useState(false);
  const [touch, setTouch] = useState(false);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("c");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- konfigurasi dibaca dari URL sekali saat dibuka
    setConfig((code && decodeConfig(code)) || defaultConfig);
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config) return;
    let disposed = false;
    import("@/lib/character/world").then(({ createWorld }) => {
      if (disposed) return;
      worldRef.current = createWorld(canvas, config, {
        lite: window.matchMedia("(max-width: 767px), (pointer: coarse)").matches,
        onLoading: setProgress,
        onError: () => setError(true),
        onLock: setLocked,
      });
    });
    return () => {
      disposed = true;
      worldRef.current?.dispose();
      worldRef.current = null;
    };
  }, [config]);

  const onTouchStart = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth / 2 && !stick.current) {
        stick.current = { id: t.identifier, x: t.clientX, y: t.clientY };
        setKnob({ x: t.clientX, y: t.clientY, dx: 0, dy: 0 });
      } else if (!lookTouch.current) lookTouch.current = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (stick.current?.id === t.identifier) {
        const dx = t.clientX - stick.current.x;
        const dy = t.clientY - stick.current.y;
        const len = Math.min(1, Math.hypot(dx, dy) / 55);
        const a = Math.atan2(dy, dx);
        worldRef.current?.setMove(Math.cos(a) * len, -Math.sin(a) * len);
        setKnob({ x: stick.current.x, y: stick.current.y, dx: Math.cos(a) * len * 40, dy: Math.sin(a) * len * 40 });
      } else if (lookTouch.current?.id === t.identifier) {
        worldRef.current?.look((t.clientX - lookTouch.current.x) * 1.6, (t.clientY - lookTouch.current.y) * 1.6);
        lookTouch.current = { ...lookTouch.current, x: t.clientX, y: t.clientY };
      }
    }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (stick.current?.id === t.identifier) {
        stick.current = null;
        setKnob(null);
        worldRef.current?.setMove(0, 0);
      }
      if (lookTouch.current?.id === t.identifier) lookTouch.current = null;
    }
  };

  const backHref = config ? `/karakter?c=${encodeConfig(config)}` : "/karakter";

  return (
    <div className="fixed inset-0 z-[70] bg-[#cfe4f6] text-white select-none">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none outline-none"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        aria-label="Dunia KINFOLK — gerakkan karakter dengan WASD dan mouse"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
        <Link
          href={backHref}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-black/35 px-4 py-2 text-xs font-medium tracking-wide backdrop-blur-md transition hover:bg-black/50"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Studio
        </Link>
        {config && (
          <div className="rounded-full bg-black/35 px-4 py-2 text-right text-xs backdrop-blur-md">
            <span className="font-semibold">{config.name.trim() || labelOf("character", config.character)}</span>
            {config.name.trim() && <span className="text-white/70"> · {labelOf("character", config.character)}</span>}
          </div>
        )}
      </div>

      {!touch && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-2xl bg-black/35 px-4 py-2.5 text-[11px] leading-relaxed text-white/85 backdrop-blur-md">
          {locked ? (
            <span>
              <b>WASD</b> jalan · <b>Shift</b> lari · <b>Spasi</b> lompat · <b>Spasi 2×</b> backflip · <b>V</b> sudut pandang · <b>Scroll</b> zoom · <b>Esc</b> lepas mouse
            </span>
          ) : (
            <span>Klik layar untuk kontrol kamera dengan mouse · WASD untuk jalan</span>
          )}
        </div>
      )}

      {touch && (
        <>
          {knob && (
            <div className="pointer-events-none absolute size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40 bg-white/10" style={{ left: knob.x, top: knob.y }}>
              <div
                className="absolute left-1/2 top-1/2 size-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70"
                style={{ transform: `translate(calc(-50% + ${knob.dx}px), calc(-50% + ${knob.dy}px))` }}
              />
            </div>
          )}
          <div className="absolute bottom-6 right-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => worldRef.current?.toggleView()}
              className="size-12 rounded-full bg-black/35 text-[11px] font-semibold backdrop-blur-md active:bg-black/55"
            >
              V
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                worldRef.current?.jump();
              }}
              className="size-16 rounded-full bg-white/80 text-xs font-semibold text-black active:bg-white"
            >
              Lompat
            </button>
          </div>
          {!knob && <p className="pointer-events-none absolute bottom-8 left-6 text-[11px] text-white/80 drop-shadow">Sentuh kiri untuk jalan (dorong penuh = lari) · geser kanan untuk kamera · Lompat 2× = backflip</p>}
        </>
      )}

      {(progress !== null || !config) && !error && (
        <div className="absolute inset-0 grid place-items-center bg-[#cfe4f6]/70 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-full bg-black/40 px-5 py-3 text-sm backdrop-blur-md">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Memuat dunia{progress ? ` ${Math.round(progress * 100)}%` : "…"}
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center">
          <p className="rounded-full bg-black/50 px-5 py-3 text-sm">Karakter gagal dimuat. Coba muat ulang halaman.</p>
        </div>
      )}
    </div>
  );
}
