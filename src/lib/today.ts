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
