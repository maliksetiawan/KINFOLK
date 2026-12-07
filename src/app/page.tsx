import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarHeart,
  ChevronDown,
  History,
  KeyRound,
  MapPin,
  MoveRight,
  Sparkles,
  Sprout,
  TreeDeciduous,
} from "lucide-react";
import CategoryBadge from "@/components/CategoryBadge";
import { ComingSoonSection } from "@/components/ComingSoon";
import HeroLogo from "@/components/HeroLogo";
import CountUp from "@/components/home/CountUp";
import BirthdayCorner from "@/components/home/BirthdayCorner";
import HeroSparkles from "@/components/home/HeroSparkles";
import KinOfTheDay from "@/components/home/KinOfTheDay";
import HeroParallax from "@/components/motion/HeroParallax";
import IntroSplash from "@/components/motion/IntroSplash";
import TiltCard from "@/components/motion/TiltCard";
import GroupPosters from "@/components/home/GroupPosters";
import MemberMarquee from "@/components/home/MemberMarquee";
import SoundtrackSection from "@/components/home/SoundtrackSection";
import WordMarquee from "@/components/home/WordMarquee";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import { SocialLinks } from "@/components/SocialIcon";
import {
  activityCategoryLabels,
  allMembers,
  communityProfile,
  boys,
  girls,
  memberGroups,
  ministers,
  soundtrack,
  timelineEvents,
  totalMemberCount,
} from "@/data/kinfolk-data";
import { features } from "@/config/features";
import { getActivityYears, toActivities } from "@/lib/activityPhotos";
import { cn, formatDate } from "@/lib/format";

const valueIcons = [TreeDeciduous, KeyRound, Sprout] as const;

export default async function HomePage() {
  const latestActivities = features.activities ? toActivities(await getActivityYears()).slice(0, 3) : [];

  return (
    <>
      <IntroSplash />
      {/* ============================================================ Hero */}
      <section className="relative flex min-h-[100svh] items-center overflow-hidden px-4 pb-24 pt-24 sm:px-6">
        {/* Nebula biru di belakang hero */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute left-1/2 top-1/3 h-[34rem] w-[34rem] -translate-x-[85%] -translate-y-1/2 animate-float-glow rounded-full bg-azure-600/25 blur-[120px]" />
          <div className="absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-[10%] -translate-y-1/3 animate-float-glow rounded-full bg-azure-400/20 blur-[120px] [animation-delay:-4s]" />
        </div>
        <HeroSparkles />

        <HeroParallax className="relative mx-auto flex w-full max-w-5xl flex-col items-center text-center">
          <HeroLogo />

          <div className="hero-rise -mt-2 [animation-delay:0.3s] sm:-mt-6">
            <p className="mx-auto max-w-2xl font-display text-lg leading-relaxed text-silver-200 sm:text-2xl">
              {communityProfile.tagline}
            </p>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-silver-500 sm:text-base">
              {communityProfile.shortDescription}
            </p>
          </div>

          <div className="hero-rise mt-10 flex w-full flex-col items-center justify-center gap-3 [animation-delay:0.45s] sm:flex-row">
            <Link
              href={features.history ? "/sejarah" : "/anggota"}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-7 py-3 text-sm font-semibold text-ink-950 shadow-[0_0_30px_rgba(255,255,255,0.15)] transition hover:shadow-[0_0_40px_rgba(255,255,255,0.3)] sm:w-auto"
            >
              {features.history ? "Kenali Kisah Kami" : "Temui Keluarga"}
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
            {features.history ? (
              <Link
                href="/anggota"
                className="inline-flex w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.03] px-7 py-3 text-sm font-medium text-silver-200 transition hover:border-white/35 hover:text-white sm:w-auto"
              >
                Temui Keluarga
              </Link>
            ) : null}
            {features.activities ? (
              <Link
                href="/kegiatan"
                className="inline-flex w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.03] px-7 py-3 text-sm font-medium text-silver-200 transition hover:border-white/35 hover:text-white sm:w-auto"
              >
                Lihat Kegiatan
              </Link>
            ) : null}
          </div>
        </HeroParallax>

        <a
          href="#tentang"
          className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 text-[10px] uppercase tracking-[0.35em] text-silver-500 transition hover:text-silver-200"
        >
          Scroll
          <ChevronDown className="size-4 animate-scroll-cue" aria-hidden />
        </a>
      </section>

      <WordMarquee />

      <BirthdayCorner members={allMembers} />

      {/* ======================================================= Tentang */}
      <section id="tentang" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="identitas-title">
        <div className="mx-auto max-w-6xl">
          <div className={cn("grid items-center gap-12", features.communityFacts && "lg:grid-cols-[1.1fr_1fr]")}>
            <Reveal>
              <SectionHeading
                align="left"
                eyebrow="Tentang Kami"
                title={<span id="identitas-title">Keluarga yang Kita Pilih</span>}
                description={features.communityFacts ? communityProfile.description : communityProfile.shortDescription}
              />
            </Reveal>

            {features.communityFacts ? (
            <Reveal delay={0.1}>
              <dl className="grid grid-cols-2 gap-3 sm:gap-4">
                {communityProfile.stats.map((stat, index) => (
                  <div
                    key={stat.label}
                    className={cn(
                      "surface relative overflow-hidden rounded-2xl p-5 sm:p-6",
                      index === 1 && "bg-white/[0.06]",
                    )}
                  >
                    <div
                      className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full bg-white/[0.06] blur-2xl"
                      aria-hidden
                    />
                    <dt className="text-xs uppercase tracking-[0.2em] text-silver-500">{stat.label}</dt>
                    <dd className="mt-2 font-display text-4xl font-semibold tabular-nums text-chrome sm:text-5xl">
                      <CountUp value={stat.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
            ) : null}
          </div>

          <ul className="mt-16 grid gap-4 md:grid-cols-3">
            {communityProfile.values.map((value, index) => {
              const Icon = valueIcons[index % valueIcons.length];
              return (
                <li key={value.title}>
                  <Reveal delay={index * 0.1} className="h-full">
                    <TiltCard className="rounded-2xl">
                    <div className="surface group relative h-full overflow-hidden rounded-2xl p-6 transition duration-500 hover:border-white/25">
                      <span
                        className="pointer-events-none absolute -right-2 -top-6 font-display text-8xl font-bold text-white/[0.04] transition duration-500 group-hover:text-white/[0.08]"
                        aria-hidden
                      >
                        0{index + 1}
                      </span>
                      <span className="relative flex size-11 items-center justify-center rounded-xl border border-white/15 bg-linear-to-b from-white/10 to-transparent text-silver-100 transition duration-500 group-hover:shadow-[0_0_24px_rgba(255,255,255,0.2)]">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <h3 className="relative mt-5 font-display text-xl font-semibold text-silver-100">{value.title}</h3>
                      <p className="relative mt-2 text-sm leading-relaxed text-silver-400">{value.description}</p>
                    </div>
                    </TiltCard>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ================================================ The Kinfolk */}
      <section className="relative py-20 sm:py-28" aria-labelledby="family-home-title">
        <div
          className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-[60rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-500/15 blur-3xl"
          aria-hidden
        />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-end">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="The Kinfolk"
              title={<span id="family-home-title">Wajah di Balik KINFOLK</span>}
              description={`${totalMemberCount} anggota dalam tiga keluarga kecil — Ministers, Boys, dan Girls. ${allMembers.length} wajah sudah tampil, sisanya segera menyusul.`}
            />
          </Reveal>
          <Reveal delay={0.1}>
            <Link
              href="/anggota"
              className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
            >
              Kenali semua anggota
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </Reveal>
        </div>

        <div className="relative mx-auto mt-12 max-w-6xl px-4 sm:px-6">
          <GroupPosters groups={memberGroups} />
        </div>

        <Reveal delay={0.1} className="relative mt-16 space-y-4 sm:mt-20 sm:space-y-5">
          <MemberMarquee members={[...ministers, ...girls]} direction="right" />
          <MemberMarquee members={boys} direction="left" />
        </Reveal>
      </section>

      <KinOfTheDay members={allMembers} />

      {/* ======================================================== Sejarah */}
      {features.history ? (
      <section className="relative py-20 sm:py-28" aria-labelledby="sejarah-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-end">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow={`Sejak ${communityProfile.foundedYear}`}
              title={<span id="sejarah-title">Jejak Perjalanan</span>}
              description="Dari tujuh teman di satu server hingga keluarga lintas kota."
            />
          </Reveal>
          <Reveal delay={0.1} className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-silver-500">
            Geser
            <MoveRight className="size-4" aria-hidden />
          </Reveal>
        </div>

        <Reveal delay={0.1} className="mt-12">
          <ol
            className="no-scrollbar track-inset flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 sm:gap-5"
            aria-label="Linimasa singkat KINFOLK"
          >
            {timelineEvents.map((event, index) => (
              <li
                key={event.id}
                className="surface group relative flex w-[80vw] max-w-[340px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl p-6 transition duration-500 hover:border-white/25 sm:p-7"
              >
                <span
                  className="pointer-events-none absolute -bottom-6 -right-3 font-display text-[7rem] font-bold leading-none text-white/[0.035] transition duration-500 group-hover:text-white/[0.07]"
                  aria-hidden
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="flex items-center gap-3">
                  <span className="size-2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)]" aria-hidden />
                  <span className="text-xs uppercase tracking-[0.25em] text-silver-500">{event.era}</span>
                </div>
                <p className="mt-4 font-display text-4xl font-semibold text-chrome">{event.year}</p>
                <h3 className="mt-3 font-display text-lg font-semibold text-silver-100">{event.title}</h3>
                <p className="relative mt-2 line-clamp-4 text-sm leading-relaxed text-silver-400">
                  {event.description}
                </p>
              </li>
            ))}
            <li className="flex w-[60vw] max-w-[240px] shrink-0 snap-start items-stretch">
              <Link
                href="/sejarah"
                className="group flex w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/15 p-6 text-center text-sm text-silver-300 transition hover:border-white/40 hover:text-white"
              >
                <span className="flex size-12 items-center justify-center rounded-full border border-white/20 transition group-hover:bg-white group-hover:text-ink-950">
                  <ArrowRight className="size-5" aria-hidden />
                </span>
                Baca sejarah lengkap
              </Link>
            </li>
          </ol>
        </Reveal>
      </section>
      ) : (
        <ComingSoonSection
          eyebrow={`Sejak ${communityProfile.foundedYear}`}
          title="Jejak Perjalanan"
          description="Kisah perjalanan KINFOLK dari awal hingga sekarang sedang kami rangkum — nantikan ceritanya di sini."
          icon={History}
        />
      )}

      {/* ======================================================= Kegiatan */}
      {features.activities && latestActivities.length > 0 ? (
      <section className="relative px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="kegiatan-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <Reveal>
              <SectionHeading
                align="left"
                eyebrow="Kegiatan Terbaru"
                title={<span id="kegiatan-title">Momen yang Kami Rayakan</span>}
              />
            </Reveal>
            <Reveal delay={0.1}>
              <Link
                href="/kegiatan"
                className="group inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
              >
                Semua kegiatan
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </Reveal>
          </div>

          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:h-[580px] lg:grid-cols-3 lg:grid-rows-2 lg:gap-5">
            {latestActivities.map((activity, index) => {
              const featured = index === 0;
              return (
                <li key={activity.id} className={cn(featured && "sm:col-span-2 lg:row-span-2")}>
                  <Reveal delay={index * 0.1} className="h-full">
                    <TiltCard className="rounded-3xl" maxTilt={featured ? 4 : 7}>
                    <Link
                      href="/kegiatan"
                      className={cn(
                        "group relative flex h-full flex-col justify-end overflow-hidden rounded-3xl border border-white/10 transition duration-500 hover:border-white/30",
                        featured ? "min-h-[440px] sm:min-h-[420px] lg:min-h-0" : "min-h-[300px] lg:min-h-0",
                      )}
                    >
                      <Image
                        src={activity.coverImage}
                        alt={`Dokumentasi ${activity.title}`}
                        fill
                        sizes={
                          featured
                            ? "(min-width: 1024px) 760px, 100vw"
                            : "(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
                        }
                        className="object-cover grayscale-[50%] transition duration-700 group-hover:scale-105 group-hover:grayscale-0"
                      />
                      <div
                        className="absolute inset-0 bg-linear-to-t from-ink-950 via-ink-950/40 to-transparent"
                        aria-hidden
                      />
                      {activity.category ? (
                        <CategoryBadge
                          category={activity.category}
                          label={activityCategoryLabels[activity.category]}
                          className="absolute left-5 top-5"
                        />
                      ) : null}

                      <div className={cn("relative", featured ? "p-6 sm:p-8" : "p-5")}>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-silver-300">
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
                        <h3
                          className={cn(
                            "mt-2 font-display font-semibold leading-snug text-silver-50",
                            featured ? "text-2xl sm:text-3xl" : "text-lg",
                          )}
                        >
                          {activity.title}
                        </h3>
                        {featured ? (
                          <p className="mt-2 max-w-xl text-sm leading-relaxed text-silver-300 sm:text-base">
                            {activity.summary}
                          </p>
                        ) : null}
                        <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.2em] text-silver-200 transition duration-500 lg:opacity-0 lg:group-hover:opacity-100">
                          Lihat galeri
                          <ArrowRight className="size-3.5" aria-hidden />
                        </span>
                      </div>
                    </Link>
                    </TiltCard>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      ) : (
        <ComingSoonSection
          eyebrow="Kegiatan"
          title="Momen yang Kami Rayakan"
          description="Galeri gathering, meetup, dan event online KINFOLK sedang disiapkan — foto-foto kebersamaan kami segera tampil di sini."
          icon={CalendarHeart}
        />
      )}

      <SoundtrackSection playlist={soundtrack} />

      {/* ============================================================ CTA */}
      <section className="px-4 pb-4 sm:px-6">
        <Reveal className="mx-auto max-w-5xl">
          <div className="surface relative overflow-hidden rounded-[2rem] px-6 py-16 text-center sm:px-12 sm:py-20">
            <HeroSparkles />
            <div
              className="pointer-events-none absolute left-1/2 top-0 h-56 w-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-400/30 blur-3xl"
              aria-hidden
            />
            <Sparkles className="relative mx-auto size-7 text-silver-100" aria-hidden />
            <h2 className="relative mt-5 font-display text-3xl font-semibold text-chrome sm:text-5xl">
              Pintu kami selalu terbuka
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-sm leading-relaxed text-silver-400 sm:text-base">
              Ingin menjadi bagian dari keluarga KINFOLK? Sapa kami di Instagram atau Facebook — kunci menuju
              rumah ini ada di tanganmu.
            </p>
            <SocialLinks socials={communityProfile.socials} withLabel className="relative mt-8 justify-center" />
            <Link
              href="/gabung"
              className="relative mt-6 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-8 py-3.5 text-sm font-semibold text-ink-950 transition hover:shadow-[0_0_40px_rgba(255,255,255,0.3)]"
            >
              Cara bergabung
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
