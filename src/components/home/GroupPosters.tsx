import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import TiltCard from "@/components/motion/TiltCard";
import Reveal from "@/components/Reveal";
import type { MemberGroupSection } from "@/data/kinfolk-data";

interface GroupPostersProps {
  groups: MemberGroupSection[];
}

/** Trio poster The Kinfolk (Ministers / Boys / Girls) yang menuju section masing-masing. */
export default function GroupPosters({ groups }: GroupPostersProps) {
  return (
    <ul className="grid gap-5 sm:grid-cols-3">
      {groups.map((group, index) => (
        <li key={group.id}>
          <Reveal delay={index * 0.12} y={40} className="h-full">
            <TiltCard className="rounded-3xl" maxTilt={5}>
              <Link href={`/anggota#${group.id}`} className="group block">
                <div className="relative aspect-[3/4] overflow-hidden rounded-3xl border border-white/15 shadow-[0_30px_80px_-30px_rgba(74,108,247,0.5)] transition duration-500 group-hover:border-white/40">
                  <Image
                    src={group.poster.src}
                    alt={group.poster.alt}
                    fill
                    sizes="(min-width: 640px) 33vw, 100vw"
                    className="object-cover transition duration-700 group-hover:scale-105"
                    style={{ objectPosition: group.poster.cardPosition }}
                  />
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 px-1">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.3em] text-silver-500">{group.eyebrow}</p>
                    <p className="font-display text-xl font-semibold text-silver-50">
                      {group.title}
                      <span className="ml-2 align-middle font-sans text-xs font-normal text-silver-500">
                        {group.members.length} anggota
                      </span>
                    </p>
                  </div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-silver-100 transition duration-500 group-hover:rotate-45 group-hover:bg-white group-hover:text-ink-950">
                    <ArrowUpRight className="size-4" aria-hidden />
                  </span>
                </div>
              </Link>
            </TiltCard>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
