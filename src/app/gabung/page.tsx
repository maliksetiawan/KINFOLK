import { features } from "@/config/features";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartHandshake, KeyRound, MessageCircleHeart, ShieldCheck, Sparkles } from "lucide-react";
import TiltCard from "@/components/motion/TiltCard";
import PageHeader from "@/components/PageHeader";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import { SocialLinks } from "@/components/SocialIcon";
import { communityProfile, joinSteps, kinCode, totalMemberCount } from "@/data/kinfolk-data";

export const metadata: Metadata = {
  title: "Gabung",
  description: "Cara bergabung dengan keluarga KINFOLK — sapa kami, kenalan, dan jadi bagian dari rumah ini.",
  openGraph: { title: "Gabung KINFOLK", description: "Cara bergabung dengan keluarga KINFOLK — sapa kami, kenalan, dan jadi bagian dari rumah ini." },
  twitter: { card: "summary_large_image", title: "Gabung KINFOLK", description: "Cara bergabung dengan keluarga KINFOLK — sapa kami, kenalan, dan jadi bagian dari rumah ini." },
};

const stepIcons = [MessageCircleHeart, HeartHandshake, KeyRound] as const;

export default function GabungPage() {
  if (!features.join) notFound();
  return (
    <>
      <PageHeader
        eyebrow="Pintu Selalu Terbuka"
        title="Gabung KINFOLK"
        description={`Sudah ${totalMemberCount} saudara yang pulang ke rumah ini. Mau jadi yang berikutnya? Begini caranya.`}
      />

      {/* ------------------------------------------------------- Langkah */}
      <section className="px-4 sm:px-6" aria-label="Langkah bergabung">
        <ol className="mx-auto grid max-w-6xl gap-5 md:grid-cols-3">
          {joinSteps.map((step, index) => {
            const Icon = stepIcons[index % stepIcons.length];
            return (
              <li key={step.title}>
                <Reveal delay={index * 0.1} y={40} className="h-full">
                  <TiltCard className="rounded-3xl">
                    <div className="surface relative h-full overflow-hidden rounded-3xl p-7">
                      <span className="pointer-events-none absolute -right-2 -top-6 font-display text-8xl font-bold text-white/[0.05]" aria-hidden>
                        0{index + 1}
                      </span>
                      <span className="relative flex size-14 items-center justify-center rounded-2xl border border-white/15 bg-linear-to-b from-white/15 to-transparent text-white shadow-[0_0_30px_rgba(111,143,255,0.25)]">
                        <Icon className="size-6" aria-hidden />
                      </span>
                      <p className="relative mt-6 text-xs uppercase tracking-[0.3em] text-azure-300">Langkah {index + 1}</p>
                      <h2 className="relative mt-2 font-display text-2xl font-semibold text-silver-50">{step.title}</h2>
                      <p className="relative mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">{step.description}</p>
                    </div>
                  </TiltCard>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ------------------------------------------------- Pedoman Keluarga */}
      <section className="relative mt-24 px-4 pt-20 sm:px-6" aria-labelledby="kincode-title">
        <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
        <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Pedoman Keluarga"
              title={<span id="kincode-title">Pedoman Keluarga</span>}
              description="Aturan sederhana yang menjaga rumah ini tetap hangat untuk semua."
            />
          </Reveal>
          <ul className="space-y-3">
            {kinCode.map((rule, index) => (
              <li key={rule}>
                <Reveal delay={index * 0.08}>
                  <div className="surface flex items-start gap-4 rounded-2xl p-5">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-azure-300" aria-hidden />
                    <p className="text-base leading-relaxed text-silver-200">{rule}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------- CTA */}
      <section className="px-4 pt-24 sm:px-6">
        <Reveal className="mx-auto max-w-4xl">
          <div className="surface relative overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12">
            <div className="pointer-events-none absolute left-1/2 top-0 h-56 w-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-400/30 blur-3xl" aria-hidden />
            <Sparkles className="relative mx-auto size-7 text-silver-100" aria-hidden />
            <h2 className="relative mt-5 font-display text-3xl font-semibold text-chrome sm:text-4xl">Siap pulang ke rumah?</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-sm leading-relaxed text-silver-400 sm:text-base">
              Kirim DM ke salah satu akun di bawah ini. Para Minister akan menyambutmu.
            </p>
            <SocialLinks socials={communityProfile.socials} withLabel className="relative mt-8 justify-center" />
            <Link
              href="/anggota"
              className="group relative mt-6 inline-flex items-center gap-2 text-sm text-silver-300 transition hover:text-white"
            >
              Kenalan dulu dengan keluarga
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
