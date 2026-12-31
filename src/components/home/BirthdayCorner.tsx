"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Cake } from "lucide-react";
import MemberPhoto from "@/components/MemberPhoto";
import { memberSlug, type Member } from "@/data/kinfolk-data";
import { useToday } from "@/lib/today";

/**
 * Pojok Ulang Tahun: muncul otomatis di Beranda saat ada anggota yang berulang tahun
 * hari ini (field `birthday: "MM-DD"` di data anggota). Tidak tampil bila tidak ada.
 */
export default function BirthdayCorner({ members }: { members: Member[] }) {
  const today = useToday();
  const monthDay = today.slice(5);
  const celebrants = monthDay ? members.filter((member) => member.birthday === monthDay) : [];
  if (celebrants.length === 0) return null;

  const names = celebrants.map((member) => member.name);
  const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names[0];

  return (
    <section className="px-5 pt-8 sm:px-8" aria-label="Ulang tahun hari ini">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: [0.34, 1.56, 0.64, 1] }}
        className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 overflow-hidden bg-paper px-6 py-7 text-center text-coal sm:flex-row sm:text-left"
      >
        <div className="relative flex -space-x-4">
          {celebrants.slice(0, 3).map((member) => (
            <Link
              key={member.id}
              href={`/anggota/${memberSlug(member)}`}
              className="relative size-16 overflow-hidden rounded-full border-2 border-paper bg-ink-800"
              aria-label={`Profil ${member.name}`}
            >
              <MemberPhoto member={member} sizes="64px" />
            </Link>
          ))}
        </div>
        <div className="relative flex-1">
          <p className="flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick sm:justify-start">
            <Cake className="size-4" aria-hidden />
            Pojok Ulang Tahun
          </p>
          <p className="mt-2 font-display text-4xl leading-none">HBD, {joined}!</p>
          <p className="mt-2 text-sm text-coal/75">Panjang umur, sehat terus, traktirannya ditunggu di grup.</p>
        </div>
      </motion.div>
    </section>
  );
}
