import type { Metadata } from "next";
import { ArrowDown, Plus } from "lucide-react";
import ActivityGallery from "@/components/ActivityGallery";
import { notFound } from "next/navigation";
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
  // Fitur dimatikan → halaman disembunyikan (404), bukan "Coming Soon".
  if (!features.activities) notFound();

  const activityYears = await getActivityYears();
  const activities = toActivities(activityYears);
  const years = activityYearRange(activityYears);

  return (
    <>
      <PageHeader
        eyebrow="Kegiatan · arsip foto"
        title="Habis ngapain aja"
        description="Bukber, karaoke, nonton, sampai gathering. Klik salah satu buat buka semua fotonya."
      />

      {/* ================================================ Ringkasan per tahun */}
      <section className="px-5 sm:px-8" aria-labelledby="years-title">
        <div className="mx-auto max-w-6xl">
          <h2 id="years-title" className="sr-only">
            Kegiatan per tahun
          </h2>
          <ul className="grid grid-cols-2 gap-px border-y border-silver-100/15 bg-silver-100/15 lg:grid-cols-4">
            {[...years].reverse().map((year, index) => {
              const group = activityYears.find((item) => item.year === year);
              const count = group?.albums.length ?? 0;
              const photos = group?.albums.reduce((total, album) => total + album.photos.length, 0) ?? 0;
              return (
                <li key={year} className="bg-ink-950">
                  <Reveal delay={index * 0.06} className="h-full">
                    <a
                      href={`#tahun-${year}`}
                      aria-label={`Lihat kegiatan ${year}`}
                      className="group block h-full px-5 py-7 transition-colors hover:bg-silver-100/[0.03] sm:px-7"
                    >
                      <p className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-silver-500">
                        <span className="tabular-nums">Roll {String(index + 1).padStart(2, "0")}</span>
                        <ArrowDown className="size-4 transition group-hover:translate-y-0.5 group-hover:text-brick-bright" aria-hidden />
                      </p>
                      <h3 className="mt-4 font-display text-6xl leading-none text-silver-50 sm:text-7xl transition-colors group-hover:text-brick-bright">
                        {year}
                      </h3>
                      <p className="mt-3 text-[11px] uppercase tracking-[0.18em] text-silver-400">
                        {count ? `${count} kegiatan · ${photos} foto` : "Fotonya nyusul"}
                      </p>
                    </a>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ======================================================== Galeri */}
      <section className="relative mt-20 px-5 sm:mt-24 sm:px-8" aria-labelledby="gallery-title">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-10">
            <SectionHeading
              eyebrow="Arsip"
              title={<span id="gallery-title">Semua roll</span>}
              description="Sorot fotonya buat ngintip foto berikutnya, klik buat buka semuanya."
            />
          </Reveal>
          <ActivityGallery activities={activities} years={years} />
        </div>
      </section>

      {/* =========================================================== FAQ */}
      <section className="relative mt-24 px-5 sm:mt-32 sm:px-8" aria-labelledby="faq-title">
        <div className="mx-auto grid max-w-6xl gap-10 border-t border-silver-100/15 pt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              eyebrow="Tanya jawab"
              title={<span id="faq-title">Mau ikutan?</span>}
              description="Yang paling sering ditanyain di DM."
            />
            <SocialLinks socials={communityProfile.socials} withLabel className="mt-8" />
          </Reveal>
          <div className="border-t border-silver-100/15">
            {activityFaqs.map((faq, index) => (
              <Reveal key={faq.question} delay={index * 0.06}>
                <details className="group border-b border-silver-100/15 py-5 sm:py-6" name="faq">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-2xl leading-tight text-silver-100 transition-colors hover:text-brick-bright [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <Plus className="size-5 shrink-0 text-brick-bright transition duration-300 group-open:rotate-45" aria-hidden />
                  </summary>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-silver-400 sm:text-base">{faq.answer}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
