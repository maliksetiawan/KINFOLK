"use client";

import { motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";

// Muatan pertama tidak diberi tirai agar konten langsung tampil (penting untuk
// SEO & kecepatan). Tirai hanya muncul saat berpindah halaman di sisi klien.
let hasNavigated = false;

/**
 * Transisi antar halaman: panel oranye bata yang tersibak ke atas (seperti ganti halaman majalah),
 * disusul tirai gelap yang memudar. Hanya transform/opacity — ringan di 60 FPS.
 * Sengaja tidak membungkus `children` dengan transform agar posisi fixed/sticky di halaman tetap normal.
 */
export default function Template({ children }: { children: ReactNode }) {
  const [showCurtain] = useState(() => hasNavigated);

  useEffect(() => {
    hasNavigated = true;
  }, []);

  return (
    <>
      {showCurtain ? (
        <>
          <motion.div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-40 bg-ink-950"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.45, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-40 origin-top bg-brick"
            initial={{ scaleY: 1 }}
            animate={{ scaleY: 0 }}
            transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
          />
        </>
      ) : null}
      {children}
    </>
  );
}
