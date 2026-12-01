"use client";

import { motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";

// Muatan pertama tidak diberi tirai agar konten langsung tampil (penting untuk
// SEO & kecepatan). Tirai hanya muncul saat berpindah halaman di sisi klien.
let hasNavigated = false;

/**
 * Transisi antar halaman: tirai hitam tipis yang memudar di atas konten.
 * Sengaja tidak membungkus `children` dengan transform/opacity agar efek
 * mix-blend logo di halaman tetap bekerja.
 */
export default function Template({ children }: { children: ReactNode }) {
  const [showCurtain] = useState(() => hasNavigated);

  useEffect(() => {
    hasNavigated = true;
  }, []);

  return (
    <>
      {showCurtain ? (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-40 bg-ink-950"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
      {children}
    </>
  );
}
