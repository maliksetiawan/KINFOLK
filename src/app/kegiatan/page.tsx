import type { Metadata } from "next";
import { CalendarHeart as CalendarHeartIcon } from "lucide-react";
import { ComingSoonPage } from "@/components/ComingSoon";
import { features } from "@/config/features";
import { CalendarDays, ChevronDown, Clock, MapPin } from "lucide-react";
import ActivityGallery from "@/components/ActivityGallery";
import CategoryBadge, { categoryIcons } from "@/components/CategoryBadge";
import TiltCard from "@/components/motion/TiltCard";
import PageHeader from "@/components/PageHeader";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import { SocialLinks } from "@/components/SocialIcon";
import {
  activities,
  activityCategoryInfo,
  activityCategoryLabels,
  activityFaqs,
  communityProfile,
  getActivitiesSortedByDate,
  upcomingEvents,
  type ActivityCategory,
} from "@/data/kinfolk-data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Kegiatan",
  description: "Galeri gathering, meetup, dan gaming/online event yang telah dilalui keluarga KINFOLK.",
  openGraph: { title: "Kegiatan — KINFOLK", description: "Galeri gathering, meetup, dan gaming/online event yang telah dilalui keluarga KINFOLK." },
  twitter: { card: "summary_large_image", title: "Kegiatan — KINFOLK", description: "Galeri gathering, meetup, dan gaming/online event yang telah dilalui keluarga KINFOLK." },
};

const categories = Object.keys(activityCategoryInfo) as ActivityCategory[];

function shortDateParts(isoDate: string): { day: string; month: string; year: string } {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return {
    day: String(date.getUTCDate()).padStart(2, "0"),
    month: new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(date),
    year: String(date.getUTCFullYear()),
  };
}

export default function KegiatanPage() {
  if (!features.activities) {
    return (
      <ComingSoonPage
        eyebrow="Kegiatan KINFOLK"
        title="Galeri Kegiatan"
        description="Dokumentasi gathering, meetup, dan event online KINFOLK sedang kami kumpulkan. Foto dan cerita kebersamaan kami akan segera tampil di sini."
        icon={CalendarHeartIcon}
      />
    );
  }

  const sortedActivities = getActivitiesSortedByDate();

  return (
    <>
      <PageHeader
        eyebrow="Jejak Kebersamaan"
        title="Kegiatan KINFOLK"
        description="Dari kopdar santai hingga grand final liga — setiap kegiatan adalah cerita. Klik kartu untuk membuka galeri fotonya."
      />

      {/* ================================================ Jenis kegiatan */}
      <section className="px-4 sm:px-6" aria-labelledby="categories-title">
        <div className="mx-auto max-w-6xl">
          <h2 id="categories-title" className="sr-only">
            Jenis kegiatan
          </h2>
          <ul className="grid gap-5 md:grid-cols-3">
            {categories.map((category, index) => {
              const Icon = categoryIcons[category];
              const info = activityCategoryInfo[category];
              const count = activities.filter((activity) => activity.category === category).length;
              return (
                <li key={category}>
                  <Reveal delay={index * 0.1} className="h-full">
                    <TiltCard className="rounded-3xl">
                      <div className="surface relative h-full overflow-hidden rounded-3xl p-7">
                        <div
                          className="pointer-events-none absolute -bottom-12 -right-12 size-44 rounded-full bg-azure-500/20 blur-3xl"
                          aria-hidden
                        />
                        <Icon
                          className="pointer-events-none absolute -bottom-4 -right-4 size-28 text-white/[0.04]"
                          aria-hidden
                        />
                        <span className="relative flex size-12 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white">
                          <Icon className="size-5" aria-hidden />
                        </span>
                        <h3 className="relative mt-5 font-display text-xl font-semibold text-silver-50">
                          {activityCategoryLabels[category]}
                        </h3>
                        <p className="relative mt-2 text-sm leading-relaxed text-silver-400">{info.description}</p>
                        <div className="relative mt-5 flex items-center gap-4 border-t border-white/10 pt-4 text-xs text-silver-400">
                          <span className="flex items-center gap-1.5">
                            <Clock className="size-3.5" aria-hidden />
                            {info.frequency}
                          </span>
                          <span className="text-silver-600">•</span>
                          <span>{count} terdokumentasi</span>
                        </div>
                      </div>
                    </TiltCard>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ======================================================== Galeri */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-28 sm:px-6" aria-labelledby="gallery-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-10">
            <SectionHeading
              eyebrow="Arsip"
              title={<span id="gallery-title">Galeri Kegiatan</span>}
              description="Setiap kartu menyimpan cerita, sorotan acara, dan foto-foto yang bisa kamu jelajahi."
            />
          </Reveal>
          <ActivityGallery activities={sortedActivities} />
        </div>
      </section>

      {/* ============================================== Agenda mendatang */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-28 sm:px-6" aria-labelledby="upcoming-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Segera"
              title={<span id="upcoming-title">Agenda Mendatang</span>}
              description="Catat tanggalnya! Detail dan pendaftaran diumumkan lewat media sosial KINFOLK."
            />
          </Reveal>
          <ol className="mt-10 space-y-4">
            {upcomingEvents.map((event, index) => {
              const parts = shortDateParts(event.date);
              return (
                <li key={event.id}>
                  <Reveal delay={index * 0.08}>
                    <article className="surface group flex flex-col gap-5 rounded-3xl p-5 transition duration-500 hover:border-white/25 sm:flex-row sm:items-center sm:p-6">
                      <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-azure-300/30 bg-linear-to-b from-azure-500/25 to-azure-600/5 text-center">
                        <span className="font-display text-3xl font-semibold leading-none text-white">{parts.day}</span>
                        <span className="mt-1 text-[11px] uppercase tracking-[0.2em] text-azure-300">
                          {parts.month} {parts.year}
                        </span>
                      </div>
                      <div className="flex-1">
                        <CategoryBadge category={event.category} label={activityCategoryLabels[event.category]} />
                        <h3 className="mt-3 font-display text-xl font-semibold text-silver-50">{event.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-silver-400">{event.description}</p>
                      </div>
                      <dl className="flex shrink-0 flex-row gap-4 text-xs text-silver-400 sm:flex-col sm:gap-1.5 sm:text-right">
                        <div className="flex items-center gap-1.5 sm:justify-end">
                          <dt className="sr-only">Tanggal</dt>
                          <CalendarDays className="size-3.5" aria-hidden />
                          <dd>
                            <time dateTime={event.date}>{formatDate(event.date)}</time>
                          </dd>
                        </div>
                        <div className="flex items-center gap-1.5 sm:justify-end">
                          <dt className="sr-only">Lokasi</dt>
                          <MapPin className="size-3.5" aria-hidden />
                          <dd>{event.location}</dd>
                        </div>
                      </dl>
                    </article>
                  </Reveal>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* =========================================================== FAQ */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-28 sm:px-6" aria-labelledby="faq-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Tanya Jawab"
              title={<span id="faq-title">Ingin Ikut Kegiatan?</span>}
              description="Beberapa pertanyaan yang paling sering kami terima dari calon anggota."
            />
            <SocialLinks socials={communityProfile.socials} withLabel className="mt-8" />
          </Reveal>
          <div className="space-y-3">
            {activityFaqs.map((faq, index) => (
              <Reveal key={faq.question} delay={index * 0.06}>
                <details className="surface group rounded-2xl p-5 transition open:border-white/25 sm:p-6" name="faq">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-semibold text-silver-100 [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <ChevronDown
                      className="size-5 shrink-0 text-silver-400 transition duration-300 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">{faq.answer}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
