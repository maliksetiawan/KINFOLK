"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";
import Logo from "@/components/Logo";

const spring = { stiffness: 60, damping: 18, mass: 0.8 };

/**
 * Logo besar di hero: glow silver di belakangnya, kilau cahaya yang menyapu
 * tulisan, dan parallax halus mengikuti mouse (desktop).
 */
export default function HeroLogo() {
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, spring);
  const smoothY = useSpring(pointerY, spring);

  const logoX = useTransform(smoothX, [-1, 1], [-14, 14]);
  const logoY = useTransform(smoothY, [-1, 1], [-10, 10]);
  const glowX = useTransform(smoothX, [-1, 1], [30, -30]);
  const glowY = useTransform(smoothY, [-1, 1], [20, -20]);

  useEffect(() => {
    if (reduceMotion || !window.matchMedia("(pointer: fine)").matches) return;

    const onPointerMove = (event: PointerEvent) => {
      pointerX.set((event.clientX / window.innerWidth) * 2 - 1);
      pointerY.set((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [reduceMotion, pointerX, pointerY]);

  return (
    <div className="relative w-full max-w-3xl">
      {/* Glow silver — bergerak berlawanan arah dengan logo untuk efek kedalaman */}
      <motion.div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={reduceMotion ? undefined : { x: glowX, y: glowY }}
        aria-hidden
      >
        <div className="h-1/2 w-3/4 animate-float-glow rounded-full bg-white/15 blur-[90px]" />
        <div className="absolute h-1/4 w-1/2 rounded-full bg-silver-200/10 blur-[50px]" />
      </motion.div>

      {/* mix-blend-screen di wrapper: transform/opacity animasi membuat stacking
          context baru, jadi blend harus terjadi di level ini. */}
      <motion.div
        className="relative mix-blend-screen"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        style={reduceMotion ? undefined : { x: logoX, y: logoY }}
      >
        <h1 className="sr-only">KINFOLK</h1>
        <Logo variant="hero" priority className="w-full" sizes="(min-width: 768px) 768px, 100vw" />
        <div className="logo-sweep pointer-events-none absolute inset-0" aria-hidden />
      </motion.div>
    </div>
  );
}
