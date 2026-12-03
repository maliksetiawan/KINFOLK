"use server";

import { cacheLife, cacheTag } from "next/cache";

export interface YouTubeResult {
  videoId: string;
  title: string;
  artist: string;
}

export interface YouTubeSearchResponse {
  /** false bila YOUTUBE_API_KEY belum diisi — UI menampilkan tautan ke youtube.com. */
  enabled: boolean;
  results: YouTubeResult[];
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };
const decode = (value: string) => value.replace(/&(amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity);

/**
 * Pencarian ke YouTube Data API (100 unit kuota per pencarian, ±100 pencarian/hari gratis).
 * Hasil di-cache sehari per kata kunci agar kuota hemat.
 */
async function searchCached(query: string): Promise<YouTubeResult[]> {
  "use cache";
  cacheLife("days");
  cacheTag("youtube-search");

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "10",
    q: query,
    key: process.env.YOUTUBE_API_KEY ?? "",
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!response.ok) {
    // Pesan Google (mis. API belum di-enable, kunci dibatasi referrer, kuota habis) — terlihat di Vercel Logs.
    const detail = await response.text().catch(() => "");
    throw new Error(`YouTube API ${response.status}: ${detail.slice(0, 300)}`);
  }
  const data = (await response.json()) as {
    items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }>;
  };
  return (data.items ?? [])
    .filter((item) => item.id?.videoId)
    .map((item) => ({
      videoId: item.id?.videoId ?? "",
      title: decode(item.snippet?.title ?? ""),
      artist: decode(item.snippet?.channelTitle ?? ""),
    }));
}

export async function searchYouTube(rawQuery: string): Promise<YouTubeSearchResponse> {
  if (!process.env.YOUTUBE_API_KEY) {
    console.warn("[youtube-search] YOUTUBE_API_KEY belum diisi — pencarian YouTube dinonaktifkan.");
    return { enabled: false, results: [] };
  }
  const query = rawQuery.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
  if (query.length < 2) return { enabled: true, results: [] };
  try {
    return { enabled: true, results: await searchCached(query) };
  } catch (error) {
    // Kuota habis / API error → biarkan UI menawarkan tautan ke youtube.com.
    console.error("[youtube-search] gagal:", error instanceof Error ? error.message : error);
    return { enabled: false, results: [] };
  }
}
