"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import MemberPhoto from "@/components/MemberPhoto";
import { memberLabel, memberSlug, type Member } from "@/data/kinfolk-data";

/** Urutan acak tetap (seeded) supaya giliran tidak berurutan sesuai daftar. */
function seededOrder(length: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  let seed = 52;
  for (let i = length - 1; i > 0; i -= 1) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

/** Lama satu giliran sorotan. */
const SLOT_MS = 10 * 60 * 1000;

function subscribeEverySecond(callback: () => void): () => void {
  const timer = window.setInterval(callback, 1000);
  return () => window.clearInterval(timer);
}

/** Detik saat ini (berubah tiap detik) — dibaca di browser; saat render server bernilai 0. */
function useNowSeconds(): number {
  return useSyncExternalStore(subscribeEverySecond, () => Math.floor(Date.now() / 1000), () => 0);
}

/** Sorotan bergilir: satu anggota tampil setiap 10 menit, sama untuk semua pengunjung. */
export default function KinOfTheDay({ members }: { members: Member[] }) {
  const nowSeconds = useNowSeconds();
  const order = useMemo(() => seededOrder(members.length), [members.length]);
  const slot = Math.floor((nowSeconds * 1000) / SLOT_MS);
  const member = nowSeconds > 0 && members.length > 0 ? members[order[slot % members.length] ?? 0] : undefined;
  const remaining = Math.max(0, Math.ceil(((slot + 1) * SLOT_MS) / 1000) - nowSeconds);
  const countdown = member
    ? `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`
    : "";

  return (
    <section className="relative border-t border-silver-100/15 px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="kotd-title">
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
        <div>
          <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">
            <span className="h-px w-6 bg-brick-bright" aria-hidden />
            Giliran tampil
          </p>
          <h2 id="kotd-title" className="mt-4 font-display text-5xl leading-[0.92] text-silver-50 sm:text-6xl">
            Lagi disorot
          </h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-silver-300 sm:text-lg">
            Tiap 10 menit gantian satu orang yang nongol di sini. Semua pengunjung lihat orang yang sama — jadi kalau
            kamu yang muncul, screenshot.
          </p>

          <AnimatePresence mode="wait">
            {member ? (
              <motion.div
                key={member.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }}
                className="mt-8"
              >
                <p className="font-display text-6xl leading-none text-silver-50 sm:text-7xl">{member.nickname ?? member.name}</p>
                <p className="mt-2 text-xs uppercase tracking-[0.2em] text-silver-400">
                  {member.nickname ? `${member.name} · ` : null}
                  {memberLabel(member)}
                </p>
                {member.funFact ? (
                  <p className="mt-3 font-serif text-xl italic text-brick-bright">&ldquo;{member.funFact}&rdquo;</p>
                ) : null}
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Link
                    href={`/anggota/${memberSlug(member)}`}
                    className="group inline-flex items-center gap-2 border-b border-silver-50/40 pb-1 text-sm font-semibold uppercase tracking-[0.16em] text-silver-50 transition-colors hover:border-brick-bright hover:text-brick-bright"
                  >
                    Profil {member.nickname ?? member.name}
                    <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                  {countdown ? (
                    <span className="text-[11px] uppercase tracking-[0.18em] text-silver-500">
                      Ganti dalam <span className="tabular-nums text-silver-200">{countdown}</span>
                    </span>
                  ) : null}
                </div>
              </motion.div>
            ) : (
              <div className="mt-8 h-[136px]" aria-hidden />
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto w-full max-w-xs">
          <div className="rotate-[1.5deg] bg-paper p-3 pb-12 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)]">
            <div className="relative aspect-[3/4] overflow-hidden bg-ink-800">
              <AnimatePresence mode="wait">
                {member ? (
                  <motion.div
                    key={member.id}
                    className="absolute inset-0"
                    initial={{ opacity: 0, scale: 1.08 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <MemberPhoto member={member} sizes="320px" />
                                      </motion.div>
                ) : (
                  <div className="absolute inset-0 animate-pulse bg-white/[0.03]" aria-hidden />
                )}
              </AnimatePresence>
            </div>
            {/* Tulisan tangan ala foto polaroid */}
            <p className="mt-3 text-center font-serif text-xl italic text-coal">
              {member ? (member.nickname ?? member.name) : "…"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
