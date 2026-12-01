import { CalendarDays } from "lucide-react";
import MemberPhoto from "@/components/MemberPhoto";
import RoleBadge from "@/components/RoleBadge";
import { SocialLinks } from "@/components/SocialIcon";
import { memberLabel, type Member } from "@/data/kinfolk-data";

interface MemberCardProps {
  member: Member;
  sizes?: string;
}

/** Kartu portrait untuk Minister maupun Anggota KINFOLK. */
export default function MemberCard({ member, sizes }: MemberCardProps) {
  const showPosition = member.position !== member.role;

  return (
    <article className="surface group relative overflow-hidden rounded-2xl transition hover:border-white/30 sm:rounded-3xl">
      <div className="relative aspect-[3/4] overflow-hidden bg-ink-800">
        <MemberPhoto
          member={member}
          sizes={sizes}
          className="grayscale-[35%] duration-700 group-hover:scale-[1.04] group-hover:grayscale-0"
        />
        <div
          className="absolute inset-0 bg-linear-to-t from-ink-950 via-ink-950/30 to-transparent"
          aria-hidden
        />
        {/* Latar gelap agar badge tetap terbaca di atas foto yang terang. */}
        <span className="absolute left-3 top-3 rounded-full bg-ink-950/75 backdrop-blur sm:left-4 sm:top-4">
          {member.role === "Member" ? (
            <span className="inline-flex items-center rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-100 sm:text-[11px]">
              {memberLabel(member)}
            </span>
          ) : (
            <RoleBadge role={member.role} />
          )}
        </span>

        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
          <h3 className="font-display text-lg font-semibold leading-tight text-chrome sm:text-2xl">{member.name}</h3>
          {member.nickname ? (
            <p className="text-sm text-silver-400">&ldquo;{member.nickname}&rdquo;</p>
          ) : null}
          {showPosition ? (
            <p className="mt-1 text-sm font-medium tracking-wide text-silver-200">{member.position}</p>
          ) : null}
          {member.bio ? (
            <p className="mt-2 text-sm leading-relaxed text-silver-400">{member.bio}</p>
          ) : null}

          {member.joinedYear || member.socials.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              {member.joinedYear ? (
                <span className="flex items-center gap-1.5 text-xs text-silver-400">
                  <CalendarDays className="size-3.5" aria-hidden />
                  Bergabung {member.joinedYear}
                </span>
              ) : null}
              <SocialLinks socials={member.socials} />
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
