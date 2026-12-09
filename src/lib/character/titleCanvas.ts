/**
 * Gambar gelar level di canvas 2D (nameplate 3D di dunia, label layar Pilih Karakter, kartu PNG).
 * Warna/glow/gradien diambil dari LEVEL_TITLES (config.ts) supaya sama dengan tampilan HTML.
 */
import { MAX_LEVEL, expProgress, getLevelTitle, type LevelTitle } from "./config";

/** Isi teks/bidang: warna tier, atau gradien bergeser (phase 0..1) untuk tier tertinggi. */
function tierFill(ctx: CanvasRenderingContext2D, t: LevelTitle, x0: number, x1: number, phase = 0): string | CanvasGradient {
  if (!t.gradient) return t.color;
  const w = x1 - x0;
  const off = (phase % 1) * w;
  const g = ctx.createLinearGradient(x0 - off, 0, x0 - off + w * 2, 0);
  const stops = [...t.gradient, ...t.gradient, t.gradient[0]];
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** Mahkota kecil (garis bawah di y, lebar w). */
export function drawCrown(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number) {
  const h = w * 0.72;
  ctx.save();
  ctx.fillStyle = "#FBBF24";
  ctx.strokeStyle = "rgba(120,53,15,0.9)";
  ctx.lineWidth = Math.max(1, w * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y);
  ctx.lineTo(cx - w / 2, y - h * 0.55);
  ctx.lineTo(cx - w * 0.25, y - h * 0.3);
  ctx.lineTo(cx, y - h);
  ctx.lineTo(cx + w * 0.25, y - h * 0.3);
  ctx.lineTo(cx + w / 2, y - h * 0.55);
  ctx.lineTo(cx + w / 2, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Badge gelar berbentuk pil, berpusat di (cx, cy). font = ukuran huruf (px).
 * Mengembalikan lebar badge.
 */
export function drawTitleBadge(
  ctx: CanvasRenderingContext2D,
  level: number,
  cx: number,
  cy: number,
  font: number,
  opts: { phase?: number; family?: string } = {},
): number {
  const t = getLevelTitle(level);
  const family = opts.family ?? "system-ui, -apple-system, sans-serif";
  const text = t.name.toUpperCase();
  ctx.save();
  ctx.font = `700 ${font}px ${family}`;
  // Jarak antarhuruf manual (letterSpacing belum ada di semua browser).
  const spacing = font * 0.12;
  const chars = [...text];
  const textW = chars.reduce((s, ch) => s + ctx.measureText(ch).width + spacing, -spacing);
  const padX = font * 0.9;
  const h = font * 1.75;
  const w = textW + padX * 2;
  const x0 = cx - w / 2;
  // Pil: latar gelap transparan + garis warna tier + glow.
  ctx.beginPath();
  ctx.roundRect(x0, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = "rgba(8,10,16,0.62)";
  if (t.glowColor) {
    ctx.shadowColor = t.glowColor;
    ctx.shadowBlur = t.glowBlur * (font / 14);
  }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1.5, font * 0.11);
  ctx.strokeStyle = tierFill(ctx, t, x0, x0 + w, opts.phase);
  ctx.stroke();
  // Teks
  ctx.fillStyle = tierFill(ctx, t, x0, x0 + w, opts.phase);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  if (t.glowColor) {
    ctx.shadowColor = t.glowColor;
    ctx.shadowBlur = t.glowBlur * (font / 14);
  }
  let x = cx - textW / 2;
  for (const ch of chars) {
    ctx.fillText(ch, x, cy + font * 0.04);
    x += ctx.measureText(ch).width + spacing;
  }
  ctx.restore();
  return w;
}

/**
 * Nameplate di atas kepala: "[Lv. XX] Nama" + badge gelar di bawahnya.
 * Tier Astral Sovereign & Kinfolk Mythic: nama bergradien/berglow; Mythic + mahkota.
 */
export function drawNameplate(ctx: CanvasRenderingContext2D, W: number, H: number, level: number, name: string, phase = 0) {
  const t = getLevelTitle(level);
  ctx.clearRect(0, 0, W, H);
  const family = "system-ui, -apple-system, sans-serif";
  const lvText = `[Lv. ${level}] `;
  const nameFont = H * 0.25;
  ctx.font = `700 ${nameFont}px ${family}`;
  const lvW = ctx.measureText(lvText).width;
  const nmW = Math.min(W * 0.78 - lvW, ctx.measureText(name).width);
  const crownW = t.crown ? nameFont * 0.9 : 0;
  const total = lvW + nmW + (crownW ? crownW + nameFont * 0.25 : 0);
  const pillW = Math.min(W - 8, total + nameFont * 1.1);
  const top = H * 0.06;
  const pillH = nameFont * 1.55;
  // Latar nama
  ctx.beginPath();
  ctx.roundRect((W - pillW) / 2, top, pillW, pillH, pillH / 2);
  ctx.fillStyle = "rgba(10,12,16,0.55)";
  ctx.fill();
  const y = top + pillH / 2 + nameFont * 0.04;
  let x = (W - total) / 2;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = t.color;
  ctx.fillText(lvText, x, y);
  x += lvW;
  ctx.save();
  if (t.showcase) {
    ctx.fillStyle = tierFill(ctx, t, x, x + nmW, phase);
    if (!t.gradient) ctx.fillStyle = "#FDE68A";
    ctx.shadowColor = t.glowColor ?? "transparent";
    ctx.shadowBlur = t.glowBlur * 1.6;
  } else ctx.fillStyle = "#ffffff";
  ctx.fillText(name, x, y, nmW);
  ctx.restore();
  if (crownW) drawCrown(ctx, x + nmW + nameFont * 0.25 + crownW / 2, y + nameFont * 0.36, crownW);
  // Badge gelar
  drawTitleBadge(ctx, level, W / 2, top + pillH + H * 0.2, H * 0.12, { phase, family });
}

/** Bar EXP kecil (untuk label 3D). */
export function drawExpBar(ctx: CanvasRenderingContext2D, level: number, exp: number, x: number, y: number, w: number, h: number) {
  const t = getLevelTitle(level);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fill();
  const p = expProgress(level, exp);
  if (p > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * p), h, h / 2);
    ctx.fillStyle = tierFill(ctx, t, x, x + w);
    if (t.glowColor) {
      ctx.shadowColor = t.glowColor;
      ctx.shadowBlur = t.glowBlur;
    }
    ctx.fill();
  }
  if (level >= MAX_LEVEL) {
    ctx.shadowBlur = 0;
    ctx.font = `700 ${h * 1.6}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#FDE68A";
    ctx.fillText("MAX LEVEL", x + w / 2, y + h * 1.6);
  }
  ctx.restore();
}
