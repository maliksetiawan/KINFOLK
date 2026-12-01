"use client";

import Image from "next/image";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Sparkles, Users, X } from "lucide-react";
import { useEffect, useRef } from "react";
import CategoryBadge from "@/components/CategoryBadge";
import { activityCategoryLabels, type Activity } from "@/data/kinfolk-data";
import { cn, formatDate } from "@/lib/format";

interface ActivityLightboxProps {
  activity: Activity;
  photoIndex: number;
  /** Arah perpindahan foto terakhir (-1 kiri, 1 kanan) untuk animasi slide. */
  direction: number;
  onChangePhoto: (index: number, direction: number) => void;
  onClose: () => void;
}

const SWIPE_THRESHOLD = 60;

const slideVariants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 60 }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -60 }),
};

export default function ActivityLightbox({
  activity,
  photoIndex,
  direction,
  onChangePhoto,
  onClose,
}: ActivityLightboxProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const total = activity.gallery.length;
  const photo = activity.gallery[photoIndex] ?? activity.gallery[0];
  const titleId = `lightbox-title-${activity.id}`;

  const showPrevious = () => onChangePhoto((photoIndex - 1 + total) % total, -1);
  const showNext = () => onChangePhoto((photoIndex + 1) % total, 1);

  // Simpan handler terbaru di ref agar listener keyboard tidak perlu dipasang ulang.
  const handlersRef = useRef({ showPrevious, showNext, onClose });
  useEffect(() => {
    handlersRef.current = { showPrevious, showNext, onClose };
  });

  // Fokus, navigasi keyboard, focus trap sederhana, dan kunci scroll body.
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handlersRef.current.onClose();
      } else if (event.key === "ArrowLeft") {
        handlersRef.current.showPrevious();
      } else if (event.key === "ArrowRight") {
        handlersRef.current.showNext();
      } else if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, []);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (total < 2) return;
    if (info.offset.x <= -SWIPE_THRESHOLD) showNext();
    else if (info.offset.x >= SWIPE_THRESHOLD) showPrevious();
  };

  if (!photo) return null;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Backdrop */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup galeri"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink-950/90 backdrop-blur-md"
      />

      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ opacity: 0, y: 40, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.98 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex max-h-[100svh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-ink-900 shadow-[0_0_80px_rgba(255,255,255,0.06)] sm:max-h-[92vh] sm:rounded-3xl lg:flex-row"
      >
        {/* --------------------------------------------- Area foto */}
        <div className="relative flex min-h-0 flex-col bg-ink-950 lg:flex-1">
          <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/10] lg:aspect-auto lg:min-h-[32rem] lg:flex-1">
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <motion.div
                key={photo.src}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                drag={total > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.6}
                onDragEnd={handleDragEnd}
                className="absolute inset-0 cursor-grab active:cursor-grabbing"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(min-width: 1024px) 760px, 100vw"
                  className="pointer-events-none select-none object-contain"
                  draggable={false}
                />
              </motion.div>
            </AnimatePresence>

            {total > 1 ? (
              <>
                <button
                  type="button"
                  onClick={showPrevious}
                  aria-label="Foto sebelumnya"
                  className="absolute left-3 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-ink-950/70 text-silver-100 backdrop-blur transition hover:border-white/40 hover:bg-ink-950"
                >
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={showNext}
                  aria-label="Foto berikutnya"
                  className="absolute right-3 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-ink-950/70 text-silver-100 backdrop-blur transition hover:border-white/40 hover:bg-ink-950"
                >
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </>
            ) : null}

            <span className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/15 bg-ink-950/70 px-3 py-1 text-xs tabular-nums text-silver-200 backdrop-blur">
              {photoIndex + 1} / {total}
            </span>
          </div>

          {photo.caption ? (
            <p className="border-t border-white/5 px-5 py-3 text-center text-sm text-silver-400" aria-live="polite">
              {photo.caption}
            </p>
          ) : null}

          {/* Thumbnail */}
          {total > 1 ? (
            <ul className="flex gap-2 overflow-x-auto border-t border-white/5 px-4 py-3" aria-label="Pilih foto">
              {activity.gallery.map((item, index) => {
                const active = index === photoIndex;
                return (
                  <li key={item.src} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => onChangePhoto(index, index > photoIndex ? 1 : -1)}
                      aria-label={`Lihat foto ${index + 1}: ${item.alt}`}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "relative block h-12 w-16 overflow-hidden rounded-lg border transition sm:h-14 sm:w-20",
                        active
                          ? "border-white/80 opacity-100"
                          : "border-white/10 opacity-50 grayscale hover:opacity-90",
                      )}
                    >
                      <Image src={item.src} alt="" fill sizes="80px" className="object-cover" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {/* ------------------------------------------- Info kegiatan */}
        <div className="relative min-h-0 overflow-y-auto border-t border-white/10 p-6 sm:p-8 lg:w-[22rem] lg:border-l lg:border-t-0">
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup galeri"
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-silver-200 transition hover:border-white/40 hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>

          <CategoryBadge category={activity.category} label={activityCategoryLabels[activity.category]} />
          <h2 id={titleId} className="mt-4 pr-8 font-display text-2xl font-semibold leading-snug text-chrome">
            {activity.title}
          </h2>

          <dl className="mt-5 space-y-2.5 text-sm text-silver-300">
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">Tanggal</dt>
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-silver-500" aria-hidden />
              <dd>
                <time dateTime={activity.date}>{formatDate(activity.date)}</time>
              </dd>
            </div>
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">Lokasi</dt>
              <MapPin className="mt-0.5 size-4 shrink-0 text-silver-500" aria-hidden />
              <dd>{activity.location}</dd>
            </div>
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">Peserta</dt>
              <Users className="mt-0.5 size-4 shrink-0 text-silver-500" aria-hidden />
              <dd>{activity.attendees} peserta</dd>
            </div>
          </dl>

          <div className="mt-6 h-px silver-rule" aria-hidden />

          <p className="mt-6 text-sm leading-relaxed text-silver-400">{activity.story}</p>

          {activity.highlights && activity.highlights.length > 0 ? (
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-[0.25em] text-silver-300">Sorotan Acara</h3>
              <ul className="mt-3 space-y-2">
                {activity.highlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-2.5 text-sm text-silver-300">
                    <Sparkles className="mt-0.5 size-3.5 shrink-0 text-azure-300" aria-hidden />
                    {highlight}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </motion.div>
    </motion.div>
  );
}
