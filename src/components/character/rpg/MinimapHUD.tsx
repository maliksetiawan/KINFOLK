"use client";

// Minimap radar melingkar (pojok kanan atas): potongan peta dunia di sekitar pemain, berputar mengikuti arah
// kamera (depan = atas). Menampilkan jalan & warna zona (dari gambar peta), waypoint, tempat penting (NPC),
// pemain lain & titik merah monster. Digambar di <canvas> ±12 fps supaya ringan.
// Fog of War: area yang belum dijelajahi tertutup kabut gelap; ikon di balik kabut disembunyikan.

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { MapState } from "@/lib/character/world";
import { FOG_REVEAL_RADIUS, fogCanvas, fogFrame, type FogStore } from "@/lib/character/fog";
import { MAPS } from "@/lib/character/realmMaps";

const SIZE = 164;
/** Pilihan jari-jari yang terlihat di minimap (m) — tombol + / −. */
const RANGES = [24, 34, 46, 64, 90];

export function MinimapHUD({
  getImage,
  getState,
  onOpenMap,
  fog = null,
}: {
  getImage: () => Promise<string | null>;
  getState: () => MapState | null;
  onOpenMap?: () => void;
  /** Kabut eksplorasi karakter (null = tanpa kabut). */
  fog?: FogStore | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const getStateRef = useRef(getState);
  const [zoom, setZoom] = useState(2);
  const rangeRef = useRef(RANGES[2]);
  useEffect(() => {
    rangeRef.current = RANGES[zoom];
  }, [zoom]);
  useEffect(() => {
    getStateRef.current = getState;
  }, [getState]);
  const fogRef = useRef(fog);
  useEffect(() => {
    fogRef.current = fog;
  }, [fog]);

  useEffect(() => {
    let alive = true;
    getImage()
      .then((url) => {
        if (!alive || !url) return;
        const img = new Image();
        img.onload = () => alive && (imgRef.current = img);
        img.src = url;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [getImage]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = SIZE * dpr;
    cv.height = SIZE * dpr;
    const g = cv.getContext("2d");
    if (!g) return;
    let raf = 0;
    let last = 0;
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw);
      if (ts - last < 80) return; // ±12 fps
      last = ts;
      const st = getStateRef.current();
      const RANGE = rangeRef.current;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, SIZE, SIZE);
      const c = SIZE / 2;
      g.save();
      g.beginPath();
      g.arc(c, c, c - 2, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#0b1220";
      g.fillRect(0, 0, SIZE, SIZE);
      if (st) {
        const k = (c - 2) / RANGE; // piksel per meter
        const rot = Math.PI + st.view; // arah pandang kamera → atas
        const { x: px, z: pz } = st.player;
        g.translate(c, c);
        g.rotate(rot);
        const img = imgRef.current;
        if (img) {
          const R = st.radius;
          g.globalAlpha = 0.95;
          g.drawImage(img, (st.center.x - R - px) * k, (st.center.z - R - pz) * k, 2 * R * k, 2 * R * k);
          g.globalAlpha = 1;
        }
        const fogStore = fogRef.current;
        if (fogStore) {
          const f = fogFrame(st.map);
          g.drawImage(fogCanvas(fogStore, st.map), (f.cx - f.half - px) * k, (f.cz - f.half - pz) * k, 2 * f.half * k, 2 * f.half * k);
        }
        /** Terlihat = sudah dijelajahi atau dalam jarak pandang (ikon di balik kabut disembunyikan). */
        const visible = (x: number, z: number) => !fogStore || fogStore.seen(st.map, x, z) || (x - px) ** 2 + (z - pz) ** 2 < FOG_REVEAL_RADIUS ** 2;
        const toMap = (x: number, z: number) => [(x - px) * k, (z - pz) * k] as const;
        const inRange = (x: number, z: number, pad = 0) => (x - px) ** 2 + (z - pz) ** 2 < (RANGE + pad) ** 2;
        // Batas jelajah.
        g.strokeStyle = "rgba(255,255,255,0.35)";
        g.setLineDash([4, 3]);
        g.lineWidth = 1;
        g.beginPath();
        st.edge.forEach((p, i) => (i ? g.lineTo((p.x - px) * k, (p.z - pz) * k) : g.moveTo((p.x - px) * k, (p.z - pz) * k)));
        g.closePath();
        g.stroke();
        g.setLineDash([]);
        // Tempat penting (NPC & bangunan plaza).
        for (const l of st.landmarks) {
          if (l.kind !== "zone" || !inRange(l.x, l.z) || !visible(l.x, l.z)) continue;
          const [x, y] = toMap(l.x, l.z);
          g.fillStyle = "#fde68a";
          g.strokeStyle = "#0b1220";
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(x, y, 3, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        // Waypoint crystal.
        for (const w of st.waypoints) {
          if (!inRange(w.x, w.z, 4) || !visible(w.x, w.z)) continue;
          const [x, y] = toMap(w.x, w.z);
          g.save();
          g.translate(x, y);
          g.rotate(-rot);
          g.fillStyle = "#38bdf8";
          g.strokeStyle = "#e0f2fe";
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(0, -6);
          g.lineTo(4, 0);
          g.lineTo(0, 6);
          g.lineTo(-4, 0);
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
        // Gerbang antar-peta (ungu = terbuka, merah = terkunci).
        for (const gt of st.gates) {
          if (!inRange(gt.x, gt.z, 6) || !visible(gt.x, gt.z)) continue;
          const [x, y] = toMap(gt.x, gt.z);
          g.fillStyle = gt.locked ? "#ef4444" : "#a78bfa";
          g.strokeStyle = "#fff";
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(x, y, 5, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        // Monster aktif di sekitar.
        for (const f of st.foes) {
          if (!inRange(f.x, f.z) || !visible(f.x, f.z)) continue;
          const [x, y] = toMap(f.x, f.z);
          g.fillStyle = f.boss ? "#f59e0b" : "#ef4444";
          g.beginPath();
          g.arc(x, y, f.boss ? 3.6 : 2.2, 0, Math.PI * 2);
          g.fill();
        }
        // Pemain lain.
        for (const o of st.peers) {
          if (!inRange(o.x, o.z)) continue;
          const [x, y] = toMap(o.x, o.z);
          g.fillStyle = "#a78bfa";
          g.strokeStyle = "#fff";
          g.lineWidth = 1;
          g.beginPath();
          g.arc(x, y, 3, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        // Tujuan misi (penunjuk jalan): bintang emas; di luar jangkauan → ditempel di tepi minimap.
        if (st.nav) {
          let [x, y] = toMap(st.nav.x, st.nav.z);
          const d = Math.hypot(x, y);
          const edge = c - 14;
          if (d > edge) {
            x = (x / d) * edge;
            y = (y / d) * edge;
          }
          g.save();
          g.translate(x, y);
          g.rotate(-rot);
          g.fillStyle = "#fbbf24";
          g.strokeStyle = "#451a03";
          g.lineWidth = 1.5;
          g.beginPath();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 3 : 7;
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
        g.rotate(-rot);
        // Kamu: panah di tengah, menghadap arah karakter relatif kamera.
        g.save();
        g.rotate(Math.PI - st.player.facing + rot);
        g.fillStyle = "#ffffff";
        g.strokeStyle = "#0284c7";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(0, -7);
        g.lineTo(5, 5);
        g.lineTo(0, 2.5);
        g.lineTo(-5, 5);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
        // Cincin kompas: N / E / S / W ikut berputar dengan kamera (utara = −Z).
        g.font = "bold 10px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        for (const [label, off] of [
          ["N", 0],
          ["E", Math.PI / 2],
          ["S", Math.PI],
          ["W", -Math.PI / 2],
        ] as const) {
          const a = rot - Math.PI / 2 + off;
          const nx = Math.cos(a) * (c - 11);
          const ny = Math.sin(a) * (c - 11);
          g.fillStyle = "rgba(8,6,14,0.75)";
          g.beginPath();
          g.arc(nx, ny, 7.5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = label === "N" ? "#fca5a5" : "#f3d98b";
          g.fillText(label, nx, ny + 0.5);
        }
      }
      g.restore();
      // Bingkai.
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.strokeStyle = "#c9a24a";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(c, c, c - 2, 0, Math.PI * 2);
      g.stroke();
      // Cincin warna tema dunia aktif.
      g.strokeStyle = st ? `${MAPS[st.map].color}cc` : "rgba(167,139,250,0.55)";
      g.lineWidth = st ? 2 : 1;
      g.beginPath();
      g.arc(c, c, c - 5, 0, Math.PI * 2);
      g.stroke();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pointer-events-auto relative" style={{ width: SIZE, height: SIZE }}>
      <button
        type="button"
        onClick={onOpenMap}
        title="Buka peta dunia [M]"
        aria-label="Minimap — buka peta dunia"
        className="block rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.5),0_0_0_3px_rgba(10,8,18,0.85)]"
        style={{ width: SIZE, height: SIZE }}
      >
        <canvas ref={canvasRef} style={{ width: SIZE, height: SIZE }} className="rounded-full" />
      </button>
      <div className="absolute -left-1 bottom-1 flex flex-col gap-1">
        {[
          { icon: Plus, label: "Perbesar minimap", d: -1, off: zoom === 0 },
          { icon: Minus, label: "Perkecil minimap", d: 1, off: zoom === RANGES.length - 1 },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            aria-label={b.label}
            title={b.label}
            disabled={b.off}
            onClick={() => setZoom((z) => Math.max(0, Math.min(RANGES.length - 1, z + b.d)))}
            className="grid size-6 place-items-center rounded-full bg-[linear-gradient(180deg,#1c1726,#0b0910)] text-amber-200 ring-1 ring-amber-300/50 transition hover:text-white disabled:opacity-35"
          >
            <b.icon className="size-3.5" aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}
