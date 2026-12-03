"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, useSyncExternalStore } from "react";
import logoAlpha from "@/assets/og/kinfolk-logo-alpha.png";

const STORAGE_KEY = "kinfolk-intro-seen";
const DURATION_MS = 1700;

function subscribe(): () => void {
  return () => {};
}

/** true jika intro perlu tampil (kunjungan pertama & tidak memilih "reduce motion"). */
function shouldShow(): boolean {
  try {
    return (
      localStorage.getItem(STORAGE_KEY) !== "1" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}

/**
 * Intro singkat di kunjungan pertama: logo KINFOLK berkilau di atas tirai navy,
 * lalu tirai terangkat. Hanya sekali per perangkat dan bisa dilewati dengan klik.
 */
export default function IntroSplash() {
  const firstVisit = useSyncExternalStore(subscribe, shouldShow, () => false);
  const [done, setDone] = useState(false);
  const visible = firstVisit && !done;

  useEffect(() => {
    if (!firstVisit) return;
    localStorage.setItem(STORAGE_KEY, "1");
    const timer = window.setTimeout(() => setDone(true), DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [firstVisit]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="intro"
          role="presentation"
          onClick={() => setDone(true)}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-ink-950"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, y: "-8%", transition: { duration: 0.7, ease: [0.76, 0, 0.24, 1] } }}
        >
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-[40rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-azure-500/30 blur-[100px]" aria-hidden />
          <motion.div
            className="relative w-[min(80vw,560px)]"
            initial={{ opacity: 0, scale: 0.8, filter: "blur(12px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease: [0.34, 1.56, 0.64, 1] }}
          >
            {/* Logo versi transparan: animasi blur membuat mix-blend-screen tidak bekerja. */}
            <Image src={logoAlpha} alt="KINFOLK" priority sizes="560px" className="h-auto w-full" />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
