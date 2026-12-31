"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

export interface HeroPoster {
  src: string;
  alt: string;
  position?: string;
  /** Posisi crop khusus layar HP (opsional). */
  mobilePosition?: string;
  /** Tujuan saat poster diklik (mis. "/anggota#boys"). Kosong = tidak bisa diklik. */
  href?: `/anggota#${string}`;
  label: string;
  count: number;
}

const ease = [0.76, 0, 0.24, 1] as const;

/**
 * Latar hero: tiga poster The Kinfolk berjejer selebar layar, gaya akordeon —
 * poster yang disorot melebar, yang lain meredup. Saat halaman dibuka, poster tersingkap
 * dari bawah satu per satu. Hanya transform/opacity/clip-path + flex-grow 3 elemen: tetap ringan.
 */
export default function HeroPhoto({ posters }: { posters: HeroPoster[] }) {
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 800], [0, reduceMotion ? 0 : 140]);

  return (
    <motion.div style={{ y }} className="group/hero absolute inset-0 flex gap-px bg-ink-950 will-change-transform">
      {posters.map((poster, index) => {
        const body = (
          <>
            <Image
              src={poster.src}
              alt={poster.alt}
              fill
              priority={index === 1}
              sizes="50vw"
              className="object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/col:scale-[1.04]"
              style={{ objectPosition: poster.position ?? "50% 30%" }}
            />
            {/* Poster lain meredup saat salah satu disorot */}
            <span
              className="pointer-events-none absolute inset-0 bg-ink-950 opacity-0 transition-opacity duration-500 group-hover/hero:opacity-55 group-hover/col:opacity-0!"
              aria-hidden
            />
            {/* Label kecil pojok kanan atas */}
            <span className="pointer-events-none absolute right-4 top-4 flex items-center gap-2 bg-ink-950/80 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50 opacity-0 transition duration-500 group-hover/col:opacity-100">
              <span className="tabular-nums text-brick-bright">№ {String(index + 1).padStart(2, "0")}</span>
              {poster.label} · {poster.count} orang
              {poster.href ? <ArrowUpRight className="size-3.5" aria-hidden /> : null}
            </span>
          </>
        );

        return (
          <motion.div
            key={poster.src}
            className="group/col relative grow basis-0 overflow-hidden transition-[flex-grow] duration-700 ease-[cubic-bezier(0.76,0,0.24,1)] hover:grow-[1.7]"
            initial={reduceMotion ? false : { clipPath: "inset(100% 0% 0% 0%)" }}
            animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
            transition={{ duration: 1.1, delay: 0.1 + index * 0.12, ease }}
          >
            {poster.href ? (
              <Link href={poster.href} aria-label={`Lihat ${poster.label}`} className="absolute inset-0 block" data-cursor="Lihat">
                {body}
              </Link>
            ) : (
              body
            )}
          </motion.div>
        );
      })}
    </motion.div>
  );
}
