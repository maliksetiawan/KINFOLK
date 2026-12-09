"use client";

// Peta dunia (tombol M): gambar dunia dari atas + penanda pemain, pemain lain, monster & tempat penting.

import { useEffect, useRef, useState } from "react";
import { Loader2, Map as MapIcon, X } from "lucide-react";
import type { MapState } from "@/lib/character/world";

export function WorldMap({ getImage, getState, onClose }: { getImage: () => Promise<string | null>; getState: () => MapState | null; onClose: () => void }) {
  const [img, setImg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<MapState | null>(() => getState());
  const getStateRef = useRef(getState);
  useEffect(() => {
    getStateRef.current = getState;
  }, [getState]);

  useEffect(() => {
    let alive = true;
    getImage()
      .then((url) => {
        if (!alive) return;
        if (url) setImg(url);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [getImage]);

  // Penanda bergerak langsung (±10 fps cukup untuk peta).
  useEffect(() => {
    const id = window.setInterval(() => setState(getStateRef.current()), 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape" || (e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const R = state?.radius ?? 110;
  const p = state?.player;
  const deg = p ? (-p.facing * 180) / Math.PI : 0;

  return (
    <div className="fixed inset-0 z-[92] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Peta dunia">
      <div className="arise-panel relative flex max-h-full w-[min(92vh,96vw)] flex-col p-3 text-white sm:p-4" onClick={(e) => e.stopPropagation()}>
        <header className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.3em] text-sky-100">
            <MapIcon className="size-4 text-sky-300" aria-hidden /> Peta KINFOLK
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup peta" className="grid size-8 place-items-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="relative aspect-square w-full overflow-hidden rounded-sm border border-sky-300/25 bg-[#0b1220]">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL hasil render dunia
            <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          ) : (
            <div className="absolute inset-0 grid place-items-center text-xs text-white/60">
              {failed ? (
                "Gambar peta gagal dibuat — penanda tetap tampil."
              ) : (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Menggambar peta…
                </span>
              )}
            </div>
          )}
          {/* Vignette tipis supaya label terbaca */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_55%,rgba(5,8,18,0.55)_100%)]" aria-hidden />

          {state && (
            <svg className="absolute inset-0 h-full w-full" viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} aria-hidden>
              {/* Batas jelajah */}
              <circle cx={0} cy={0} r={state.playRadius} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.6} strokeDasharray="3 2" />
              {state.landmarks
                .filter((l) => l.r > 0)
                .map((l) => (
                  <circle key={l.id} cx={l.x} cy={l.z} r={l.r} fill="rgba(52,211,153,0.08)" stroke="rgba(52,211,153,0.7)" strokeWidth={0.6} strokeDasharray="2 1.5" />
                ))}
              {/* Monster */}
              {state.foes.map((f, i) => (
                <circle key={i} cx={f.x} cy={f.z} r={f.boss ? 2 : 1.1} fill={f.boss ? "#f59e0b" : "#ef4444"} stroke="rgba(0,0,0,0.6)" strokeWidth={0.4} />
              ))}
              {/* Tempat penting */}
              {state.landmarks
                .filter((l) => l.kind === "zone")
                .map((l) => (
                  <g key={l.id}>
                    <circle cx={l.x} cy={l.z} r={1.4} fill="#7dd3fc" stroke="#0b1220" strokeWidth={0.5} />
                    <circle cx={l.x} cy={l.z} r={3.5} fill="transparent" className="pointer-events-auto">
                      <title>{l.name}</title>
                    </circle>
                  </g>
                ))}
              {/* Pemain lain */}
              {state.peers.map((o, i) => (
                <g key={i}>
                  <circle cx={o.x} cy={o.z} r={1.6} fill="#a78bfa" stroke="#fff" strokeWidth={0.4} />
                </g>
              ))}
              {/* Kamu */}
              {p && (
                <g transform={`translate(${p.x} ${p.z}) rotate(${deg})`}>
                  <circle r={5} fill="rgba(56,189,248,0.18)">
                    <animate attributeName="r" values="3;6.5;3" dur="1.8s" repeatCount="indefinite" />
                  </circle>
                  <path d="M0 3.6 L2.4 -2.2 L0 -1 L-2.4 -2.2 Z" fill="#fff" stroke="#0284c7" strokeWidth={0.6} strokeLinejoin="round" />
                </g>
              )}
            </svg>
          )}

          {/* Label teks (HTML supaya tajam & tidak ikut skala SVG) */}
          {state &&
            state.landmarks
              .filter((l) => l.label !== "none")
              .map((l) => {
                const left = ((l.x + R) / (2 * R)) * 100;
                const top = ((l.z - (l.label === "above" ? l.r : 0) + R) / (2 * R)) * 100;
                const place =
                  l.label === "left" ? "-translate-x-[calc(100%+8px)] -translate-y-1/2" : l.label === "right" ? "translate-x-2 -translate-y-1/2" : l.label === "above" ? "-translate-x-1/2 -translate-y-[calc(100%+6px)]" : "-translate-x-1/2 translate-y-2";
                const tone = l.kind === "zone" ? "bg-black/60 text-sky-100" : l.kind === "water" ? "bg-sky-950/60 text-sky-100" : "bg-emerald-950/65 text-emerald-100";
                return (
                  <span key={l.id} className={`pointer-events-none absolute whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[10px] font-semibold tracking-wide shadow ${place} ${tone}`} style={{ left: `${left}%`, top: `${top}%` }}>
                    {l.name}
                  </span>
                );
              })}
          {state && p && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 translate-y-[90%] rounded-sm bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
              style={{ left: `${((p.x + R) / (2 * R)) * 100}%`, top: `${((p.z + R) / (2 * R)) * 100}%` }}
            >
              Kamu
            </span>
          )}
          <span className="pointer-events-none absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/55 text-xs font-bold text-white ring-1 ring-white/30">U</span>
        </div>

        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/75">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-white ring-2 ring-sky-500" /> Kamu
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-violet-400" /> Pemain lain
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sky-300" /> Tempat penting
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-500" /> Monster
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-amber-500" /> Bos (drop gear)
          </li>
          <li className="ml-auto text-white/45">[M] / Esc menutup</li>
        </ul>
      </div>
    </div>
  );
}
