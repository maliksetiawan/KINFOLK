/**
 * Membuat versi logo KINFOLK berlatar transparan dari JPEG berlatar hitam.
 *
 * Caranya setara dengan blend "screen": alpha tiap piksel = kanal paling terang
 * (max R,G,B), lalu warna di-"unpremultiply" agar huruf silver tetap terang.
 * Hasil dipakai untuk gambar preview link (Open Graph), yang tidak mendukung
 * mix-blend-mode.
 *
 * Jalankan ulang bila logo diganti:  node scripts/make-logo-alpha.mjs
 */
import sharp from "sharp";

const SOURCE = "public/images/kinfolk-logo.jpeg";
const OUTPUT = "src/assets/og/kinfolk-logo-alpha.png";

// Area tulisan + ornamen pada logo 1254×1254 (ruang hitam atas & bawah dibuang).
const CROP = { left: 0, top: 330, width: 1254, height: 600 };
const TARGET_WIDTH = 960;

const { data, info } = await sharp(SOURCE)
  .extract(CROP)
  .resize({ width: TARGET_WIDTH })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const rgba = Buffer.alloc(info.width * info.height * 4);
for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  // Buang noise JPEG yang hampir hitam agar latar benar-benar bersih.
  const max = Math.max(r, g, b);
  const alpha = max < 14 ? 0 : max;
  rgba[j] = alpha ? Math.min(255, Math.round((r * 255) / alpha)) : 0;
  rgba[j + 1] = alpha ? Math.min(255, Math.round((g * 255) / alpha)) : 0;
  rgba[j + 2] = alpha ? Math.min(255, Math.round((b * 255) / alpha)) : 0;
  rgba[j + 3] = alpha;
}

await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
  .png({ compressionLevel: 9, palette: true, quality: 90 })
  .toFile(OUTPUT);

console.log(`✓ ${OUTPUT} (${info.width}×${info.height})`);
