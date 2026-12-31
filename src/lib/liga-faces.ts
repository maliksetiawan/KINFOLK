/** Posisi wajah (persen dari lebar/tinggi) di tiap foto potongan /liga/cutout/*.webp — hasil deteksi wajah otomatis. */
export const LIGA_FACES: Record<string, { x: number; y: number; w: number }> = {
  "adhi": { "x": 56.0, "y": 18.1, "w": 30.0 },
  "annastashya": { "x": 34.9, "y": 18.3, "w": 25.3 },
  "aping": { "x": 40.1, "y": 13.1, "w": 20.0 },
  "bikul": { "x": 48.3, "y": 15.8, "w": 21.8 },
  "calvin": { "x": 50.5, "y": 21.6, "w": 17.9 },
  "candra": { "x": 45.0, "y": 12.5, "w": 15.0 },
  "chevi": { "x": 41.9, "y": 13.3, "w": 18.7 },
  "denisjawa": { "x": 50.9, "y": 12.0, "w": 15.4 },
  "echa": { "x": 30.4, "y": 17.3, "w": 22.2 },
  "elvira": { "x": 57.8, "y": 13.8, "w": 19.3 },
  "fabow": { "x": 61.5, "y": 21.1, "w": 29.4 },
  "fathya": { "x": 40.6, "y": 18.6, "w": 26.2 },
  "fauzan": { "x": 35.2, "y": 12.1, "w": 21.5 },
  "malik": { "x": 21.5, "y": 13.8, "w": 15.3 },
  "nadhila": { "x": 39.5, "y": 11.6, "w": 17.0 },
  "nia": { "x": 55.6, "y": 14.1, "w": 24.4 },
  "nopal": { "x": 44.1, "y": 16.4, "w": 25.1 },
  "raga": { "x": 18.0, "y": 14.1, "w": 18.1 },
  "reysa": { "x": 29.7, "y": 16.0, "w": 19.7 },
  "reza-adiatama": { "x": 62.1, "y": 18.8, "w": 23.6 },
  "reza": { "x": 43.7, "y": 17.9, "w": 22.6 },
  "riduwan": { "x": 26.8, "y": 14.9, "w": 14.5 },
  "selvyana": { "x": 22.0, "y": 16.5, "w": 39.6 },
  "tama": { "x": 54.6, "y": 10.5, "w": 20.6 },
  "tansa": { "x": 30.8, "y": 11.4, "w": 19.3 },
  "tasya": { "x": 30.1, "y": 18.8, "w": 26.1 },
  "teguh": { "x": 22.6, "y": 17.7, "w": 18.2 },
  "zia": { "x": 79.9, "y": 15.1, "w": 25.3 }
};

/** Kunci file potongan dari path foto anggota, mis. "/minister/reza adiatama.jpeg" → "reza-adiatama". */
export const cutoutKey = (avatar: string) =>
  (avatar.split("/").pop() ?? "").replace(/\.[^.]+$/, "").toLowerCase().replace(/ /g, "-");

/** Foto potongan tanpa background untuk seorang anggota (null bila belum ada). */
export function memberCutout(avatar: string): { src: string; face: { x: number; y: number; w: number } } | null {
  const key = cutoutKey(avatar);
  const face = LIGA_FACES[key];
  return face ? { src: `/liga/cutout/${key}.webp`, face } : null;
}
