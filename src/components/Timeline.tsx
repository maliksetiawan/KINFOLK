"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { useRef } from "react";
import type { TimelineEvent } from "@/data/kinfolk-data";

interface TimelineProps {
  events: TimelineEvent[];
}

const easeOut = [0.22, 1, 0.36, 1] as const;

/**
 * Linimasa gaya halaman majalah: tiap era satu baris — tahun raksasa di kiri, cerita di kanan,
 * dipisah garis tipis. Garis oranye di kiri terisi mengikuti scroll.
 */
export default function Timeline({ events }: TimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ["start 75%", "end 55%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });

  return (
    <div ref={containerRef} className="relative mx-auto max-w-6xl">
      <div className="absolute bottom-0 left-0 top-0 w-px bg-silver-100/12" aria-hidden />
      <motion.div style={{ scaleY: progress }} className="absolute bottom-0 left-0 top-0 w-[2px] origin-top bg-brick-bright" aria-hidden />

      <ol className="relative border-t border-silver-100/15">
        {events.map((event, index) => (
          <motion.li
            key={event.id}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.7, ease: easeOut }}
            className="group grid gap-6 border-b border-silver-100/15 py-10 pl-6 sm:pl-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-12 md:py-14"
          >
            <div>
              <p className="flex items-center gap-4 text-[11px] uppercase tracking-[0.22em] text-silver-500">
                <span className="tabular-nums text-brick-bright">№ {String(index + 1).padStart(2, "0")}</span>
                {event.era}
              </p>
              <p className="mt-3 font-display text-8xl leading-[0.85] text-silver-50 transition-colors duration-500 group-hover:text-brick-bright sm:text-9xl">
                {event.year}
              </p>
            </div>

            <article>
              <h2 className="font-serif text-3xl italic leading-tight text-silver-50 sm:text-4xl">{event.title}</h2>
              <p className="mt-4 text-base leading-relaxed text-silver-300">{event.description}</p>
              {event.highlights.length > 0 ? (
                <ul className="mt-6 grid gap-x-6 sm:grid-cols-2">
                  {event.highlights.map((highlight) => (
                    <li key={highlight} className="flex gap-3 border-t border-silver-100/10 py-2.5 text-sm text-silver-300">
                      <span className="mt-2 size-1.5 shrink-0 rotate-45 bg-brick-bright" aria-hidden />
                      {highlight}
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
