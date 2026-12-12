import { readdirSync } from "node:fs";
import path from "node:path";

/**
 * Daftar file audio opsional di /public/audio (dibaca saat build → respons statis).
 * Game memakai daftar ini supaya tidak pernah meminta file yang tidak ada (tanpa 404 merah di console);
 * file yang tidak ada otomatis digantikan mesin audio prosedural.
 */
export function GET() {
  let files: string[] = [];
  try {
    files = readdirSync(path.join(process.cwd(), "public", "audio")).filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f));
  } catch {
    files = [];
  }
  return Response.json(files);
}
