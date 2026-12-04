"use client";

import Image from "next/image";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, Download, MapPin, Maximize2, Sparkles, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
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
  /** Kegiatan sebelum/sesudahnya (urutan kartu di grid) untuk navigasi antar-kegiatan. */
  previousActivity?: Activity;
  nextActivity?: Activity;
  onChangeActivity?: (activity: Activity, direction: number) => void;
}

const SWIPE_THRESHOLD = 60;

const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "-");

/**
 * URL unduhan foto. Foto Supabase memakai `?download=<nama>` agar server mengirim
 * header lampiran (atribut `download` diabaikan browser untuk domain lain).
 */
function downloadInfo(src: string, title: string, index: number): { href: string; fileName: string } {
  const extension = /\.(\w{3,4})(?:$|\?)/.exec(src)?.[1]?.toLowerCase() ?? "jpg";
  const fileName = `kinfolk-${slugify(title)}-${String(index + 1).padStart(2, "0")}.${extension}`;
  const href = src.includes("/storage/v1/object/public/") ? `${src}?download=${encodeURIComponent(fileName)}` : src;
  return { href, fileName };
}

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
  previousActivity,
  nextActivity,
  onChangeActivity,
}: ActivityLightboxProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);

  // Pindah kegiatan → panel info kembali ke atas.
  useEffect(() => {
    infoRef.current?.scrollTo({ top: 0 });
  }, [activity.id]);
  const total = activity.gallery.length;
  const photo = activity.gallery[photoIndex] ?? activity.gallery[0];
  const titleId = `lightbox-title-${activity.id}`;

  const showPrevious = () => onChangePhoto((photoIndex - 1 + total) % total, -1);
  const showNext = () => onChangePhoto((photoIndex + 1) % total, 1);

  // Simpan handler terbaru di ref agar listener keyboard tidak perlu dipasang ulang.
  const [fullView, setFullView] = useState(false);
  // Esc menutup tampilan penuh lebih dulu, baru galeri.
  const closeOrExitFull = () => (fullView ? setFullView(false) : onClose());
  const showPreviousActivity = () => previousActivity && onChangeActivity?.(previousActivity, -1);
  const showNextActivity = () => nextActivity && onChangeActivity?.(nextActivity, 1);
  const handlersRef = useRef({ showPrevious, showNext, showPreviousActivity, showNextActivity, onClose: closeOrExitFull });
  useEffect(() => {
    handlersRef.current = { showPrevious, showNext, showPreviousActivity, showNextActivity, onClose: closeOrExitFull };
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
        // Shift + panah = pindah kegiatan; panah saja = pindah foto.
        if (event.shiftKey) handlersRef.current.showPreviousActivity();
        else handlersRef.current.showPrevious();
      } else if (event.key === "ArrowRight") {
        if (event.shiftKey) handlersRef.current.showNextActivity();
        else handlersRef.current.showNext();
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

            <div className="absolute top-3 left-3 z-10 flex gap-2">
              <button
                type="button"
                onClick={() => setFullView(true)}
                className="flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/70 px-3 py-1.5 text-xs text-silver-100 backdrop-blur transition hover:border-white/40 hover:bg-ink-950"
              >
                <Maximize2 className="size-3.5" aria-hidden />
                Lihat penuh
              </button>
              <a
                href={downloadInfo(photo.src, activity.title, photoIndex).href}
                download={downloadInfo(photo.src, activity.title, photoIndex).fileName}
                className="flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/70 px-3 py-1.5 text-xs text-silver-100 backdrop-blur transition hover:border-white/40 hover:bg-ink-950"
              >
                <Download className="size-3.5" aria-hidden />
                Download
              </a>
            </div>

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
        <div ref={infoRef} className="relative min-h-0 overflow-y-auto border-t border-white/10 p-6 sm:p-8 lg:w-[22rem] lg:border-l lg:border-t-0">
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup galeri"
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-silver-200 transition hover:border-white/40 hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>

          {activity.category ? (
            <CategoryBadge category={activity.category} label={activityCategoryLabels[activity.category]} />
          ) : null}
          <h2 id={titleId} className={cn("pr-8 font-display text-2xl font-semibold leading-snug text-chrome", activity.category && "mt-4")}>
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
            {activity.location ? (
              <div className="flex items-start gap-2.5">
                <dt className="sr-only">Lokasi</dt>
                <MapPin className="mt-0.5 size-4 shrink-0 text-silver-500" aria-hidden />
                <dd>{activity.location}</dd>
              </div>
            ) : null}
            {activity.attendees ? (
              <div className="flex items-start gap-2.5">
                <dt className="sr-only">Peserta</dt>
                <Users className="mt-0.5 size-4 shrink-0 text-silver-500" aria-hidden />
                <dd>{activity.attendees} peserta</dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-6 h-px silver-rule" aria-hidden />

          <p className="mt-6 text-sm leading-relaxed whitespace-pre-line text-silver-400">{activity.story}</p>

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

          {previousActivity || nextActivity ? (
            <nav aria-label="Kegiatan lain" className="mt-8 grid grid-cols-2 gap-2 border-t border-white/10 pt-5 lg:grid-cols-1">
              {[
                { item: previousActivity, label: "Sebelumnya", dir: -1, Icon: ChevronLeft },
                { item: nextActivity, label: "Berikutnya", dir: 1, Icon: ChevronRight },
              ].map(({ item, label, dir, Icon }) =>
                item ? (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onChangeActivity?.(item, dir)}
                    title={`${label} (Shift + ${dir < 0 ? "←" : "→"})`}
                    className={cn(
                      "group flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-white/30 hover:bg-white/[0.06]",
                      dir < 0 ? "items-start text-left" : "col-start-2 items-end text-right lg:col-start-1",
                    )}
                  >
                    <span className="flex items-center gap-1 text-[11px] tracking-[0.15em] text-silver-500 uppercase">
                      {dir < 0 ? <Icon className="size-3.5 transition group-hover:-translate-x-0.5" aria-hidden /> : null}
                      {label}
                      {dir > 0 ? <Icon className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden /> : null}
                    </span>
                    <span className="mt-1 line-clamp-2 text-sm text-silver-200 group-hover:text-white">{item.title}</span>
                  </button>
                ) : null,
              )}
            </nav>
          ) : null}
        </div>
      </motion.div>

      <AnimatePresence>
        {fullView ? (
          <FullPhotoViewer
            src={photo.src}
            alt={photo.alt}
            title={activity.title}
            index={photoIndex}
            total={total}
            download={downloadInfo(photo.src, activity.title, photoIndex)}
            onPrevious={showPrevious}
            onNext={showNext}
            onClose={() => setFullView(false)}
          />
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

interface FullPhotoViewerProps {
  src: string;
  alt: string;
  title: string;
  index: number;
  total: number;
  download: { href: string; fileName: string };
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}

/**
 * Foto satu layar penuh dengan resolusi asli. Klik untuk zoom 2× (gerakkan mouse
 * untuk menggeser), geser kiri/kanan di layar sentuh untuk pindah foto.
 */
function FullPhotoViewer({ src, alt, title, index, total, download, onPrevious, onNext, onClose }: FullPhotoViewerProps) {
  // Zoom terikat ke foto yang sedang tampil — pindah foto otomatis kembali normal.
  const [zoomState, setZoomState] = useState<{ src: string; x: number; y: number } | null>(null);
  const zoom = zoomState?.src === src ? zoomState : null;
  const setZoom = (point: { x: number; y: number } | null) => setZoomState(point ? { src, ...point } : null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const touchX = useRef<number | null>(null);
  const many = total > 1;
  const zoomed = zoom !== null;

  const originAt = (event: ReactMouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 };
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} — foto ${index + 1} dari ${total}, tampilan penuh`}
      className="fixed inset-0 z-[130] flex flex-col bg-black"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onTouchStart={(event) => (touchX.current = event.touches[0]?.clientX ?? null)}
      onTouchEnd={(event) => {
        const start = touchX.current;
        const end = event.changedTouches[0]?.clientX;
        if (zoomed || !many || start == null || end == null || Math.abs(end - start) < SWIPE_THRESHOLD) return;
        setZoom(null);
        if (end < start) onNext();
        else onPrevious();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6">
        <p className="min-w-0 truncate text-silver-300">
          <span className="text-silver-100">{title}</span>
          <span className="ml-3 tabular-nums text-silver-500">
            {index + 1}/{total}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={download.href}
            download={download.fileName}
            className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-silver-100 transition hover:border-white/40"
          >
            <Download className="size-3.5" aria-hidden />
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Keluar dari tampilan penuh"
            className="flex size-9 items-center justify-center rounded-full border border-white/15 text-silver-100 transition hover:border-white/40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div
        className={cn("relative flex-1 overflow-hidden", zoomed ? "cursor-zoom-out" : "cursor-zoom-in")}
        onClick={(event) => setZoom(zoomed ? null : originAt(event))}
        onMouseMove={(event) => zoomed && setZoom(originAt(event))}
      >
        {loadedSrc !== src ? (
          <span className="absolute inset-0 flex items-center justify-center text-xs tracking-[0.3em] text-silver-500 uppercase">
            Memuat foto asli…
          </span>
        ) : null}
        {/* Foto asli (tanpa kompresi next/image) agar detailnya terlihat penuh. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={src}
          src={src}
          alt={alt}
          onLoad={() => setLoadedSrc(src)}
          draggable={false}
          className={cn(
            "absolute inset-0 h-full w-full object-contain transition-[transform,opacity] duration-300 select-none",
            loadedSrc === src ? "opacity-100" : "opacity-0",
          )}
          style={{
            transform: zoomed ? "scale(2.2)" : "none",
            transformOrigin: zoom ? `${zoom.x}% ${zoom.y}%` : "50% 50%",
          }}
        />

        {many && !zoomed ? (
          <>
            <button
              type="button"
              aria-label="Foto sebelumnya"
              onClick={(event) => {
                event.stopPropagation();
                onPrevious();
              }}
              className="absolute top-1/2 left-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/60 text-silver-100 transition hover:border-white/40"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Foto berikutnya"
              onClick={(event) => {
                event.stopPropagation();
                onNext();
              }}
              className="absolute top-1/2 right-3 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/60 text-silver-100 transition hover:border-white/40"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>
      <p className="pb-3 text-center text-[11px] tracking-[0.2em] text-silver-600 uppercase">
        {zoomed ? "Klik untuk perkecil" : "Klik foto untuk zoom"}
      </p>
    </motion.div>
  );
}
