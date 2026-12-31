"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Hourglass } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ActivityCardBody from "@/components/ActivityCardBody";
import ActivityLightbox from "@/components/ActivityLightbox";
import type { Activity } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

interface LightboxState {
  activityId: string;
  photoIndex: number;
  direction: number;
}

interface ActivityGalleryProps {
  /** Daftar kegiatan, sudah diurutkan dari yang terbaru. */
  activities: Activity[];
  /** Tahun untuk tab filter, terbaru dulu (mis. ["2026", "2025", "2024", "2023"]). */
  years: string[];
}

/** Pola ukuran kartu bento (diulang tiap 7 kartu): besar-sedang, tiga kecil, sedang-besar. */
const BENTO = [
  { span: "lg:col-span-7", image: "aspect-[4/3] lg:aspect-auto lg:h-[460px]", featured: true },
  { span: "lg:col-span-5", image: "aspect-[4/3] lg:aspect-auto lg:h-[460px]", featured: false },
  { span: "lg:col-span-4", image: "aspect-[4/3] lg:aspect-auto lg:h-[300px]", featured: false },
  { span: "lg:col-span-4", image: "aspect-[4/3] lg:aspect-auto lg:h-[300px]", featured: false },
  { span: "lg:col-span-4", image: "aspect-[4/3] lg:aspect-auto lg:h-[300px]", featured: false },
  { span: "lg:col-span-5", image: "aspect-[4/3] lg:aspect-auto lg:h-[460px]", featured: false },
  { span: "lg:col-span-7", image: "aspect-[4/3] lg:aspect-auto lg:h-[460px]", featured: true },
] as const;

function bentoShape(position: number) {
  const shape = BENTO[position % BENTO.length];
  return { className: shape.span, image: shape.image, featured: shape.featured };
}

export default function ActivityGallery({ activities, years }: ActivityGalleryProps) {
  const filters = ["Semua", ...years];
  const [activeFilter, setActiveFilter] = useState("Semua");
  const rootRef = useRef<HTMLDivElement>(null);

  // Tautan "#tahun-2023" (kartu tahun di atas, atau link yang dibagikan) memilih tab
  // tahun itu lalu menggulir ke galeri.
  useEffect(() => {
    const select = (hash: string, smooth: boolean) => {
      const year = /^#tahun-(\d{4})$/.exec(hash)?.[1];
      if (!year || !years.includes(year)) return false;
      setActiveFilter(year);
      rootRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
      return true;
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#tahun-"]');
      if (!link || !select(link.hash, true)) return;
      event.preventDefault();
      history.replaceState(null, "", link.hash);
    };
    const onHashChange = () => select(window.location.hash, true);
    const initial = window.setTimeout(() => select(window.location.hash, false), 0);
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.clearTimeout(initial);
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [years]);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Next.js menyembunyikan (bukan unmount) halaman saat navigasi. Tutup lightbox
  // ketika halaman disembunyikan agar tidak muncul lagi saat pengguna kembali.
  useLayoutEffect(() => {
    return () => setLightbox(null);
  }, []);

  const visibleActivities = useMemo(
    () =>
      activeFilter === "Semua"
        ? activities
        : activities.filter((activity) => activity.date.startsWith(activeFilter)),
    [activities, activeFilter],
  );

  // Dikelompokkan per tahun; nomor frame tetap berurutan di seluruh daftar.
  const yearGroups = useMemo(() => {
    const groups: Array<{ year: string; items: Array<{ activity: Activity; index: number }> }> = [];
    visibleActivities.forEach((activity, index) => {
      const year = activity.date.slice(0, 4);
      const last = groups.at(-1);
      if (last && last.year === year) last.items.push({ activity, index });
      else groups.push({ year, items: [{ activity, index }] });
    });
    return groups;
  }, [visibleActivities]);

  const selectedActivity = lightbox
    ? activities.find((activity) => activity.id === lightbox.activityId)
    : undefined;

  return (
    <div ref={rootRef} className="scroll-mt-28">
      <div
        role="tablist"
        aria-label="Filter tahun kegiatan"
        className="no-scrollbar sticky top-14 z-30 -mx-5 flex justify-start gap-6 overflow-x-auto border-b border-silver-100/15 bg-ink-950/92 px-5 backdrop-blur-sm sm:top-16 sm:mx-0 sm:px-0"
      >
        {filters.map((filter) => {
          const active = filter === activeFilter;
          const count =
            filter === "Semua"
              ? activities.length
              : activities.filter((activity) => activity.date.startsWith(filter)).length;
          return (
            <button
              key={filter}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="activity-grid"
              onClick={() => setActiveFilter(filter)}
              className={cn(
                "relative shrink-0 py-3 text-[13px] uppercase tracking-[0.16em] transition-colors",
                active ? "text-silver-50" : "text-silver-400 hover:text-silver-50",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="activity-filter-pill"
                  className="absolute inset-x-0 -bottom-px h-[2px] bg-brick-bright"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  aria-hidden
                />
              ) : null}
              <span className="relative flex items-center gap-2 font-medium">
                {filter}
                {count ? (
                  <span className={cn("text-[11px] tabular-nums", active ? "text-brick-bright" : "text-silver-500")}>{count}</span>
                ) : (
                  <span
                    className={cn(
                      "text-[10px] tracking-wider uppercase",
                      active ? "text-brick-bright" : "text-silver-500",
                    )}
                  >
                    soon
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div id="activity-grid">
        {yearGroups.map((group) => (
          <section key={group.year} aria-label={`Kegiatan ${group.year}`} className="mt-12 first:mt-10">
            {/* Pembatas tahun raksasa (hanya di tab "Semua") */}
            {activeFilter === "Semua" ? (
              <div className="mb-8 flex items-end justify-between gap-6 border-b border-silver-100/15 pb-3">
                <p className="font-display text-[clamp(4.5rem,14vw,11rem)] leading-[0.8] text-silver-100/90">{group.year}</p>
                <p className="pb-2 text-right text-[11px] uppercase tracking-[0.2em] text-silver-500">
                  <span className="font-display text-3xl tracking-normal text-brick-bright">{group.items.length}</span> kegiatan
                  <br />
                  {group.items.reduce((total, item) => total + item.activity.gallery.length, 0)} foto
                </p>
              </div>
            ) : null}

            {/* Grid bento: ukuran kartu berpola 7/5 · 4/4/4 · 5/7 (dari 12 kolom) */}
            <motion.ul layout className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-12">
              <AnimatePresence mode="popLayout" initial={false}>
                {group.items.map(({ activity, index }, position) => {
                  const shape = bentoShape(position);
                  return (
                    <motion.li
                      key={activity.id}
                      layout
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.5, delay: Math.min(position, 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}
                      className={shape.className}
                    >
                      <button
                        type="button"
                        onClick={() => setLightbox({ activityId: activity.id, photoIndex: 0, direction: 0 })}
                        aria-haspopup="dialog"
                        aria-label={`Buka galeri ${activity.title}`}
                        data-cursor="Buka"
                        className="group flex h-full w-full flex-col text-left"
                      >
                        <ActivityCardBody
                          activity={activity}
                          index={index}
                          featured={shape.featured}
                          imageClassName={shape.image}
                          sizes={shape.featured ? "(min-width: 1024px) 680px, (min-width: 640px) 50vw, 100vw" : "(min-width: 1024px) 420px, (min-width: 640px) 50vw, 100vw"}
                        />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>
          </section>
        ))}
      </div>

      {visibleActivities.length === 0 ? (
        <div className="mt-10 flex flex-col items-center border-y border-silver-100/15 px-6 py-16 text-center">
          <Hourglass className="size-7 text-brick-bright" strokeWidth={1.5} aria-hidden />
          <p className="mt-5 font-display text-5xl leading-none text-silver-50">{activeFilter}</p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-silver-400">
            Foto-foto tahun {activeFilter} lagi dikumpulin dari HP anak-anak. Sabar ya.
          </p>
        </div>
      ) : null}

      <AnimatePresence>
        {selectedActivity && lightbox ? (
          <ActivityLightbox
            key="lightbox"
            activity={selectedActivity}
            previousActivity={visibleActivities[visibleActivities.indexOf(selectedActivity) - 1]}
            nextActivity={visibleActivities[visibleActivities.indexOf(selectedActivity) + 1]}
            onChangeActivity={(activity, direction) => setLightbox({ activityId: activity.id, photoIndex: 0, direction })}
            photoIndex={lightbox.photoIndex}
            direction={lightbox.direction}
            onChangePhoto={(photoIndex, direction) =>
              setLightbox((current) => (current ? { ...current, photoIndex, direction } : current))
            }
            onClose={() => setLightbox(null)}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
