import Link from "next/link";
import { ArrowRight, Hourglass, type LucideIcon } from "lucide-react";
import HeroSparkles from "@/components/home/HeroSparkles";
import Reveal from "@/components/Reveal";
import { SocialLinks } from "@/components/SocialIcon";
import { communityProfile } from "@/data/kinfolk-data";

interface ComingSoonPageProps {
  eyebrow: string;
  title: string;
  description: string;
  icon?: LucideIcon;
}

/** Halaman penuh "Segera Hadir" untuk fitur yang datanya belum siap. */
export function ComingSoonPage({ eyebrow, title, description, icon: Icon = Hourglass }: ComingSoonPageProps) {
  return (
    <section className="relative flex min-h-[calc(100svh-5rem)] items-center overflow-hidden px-4 pb-16 pt-28 sm:px-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute left-1/2 top-1/3 h-[30rem] w-[30rem] -translate-x-[80%] -translate-y-1/2 animate-float-glow rounded-full bg-azure-600/25 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-[10%] -translate-y-1/3 animate-float-glow rounded-full bg-azure-400/20 blur-[120px] [animation-delay:-4s]" />
      </div>
      <HeroSparkles />

      <Reveal className="relative mx-auto max-w-2xl text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white shadow-[0_0_40px_rgba(111,143,255,0.35)]">
          <Icon className="size-7" aria-hidden />
        </span>
        <p className="mt-8 flex items-center justify-center gap-3 text-xs font-medium uppercase tracking-[0.35em] text-azure-300">
          <span className="h-px w-8 silver-rule" aria-hidden />
          {eyebrow}
          <span className="h-px w-8 silver-rule" aria-hidden />
        </p>
        <h1 className="mt-4 animate-shimmer font-display text-4xl font-semibold text-chrome sm:text-6xl">{title}</h1>
        <p className="mt-3 font-display text-2xl text-silver-200 sm:text-3xl">Segera Hadir</p>
        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-silver-400 sm:text-lg">{description}</p>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/anggota"
            className="group inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-7 py-3 text-sm font-semibold text-ink-950 shadow-[0_0_30px_rgba(255,255,255,0.15)] transition hover:shadow-[0_0_40px_rgba(255,255,255,0.3)]"
          >
            Temui keluarga KINFOLK
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.03] px-7 py-3 text-sm font-medium text-silver-200 transition hover:border-white/35 hover:text-white"
          >
            Kembali ke Beranda
          </Link>
        </div>

        <p className="mt-10 text-sm text-silver-500">Ikuti kabar terbarunya di media sosial kami.</p>
        <SocialLinks socials={communityProfile.socials} withLabel className="mt-4 justify-center" />
      </Reveal>
    </section>
  );
}

interface ComingSoonSectionProps {
  eyebrow: string;
  title: string;
  description: string;
  icon?: LucideIcon;
}

/** Kartu "Segera Hadir" untuk mengganti section di Beranda. */
export function ComingSoonSection({ eyebrow, title, description, icon: Icon = Hourglass }: ComingSoonSectionProps) {
  return (
    <section className="relative px-4 py-16 sm:px-6 sm:py-20">
      <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
      <Reveal className="mx-auto max-w-4xl">
        <div className="surface relative flex flex-col items-center gap-6 overflow-hidden rounded-3xl px-6 py-10 text-center sm:flex-row sm:px-10 sm:text-left">
          <div
            className="pointer-events-none absolute -left-10 top-1/2 size-48 -translate-y-1/2 rounded-full bg-azure-500/25 blur-3xl"
            aria-hidden
          />
          <span className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white">
            <Icon className="size-6" aria-hidden />
          </span>
          <div className="relative flex-1">
            <p className="text-[11px] uppercase tracking-[0.3em] text-azure-300">{eyebrow}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-silver-50">
              {title} <span className="text-silver-400">— Segera Hadir</span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-silver-400">{description}</p>
          </div>
          <span className="relative shrink-0 rounded-full border border-azure-300/40 bg-azure-500/15 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.25em] text-azure-300">
            Coming Soon
          </span>
        </div>
      </Reveal>
    </section>
  );
}
