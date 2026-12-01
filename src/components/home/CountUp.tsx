"use client";

import { animate, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

interface CountUpProps {
  /** Nilai seperti "320+", "3+", atau "9". Teks tanpa angka di depan ditampilkan apa adanya. */
  value: string;
}

function parse(value: string): { target: number; suffix: string } | null {
  const match = /^(\d+)(.*)$/.exec(value);
  if (!match) return null;
  return { target: Number(match[1]), suffix: match[2] ?? "" };
}

/** Angka yang menghitung naik saat pertama kali terlihat di layar. */
export default function CountUp({ value }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduceMotion = useReducedMotion();
  const parsed = parse(value);

  useEffect(() => {
    const element = ref.current;
    const numeric = parse(value);
    if (!inView || !element || !numeric) return;

    if (reduceMotion) {
      element.textContent = value;
      return;
    }

    const controls = animate(0, numeric.target, {
      duration: 1.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        element.textContent = `${Math.round(latest)}${numeric.suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, reduceMotion, value]);

  return (
    <span ref={ref} aria-label={value}>
      {parsed ? `0${parsed.suffix}` : value}
    </span>
  );
}
