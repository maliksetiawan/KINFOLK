import Image from "next/image";
import { CalendarDays, Images, MapPin } from "lucide-react";
import { activityCategoryLabels, type Activity } from "@/data/kinfolk-data";
import { formatDate } from "@/lib/format";
import CategoryBadge from "@/components/CategoryBadge";

interface ActivityCardBodyProps {
  activity: Activity;
  sizes?: string;
}

/** Isi kartu kegiatan (cover + info). Dipakai di Beranda dan halaman Kegiatan. */
export default function ActivityCardBody({
  activity,
  sizes = "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw",
}: ActivityCardBodyProps) {
  return (
    <>
      <div className="relative aspect-[4/3] overflow-hidden">
        <Image
          src={activity.coverImage}
          alt={`Dokumentasi ${activity.title}`}
          fill
          sizes={sizes}
          className="object-cover grayscale-[60%] transition duration-700 group-hover:scale-105 group-hover:grayscale-0"
        />
        <div
          className="absolute inset-0 bg-linear-to-t from-ink-950 via-ink-950/20 to-transparent"
          aria-hidden
        />
        {activity.category ? (
          <CategoryBadge
            category={activity.category}
            label={activityCategoryLabels[activity.category]}
            className="absolute left-4 top-4"
          />
        ) : null}
        <span className="absolute bottom-3 right-4 flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/70 px-2.5 py-1 text-xs text-silver-300 backdrop-blur">
          <Images className="size-3.5" aria-hidden />
          {activity.gallery.length} foto
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-silver-500">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            <time dateTime={activity.date}>{formatDate(activity.date)}</time>
          </span>
          {activity.location ? (
            <span className="flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden />
              {activity.location}
            </span>
          ) : null}
        </div>
        <h3 className="mt-3 font-display text-lg font-semibold leading-snug text-silver-100 transition group-hover:text-white">
          {activity.title}
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed whitespace-pre-line text-silver-400">{activity.summary}</p>
      </div>
    </>
  );
}
