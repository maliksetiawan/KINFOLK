"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { activityCategoryLabels, type Activity } from "@/data/kinfolk-data";
import { cn, formatDate } from "@/lib/format";

interface ActivityCardBodyProps {
  activity: Activity;
  sizes?: string;
  /** Nomor urut kartu — dicetak seperti nomor frame film. */
  index?: number;
  /** Kelas ukuran kotak foto (bawaan: rasio 4:3). */
  imageClassName?: string;
  /** Kartu besar: judul & ringkasan lebih besar. */
  featured?: boolean;
}

/** Maksimal foto yang diputar saat kartu disorot (biar ringan). */
const PREVIEW_LIMIT = 5;
const PREVIEW_MS = 900;

/**
 * Isi kartu kegiatan gaya kontak-print. Saat disorot, foto-foto album diputar otomatis
 * (slideshow mini + bar progres di atas) — foto baru dimuat saat pertama kali disorot.
 */
export default function ActivityCardBody({
  activity,
  sizes = "(min-width: 1024px) 480px, (min-width: 640px) 50vw, 100vw",
  index,
  imageClassName,
  featured = false,
}: ActivityCardBodyProps) {
  const photos = activity.gallery.slice(0, PREVIEW_LIMIT);
  const [hovered, setHovered] = useState(false);
  const [armed, setArmed] = useState(false);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!hovered || photos.length < 2) return;
    const timer = window.setInterval(() => setFrame((current) => (current + 1) % photos.length), PREVIEW_MS);
    return () => window.clearInterval(timer);
  }, [hovered, photos.length]);

  const start = () => {
    setArmed(true);
    setHovered(true);
    setFrame(photos.length > 1 ? 1 : 0);
  };
  const stop = () => {
    setHovered(false);
    setFrame(0);
  };

  return (
    <div className="flex h-full flex-col" onPointerEnter={start} onPointerLeave={stop}>
      <div className={cn("relative overflow-hidden bg-ink-800", imageClassName ?? "aspect-[4/3]")}>
        <Image
          src={activity.coverImage}
          alt={`Dokumentasi ${activity.title}`}
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
        />
        {armed
          ? photos.slice(1).map((photo, offset) => (
              <Image
                key={photo.src}
                src={photo.src}
                alt=""
                fill
                sizes={sizes}
                className={cn(
                  "object-cover transition-opacity duration-300",
                  hovered && frame === offset + 1 ? "opacity-100" : "opacity-0",
                )}
              />
            ))
          : null}

        {/* Bar progres slideshow (muncul saat disorot) */}
        {photos.length > 1 ? (
          <div
            className="pointer-events-none absolute inset-x-3 top-3 flex gap-1 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            aria-hidden
          >
            {photos.map((photo, dot) => (
              <span key={photo.src} className={cn("h-[2px] flex-1 transition-colors duration-300", dot <= frame && hovered ? "bg-silver-50" : "bg-silver-50/30")} />
            ))}
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50">
          {index !== undefined ? (
            <span className="bg-ink-950/80 px-2 py-1 tabular-nums">№ {String(index + 1).padStart(2, "0")}</span>
          ) : (
            <span />
          )}
          <span className="bg-ink-950/80 px-2 py-1 tabular-nums">
            {hovered && photos.length > 1 ? `${frame + 1}/${activity.gallery.length}` : `${activity.gallery.length} foto`}
          </span>
        </div>
        <span
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-brick-bright transition-transform duration-500 ease-[cubic-bezier(0.76,0,0.24,1)] group-hover:scale-x-100"
          aria-hidden
        />
      </div>

      <div className="flex flex-1 flex-col pt-3">
        <div className="flex items-start justify-between gap-4">
          <h3
            className={cn(
              "font-display leading-none text-silver-50 transition-colors group-hover:text-brick-bright",
              featured ? "text-4xl sm:text-5xl" : "text-3xl",
            )}
          >
            {activity.title}
          </h3>
          <span className="mt-1 hidden shrink-0 text-[11px] uppercase tracking-[0.18em] text-silver-500 tabular-nums sm:inline">
            <time dateTime={activity.date}>{formatDate(activity.date)}</time>
          </span>
        </div>
        <p className="mt-2 text-[11px] uppercase tracking-[0.18em] text-silver-400">
          <time dateTime={activity.date} className="sm:hidden">
            {formatDate(activity.date)}
            {activity.location || activity.category ? " · " : ""}
          </time>
          {[activity.location, activity.category ? activityCategoryLabels[activity.category] : null].filter(Boolean).join(" · ")}
        </p>
        {activity.summary ? (
          <p className={cn("mt-3 text-sm leading-relaxed whitespace-pre-line text-silver-400", featured ? "line-clamp-4 max-w-xl" : "line-clamp-2")}>
            {activity.summary}
          </p>
        ) : null}
      </div>
    </div>
  );
}
