import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Reveal from "@/components/Reveal";
import type { MemberGroupSection } from "@/data/kinfolk-data";

interface GroupPostersProps {
  groups: MemberGroupSection[];
}

/** Trio poster The Kinfolk (Ministers / Boys / Girls) yang menuju section masing-masing. */
export default function GroupPosters({ groups }: GroupPostersProps) {
  return (
    <ul className="grid gap-x-5 gap-y-10 sm:grid-cols-3">
      {groups.map((group, index) => (
        <li key={group.id}>
          <Reveal delay={index * 0.12} y={40} className={index === 1 ? "h-full sm:mt-16" : "h-full"}>
              <Link href={`/anggota#${group.id}`} className="group block" data-cursor="Lihat">
                <div className="relative aspect-[3/4] overflow-hidden bg-ink-800">
                  <Image
                    src={group.poster.src}
                    alt={group.poster.alt}
                    fill
                    sizes="(min-width: 640px) 33vw, 100vw"
                    className="object-cover transition duration-700 group-hover:scale-[1.03]"
                    style={{ objectPosition: group.poster.cardPosition }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-b border-silver-100/15 pb-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.24em] text-silver-500">{group.eyebrow} · № {String(index + 1).padStart(2, "0")}</p>
                    <p className="mt-1 font-display text-3xl leading-none text-silver-50 transition-colors group-hover:text-brick-bright">
                      {group.title}
                      <span className="ml-2 align-middle font-sans text-xs normal-case tracking-normal text-silver-500">
                        {group.members.length} orang
                      </span>
                    </p>
                  </div>
                  <span className="flex size-10 shrink-0 items-center justify-center text-silver-300 transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brick-bright">
                    <ArrowUpRight className="size-4" aria-hidden />
                  </span>
                </div>
              </Link>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
