import type { Metadata } from "next";
import { ArrowDown, CalendarDays, CalendarHeart as CalendarHeartIcon, ChevronDown, Hourglass, Images } from "lucide-react";
import ActivityGallery from "@/components/ActivityGallery";
import { ComingSoonPage } from "@/components/ComingSoon";
import TiltCard from "@/components/motion/TiltCard";
import PageHeader from "@/components/PageHeader";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import { SocialLinks } from "@/components/SocialIcon";
import { features } from "@/config/features";
import { activityFaqs, communityProfile } from "@/data/kinfolk-data";
import { activityYearRange, getActivityYears, toActivities } from "@/lib/activityPhotos";

export const metadata: Metadata = {
  title: "Kegiatan",
  description: "Jejak kegiatan keluarga KINFOLK dari tahun ke tahun — bukber, karaoke, movie date, sampai mini gathering.",
  openGraph: { title: "Kegiatan — KINFOLK", description: "Jejak kegiatan keluarga KINFOLK dari tahun ke tahun." },
  twitter: { card: "summary_large_image", title: "Kegiatan — KINFOLK", description: "Jejak kegiatan keluarga KINFOLK dari tahun ke tahun." },
};

export default async function KegiatanPage() {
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

  const activityYears = await getActivityYears();
  const activities = toActivities(activityYears);
  const years = activityYearRange(activityYears);

  return (
    <>
      <PageHeader
        eyebrow="Jejak Kebersamaan"
        title="Kegiatan KINFOLK"
        description="Dari bukber, karaoke, sampai mini gathering — setiap kegiatan adalah cerita. Klik kartu untuk membuka galeri fotonya."
      />

      {/* ================================================ Ringkasan per tahun */}
      <section className="px-4 sm:px-6" aria-labelledby="years-title">
        <div className="mx-auto max-w-6xl">
          <h2 id="years-title" className="sr-only">
            Kegiatan per tahun
          </h2>
          <ul className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {[...years].reverse().map((year, index) => {
              const group = activityYears.find((item) => item.year === year);
              const count = group?.albums.length ?? 0;
              const photos = group?.albums.reduce((total, album) => total + album.photos.length, 0) ?? 0;
              return (
                <li key={year}>
                  <Reveal delay={index * 0.08} className="h-full">
                    <TiltCard className="rounded-3xl">
                      <a
                        href={`#tahun-${year}`}
                        aria-label={`Lihat kegiatan ${year}`}
                        className="surface group relative block h-full overflow-hidden rounded-3xl p-6 transition duration-500 hover:border-white/25 sm:p-7"
                      >
                        <div
                          className="pointer-events-none absolute -right-12 -bottom-12 size-44 rounded-full bg-azure-500/20 blur-3xl"
                          aria-hidden
                        />
                        <CalendarDays
                          className="pointer-events-none absolute -right-4 -bottom-4 size-28 text-white/[0.04]"
                          aria-hidden
                        />
                        <span className="relative flex size-12 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white">
                          <CalendarDays className="size-5" aria-hidden />
                        </span>
                        <h3 className="relative mt-5 font-display text-3xl font-semibold text-chrome">{year}</h3>
                        <p className="relative mt-2 text-sm leading-relaxed text-silver-400">
                          {count ? `${count} kegiatan terdokumentasi.` : "Dokumentasinya sedang kami kumpulkan."}
                        </p>
                        <div className="relative mt-5 flex items-center gap-4 border-t border-white/10 pt-4 text-xs text-silver-400">
                          {count ? (
                            <span className="flex items-center gap-1.5">
                              <Images className="size-3.5" aria-hidden />
                              {photos} foto
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 rounded-full border border-azure-300/30 bg-azure-500/15 px-2.5 py-0.5 font-medium tracking-[0.15em] text-azure-300 uppercase">
                              <Hourglass className="size-3" aria-hidden />
                              Coming Soon
                            </span>
                          )}
                          <ArrowDown
                            className="ml-auto size-4 text-silver-500 transition duration-300 group-hover:translate-y-0.5 group-hover:text-white"
                            aria-hidden
                          />
                        </div>
                      </a>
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
              description="Setiap kartu menyimpan cerita dan foto-foto yang bisa kamu jelajahi."
            />
          </Reveal>
          <ActivityGallery activities={activities} years={years} />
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
