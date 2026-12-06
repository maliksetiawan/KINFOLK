"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Hourglass } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ActivityCardBody from "@/components/ActivityCardBody";
import ActivityLightbox from "@/components/ActivityLightbox";
import TiltCard from "@/components/motion/TiltCard";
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

  const selectedActivity = lightbox
    ? activities.find((activity) => activity.id === lightbox.activityId)
    : undefined;

  return (
    <div ref={rootRef} className="scroll-mt-28">
      <div
        role="tablist"
        aria-label="Filter tahun kegiatan"
        className="-mx-4 flex justify-start gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:justify-center sm:px-0"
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
                "relative shrink-0 rounded-full px-4 py-2 text-sm transition-colors",
                active
                  ? "text-ink-950"
                  : "liquid-glass text-silver-300 hover:text-white hover:[--glass-border:rgb(255_255_255/0.3)]",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="activity-filter-pill"
                  className="absolute inset-0 rounded-full bg-linear-to-b from-white to-silver-300"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  aria-hidden
                />
              ) : null}
              <span className="relative flex items-center gap-2 font-medium">
                {filter}
                {count ? (
                  <span className={cn("text-xs", active ? "text-ink-700" : "text-silver-500")}>{count}</span>
                ) : (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px] tracking-wider uppercase",
                      active ? "bg-ink-950/10 text-ink-700" : "bg-white/10 text-silver-400",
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

      <motion.ul id="activity-grid" layout className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {visibleActivities.map((activity, index) => (
            <motion.li
              key={activity.id}
              layout
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.4, delay: Math.min(index, 6) * 0.04 }}
            >
              <TiltCard className="rounded-2xl">
              <button
                type="button"
                onClick={() => setLightbox({ activityId: activity.id, photoIndex: 0, direction: 0 })}
                aria-haspopup="dialog"
                aria-label={`Buka galeri ${activity.title}`}
                className="surface group flex h-full w-full flex-col overflow-hidden rounded-2xl text-left transition hover:border-white/25 hover:shadow-[0_20px_60px_-20px_rgba(255,255,255,0.15)]"
              >
                <ActivityCardBody activity={activity} />
              </button>
              </TiltCard>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>

      {visibleActivities.length === 0 ? (
        <div className="surface mt-10 flex flex-col items-center rounded-3xl px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white">
            <Hourglass className="size-6" aria-hidden />
          </span>
          <span className="mt-5 rounded-full border border-azure-300/30 bg-azure-500/15 px-3 py-1 text-xs font-medium tracking-[0.25em] text-azure-300 uppercase">
            Coming Soon
          </span>
          <p className="mt-4 font-display text-2xl font-semibold text-chrome">Kegiatan {activeFilter}</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-silver-400">
            Cerita dan foto kegiatan tahun {activeFilter} sedang kami kumpulkan. Nantikan, ya!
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
