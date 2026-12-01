"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useLayoutEffect, useMemo, useState } from "react";
import ActivityCardBody from "@/components/ActivityCardBody";
import ActivityLightbox from "@/components/ActivityLightbox";
import TiltCard from "@/components/motion/TiltCard";
import { categoryIcons } from "@/components/CategoryBadge";
import { activityCategoryLabels, type Activity, type ActivityCategory } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

type CategoryFilter = "Semua" | ActivityCategory;

const categoryFilters: CategoryFilter[] = ["Semua", "Gathering", "Meetup", "Gaming"];

interface LightboxState {
  activityId: string;
  photoIndex: number;
  direction: number;
}

interface ActivityGalleryProps {
  /** Daftar kegiatan, sudah diurutkan dari yang terbaru. */
  activities: Activity[];
}

export default function ActivityGallery({ activities }: ActivityGalleryProps) {
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>("Semua");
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
        : activities.filter((activity) => activity.category === activeFilter),
    [activities, activeFilter],
  );

  const selectedActivity = lightbox
    ? activities.find((activity) => activity.id === lightbox.activityId)
    : undefined;

  return (
    <div>
      <div
        role="tablist"
        aria-label="Filter kategori kegiatan"
        className="-mx-4 flex justify-start gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:justify-center sm:px-0"
      >
        {categoryFilters.map((filter) => {
          const active = filter === activeFilter;
          const Icon = filter === "Semua" ? null : categoryIcons[filter];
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
                  : "border border-white/10 text-silver-400 hover:border-white/25 hover:text-white",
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
                {Icon ? <Icon className="size-4" aria-hidden /> : null}
                {filter === "Semua" ? "Semua" : activityCategoryLabels[filter]}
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
        <p className="surface mt-10 rounded-2xl px-6 py-14 text-center text-sm text-silver-500">
          Belum ada kegiatan untuk kategori ini.
        </p>
      ) : null}

      <AnimatePresence>
        {selectedActivity && lightbox ? (
          <ActivityLightbox
            key={selectedActivity.id}
            activity={selectedActivity}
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
