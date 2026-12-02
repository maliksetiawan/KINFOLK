/**
 * Menyalin daftar video playlist YouTube soundtrack KINFOLK ke
 * src/data/soundtrack-tracks.json. Website memakai daftar ini untuk mengacak
 * urutan lagu setiap kali dibuka.
 *
 * Jalankan ulang bila isi playlist di YouTube berubah:
 *   node scripts/sync-soundtrack.mjs
 *
 * Catatan: diambil dari halaman playlist publik (±100 video pertama). Video
 * yang dihapus / privat dilewati.
 */
import { writeFile } from "node:fs/promises";

const PLAYLIST_ID = "PLVFF0x2OUF9phylfQhB2VfpQTVkU8TjBn";
const OUTPUT = "src/data/soundtrack-tracks.json";

const response = await fetch(`https://www.youtube.com/playlist?list=${PLAYLIST_ID}`, {
  headers: { "User-Agent": "Mozilla/5.0 (compatible; site-build-script)", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" },
});
if (!response.ok) throw new Error(`Gagal mengambil playlist: HTTP ${response.status}`);

const html = await response.text();
const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
if (!match) throw new Error("Struktur halaman YouTube berubah — data playlist tidak ditemukan.");
const data = JSON.parse(match[1]);

/** Kumpulkan semua lockupViewModel bertipe video (format halaman YouTube terbaru). */
const lockups = [];
(function walk(node) {
  if (Array.isArray(node)) return node.forEach(walk);
  if (!node || typeof node !== "object") return;
  if (node.lockupViewModel?.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") lockups.push(node.lockupViewModel);
  Object.values(node).forEach(walk);
})(data);

/** Buang keterangan seperti [MV], (Official Video), [Indo Sub], | Lirik. */
function cleanTitle(title) {
  return title
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\((?:[^)]*(?:official|video|mv|lyric|lirik|audio|sub|hd|hq|music)[^)]*)\)/gi, "")
    .replace(/\s*[|｜].*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const seen = new Set();
const tracks = [];
for (const lockup of lockups) {
  const videoId = lockup.contentId;
  const rawTitle = lockup.metadata?.lockupMetadataViewModel?.title?.content ?? "";
  if (!videoId || seen.has(videoId) || /^\[(private|deleted|video pribadi|video dihapus)/i.test(rawTitle)) continue;
  seen.add(videoId);

  const channel =
    lockup.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]
      ?.text?.content ?? "";
  const cleaned = cleanTitle(rawTitle) || rawTitle;
  // Format umum "Artis - Judul"; jika tidak ada, pakai nama channel sebagai artis.
  const dash = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  tracks.push({
    videoId,
    title: (dash ? dash[2] : cleaned).trim(),
    artist: (dash ? dash[1] : channel).trim(),
  });
}

if (tracks.length === 0) throw new Error("Tidak ada video yang ditemukan di playlist.");

const playlistTitle = data?.metadata?.playlistMetadataRenderer?.title ?? PLAYLIST_ID;
await writeFile(OUTPUT, `${JSON.stringify(tracks, null, 2)}\n`);
console.log(`✓ ${tracks.length} lagu disimpan ke ${OUTPUT} (dari playlist "${playlistTitle}")`);
