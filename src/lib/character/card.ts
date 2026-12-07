/**
 * Kartu karakter siap download (1080×1350, pas untuk feed/story):
 * latar suasana + nama raksasa tipis di belakang karakter + identitas KINFOLK.
 */
import { groups, labelOf, sceneBackgrounds, type CharacterConfig } from "./config";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Ambil nama font dari variabel CSS situs (Cinzel untuk display, Inter untuk teks). */
function cssFont(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

/** Huruf dengan jarak antarhuruf (canvas lama belum semua mendukung letterSpacing). */
function spacedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "right" = "left") {
  const chars = [...text];
  const width = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width + spacing, -spacing);
  let cx = align === "right" ? x - width : x;
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

export async function renderCard(characterPng: string, config: CharacterConfig, view: "portrait" | "full"): Promise<Blob> {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const bg = sceneBackgrounds[config.scene];
  const ink = bg.light ? "#0b0f1a" : "#f4f6ff";
  const soft = bg.light ? "rgba(11,15,26,0.55)" : "rgba(244,246,255,0.6)";
  const display = cssFont("--font-display", "Georgia, serif");
  const sans = cssFont("--font-sans", "system-ui, sans-serif");
  await document.fonts.ready;

  // Latar
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.38, 0, W * 0.5, H * 0.5, H * 0.85);
  grad.addColorStop(0, bg.from);
  grad.addColorStop(1, bg.to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Nama raksasa tipis di belakang karakter.
  const title = (config.name.trim() || "KINFOLK").toUpperCase();
  ctx.save();
  ctx.fillStyle = bg.light ? "rgba(11,15,26,0.85)" : "rgba(255,255,255,0.94)";
  let size = 220;
  ctx.font = `200 ${size}px ${sans}`;
  while (ctx.measureText(title).width > W * 0.9 && size > 70) {
    size -= 6;
    ctx.font = `200 ${size}px ${sans}`;
  }
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillText(title, W / 2, view === "portrait" ? H * 0.42 : H * 0.36);
  ctx.restore();

  // Karakter (latar transparan) di atas judul → judul tampak di belakang.
  const img = await loadImage(characterPng);
  ctx.drawImage(img, 0, 0, W, H);

  // Bayangan bawah supaya teks identitas terbaca.
  const shade = ctx.createLinearGradient(0, H * 0.7, 0, H);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, bg.light ? "rgba(228,232,239,0.85)" : "rgba(3,6,15,0.85)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, H * 0.7, W, H * 0.3);

  // Bingkai tipis
  ctx.strokeStyle = bg.light ? "rgba(11,15,26,0.25)" : "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // Kepala kartu
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.font = `600 34px ${display}`;
  spacedText(ctx, "KINFOLK", 72, 108, 6);
  ctx.font = `500 18px ${sans}`;
  ctx.fillStyle = soft;
  spacedText(ctx, "CREATE YOUR CHARACTER", W - 72, 104, 4, "right");

  // Identitas
  const group = groups.find((g) => g.id === config.group)?.label ?? "";
  ctx.fillStyle = soft;
  ctx.font = `500 20px ${sans}`;
  spacedText(ctx, `THE KINFOLK · ${group.toUpperCase()}`, 72, H - 190, 4);
  ctx.fillStyle = ink;
  ctx.font = `600 64px ${display}`;
  ctx.fillText(config.name.trim() || "Tanpa Nama", 72, H - 120, W - 144);
  ctx.fillStyle = soft;
  ctx.font = `400 20px ${sans}`;
  const spec = [
    labelOf("character", config.character),
    `Finishing ${labelOf("finish", config.finish)}`,
    `Aura ${labelOf("glow", config.glow)}`,
  ].join("  ·  ");
  ctx.fillText(spec, 72, H - 80, W - 144);
  ctx.textAlign = "right";
  ctx.fillText("kinfolk.my.id", W - 72, H - 80);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob gagal"))), "image/png"));
}
