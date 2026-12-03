"use client";

import { useSyncExternalStore } from "react";

/** Tanggal lokal hari ini "YYYY-MM-DD"; diperbarui tiap menit agar berganti tepat tengah malam. */
function getToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function subscribe(callback: () => void): () => void {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
}

/**
 * Tanggal hari ini menurut perangkat pengunjung. Halaman dibuat statis saat
 * build, jadi tanggal harus dibaca di browser — saat render server nilainya "".
 */
export function useToday(): string {
  return useSyncExternalStore(subscribe, getToday, () => "");
}

/** Nomor hari sejak 1 Jan 1970 (waktu lokal) dari string "YYYY-MM-DD". */
export function dayNumber(isoDate: string): number {
  const [year = 1970, month = 1, day = 1] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}
