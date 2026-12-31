import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { features } from "@/config/features";
import Link from "next/link";
import { ArrowRight, KeyRound, Sparkles, TreeDeciduous, type LucideIcon } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import Timeline from "@/components/Timeline";
import {
  communityProfile,
  logoMeanings,
  originStory,
  testimonials,
  timelineEvents,
  traditions,
  type LogoMeaning,
} from "@/data/kinfolk-data";

export const metadata: Metadata = {
  title: "Sejarah",
  description: "Perjalanan KINFOLK dari sebuah server kecil hingga menjadi keluarga lintas kota.",
  openGraph: { title: "Sejarah — KINFOLK", description: "Perjalanan KINFOLK dari sebuah server kecil hingga menjadi keluarga lintas kota." },
  twitter: { card: "summary_large_image", title: "Sejarah — KINFOLK", description: "Perjalanan KINFOLK dari sebuah server kecil hingga menjadi keluarga lintas kota." },
};

const symbolIcons: Record<LogoMeaning["symbol"], LucideIcon> = {
  tree: TreeDeciduous,
  key: KeyRound,
  sparkle: Sparkles,
};

export default function SejarahPage() {
  // Fitur dimatikan → halaman disembunyikan (404), bukan "Coming Soon".
  if (!features.history) notFound();

  return (
    <>
      <PageHeader
        eyebrow={`Sejarah · ${communityProfile.foundedYear} → sekarang`}
        title="Gimana ceritanya"
        description="Dari tujuh orang yang cuma pengen mabar bareng, sampai rame lintas kota. Ini versi lengkapnya."
      />

      {/* ====================================================== Asal mula */}
      <section className="px-5 sm:px-8" aria-labelledby="origin-title">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              eyebrow={originStory.eyebrow}
              title={<span id="origin-title">{originStory.title}</span>}
            />
            <p className="mt-8 font-display text-[9rem] leading-[0.8] text-brick-bright sm:text-[12rem]">
              {communityProfile.foundedYear}
            </p>
            <p className="mt-3 text-[11px] uppercase tracking-[0.22em] text-silver-500">Tahun pertama ngumpul</p>
          </Reveal>
          <div className="space-y-5">
            {originStory.paragraphs.map((paragraph, index) => (
              <Reveal key={paragraph.slice(0, 24)} delay={index * 0.08}>
                <p
                  className={
                    index === 0
                      ? "text-lg leading-relaxed text-silver-200 first-letter:float-left first-letter:mr-3 first-letter:font-display first-letter:text-7xl first-letter:leading-[0.8] first-letter:text-brick-bright"
                      : "text-base leading-relaxed text-silver-300 sm:text-lg"
                  }
                >
                  {paragraph}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================== Makna di balik logo */}
      <section className="relative mt-24 border-t border-silver-100/15 px-5 pt-20 sm:mt-32 sm:px-8" aria-labelledby="logo-meaning-title">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              eyebrow="Identitas"
              title={<span id="logo-meaning-title">Arti logonya</span>}
              description="Bukan asal gambar. Tiap bagian logo KINFOLK ada ceritanya."
            />
          </Reveal>
          <ul className="mt-12 grid border-t border-silver-100/15 md:grid-cols-3">
            {logoMeanings.map((meaning, index) => {
              const Icon = symbolIcons[meaning.symbol];
              return (
                <li
                  key={meaning.title}
                  className={index > 0 ? "border-b border-silver-100/15 py-8 md:border-b-0 md:border-l md:py-10 md:pl-8" : "border-b border-silver-100/15 py-8 md:border-b-0 md:py-10 md:pr-8"}
                >
                  <Reveal delay={index * 0.08} className="h-full">
                    <Icon className="size-7 text-brick-bright" strokeWidth={1.5} aria-hidden />
                    <h3 className="mt-6 font-display text-3xl leading-none text-silver-50">{meaning.title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">{meaning.description}</p>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ======================================================== Timeline */}
      <section className="relative mt-24 px-5 pt-20 sm:mt-32 sm:px-8" aria-labelledby="timeline-title">
        <Reveal className="mx-auto mb-14 max-w-6xl">
          <SectionHeading
            eyebrow="Linimasa"
            title={<span id="timeline-title">Era demi era</span>}
            description="Scroll pelan-pelan. Garis oranyenya ngikutin."
          />
        </Reveal>
        <Timeline events={timelineEvents} />
      </section>

      {/* ======================================================== Tradisi */}
      <section className="relative mt-24 px-5 pt-20 sm:mt-32 sm:px-8" aria-labelledby="traditions-title">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              eyebrow="Yang masih dijalanin"
              title={<span id="traditions-title">Kebiasaan KINFOLK</span>}
              description="Ritual kecil dari awal-awal yang sampai sekarang masih jalan."
            />
          </Reveal>
          <ol className="mt-12 grid border-t border-silver-100/15 sm:grid-cols-2">
            {traditions.map((tradition, index) => (
              <li key={tradition.title} className="border-b border-silver-100/15 sm:odd:border-r sm:odd:pr-8 sm:even:pl-8">
                <Reveal delay={(index % 2) * 0.08} className="group flex h-full gap-6 py-8">
                  <span className="font-display text-5xl leading-none tabular-nums text-silver-100/20 transition-colors duration-500 group-hover:text-brick-bright">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="font-display text-3xl leading-none text-silver-50">{tradition.title}</h3>
                    <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-brick-bright">{tradition.schedule}</p>
                    <p className="mt-3 text-sm leading-relaxed text-silver-400">{tradition.description}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ===================================================== Kata keluarga */}
      <section className="relative mt-24 px-5 pt-20 sm:mt-32 sm:px-8" aria-labelledby="testimonials-title">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              eyebrow="Kata mereka"
              title={<span id="testimonials-title">Kata anak-anaknya</span>}
            />
          </Reveal>
          <ul className="mt-12 grid gap-x-10 gap-y-12 md:grid-cols-3">
            {testimonials.map((testimonial, index) => (
              <li key={testimonial.author} className={index === 1 ? "md:mt-16" : undefined}>
                <Reveal delay={index * 0.08} className="h-full">
                  <figure className="flex h-full flex-col border-t-2 border-brick-bright pt-6">
                    <blockquote className="flex-1 font-serif text-2xl italic leading-snug text-silver-100">
                      &ldquo;{testimonial.quote}&rdquo;
                    </blockquote>
                    <figcaption className="mt-6 text-[11px] uppercase tracking-[0.2em]">
                      <span className="font-semibold text-silver-200">{testimonial.author}</span>
                      <span className="text-silver-500"> · {testimonial.detail}</span>
                    </figcaption>
                  </figure>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ========================================================= Penutup */}
      <section className="px-5 pt-28 sm:px-8 sm:pt-36">
        <Reveal className="mx-auto max-w-6xl border-t border-silver-100/15 pt-12">
          <p className="max-w-4xl font-display text-5xl leading-[0.92] text-silver-50 sm:text-7xl">
            Ceritanya belum tamat. <span className="text-brick-bright">Bab berikutnya bisa ada kamu.</span>
          </p>
          <Link
            href="/kegiatan"
            className="group mt-10 inline-flex items-center gap-2 border-b border-silver-50/40 pb-1 text-sm font-semibold uppercase tracking-[0.16em] text-silver-50 transition-colors hover:border-brick-bright hover:text-brick-bright"
          >
            Lihat foto-foto kegiatan
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </Reveal>
      </section>
    </>
  );
}
