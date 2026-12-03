import Image from "next/image";
import Link from "next/link";
import { memberLabel, memberSlug, type Member } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

interface MemberMarqueeProps {
  members: Member[];
  /** Arah gerak: "left" (kanan ke kiri) atau "right" (kiri ke kanan). */
  direction?: "left" | "right";
}

function MemberRow({ members, hidden = false }: { members: Member[]; hidden?: boolean }) {
  return (
    <ul className="flex shrink-0 gap-4 pr-4 sm:gap-5 sm:pr-5" aria-hidden={hidden || undefined}>
      {members.map((member) => {
        const focus = member.avatarFocus;
        return (
          <li
            key={member.id}
            className="group/card relative aspect-[3/4] w-36 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-ink-800 sm:w-48"
          >
            {/* prefetch={false}: marquee berisi 56 link yang terus bergerak — tanpa ini Next.js
                memuat duluan semua halaman profil sekaligus. */}
            <Link
              href={`/anggota/${memberSlug(member)}`}
              prefetch={false}
              tabIndex={hidden ? -1 : undefined}
              aria-label={hidden ? undefined : `Lihat profil ${member.name}`}
              className="absolute inset-0 z-10"
            />
            <Image
              src={member.avatar}
              alt={hidden ? "" : `Foto ${member.name}`}
              fill
              sizes="192px"
              className="object-cover grayscale-[55%] transition duration-700 group-hover/card:scale-105 group-hover/card:grayscale-0"
              style={{ objectPosition: focus ? `${focus.x}% ${focus.y}%` : "50% 30%" }}
            />
            <div
              className="absolute inset-0 bg-linear-to-t from-ink-950/90 via-transparent to-transparent"
              aria-hidden
            />
            <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
              <p className="font-display text-base font-semibold text-silver-50 sm:text-lg">{member.name}</p>
              <p className="text-[10px] uppercase tracking-[0.25em] text-silver-400">{memberLabel(member)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Deretan foto anggota yang berjalan otomatis; berhenti saat disorot. */
export default function MemberMarquee({ members, direction = "left" }: MemberMarqueeProps) {
  if (members.length === 0) return null;

  return (
    <div className="fade-x group overflow-hidden">
      <div
        className={cn(
          "flex w-max group-hover:[animation-play-state:paused]",
          direction === "left" ? "animate-marquee" : "animate-marquee-reverse",
        )}
      >
        <MemberRow members={members} />
        <MemberRow members={members} hidden />
      </div>
    </div>
  );
}
