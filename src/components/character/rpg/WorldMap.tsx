"use client";

// Peta dunia (tombol M): gambar dunia dari atas + penanda pemain, pemain lain, monster, zona & waypoint.
// Waypoint yang sudah dibuka bisa diklik untuk fast travel.
// Fog of War: area yang belum dijelajahi tertutup kabut; ikon di baliknya (waypoint, bos, NPC, gerbang) disembunyikan.

import { useEffect, useRef, useState } from "react";
import { Gem, Loader2, Lock, Map as MapIcon, X } from "lucide-react";
import type { MapState } from "@/lib/character/world";
import { MAPS, MAP_ORDER } from "@/lib/character/realmMaps";
import { cn } from "@/lib/format";
import { FOG_REVEAL_RADIUS, fogCanvas, fogFrame, type FogStore } from "@/lib/character/fog";

/** Warna area per zona (garis & isi lingkaran). */
const AREA_TONE: Record<string, { stroke: string; fill: string; label: string }> = {
  safe: { stroke: "rgba(251,191,36,0.85)", fill: "rgba(251,191,36,0.08)", label: "bg-amber-950/70 text-amber-100" },
  woods: { stroke: "rgba(74,222,128,0.8)", fill: "rgba(74,222,128,0.07)", label: "bg-emerald-950/70 text-emerald-100" },
  ruins: { stroke: "rgba(214,196,160,0.85)", fill: "rgba(214,196,160,0.08)", label: "bg-stone-900/75 text-stone-100" },
  frost: { stroke: "rgba(103,232,249,0.9)", fill: "rgba(103,232,249,0.08)", label: "bg-sky-950/75 text-cyan-100" },
  ignis: { stroke: "rgba(249,115,22,0.9)", fill: "rgba(249,115,22,0.1)", label: "bg-orange-950/80 text-orange-100" },
  crater: { stroke: "rgba(225,29,72,0.9)", fill: "rgba(225,29,72,0.1)", label: "bg-rose-950/80 text-rose-100" },
};

export function WorldMap({
  getImage,
  getState,
  onClose,
  unlocked = [],
  onTravel,
  fog = null,
  onTeleportAt,
}: {
  getImage: () => Promise<string | null>;
  getState: () => MapState | null;
  onClose: () => void;
  /** Id waypoint yang sudah pernah didatangi (bisa fast travel). */
  unlocked?: readonly string[];
  onTravel?: (wp: { id: string; name: string; x: number; z: number }) => void;
  /** Kabut eksplorasi karakter (null = tanpa kabut). */
  fog?: FogStore | null;
  /** Game Master: klik titik mana pun di peta → teleport ke sana. */
  onTeleportAt?: (x: number, z: number) => void;
}) {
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

  // Lapisan kabut: digambar ulang hanya saat ada area baru yang terbuka.
  const fogRef = useRef<HTMLCanvasElement>(null);
  const fogMap = state?.map ?? null;
  useEffect(() => {
    const cv = fogRef.current;
    if (!fog || !fogMap || !cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    let drawn = -1;
    const paint = () => {
      const v = fog.version(fogMap);
      if (v === drawn) return;
      drawn = v;
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(fogCanvas(fog, fogMap, 512), 0, 0, cv.width, cv.height);
    };
    paint();
    const id = window.setInterval(paint, 250);
    return () => clearInterval(id);
  }, [fog, fogMap]);

  const R = state?.radius ?? 110;
  const cx = state?.center.x ?? 0;
  const cz = state?.center.z ?? 0;
  /** Posisi % di gambar peta (gambar = kotak [c − R, c + R]). */
  const pctX = (x: number) => ((x - cx + R) / (2 * R)) * 100;
  const pctZ = (z: number) => ((z - cz + R) / (2 * R)) * 100;
  const p = state?.player;
  const deg = p ? (-p.facing * 180) / Math.PI : 0;
  /** Terlihat = sudah dijelajahi atau dalam jarak pandang karakter. */
  const visible = (x: number, z: number) => !fog || !state || fog.seen(state.map, x, z) || (p ? (x - p.x) ** 2 + (z - p.z) ** 2 < FOG_REVEAL_RADIUS ** 2 : false);
  const ff = state ? fogFrame(state.map) : null;
  const pct = fog && state ? Math.floor(fog.percent(state.map)) : null;
  const done = fog && state ? fog.claimed(state.map) : false;

  return (
    <div className="fixed inset-0 z-[92] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Peta dunia">
      <div className="arise-panel relative flex max-h-full w-[min(92vh,96vw)] flex-col p-3 text-white sm:p-4" onClick={(e) => e.stopPropagation()}>
        <header className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.3em] text-sky-100">
            <MapIcon className="size-4 text-sky-300" aria-hidden /> Realms of the Abyss — World Map
            {state && (
              <span className="ml-1 rounded-sm px-1.5 py-0.5 text-[10px] tracking-[0.2em]" style={{ color: MAPS[state.map].color, background: `${MAPS[state.map].color}22`, boxShadow: `inset 0 0 0 1px ${MAPS[state.map].color}66` }}>
                {MAPS[state.map].name} · {MAPS[state.map].range}
              </span>
            )}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup peta" className="grid size-8 place-items-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div
          className={cn("relative aspect-square w-full overflow-hidden rounded-sm border bg-[#0b1220]", onTeleportAt && "cursor-crosshair")}
          style={{ borderColor: state ? `${MAPS[state.map].color}66` : "rgba(125,211,252,0.25)" }}
          onClick={(e) => {
            if (!onTeleportAt || !state || e.target !== e.currentTarget && (e.target as HTMLElement).closest("button")) return;
            const r = e.currentTarget.getBoundingClientRect();
            const x = cx - R + ((e.clientX - r.left) / r.width) * 2 * R;
            const z = cz - R + ((e.clientY - r.top) / r.height) * 2 * R;
            onTeleportAt(x, z);
          }}
        >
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
          {/* Fog of War */}
          {fog && ff && (
            <canvas
              ref={fogRef}
              width={512}
              height={512}
              className="pointer-events-none absolute"
              style={{ left: `${pctX(ff.cx - ff.half)}%`, top: `${pctZ(ff.cz - ff.half)}%`, width: `${(ff.half / R) * 100}%`, height: `${(ff.half / R) * 100}%` }}
              aria-hidden
            />
          )}

          {state && (
            <svg className="absolute inset-0 h-full w-full" viewBox={`${cx - R} ${cz - R} ${2 * R} ${2 * R}`} aria-hidden>
              {/* Batas jelajah */}
              <polygon points={state.edge.map((p) => `${p.x},${p.z}`).join(" ")} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.6} strokeDasharray="3 2" />
              {state.landmarks
                .filter((l) => l.r > 0 && visible(l.x, l.z))
                .map((l) => {
                  const tone = AREA_TONE[l.id] ?? AREA_TONE.woods;
                  return <circle key={l.id} cx={l.x} cy={l.z} r={l.r} fill={tone.fill} stroke={tone.stroke} strokeWidth={0.8} strokeDasharray="3 2" />;
                })}
              {/* Monster */}
              {state.foes.filter((f) => visible(f.x, f.z)).map((f, i) => (
                <circle key={i} cx={f.x} cy={f.z} r={f.boss ? 2 : 1.1} fill={f.boss ? "#f59e0b" : "#ef4444"} stroke="rgba(0,0,0,0.6)" strokeWidth={0.4} />
              ))}
              {/* Tempat penting */}
              {state.landmarks
                .filter((l) => l.kind === "zone" && visible(l.x, l.z))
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
              .filter((l) => l.label !== "none" && visible(l.x, l.z))
              .map((l) => {
                const left = pctX(l.x);
                let top = pctZ(l.z - (l.label === "above" ? l.r : 0));
                // Label "di atas" yang terlalu dekat tepi peta dipindah ke dalam lingkaran supaya tidak terpotong.
                const flip = l.label === "above" && top < 7;
                if (flip) top += 2;
                const place =
                  l.label === "left"
                    ? "-translate-x-[calc(100%+8px)] -translate-y-1/2"
                    : l.label === "right"
                      ? "translate-x-2 -translate-y-1/2"
                      : l.label === "above" && !flip
                        ? "-translate-x-1/2 -translate-y-[calc(100%+6px)]"
                        : "-translate-x-1/2 translate-y-2";
                const tone = l.kind === "zone" ? "bg-black/60 text-sky-100" : l.kind === "water" ? "bg-sky-950/60 text-sky-100" : (AREA_TONE[l.id] ?? AREA_TONE.woods).label;
                return (
                  <span key={l.id} className={`pointer-events-none absolute whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[10px] font-semibold tracking-wide shadow ${place} ${tone}`} style={{ left: `${left}%`, top: `${top}%` }}>
                    {l.name}
                  </span>
                );
              })}
          {/* Gerbang ke peta tetangga. */}
          {state?.gates.filter((gt) => visible(gt.x, gt.z)).map((gt) => (
            <span
              key={gt.to}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[10px] font-bold shadow ring-1 ${gt.locked ? "bg-red-950/80 text-red-200 ring-red-400/60" : "bg-violet-950/80 text-violet-100 ring-violet-300/60"}`}
              style={{ left: `${pctX(gt.x)}%`, top: `${pctZ(gt.z)}%` }}
            >
              ⛩ {gt.name} · Lv {gt.lv}+{gt.locked ? " 🔒" : ""}
            </span>
          ))}
          {/* Waypoint crystal: klik untuk fast travel (yang sudah dibuka). */}
          {state?.waypoints.map((w) => {
            const open = unlocked.includes(w.id);
            if (!open && !visible(w.x, w.z)) return null;
            return (
              <button
                key={w.id}
                type="button"
                disabled={!open || !onTravel}
                onClick={() => onTravel?.(w)}
                title={open ? `Fast travel ke ${w.name}` : `${w.name} — datangi waypoint ini dulu untuk membukanya`}
                className={`group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 ${open ? "cursor-pointer" : "cursor-not-allowed"}`}
                style={{ left: `${pctX(w.x)}%`, top: `${pctZ(w.z)}%` }}
              >
                <span
                  className={`grid size-6 place-items-center rounded-full ring-2 transition ${open ? "bg-sky-500/90 text-white ring-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.9)] group-hover:scale-110" : "bg-slate-800/90 text-slate-400 ring-slate-500"}`}
                >
                  {open ? <Gem className="size-3.5" aria-hidden /> : <Lock className="size-3" aria-hidden />}
                </span>
                <span className={`whitespace-nowrap rounded-sm px-1 text-[9px] font-semibold ${open ? "bg-sky-950/80 text-sky-100" : "bg-black/60 text-white/50"}`}>{w.name}</span>
              </button>
            );
          })}
          {state && p && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 translate-y-[90%] rounded-sm bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
              style={{ left: `${pctX(p.x)}%`, top: `${pctZ(p.z)}%` }}
            >
              Kamu
            </span>
          )}
          {pct !== null && (
            <div className="pointer-events-none absolute left-2 top-2 min-w-36 rounded-md bg-black/65 px-2.5 py-1.5 shadow ring-1 ring-white/15 backdrop-blur-sm">
              <p className={`text-[11px] font-bold tracking-wide ${done ? "text-amber-200" : "text-sky-100"}`}>
                Eksplorasi Zona: {done ? 100 : pct}%{done ? " ✓" : ""}
              </p>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
                <div className={`h-full rounded-full ${done ? "bg-amber-300" : "bg-sky-400"}`} style={{ width: `${done ? 100 : pct}%` }} />
              </div>
              {!done && <p className="mt-1 text-[9px] text-white/55">95% = selesai · +5.000 Koin & +5 Astral Diamonds</p>}
            </div>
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
          <li className="flex items-center gap-1.5">
            <Gem className="size-3 text-sky-300" aria-hidden /> Waypoint (klik = fast travel)
          </li>
          <li className="ml-auto text-white/45">[M] / Esc menutup</li>
        </ul>
        {/* 6 dunia: warna tema & rentang level */}
        <div className="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-6">
          {MAP_ORDER.map((id) => {
            const m = MAPS[id];
            const here = state?.map === id;
            return (
              <div
                key={id}
                className="rounded-sm px-1.5 py-1 text-center text-[9px] leading-tight"
                style={{ background: here ? `${m.color}33` : `${m.color}12`, boxShadow: `inset 0 0 0 1px ${m.color}${here ? "cc" : "44"}` }}
              >
                <p className="truncate font-bold" style={{ color: m.color }}>
                  {m.name}
                </p>
                <p className="text-white/70">{m.range}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
