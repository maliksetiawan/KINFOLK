"use client";

import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";
import { useRef } from "react";
import type { Member } from "@/data/kinfolk-data";

/**
 * Strip nama anggota yang berjalan terus — makin cepat & sedikit miring mengikuti kecepatan scroll,
 * arahnya ikut berbalik saat scroll ke atas. Hanya transform: ringan.
 */
export default function NameMarquee({ members }: { members: Member[] }) {
  const reduceMotion = useReducedMotion();
  const baseX = useMotionValue(0);
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 400 });
  const boost = useTransform(velocity, [-2000, 0, 2000], [-5, 0, 5], { clamp: false });
  const skew = useTransform(velocity, [-2500, 0, 2500], [6, 0, -6]);
  const direction = useRef(1);
  // Satu baris = 50% lebar track (track berisi 2 baris kembar) → bungkus di -50%..0.
  const x = useTransform(baseX, (value) => `${((((value % 50) + 50) % 50) - 50).toFixed(3)}%`);

  useAnimationFrame((_, delta) => {
    if (reduceMotion) return;
    const extra = boost.get();
    if (extra < 0) direction.current = -1;
    else if (extra > 0) direction.current = 1;
    const move = direction.current * 1.6 * (delta / 1000) * (1 + Math.abs(extra));
    baseX.set(baseX.get() - move);
  });

  if (members.length === 0) return null;
  const names = members.map((member) => member.nickname ?? member.name.split(" ")[0]);

  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {names.map((name, index) => (
        <li key={`${name}-${index}`} className="flex items-center">
          <span className="px-5 font-display text-4xl leading-none text-silver-100 sm:px-7 sm:text-6xl">{name}</span>
          <span className="size-2 shrink-0 rotate-45 bg-brick-bright sm:size-2.5" aria-hidden />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="relative overflow-hidden border-y border-silver-100/15 py-5 sm:py-7">
      <p className="sr-only">Anggota KINFOLK: {names.join(", ")}</p>
      <motion.div className="flex w-max will-change-transform" style={{ x, skewX: skew }} aria-hidden>
        {row(false)}
        {row(true)}
      </motion.div>
    </div>
  );
}
