import { cacheLife, cacheTag } from "next/cache";
import { supabaseConfig } from "@/config/site";
import { activityTimeline, hiddenActivityFolders } from "@/data/activity-timeline";
import type { Activity } from "@/data/kinfolk-data";

/**
 * Bucket Supabase Storage berisi foto kegiatan (lihat supabase/activity-photos.sql):
 *   kegiatan/<tahun>/<BB-HH Nama Kegiatan>/foto.jpg
 */
export const ACTIVITY_BUCKET = "kegiatan";

export interface ActivityPhoto {
  /** URL publik foto di Supabase Storage. */
  src: string;
  alt: string;
}

export interface ActivityAlbum {
  key: string;
  /** Tanggal ISO (mis. "2023-04-08"), bila diketahui. */
  date?: string;
  title: string;
  description?: string;
  location?: string;
  photos: ActivityPhoto[];
}

export interface ActivityYear {
  year: string;
  albums: ActivityAlbum[];
}

interface StorageItem {
  name: string;
  /** null untuk folder. */
  id: string | null;
}

const url = supabaseConfig.url;
const apiKey = supabaseConfig.publishableKey;
const IMAGE_FILE = /\.(jpe?g|png|webp|avif|gif)$/i;
const DATE_PREFIX = /^(\d{2})-(\d{2})\s+/;

function headers(): Record<string, string> {
  const result: Record<string, string> = {
    apikey: apiKey ?? "",
    "Content-Type": "application/json",
  };
  // Anon key lama berupa JWT dan perlu header Authorization; publishable key baru tidak.
  if (apiKey && !apiKey.startsWith("sb_")) result.Authorization = `Bearer ${apiKey}`;
  return result;
}

async function list(prefix: string): Promise<StorageItem[]> {
  const response = await fetch(`${url}/storage/v1/object/list/${ACTIVITY_BUCKET}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      prefix,
      limit: 1000,
      offset: 0,
      sortBy: { column: "name", order: "asc" },
    }),
  });
  if (!response.ok) {
    console.error(`[activity-photos] list "${prefix}" gagal: ${response.status} ${await response.text()}`);
    return [];
  }
  return (await response.json()) as StorageItem[];
}

const isPhoto = (item: StorageItem) => item.id !== null && !item.name.startsWith(".") && IMAGE_FILE.test(item.name);
const isFolder = (item: StorageItem) => item.id === null;
const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** "nongkrong ditanatap (2).png" → "Nongkrong Ditanatap" */
export function captionFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/\(\d+\)/g, " ")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
}

function publicUrl(path: string): string {
  return `${url}/storage/v1/object/public/${ACTIVITY_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** Pindahkan foto bernama `cover` (bila ada) ke urutan pertama — jadi sampul kartu. */
function withCover(photos: ActivityPhoto[], cover?: string): ActivityPhoto[] {
  if (!cover) return photos;
  const target = `/${encodeURIComponent(cover)}`;
  const index = photos.findIndex((photo) => photo.src.endsWith(target));
  return index > 0 ? [photos[index]!, ...photos.slice(0, index), ...photos.slice(index + 1)] : photos;
}

/** Folder & foto lepas di satu folder tahun, langsung dari Supabase. */
async function readYearFromStorage(year: string): Promise<Map<string, ActivityPhoto[]>> {
  const albums = new Map<string, ActivityPhoto[]>();
  const items = await list(`${year}/`);

  const hidden = new Set(hiddenActivityFolders.map(normalize));
  await Promise.all(
    items
      .filter((item) => isFolder(item) && !hidden.has(normalize(`${year}/${item.name}`)))
      .map(async (folder) => {
        const photos = (await list(`${year}/${folder.name}/`))
          .filter(isPhoto)
          // File bernama "...cover..." selalu paling depan → jadi sampul kartu.
          .sort((a, b) => Number(/cover/i.test(b.name)) - Number(/cover/i.test(a.name)))
          .map((file) => ({
            src: publicUrl(`${year}/${folder.name}/${file.name}`),
            alt: folder.name.replace(DATE_PREFIX, ""),
          }));
        if (photos.length) albums.set(folder.name, photos);
      }),
  );

  // Foto yang langsung ditaruh di folder tahun: dikelompokkan per nama file ("tanatap (2).jpg" → "Tanatap").
  for (const file of items.filter(isPhoto)) {
    const caption = captionFromFileName(file.name);
    const list = albums.get(caption) ?? [];
    list.push({ src: publicUrl(`${year}/${file.name}`), alt: caption });
    albums.set(caption, list);
  }
  return albums;
}

/**
 * Timeline kegiatan per tahun (terbaru dulu), digabung dengan album foto dari Supabase.
 * Hanya kegiatan yang sudah punya foto yang tampil; folder di Supabase yang belum
 * tercatat di timeline tetap tampil sebagai album. Di-cache beberapa menit.
 */
export async function getActivityYears(): Promise<ActivityYear[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("activity-photos");

  let storageYears: string[] = [];
  if (url && apiKey) {
    try {
      storageYears = (await list(""))
        .filter((item) => isFolder(item) && /^\d{4}$/.test(item.name))
        .map((item) => item.name);
    } catch (error) {
      console.error("[activity-photos]", error);
    }
  }

  const years = [...new Set([...activityTimeline.map((a) => a.date.slice(0, 4)), ...storageYears])].sort((a, b) =>
    b.localeCompare(a),
  );

  const result = await Promise.all(
    years.map(async (year): Promise<ActivityYear> => {
      let stored = new Map<string, ActivityPhoto[]>();
      if (storageYears.includes(year)) {
        try {
          stored = await readYearFromStorage(year);
        } catch (error) {
          console.error(`[activity-photos] tahun ${year}`, error);
        }
      }
      const byName = new Map([...stored].map(([name, photos]) => [normalize(name), { name, photos }]));

      const albums: ActivityAlbum[] = activityTimeline
        .filter((activity) => activity.date.startsWith(year))
        .map((activity) => {
          const match = byName.get(normalize(activity.folder));
          byName.delete(normalize(activity.folder));
          return {
            key: `${year}/${activity.folder}`,
            date: activity.date,
            title: activity.title,
            description: activity.description,
            location: activity.location,
            photos: withCover(match?.photos ?? [], activity.cover).map((photo) => ({ ...photo, alt: activity.title })),
          };
        });

      // Folder di Supabase yang belum ada di timeline.
      for (const { name, photos } of byName.values()) {
        const prefix = DATE_PREFIX.exec(name);
        albums.push({
          key: `${year}/${name}`,
          date: prefix ? `${year}-${prefix[1]}-${prefix[2]}` : undefined,
          title: name.replace(DATE_PREFIX, ""),
          photos,
        });
      }

      albums.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
      // Kegiatan tanpa foto disembunyikan dulu — muncul sendiri setelah fotonya di-upload.
      return {
        year,
        albums: albums.filter((album) => album.photos.length > 0),
      };
    }),
  );

  return result.filter((group) => group.albums.length > 0);
}

/** Tahun yang ditampilkan di halaman Kegiatan: 2023 sampai tahun terbaru (minimal 2026). */
export function activityYearRange(years: ActivityYear[]): string[] {
  const latest = Math.max(2026, ...years.map((group) => Number(group.year)));
  return Array.from({ length: latest - 2023 + 1 }, (_, index) => String(latest - index));
}

/** Semua kegiatan asli (yang sudah punya foto) dalam bentuk kartu Kegiatan, terbaru dulu. */
export function toActivities(years: ActivityYear[]): Activity[] {
  return years
    .flatMap((group) =>
      group.albums.map((album): Activity => ({
        id: album.key.replace(/[^a-z0-9]+/gi, "-").toLowerCase(),
        title: album.title,
        date: album.date ?? `${group.year}-12-31`,
        location: album.location,
        // Kartu: paragraf pertama caption. Lightbox: caption lengkap.
        summary: album.description?.split(/\n\s*\n/)[0] ?? "",
        story: album.description ?? "",
        coverImage: album.photos[0]?.src ?? "",
        gallery: album.photos.map((photo, index) => ({
          src: photo.src,
          alt: `${album.title} — foto ${index + 1}`,
        })),
      })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
