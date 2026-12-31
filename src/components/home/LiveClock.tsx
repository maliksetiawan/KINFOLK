"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void): () => void {
  const timer = window.setInterval(callback, 15_000);
  return () => window.clearInterval(timer);
}

const format = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });

/** Jam WIB yang berjalan — detail kecil ala kop majalah. Kosong saat render server (hindari beda HTML). */
export default function LiveClock() {
  const time = useSyncExternalStore(subscribe, () => format.format(new Date()).replace(".", ":"), () => "");
  return <span className="tabular-nums">{time ? `${time} WIB` : "\u00a0"}</span>;
}
