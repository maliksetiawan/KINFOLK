"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import MemberPhoto from "@/components/MemberPhoto";
import TiltCard from "@/components/motion/TiltCard";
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
    <section className="relative px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="kotd-title">
      <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
      <div
        className="pointer-events-none absolute right-1/4 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full bg-azure-500/20 blur-3xl"
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
        <div>
          <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.35em] text-azure-300">
            <Sparkles className="size-4" aria-hidden />
            Sorotan Keluarga
          </p>
          <h2 id="kotd-title" className="mt-4 font-display text-4xl font-semibold text-chrome sm:text-5xl">
            Sorotan Saat Ini
          </h2>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-silver-400 sm:text-lg">
            Setiap 10 menit, satu anggota mendapat panggungnya sendiri di sini. Tunggu sebentar untuk melihat siapa
            berikutnya!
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
                <p className="font-display text-3xl font-semibold text-silver-50 sm:text-4xl">{member.name}</p>
                <p className="mt-1 text-sm uppercase tracking-[0.25em] text-silver-500">{memberLabel(member)}</p>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Link
                    href={`/anggota/${memberSlug(member)}`}
                    className="group inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-6 py-3 text-sm font-semibold text-ink-950 transition hover:shadow-[0_0_30px_rgba(255,255,255,0.3)]"
                  >
                    Lihat profil {member.name}
                    <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                  {countdown ? (
                    <span className="text-xs text-silver-500">
                      Berganti dalam <span className="font-mono tabular-nums text-silver-300">{countdown}</span>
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
          <TiltCard className="rounded-[2rem]" maxTilt={8}>
            <div className="relative aspect-[3/4] overflow-hidden rounded-[2rem] border border-white/15 bg-ink-800 shadow-[0_40px_100px_-30px_rgba(74,108,247,0.6)]">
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
                    <div className="absolute inset-0 bg-linear-to-t from-ink-950/70 via-transparent to-transparent" aria-hidden />
                  </motion.div>
                ) : (
                  <div className="absolute inset-0 animate-pulse bg-white/[0.03]" aria-hidden />
                )}
              </AnimatePresence>
              <span className="absolute left-4 top-4 z-10 rounded-full border border-azure-300/40 bg-ink-950/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-azure-300 backdrop-blur">
                ✦ Sorotan
              </span>
            </div>
          </TiltCard>
        </div>
      </div>
    </section>
  );
}
