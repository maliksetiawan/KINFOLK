import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import CountUp from "@/components/home/CountUp";
import BirthdayCorner from "@/components/home/BirthdayCorner";
import KinOfTheDay from "@/components/home/KinOfTheDay";
import GroupPosters from "@/components/home/GroupPosters";
import HeroPhoto from "@/components/home/HeroPhoto";
import HomeTimeline from "@/components/home/HomeTimeline";
import MaskReveal from "@/components/motion/MaskReveal";
import ScrollWords from "@/components/motion/ScrollWords";
import HeroPosterStory from "@/components/home/HeroPosterStory";
import HeroTitle from "@/components/home/HeroTitle";
import LiveClock from "@/components/home/LiveClock";
import MemberMarquee from "@/components/home/MemberMarquee";
import NameMarquee from "@/components/home/NameMarquee";
import SoundtrackSection from "@/components/home/SoundtrackSection";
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

/** Nomor frame ala roll film: 1 → "01". */
const frame = (index: number) => String(index + 1).padStart(2, "0");

/** Tombol teks bergaris bawah — pengganti tombol pil bercahaya. */
function TextLink({ href, children, tone = "light" }: { href: "/sejarah" | "/anggota" | "/kegiatan" | "/gabung"; children: React.ReactNode; tone?: "light" | "dark" }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2 border-b pb-1 text-sm font-semibold uppercase tracking-[0.16em] transition-colors",
        tone === "light"
          ? "border-silver-50/40 text-silver-50 hover:border-brick-bright hover:text-brick-bright"
          : "border-coal/40 text-coal hover:border-coal",
      )}
    >
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export default async function HomePage() {
  if (!features.home) notFound();
  const activities = features.activities ? toActivities(await getActivityYears()) : [];
  const latestActivities = activities.slice(0, 3);

  // Hero: tiga poster The Kinfolk berjejer (Ministers · Boys · Girls).
  // Posisi crop per poster supaya tulisan "THE KINFOLK …" di tiap poster ikut kelihatan.
  const heroPosters = memberGroups.map((group) => ({
    src: group.poster.src,
    alt: group.poster.alt,
    position: group.id === "boys" ? "100% 50%" : group.id === "girls" ? "50% 30%" : "50% 0%",
    href: features.members ? (`/anggota#${group.id}` as const) : undefined,
    mobilePosition: group.id === "boys" ? "100% 100%" : undefined,
    label: group.title,
    count: group.members.length,
  }));

  return (
    <>
      {/* ============================================================ Hero */}
      {/* Tiga poster selebar layar di belakang, judul di atasnya. Judul sengaja tidak terlalu lebar
          supaya tulisan "THE KINFOLK BOYS" di poster tengah tidak ketutup. */}
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden sm:justify-end sm:bg-coal" aria-labelledby="hero-title">
        {/* HP: poster bergantian ala Story di atas, teks di bawahnya (tidak saling menutup). */}
        <div className="relative mx-4 mt-16 h-[56svh] min-h-80 sm:hidden">
          <HeroPosterStory posters={heroPosters} />
        </div>
        {/* Desktop/tablet: tiga poster akordeon selebar layar, mulai di bawah navbar. */}
        <div className="absolute inset-x-0 bottom-0 top-16 hidden sm:block">
          <HeroPhoto posters={heroPosters} />
        </div>
        <div className="absolute inset-0 hidden bg-linear-to-t from-ink-950/60 via-ink-950/0 via-30% to-transparent sm:block" aria-hidden />

        <div className="pointer-events-none relative mx-auto mt-auto w-full max-w-[96rem] px-5 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-28 [&_a]:pointer-events-auto">
          <div className="grid items-end gap-x-10 gap-y-5 lg:grid-cols-[auto_1fr]">
            <HeroTitle
              text="KINFOLK"
              className="font-display text-[clamp(5rem,13vw,13rem)] leading-[0.8] tracking-[-0.01em] text-silver-50"
            />
            <div className="hero-rise flex flex-col gap-5 [animation-delay:0.9s] lg:items-end lg:pb-2 lg:text-right">
              <p className="max-w-md font-serif text-2xl italic leading-snug text-silver-50 sm:text-3xl">
                {communityProfile.tagline}
              </p>
              <div className="flex flex-wrap gap-x-8 gap-y-4">
                {features.members ? <TextLink href="/anggota">Kenalan dulu</TextLink> : null}
                {features.activities ? <TextLink href="/kegiatan">Lihat foto-foto</TextLink> : null}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-between gap-3 border-t border-silver-50/25 pt-3 text-[11px] uppercase tracking-[0.2em] text-silver-300">
            <span>Est. {communityProfile.foundedYear} — Scarlett House</span>
            <span className="hidden sm:inline">Arahkan kursor ke poster ↑</span>
            <LiveClock />
          </div>
        </div>
      </section>

      {features.members ? <NameMarquee members={allMembers} /> : null}

      {features.members ? <BirthdayCorner members={allMembers} /> : null}

      {/* ======================================================= Tentang */}
      <section id="tentang" className="scroll-mt-20 px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="identitas-title">
        <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
          <Reveal>
            <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">
              <span className="h-px w-6 bg-brick-bright" aria-hidden />
              Siapa sih kita
            </p>
            <ScrollWords
              id="identitas-title"
              text="Teman yang kebetulan cocok, terus nggak bubar-bubar."
              accentFrom={5}
              className="mt-5 font-display text-5xl leading-[0.92] text-silver-50 sm:text-7xl"
            />
            <p className="mt-8 max-w-xl text-lg leading-relaxed text-silver-300">
              {features.communityFacts ? communityProfile.description : communityProfile.shortDescription}
            </p>
          </Reveal>

          {features.communityFacts ? (
            <Reveal delay={0.1}>
              <dl className="border-t border-silver-100/15">
                {communityProfile.stats.map((stat) => (
                  <div key={stat.label} className="flex items-baseline justify-between gap-6 border-b border-silver-100/15 py-4">
                    <dt className="text-xs uppercase tracking-[0.2em] text-silver-400">{stat.label}</dt>
                    <dd className="font-display text-6xl leading-none tabular-nums text-silver-50 sm:text-7xl">
                      <CountUp value={stat.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          ) : null}
        </div>

        <ol className="mx-auto mt-24 grid max-w-6xl border-t border-silver-100/15 md:grid-cols-3">
          {communityProfile.values.map((value, index) => (
            <li
              key={value.title}
              className={cn("border-b border-silver-100/15 py-8 md:border-b-0 md:py-10", index > 0 && "md:border-l md:pl-8", index < 2 && "md:pr-8")}
            >
              <Reveal delay={index * 0.08}>
                <span className="font-display text-sm tabular-nums text-brick-bright">{frame(index)}</span>
                <h3 className="mt-4 font-display text-3xl leading-none text-silver-50">{value.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-silver-400">{value.description}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* ================================================ The Kinfolk */}
      {features.members ? (
        <section className="relative py-24 sm:py-32" aria-labelledby="family-home-title">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-end">
            <Reveal>
              <SectionHeading
                eyebrow="The Kinfolk"
                title={<span id="family-home-title">Ini orang-orangnya</span>}
                description={`${totalMemberCount} orang, tiga geng: Ministers, Boys, dan Girls. ${allMembers.length} udah ada fotonya, sisanya nyusul (kalau nggak malu).`}
              />
            </Reveal>
            <Reveal delay={0.1}>
              <TextLink href="/anggota">Semua anggota</TextLink>
            </Reveal>
          </div>

          <div className="mx-auto mt-14 max-w-6xl px-5 sm:px-8">
            <GroupPosters groups={memberGroups} />
          </div>

          <Reveal delay={0.1} className="mt-20 space-y-4 sm:mt-24 sm:space-y-5">
            <MemberMarquee members={[...ministers, ...girls]} direction="right" />
            <MemberMarquee members={boys} direction="left" />
          </Reveal>
        </section>
      ) : null}

      {features.members ? <KinOfTheDay members={allMembers} /> : null}

      {/* ======================================================== Sejarah */}
      {features.history ? (
        <section className="relative border-t border-silver-100/15 py-24 sm:py-32" aria-labelledby="sejarah-title">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-end">
            <Reveal>
              <SectionHeading
                eyebrow={`${communityProfile.foundedYear} → sekarang`}
                title={<span id="sejarah-title">Gimana ceritanya</span>}
                description="Dari tujuh orang di satu server Discord sampai rame lintas kota. Scroll terus, nanti jalan sendiri."
              />
            </Reveal>
            <Reveal delay={0.1}>
              <TextLink href="/sejarah">Baca lengkapnya</TextLink>
            </Reveal>
          </div>

          <div className="mt-14">
            <HomeTimeline events={timelineEvents} />
          </div>
        </section>
      ) : null}

      {/* ======================================================= Kegiatan */}
      {features.activities && latestActivities.length > 0 ? (
        <section className="relative border-t border-silver-100/15 px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="kegiatan-title">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
              <Reveal>
                <SectionHeading eyebrow="Roll terbaru" title={<span id="kegiatan-title">Habis ngapain aja</span>} />
              </Reveal>
              <Reveal delay={0.1}>
                <TextLink href="/kegiatan">Semua kegiatan</TextLink>
              </Reveal>
            </div>

            {/* Grid asimetris: satu foto besar + dua foto kecil, keterangan di bawah seperti kontak-print. */}
            <ul className="mt-14 grid gap-x-6 gap-y-12 md:grid-cols-12">
              {latestActivities.map((activity, index) => {
                const featured = index === 0;
                return (
                  <li
                    key={activity.id}
                    className={cn(featured ? "md:col-span-7 md:row-span-2" : "md:col-span-5", index === 2 && "md:mt-0")}
                  >
                    <Reveal delay={index * 0.08} className="h-full">
                      <Link href="/kegiatan" className="group block" data-cursor="Buka">
                        <MaskReveal className={cn("relative overflow-hidden bg-ink-800", featured ? "aspect-[4/5] md:aspect-auto md:h-[620px]" : "aspect-[4/3]")} delay={index * 0.1}>
                          <Image
                            src={activity.coverImage}
                            alt={`Dokumentasi ${activity.title}`}
                            fill
                            sizes={featured ? "(min-width: 768px) 640px, 100vw" : "(min-width: 768px) 460px, 100vw"}
                            className="object-cover transition duration-700 group-hover:scale-[1.03]"
                          />
                          {/* Foto kedua dari album muncul saat disorot */}
                          {activity.gallery[1] ? (
                            <Image
                              src={activity.gallery[1].src}
                              alt=""
                              fill
                              sizes={featured ? "(min-width: 768px) 640px, 100vw" : "(min-width: 768px) 460px, 100vw"}
                              className="object-cover opacity-0 transition duration-500 group-hover:opacity-100"
                            />
                          ) : null}
                          <span className="absolute left-3 top-3 bg-ink-950/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50 tabular-nums">
                            № {frame(index)}
                          </span>
                        </MaskReveal>
                        <div className="mt-3 flex items-start justify-between gap-4">
                          <div>
                            <h3 className={cn("font-display leading-none text-silver-50 transition-colors group-hover:text-brick-bright", featured ? "text-4xl sm:text-5xl" : "text-3xl")}>
                              {activity.title}
                            </h3>
                            <p className="mt-2 text-[11px] uppercase tracking-[0.18em] text-silver-400">
                              <time dateTime={activity.date}>{formatDate(activity.date)}</time>
                              {activity.location ? ` · ${activity.location}` : null}
                              {activity.category ? ` · ${activityCategoryLabels[activity.category]}` : null}
                            </p>
                            {featured && activity.summary ? (
                              <p className="mt-3 max-w-lg text-sm leading-relaxed text-silver-300">{activity.summary}</p>
                            ) : null}
                          </div>
                          <ArrowUpRight className="mt-1 size-5 shrink-0 text-silver-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brick-bright" aria-hidden />
                        </div>
                      </Link>
                    </Reveal>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}

      {features.music ? <SoundtrackSection playlist={soundtrack} /> : null}

      {/* ============================================================ CTA */}
      <section className="px-5 sm:px-8">
        <Reveal className="mx-auto max-w-6xl">
          <div className="grid gap-10 bg-brick px-6 py-14 text-coal sm:px-12 sm:py-20 md:grid-cols-[1.4fr_1fr] md:items-end">
            <h2 className="font-display text-6xl leading-[0.88] sm:text-8xl">Mau ikut nongkrong?</h2>
            <div>
              <p className="text-base leading-relaxed text-coal/80">
                Gampang. Sapa aja di Instagram atau Facebook, bilang mau kenalan. Sisanya nanti diajak mabar.
              </p>
              <SocialLinks socials={communityProfile.socials} withLabel className="mt-6 [&_a]:border-coal/30 [&_a]:text-coal [&_a:hover]:border-coal [&_a:hover]:bg-coal [&_a:hover]:text-paper" />
              {features.join ? (
                <div className="mt-6">
                  <TextLink href="/gabung" tone="dark">
                    Cara gabung
                  </TextLink>
                </div>
              ) : null}
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
