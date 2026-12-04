"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import type { ReactNode } from "react";

interface HeroParallaxProps {
  children: ReactNode;
  className?: string;
}

/**
 * Isi hero bergerak lebih lambat, mengecil, dan memudar saat halaman di-scroll.
 *
 * `mix-blend-screen` dipasang di sini karena transform/opacity membuat stacking
 * context baru; tanpa ini latar hitam logo akan terlihat ketika hero memudar.
 */
export default function HeroParallax({ children, className }: HeroParallaxProps) {
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  // Dengan "reduce motion" rentangnya datar (tidak bergerak). Style selalu dipasang
  // agar HTML server & browser sama (hindari hydration mismatch).
  const y = useTransform(scrollY, [0, 700], [0, reduceMotion ? 0 : 140]);
  const scale = useTransform(scrollY, [0, 700], [1, reduceMotion ? 1 : 0.93]);
  const opacity = useTransform(scrollY, [0, 550], [1, reduceMotion ? 1 : 0]);

  return (
    <motion.div
      style={{ y, scale, opacity }}
      className={`mix-blend-screen ${className ?? ""}`}
    >
      {children}
    </motion.div>
  );
}
