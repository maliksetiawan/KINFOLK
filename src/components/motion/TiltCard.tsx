"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import type { PointerEvent, ReactNode } from "react";
import { cn } from "@/lib/format";

interface TiltCardProps {
  children: ReactNode;
  /** Sertakan radius (mis. `rounded-3xl`) agar spotlight mengikuti sudut kartu. */
  className?: string;
  /** Kemiringan maksimum dalam derajat. */
  maxTilt?: number;
}

const spring = { stiffness: 220, damping: 22, mass: 0.6 };

/**
 * Kartu yang sedikit miring (3D) mengikuti kursor, dengan spotlight silver
 * di posisi kursor. Hanya aktif untuk mouse — tidak di layar sentuh — dan
 * mati bila pengguna memilih "reduce motion".
 */
export default function TiltCard({ children, className, maxTilt = 7 }: TiltCardProps) {
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);
  const glow = useSpring(0, { stiffness: 200, damping: 30 });

  const rotateX = useSpring(useTransform(pointerY, [0, 1], [maxTilt, -maxTilt]), spring);
  const rotateY = useSpring(useTransform(pointerX, [0, 1], [-maxTilt, maxTilt]), spring);
  const spotX = useTransform(pointerX, (value) => `${value * 100}%`);
  const spotY = useTransform(pointerY, (value) => `${value * 100}%`);
  const spotlight = useMotionTemplate`radial-gradient(420px circle at ${spotX} ${spotY}, rgba(255,255,255,0.13), transparent 60%)`;

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width);
    pointerY.set((event.clientY - rect.top) / rect.height);
    glow.set(1);
  };

  const handlePointerLeave = () => {
    pointerX.set(0.5);
    pointerY.set(0.5);
    glow.set(0);
  };

  return (
    <motion.div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      // Style selalu sama di server & browser (hindari hydration mismatch); dengan
      // "reduce motion" kartu tetap diam karena handlePointerMove tidak menggerakkannya.
      style={{ rotateX, rotateY, transformPerspective: 1000 }}
      className={cn("relative h-full", className)}
    >
      {children}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
        style={{ background: spotlight, opacity: glow }}
      />
    </motion.div>
  );
}
