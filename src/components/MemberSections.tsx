"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Search, UserX, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import MemberCard from "@/components/MemberCard";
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
            className="w-full border-0 border-b border-silver-100/20 bg-transparent py-3 pl-11 pr-11 text-base text-silver-100 placeholder:text-silver-500 transition focus:border-brick-bright focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center text-silver-500 transition hover:text-silver-50"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Filter kelompok anggota"
          className="no-scrollbar -mx-5 flex gap-6 overflow-x-auto px-5 sm:mx-0 sm:px-0"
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
                  "relative shrink-0 py-2 text-[13px] uppercase tracking-[0.16em] transition-colors",
                  active ? "text-silver-50" : "text-silver-400 hover:text-silver-50",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="member-group-pill"
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-brick-bright"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    aria-hidden
                  />
                ) : null}
                <span className="relative flex items-center gap-2 font-medium">
                  {filter.label}
                  <span
                    className={cn(
                      "text-[11px] tabular-nums",
                      active ? "text-brick-bright" : "text-silver-500",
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
            <div className="absolute inset-x-0 top-0 h-px bg-silver-100/15" aria-hidden />
            {/* Judul grup selebar penuh: nama besar di kiri, deskripsi + jumlah di kanan */}
            <div className="grid items-end gap-6 border-b border-silver-100/15 pb-8 md:grid-cols-[1.2fr_1fr] md:gap-12">
              <SectionHeading
                eyebrow={`${group.eyebrow} · № ${String(groups.findIndex((item) => item.id === group.id) + 1).padStart(2, "0")}`}
                title={<span id={`${group.id}-title`}>{group.title}</span>}
              />
              <div className="md:pb-1">
                <p className="max-w-md font-serif text-xl italic leading-snug text-silver-300">{group.description}</p>
                <p className="mt-4 text-[11px] uppercase tracking-[0.2em] text-silver-500">
                  <span className="font-display text-3xl tracking-normal text-brick-bright">{group.members.length}</span> orang
                  {needle ? " cocok dengan pencarian" : ""}
                </p>
              </div>
            </div>

            <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
              {/* Poster grup — selebar kolom, menempel (sticky) saat kartu anggota di-scroll */}
              <div className="lg:sticky lg:top-24 lg:self-start">
                <figure className="group/poster">
                  <div className="relative overflow-hidden bg-ink-800">
                    <Image
                      src={group.poster.src}
                      alt={group.poster.alt}
                      width={group.poster.width}
                      height={group.poster.height}
                      sizes="(min-width: 1024px) 480px, 100vw"
                      className="block h-auto max-h-[78svh] w-full object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/poster:scale-[1.03] lg:max-h-[calc(100svh-8rem)]"
                      style={{ objectPosition: group.poster.cardPosition }}
                    />
                  </div>
                  <figcaption className="mt-2 flex justify-between gap-4 text-[10px] uppercase tracking-[0.2em] text-silver-500">
                    <span>Poster resmi · The Kinfolk {group.title}</span>
                    <span className="tabular-nums">{group.members.length} orang</span>
                  </figcaption>
                </figure>
              </div>

              {/* Kartu anggota */}
              <motion.ul layout className="grid grid-cols-2 gap-x-4 gap-y-8 self-start sm:gap-x-6 sm:gap-y-10">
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
                      <Link
                        href={`/anggota/${memberSlug(member)}`}
                        aria-label={`Lihat profil ${member.name}`}
                        data-cursor="Profil"
                        className={cn("block", index % 2 === 1 && "sm:translate-y-10")}
                      >
                        <MemberCard member={member} index={index} sizes="(min-width: 1024px) 320px, 50vw" />
                      </Link>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            </div>
          </section>
        ))}
      </div>

      {visibleGroups.length === 0 ? (
        <div className="mx-auto mt-10 flex max-w-xl flex-col items-center border-y border-silver-100/15 px-6 py-14 text-center">
          <UserX className="size-8 text-silver-500" aria-hidden />
          <p className="mt-4 font-display text-3xl text-silver-100">Nggak ketemu</p>
          <p className="mt-1 text-sm text-silver-500">Coba ketik nama panggilannya, atau ganti filternya.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveFilter("semua");
            }}
            className="mt-6 border border-silver-100/20 px-5 py-2 text-xs uppercase tracking-[0.18em] text-silver-200 transition hover:border-brick-bright hover:text-brick-bright"
          >
            Reset pencarian
          </button>
        </div>
      ) : null}
    </div>
  );
}
