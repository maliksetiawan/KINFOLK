"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import BgDotSpotlight from "./bg/BgDotSpotlight";

/**
 * Latar seluruh website: navy gelap dengan cahaya "aurora" biru–ungu yang
 * bergeser sangat pelan, pola titik yang menyala di sekitar kursor/jari,
 * butiran film halus, dan vignette. Saat halaman di-scroll cahaya aurora ikut
 * bergeser sedikit (parallax). Diam bila pengguna memilih "reduce motion".
 */
export default function AuroraBackground() {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const y = useTransform(scrollYProgress, [0, 1], ["0vh", reduceMotion ? "0vh" : "-18vh"]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-linear-to-b from-ink-900 via-ink-950 to-[#071029]" />
      <motion.div className="absolute inset-x-0 -top-[10vh] -bottom-[25vh]" style={{ y }}>
        <div className="aurora-blob aurora-blob-1" />
        <div className="aurora-blob aurora-blob-2" />
        <div className="aurora-blob aurora-blob-3" />
        <div className="aurora-blob aurora-blob-4" />
      </motion.div>
      <BgDotSpotlight />
      <div className="aurora-grain" />
      <div className="aurora-vignette" />
    </div>
  );
}
