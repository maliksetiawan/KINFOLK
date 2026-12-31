"use client";

import { motion, useReducedMotion } from "framer-motion";

/** Judul hero: tiap huruf naik dari balik garis satu per satu (mask reveal). */
export default function HeroTitle({ text, className }: { text: string; className?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <h1 id="hero-title" className={className} aria-label={text}>
      <span className="flex overflow-hidden pb-[0.04em]" aria-hidden>
        {[...text].map((char, index) => (
          <motion.span
            key={`${char}-${index}`}
            className="inline-block"
            initial={reduceMotion ? false : { y: "105%" }}
            animate={{ y: "0%" }}
            transition={{ duration: 0.9, delay: 0.45 + index * 0.05, ease: [0.22, 1, 0.36, 1] }}
          >
            {char}
          </motion.span>
        ))}
      </span>
    </h1>
  );
}
