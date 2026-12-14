import { features } from "@/config/features";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, Cake, Users } from "lucide-react";
import MemberPhoto from "@/components/MemberPhoto";
import TiltCard from "@/components/motion/TiltCard";
import Reveal from "@/components/Reveal";
import RoleBadge from "@/components/RoleBadge";
import { SocialLinks } from "@/components/SocialIcon";
import {
  allMembers,
  getMemberBySlug,
  memberGroupOf,
  memberLabel,
  memberSlug,
  type Member,
} from "@/data/kinfolk-data";

export function generateStaticParams() {
  return allMembers.map((member) => ({ slug: memberSlug(member) }));
}

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function formatBirthday(value: string): string | null {
  const [month, day] = value.split("-").map(Number);
  if (!month || !day || month > 12) return null;
  return `${day} ${MONTHS[month - 1]}`;
}

export async function generateMetadata({ params }: PageProps<"/anggota/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const member = getMemberBySlug(slug);
  if (!member) return { title: "Anggota tidak ditemukan" };
  const title = `${member.name} — ${memberLabel(member)}`;
  const description = member.bio ?? `${member.name} adalah bagian dari keluarga KINFOLK (${memberLabel(member)}).`;
  return {
    title,
    description,
    openGraph: { title: `${title} · KINFOLK`, description },
    twitter: { card: "summary_large_image", title: `${title} · KINFOLK`, description },
  };
}

function MiniCard({ member }: { member: Member }) {
  return (
    <Link
      href={`/anggota/${memberSlug(member)}`}
      className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-ink-800 transition hover:border-white/30"
    >
      <MemberPhoto member={member} sizes="200px" className="grayscale-[40%] group-hover:scale-105 group-hover:grayscale-0" />
      <div className="absolute inset-0 bg-linear-to-t from-ink-950/90 via-transparent to-transparent" aria-hidden />
      <span className="absolute inset-x-0 bottom-0 p-3 font-display text-sm font-semibold text-silver-50">{member.name}</span>
    </Link>
  );
}

/** Kerangka saat profil dimuat (navigasi tetap instan). */
function ProfileSkeleton() {
  return (
    <div className="px-4 pb-8 pt-28 sm:px-6 sm:pt-36" aria-hidden>
      <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div className="mx-auto aspect-[3/4] w-full max-w-md animate-pulse rounded-[2rem] bg-white/[0.04]" />
        <div className="space-y-4">
          <div className="h-3 w-40 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-14 w-72 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-4 w-full max-w-md animate-pulse rounded bg-white/[0.04]" />
        </div>
      </div>
    </div>
  );
}

export default function MemberProfilePage({ params }: PageProps<"/anggota/[slug]">) {
  if (!features.members) notFound();
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <MemberProfile params={params} />
    </Suspense>
  );
}

async function MemberProfile({ params }: { params: PageProps<"/anggota/[slug]">["params"] }) {
  const { slug } = await params;
  const member = getMemberBySlug(slug);
  if (!member) notFound();

  const group = memberGroupOf(member);
  const index = allMembers.indexOf(member);
  const previous = allMembers[(index - 1 + allMembers.length) % allMembers.length];
  const next = allMembers[(index + 1) % allMembers.length];
  const siblings = (group?.members ?? []).filter((item) => item !== member).slice(0, 4);
  const birthday = member.birthday ? formatBirthday(member.birthday) : null;

  return (
    <div className="px-4 pb-8 pt-28 sm:px-6 sm:pt-36">
      <div className="mx-auto max-w-6xl">
        <Link
          href={group ? `/anggota#${group.id}` : "/anggota"}
          className="group inline-flex items-center gap-2 text-sm text-silver-400 transition hover:text-white"
        >
          <ArrowLeft className="size-4 transition group-hover:-translate-x-0.5" aria-hidden />
          Kembali ke {group ? `${group.eyebrow} ${group.title}` : "Anggota"}
        </Link>

        <div className="mt-8 grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
          <Reveal y={40}>
            <TiltCard className="mx-auto max-w-md rounded-[2rem]" maxTilt={6}>
              <div className="relative aspect-[3/4] overflow-hidden rounded-[2rem] border border-white/15 bg-ink-800 shadow-[0_40px_100px_-30px_rgba(74,108,247,0.6)]">
                <MemberPhoto member={member} sizes="(min-width: 768px) 448px, 90vw" />
                <div className="absolute inset-0 bg-linear-to-t from-ink-950/70 via-transparent to-transparent" aria-hidden />
              </div>
            </TiltCard>
          </Reveal>

          <Reveal delay={0.1}>
            <p className="text-xs uppercase tracking-[0.35em] text-azure-300">
              {group ? `${group.eyebrow} ${group.title}` : "KINFOLK"}
            </p>
            <h1 className="mt-4 animate-shimmer font-display text-5xl font-semibold leading-tight text-chrome sm:text-6xl">
              {member.name}
            </h1>
            {member.nickname ? <p className="mt-2 text-lg text-silver-400">&ldquo;{member.nickname}&rdquo;</p> : null}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {member.role === "Member" ? (
                <span className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-silver-100">
                  {memberLabel(member)}
                </span>
              ) : (
                <RoleBadge role={member.role} />
              )}
              {member.position !== member.role ? (
                <span className="text-sm text-silver-300">{member.position}</span>
              ) : null}
            </div>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-silver-400 sm:text-lg">
              {member.bio ?? `Bagian dari keluarga besar KINFOLK${group ? ` di ${group.eyebrow} ${group.title}` : ""}. Cerita lengkapnya segera hadir di sini.`}
            </p>

            <dl className="mt-6 space-y-2 text-sm text-silver-300">
              {birthday ? (
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Ulang tahun</dt>
                  <Cake className="size-4 text-azure-300" aria-hidden />
                  <dd>Ulang tahun {birthday}</dd>
                </div>
              ) : null}
              {member.joinedYear ? (
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Bergabung</dt>
                  <Users className="size-4 text-azure-300" aria-hidden />
                  <dd>Bergabung sejak {member.joinedYear}</dd>
                </div>
              ) : null}
            </dl>

            {member.socials.length > 0 ? <SocialLinks socials={member.socials} withLabel className="mt-6" /> : null}

            {/* Navigasi antar-anggota */}
            <div className="mt-10 flex flex-wrap gap-3">
              {previous ? (
                <Link
                  href={`/anggota/${memberSlug(previous)}`}
                  className="group inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
                >
                  <ArrowLeft className="size-4 transition group-hover:-translate-x-0.5" aria-hidden />
                  {previous.name}
                </Link>
              ) : null}
              {next ? (
                <Link
                  href={`/anggota/${memberSlug(next)}`}
                  className="group inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-5 py-2.5 text-sm font-semibold text-ink-950 transition hover:shadow-[0_0_30px_rgba(255,255,255,0.3)]"
                >
                  {next.name}
                  <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                </Link>
              ) : null}
            </div>
          </Reveal>
        </div>

        {/* Anggota lain di grup yang sama */}
        {group && siblings.length > 0 ? (
          <section className="relative mt-24 pt-14" aria-labelledby="siblings-title">
            <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-silver-500">{group.eyebrow}</p>
                <h2 id="siblings-title" className="mt-2 font-display text-3xl font-semibold text-silver-50">
                  Anggota lain di {group.title}
                </h2>
              </div>
              <Link
                href={`/anggota#${group.id}`}
                className="group inline-flex items-center gap-2 text-sm text-silver-300 transition hover:text-white"
              >
                Lihat semua
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {siblings.map((item) => (
                <MiniCard key={item.id} member={item} />
              ))}
            </div>
            <div className="mt-10 flex items-center gap-4">
              <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/15">
                <Image src={group.poster.src} alt="" fill sizes="48px" className="object-cover" />
              </div>
              <p className="text-sm text-silver-500">{group.description}</p>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
