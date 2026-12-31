import { features } from "@/config/features";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartHandshake, KeyRound, MessageCircleHeart } from "lucide-react";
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
        eyebrow="Gabung · pintunya nggak dikunci"
        title="Mau ikutan?"
        description={`Udah ${totalMemberCount} orang di sini. Kalau mau jadi yang berikutnya, gini caranya.`}
      />

      {/* ------------------------------------------------------- Langkah */}
      <section className="px-5 sm:px-8" aria-label="Langkah bergabung">
        <ol className="mx-auto grid max-w-6xl border-t border-silver-100/15 md:grid-cols-3">
          {joinSteps.map((step, index) => {
            const Icon = stepIcons[index % stepIcons.length];
            return (
              <li
                key={step.title}
                className={index > 0 ? "border-b border-silver-100/15 py-8 md:border-b-0 md:border-l md:py-10 md:pl-8" : "border-b border-silver-100/15 py-8 md:border-b-0 md:py-10 md:pr-8"}
              >
                <Reveal delay={index * 0.08} className="h-full">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-6xl leading-none tabular-nums text-brick-bright">0{index + 1}</span>
                    <Icon className="size-6 text-silver-400" strokeWidth={1.5} aria-hidden />
                  </div>
                  <h2 className="mt-6 font-display text-3xl leading-none text-silver-50">{step.title}</h2>
                  <p className="mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">{step.description}</p>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ------------------------------------------------- Pedoman Keluarga */}
      <section className="relative mt-24 px-5 sm:px-8" aria-labelledby="kincode-title">
        <div className="mx-auto grid max-w-6xl items-start gap-10 border-t border-silver-100/15 pt-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <SectionHeading
              eyebrow="Aturan main"
              title={<span id="kincode-title">Aturan main</span>}
              description="Nggak banyak. Cuma biar semua betah."
            />
          </Reveal>
          <ol className="border-t border-silver-100/15">
            {kinCode.map((rule, index) => (
              <li key={rule}>
                <Reveal delay={index * 0.06}>
                  <div className="flex items-start gap-5 border-b border-silver-100/15 py-5">
                    <span className="font-display text-2xl leading-none tabular-nums text-brick-bright">{String(index + 1).padStart(2, "0")}</span>
                    <p className="text-base leading-relaxed text-silver-200">{rule}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------- CTA */}
      <section className="px-5 pt-24 sm:px-8">
        <Reveal className="mx-auto max-w-6xl">
          <div className="grid gap-10 bg-brick px-6 py-14 text-coal sm:px-12 sm:py-20 md:grid-cols-[1.4fr_1fr] md:items-end">
            <h2 className="font-display text-6xl leading-[0.88] sm:text-8xl">Langsung DM aja.</h2>
            <div>
              <p className="text-base leading-relaxed text-coal/80">
                Kirim pesan ke salah satu akun ini. Nanti ada Minister yang bales (biasanya cepet, kadang ketiduran).
              </p>
              <SocialLinks
                socials={communityProfile.socials}
                withLabel
                className="mt-6 [&_a]:border-coal/30 [&_a]:text-coal [&_a:hover]:border-coal [&_a:hover]:bg-coal [&_a:hover]:text-paper"
              />
              <Link
                href="/anggota"
                className="group mt-6 inline-flex items-center gap-2 border-b border-coal/40 pb-1 text-sm font-semibold uppercase tracking-[0.16em] text-coal transition-colors hover:border-coal"
              >
                Kenalan dulu
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
