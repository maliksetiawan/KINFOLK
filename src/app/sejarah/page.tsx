import type { Metadata } from "next";
import { History as HistoryIcon } from "lucide-react";
import { ComingSoonPage } from "@/components/ComingSoon";
import { features } from "@/config/features";
import Link from "next/link";
import { ArrowRight, CalendarClock, KeyRound, Quote, Sparkles, TreeDeciduous, type LucideIcon } from "lucide-react";
import TiltCard from "@/components/motion/TiltCard";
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
  if (!features.history) {
    return (
      <ComingSoonPage
        eyebrow="Sejarah KINFOLK"
        title="Perjalanan Kami"
        description="Kisah lengkap perjalanan KINFOLK — dari awal berdiri hingga hari ini — sedang kami tulis bersama seluruh keluarga. Nantikan ceritanya!"
        icon={HistoryIcon}
      />
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={`${communityProfile.foundedYear} — Sekarang`}
        title="Sejarah KINFOLK"
        description="Setiap pohon tumbuh dari benih kecil. Inilah kisah bagaimana akar keluarga kami menjalar, era demi era."
      />

      {/* ====================================================== Asal mula */}
      <section className="px-4 sm:px-6" aria-labelledby="origin-title">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow={originStory.eyebrow}
              title={<span id="origin-title">{originStory.title}</span>}
            />
            <p className="mt-6 font-display text-6xl font-semibold text-chrome sm:text-7xl">
              {communityProfile.foundedYear}
            </p>
            <p className="mt-2 text-xs uppercase tracking-[0.3em] text-silver-500">Tahun benih ditanam</p>
          </Reveal>
          <div className="space-y-5">
            {originStory.paragraphs.map((paragraph, index) => (
              <Reveal key={paragraph.slice(0, 24)} delay={index * 0.08}>
                <p
                  className={
                    index === 0
                      ? "text-lg leading-relaxed text-silver-200 first-letter:float-left first-letter:mr-3 first-letter:font-display first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.85] first-letter:text-white"
                      : "text-base leading-relaxed text-silver-400 sm:text-lg"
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
      <section className="relative mt-24 px-4 pt-20 sm:mt-32 sm:px-6" aria-labelledby="logo-meaning-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              eyebrow="Identitas"
              title={<span id="logo-meaning-title">Makna di Balik Logo</span>}
              description="Setiap ornamen pada logo KINFOLK menyimpan cerita tentang siapa kami dan apa yang kami jaga."
            />
          </Reveal>
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            {logoMeanings.map((meaning, index) => {
              const Icon = symbolIcons[meaning.symbol];
              return (
                <li key={meaning.title}>
                  <Reveal delay={index * 0.1} className="h-full">
                    <TiltCard className="rounded-3xl">
                      <div className="surface relative h-full overflow-hidden rounded-3xl p-7">
                        <div
                          className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-azure-500/20 blur-3xl"
                          aria-hidden
                        />
                        <span className="relative flex size-14 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white shadow-[0_0_30px_rgba(111,143,255,0.25)]">
                          <Icon className="size-6" aria-hidden />
                        </span>
                        <h3 className="relative mt-6 font-display text-2xl font-semibold text-silver-50">
                          {meaning.title}
                        </h3>
                        <p className="relative mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">
                          {meaning.description}
                        </p>
                      </div>
                    </TiltCard>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ======================================================== Timeline */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-32 sm:px-6" aria-labelledby="timeline-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <Reveal className="mb-16">
          <SectionHeading
            eyebrow="Linimasa"
            title={<span id="timeline-title">Era demi Era</span>}
            description="Gulir ke bawah dan ikuti bagaimana tujuh teman tumbuh menjadi keluarga besar."
          />
        </Reveal>
        <Timeline events={timelineEvents} />
      </section>

      {/* ======================================================== Tradisi */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-32 sm:px-6" aria-labelledby="traditions-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Yang Terus Dijaga"
              title={<span id="traditions-title">Tradisi KINFOLK</span>}
              description="Kebiasaan kecil yang lahir di awal perjalanan dan masih kami rawat sampai hari ini."
            />
          </Reveal>
          <ol className="mt-12 grid gap-4 sm:grid-cols-2">
            {traditions.map((tradition, index) => (
              <li key={tradition.title}>
                <Reveal delay={(index % 2) * 0.1} className="h-full">
                  <div className="surface group flex h-full gap-5 rounded-2xl p-6 transition duration-500 hover:border-white/25">
                    <span className="font-display text-4xl font-semibold leading-none text-white/15 transition duration-500 group-hover:text-white/40">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="font-display text-xl font-semibold text-silver-50">{tradition.title}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-azure-300">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {tradition.schedule}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-silver-400">{tradition.description}</p>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ===================================================== Kata keluarga */}
      <section className="relative mt-24 px-4 pt-20 sm:mt-32 sm:px-6" aria-labelledby="testimonials-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionHeading
              eyebrow="Suara Keluarga"
              title={<span id="testimonials-title">Kata Keluarga</span>}
              description="Cerita singkat dari mereka yang menjadikan KINFOLK rumah kedua."
            />
          </Reveal>
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            {testimonials.map((testimonial, index) => (
              <li key={testimonial.author}>
                <Reveal delay={index * 0.1} className="h-full">
                  <figure className="surface relative flex h-full flex-col rounded-3xl p-7">
                    <Quote className="size-8 text-azure-300/60" aria-hidden />
                    <blockquote className="mt-4 flex-1 font-display text-lg leading-relaxed text-silver-100">
                      &ldquo;{testimonial.quote}&rdquo;
                    </blockquote>
                    <figcaption className="mt-6 border-t border-white/10 pt-4">
                      <p className="text-sm font-medium text-silver-200">{testimonial.author}</p>
                      <p className="text-xs text-silver-500">{testimonial.detail}</p>
                    </figcaption>
                  </figure>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ========================================================= Penutup */}
      <section className="px-4 pt-24 sm:px-6 sm:pt-32">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="font-display text-2xl leading-relaxed text-silver-100 sm:text-3xl">
            &ldquo;Kisah ini belum selesai — bab berikutnya ditulis bersama setiap saudara baru yang datang.&rdquo;
          </p>
          <Link
            href="/kegiatan"
            className="group mt-8 inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
          >
            Lihat jejak kegiatan kami
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </Reveal>
      </section>
    </>
  );
}
