"use client";

import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useRef } from "react";

function Word({ children, progress, range, accent }: { children: string; progress: MotionValue<number>; range: [number, number]; accent: boolean }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <motion.span style={{ opacity }} className={accent ? "text-brick-bright" : undefined}>
      {children}{" "}
    </motion.span>
  );
}

/**
 * Kalimat besar yang "menyala" kata per kata mengikuti scroll.
 * `accentFrom` = indeks kata pertama yang diberi warna oranye.
 */
export default function ScrollWords({
  text,
  accentFrom,
  className,
  id,
}: {
  text: string;
  accentFrom?: number;
  className?: string;
  id?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 45%"] });
  const words = text.split(" ");

  return (
    <h2 ref={ref} id={id} className={className} aria-label={text}>
      <span aria-hidden>
        {words.map((word, index) => (
          <Word
            key={`${word}-${index}`}
            progress={scrollYProgress}
            range={[index / words.length, (index + 1) / words.length]}
            accent={accentFrom !== undefined && index >= accentFrom}
          >
            {word}
          </Word>
        ))}
      </span>
    </h2>
  );
}
