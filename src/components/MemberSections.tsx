"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Search, UserX, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import MemberCard from "@/components/MemberCard";
import TiltCard from "@/components/motion/TiltCard";
import SectionHeading from "@/components/SectionHeading";
import { memberSlug, type Member, type MemberGroupSection } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

type GroupFilter = "semua" | MemberGroupSection["id"];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

function matches(member: Member, needle: string): boolean {
  if (!needle) return true;
  return (
    normalize(member.name).includes(needle) ||
    (member.nickname !== undefined && normalize(member.nickname).includes(needle))
  );
}

interface MemberSectionsProps {
  groups: MemberGroupSection[];
}

/**
 * Halaman Anggota: pencarian + tab filter di atas, lalu satu section per
 * kelompok (Ministers / Boys / Girls) dengan poster grup yang menempel (sticky)
 * di sisi kiri pada desktop.
 */
export default function MemberSections({ groups }: MemberSectionsProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<GroupFilter>("semua");
  const deferredQuery = useDeferredValue(query);
  const needle = normalize(deferredQuery);

  const totalMembers = useMemo(() => groups.reduce((sum, group) => sum + group.members.length, 0), [groups]);

  const visibleGroups = useMemo(
    () =>
      groups
        .filter((group) => activeFilter === "semua" || group.id === activeFilter)
        .map((group) => ({ ...group, members: group.members.filter((member) => matches(member, needle)) }))
        .filter((group) => group.members.length > 0),
    [groups, activeFilter, needle],
  );

  const resultCount = visibleGroups.reduce((sum, group) => sum + group.members.length, 0);
  const filters: Array<{ id: GroupFilter; label: string; count: number }> = [
    { id: "semua", label: "Semua", count: totalMembers },
    ...groups.map((group) => ({ id: group.id, label: group.label, count: group.members.length })),
  ];

  return (
    <div>
      {/* --------------------------------------------- Pencarian & filter */}
      <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-silver-500"
            aria-hidden
          />
          <label htmlFor="member-search" className="sr-only">
            Cari anggota berdasarkan nama
          </label>
          <input
            id="member-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama anggota…"
            autoComplete="off"
            className="w-full rounded-full border border-white/10 bg-white/[0.04] py-3 pl-11 pr-11 text-sm text-silver-100 placeholder:text-silver-500 transition focus:border-white/35 focus:bg-white/[0.06] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-silver-500 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Filter kelompok anggota"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {filters.map((filter) => {
            const active = filter.id === activeFilter;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(filter.id)}
                className={cn(
                  "relative shrink-0 rounded-full px-4 py-2 text-sm transition-colors",
                  active
                    ? "text-ink-950"
                    : "border border-white/10 text-silver-400 hover:border-white/25 hover:text-white",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="member-group-pill"
                    className="absolute inset-0 rounded-full bg-linear-to-b from-white to-silver-300"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    aria-hidden
                  />
                ) : null}
                <span className="relative flex items-center gap-2 font-medium">
                  {filter.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px]",
                      active ? "bg-ink-950/10" : "bg-white/10 text-silver-300",
                    )}
                  >
                    {filter.count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mx-auto mt-4 max-w-6xl text-sm text-silver-500" aria-live="polite">
        Menampilkan {resultCount} dari {totalMembers} anggota
      </p>

      {/* ------------------------------------------------- Section grup */}
      <div className="mt-6 space-y-24 sm:space-y-32">
        {visibleGroups.map((group) => (
          <section
            key={group.id}
            id={group.id}
            aria-labelledby={`${group.id}-title`}
            className="relative mx-auto max-w-6xl scroll-mt-28 pt-12"
          >
            <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
            <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
              {/* Poster + judul (sticky di desktop) */}
              <div className="lg:sticky lg:top-28 lg:self-start">
                <SectionHeading
                  align="left"
                  eyebrow={group.eyebrow}
                  title={<span id={`${group.id}-title`}>{group.title}</span>}
                  description={group.description}
                />
                <div className="mt-8 flex justify-center lg:justify-start">
                  <TiltCard className="w-fit rounded-3xl" maxTilt={5}>
                    <div className="overflow-hidden rounded-3xl border border-white/15 shadow-[0_30px_80px_-30px_rgba(74,108,247,0.45)]">
                      <Image
                        src={group.poster.src}
                        alt={group.poster.alt}
                        width={group.poster.width}
                        height={group.poster.height}
                        sizes="(min-width: 1024px) 460px, 90vw"
                        className="block h-auto max-h-[70svh] w-auto max-w-full lg:max-h-[calc(100svh-27rem)]"
                      />
                    </div>
                  </TiltCard>
                </div>
              </div>

              {/* Kartu anggota */}
              <motion.ul layout className="grid grid-cols-2 gap-3 self-start sm:gap-5">
                <AnimatePresence mode="popLayout" initial={false}>
                  {group.members.map((member, index) => (
                    <motion.li
                      key={member.id}
                      layout
                      initial={{ opacity: 0, y: 24 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      viewport={{ once: true, margin: "-60px" }}
                      transition={{ duration: 0.5, delay: (index % 2) * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <TiltCard className="rounded-2xl sm:rounded-3xl">
                        <Link
                          href={`/anggota/${memberSlug(member)}`}
                          aria-label={`Lihat profil ${member.name}`}
                          className="block rounded-2xl sm:rounded-3xl"
                        >
                          <MemberCard member={member} sizes="(min-width: 1024px) 320px, 50vw" />
                        </Link>
                      </TiltCard>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            </div>
          </section>
        ))}
      </div>

      {visibleGroups.length === 0 ? (
        <div className="surface mx-auto mt-10 flex max-w-xl flex-col items-center rounded-3xl px-6 py-14 text-center">
          <UserX className="size-8 text-silver-500" aria-hidden />
          <p className="mt-4 font-display text-lg text-silver-200">Anggota tidak ditemukan</p>
          <p className="mt-1 text-sm text-silver-500">Coba kata kunci lain atau ubah filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveFilter("semua");
            }}
            className="mt-6 rounded-full border border-white/15 px-5 py-2 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
          >
            Reset pencarian
          </button>
        </div>
      ) : null}
    </div>
  );
}
