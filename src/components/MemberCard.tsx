import { ArrowUpRight } from "lucide-react";
import MemberPhoto from "@/components/MemberPhoto";
import RoleBadge from "@/components/RoleBadge";
import { SocialLinks } from "@/components/SocialIcon";
import { memberLabel, type Member } from "@/data/kinfolk-data";

interface MemberCardProps {
  member: Member;
  sizes?: string;
  /** Nomor urut di grid — dicetak seperti nomor frame film. */
  index?: number;
}

/**
 * Kartu anggota gaya kontak-print film: foto tegak bersudut tajam, nomor frame, keterangan di bawah.
 * Saat disorot: foto zoom pelan, garis oranye tumbuh di bawah foto, dan muncul ajakan "Lihat profil".
 */
export default function MemberCard({ member, sizes, index }: MemberCardProps) {
  const showPosition = member.position !== member.role;

  return (
    <article className="group relative">
      <div className="relative aspect-[3/4] overflow-hidden bg-ink-800">
        <MemberPhoto
          member={member}
          sizes={sizes}
          className="duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-ink-950/70 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          aria-hidden
        />
        <span className="pointer-events-none absolute bottom-3 left-3 flex translate-y-2 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50 opacity-0 transition duration-500 group-hover:translate-y-0 group-hover:opacity-100 sm:bottom-4 sm:left-4">
          Lihat profil
          <ArrowUpRight className="size-3.5" aria-hidden />
        </span>
        {/* Garis oranye yang tumbuh di bawah foto */}
        <span
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-brick-bright transition-transform duration-500 ease-[cubic-bezier(0.76,0,0.24,1)] group-hover:scale-x-100"
          aria-hidden
        />

        {/* Label frame ala negatif film */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50 [text-shadow:0_1px_6px_rgb(0_0_0/0.6)] sm:p-4">
          {member.role === "Member" ? <span>{memberLabel(member)}</span> : <RoleBadge role={member.role} />}
          {index !== undefined ? <span className="tabular-nums">№ {String(index + 1).padStart(2, "0")}</span> : null}
        </div>
      </div>

      <div className="border-b border-silver-100/12 pb-4 pt-3">
        <h3 className="font-display text-2xl leading-none text-silver-50 transition-colors duration-300 group-hover:text-brick-bright sm:text-3xl">{member.nickname ?? member.name}</h3>
        <p className="mt-1.5 text-xs uppercase tracking-[0.16em] text-silver-400">
          {member.nickname ? member.name : null}
          {member.nickname && (showPosition || member.joinedYear) ? " · " : null}
          {showPosition ? member.position : null}
          {showPosition && member.joinedYear ? " · " : null}
          {member.joinedYear ? `Sejak ${member.joinedYear}` : null}
        </p>
        {member.funFact ? (
          <p className="mt-2 font-serif text-lg italic leading-snug text-brick-bright">&ldquo;{member.funFact}&rdquo;</p>
        ) : null}
        {member.bio ? <p className="mt-2 text-sm leading-relaxed text-silver-300">{member.bio}</p> : null}
        {member.socials.length > 0 ? <SocialLinks socials={member.socials} className="mt-3" /> : null}
      </div>
    </article>
  );
}
