"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { cn } from "@/lib/format";

/** Garis silver tipis yang terisi mengikuti posisi scroll halaman. */
export default function ScrollProgress({ className }: { className?: string }) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });

  return (
    <motion.div
      aria-hidden
      style={{ scaleX }}
      className={cn(
        "pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left bg-linear-to-r from-white/30 via-white to-white/30 shadow-[0_0_10px_rgba(255,255,255,0.6)]",
        className,
      )}
    />
  );
}
