"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { Check } from "lucide-react";
import { useRef } from "react";
import type { TimelineEvent } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

interface TimelineProps {
  events: TimelineEvent[];
}

const easeOut = [0.22, 1, 0.36, 1] as const;

export default function Timeline({ events }: TimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 75%", "end 55%"],
  });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });

  return (
    <div ref={containerRef} className="relative mx-auto max-w-5xl">
      {/* Garis dasar & garis progres yang terisi mengikuti scroll */}
      <div
        className="absolute bottom-0 left-5 top-0 w-px -translate-x-1/2 bg-white/10 md:left-1/2"
        aria-hidden
      />
      <motion.div
        style={{ scaleY: progress }}
        className="absolute bottom-0 left-5 top-0 w-px origin-top -translate-x-1/2 bg-linear-to-b from-white via-silver-300 to-white/40 shadow-[0_0_12px_rgba(255,255,255,0.6)] md:left-1/2"
        aria-hidden
      />

      <ol className="relative space-y-12 md:space-y-20">
      {events.map((event, index) => {
        const isLeft = index % 2 === 0;
        return (
          <li key={event.id} className="relative pl-14 md:grid md:grid-cols-2 md:gap-20 md:pl-0">
            {/* Titik timeline */}
            <motion.span
              initial={{ scale: 0, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true, margin: "-120px" }}
              transition={{ duration: 0.5, ease: easeOut }}
              className="absolute left-5 top-7 z-10 flex size-4 -translate-x-1/2 items-center justify-center rounded-full border border-white/60 bg-ink-950 shadow-[0_0_18px_rgba(255,255,255,0.45)] md:left-1/2"
              aria-hidden
            >
              <span className="size-1.5 rounded-full bg-white" />
            </motion.span>

            {/* Tahun besar di sisi seberang (desktop) */}
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true, margin: "-120px" }}
              transition={{ duration: 0.8, delay: 0.15 }}
              className={cn(
                "hidden pt-3 md:row-start-1 md:block",
                isLeft ? "md:col-start-2 md:text-left" : "md:col-start-1 md:text-right",
              )}
              aria-hidden
            >
              <span className="font-display text-5xl font-semibold text-chrome lg:text-6xl">{event.year}</span>
              <p className="mt-2 text-xs uppercase tracking-[0.3em] text-silver-500">{event.era}</p>
            </motion.div>

            {/* Kartu cerita */}
            <motion.article
              initial={{ opacity: 0, x: isLeft ? -40 : 40, y: 20 }}
              whileInView={{ opacity: 1, x: 0, y: 0 }}
              viewport={{ once: true, margin: "-120px" }}
              transition={{ duration: 0.8, ease: easeOut }}
              className={cn(
                "surface group rounded-2xl p-6 transition-colors hover:border-white/25 sm:p-7 md:row-start-1",
                isLeft ? "md:col-start-1" : "md:col-start-2",
              )}
            >
              <div className="flex flex-wrap items-center gap-3 md:hidden">
                <span className="rounded-full border border-white/20 bg-white/[0.04] px-3 py-1 font-display text-sm font-semibold tracking-widest text-silver-100">
                  {event.year}
                </span>
                <span className="text-xs uppercase tracking-[0.25em] text-silver-500">{event.era}</span>
              </div>
              <h2 className="mt-4 font-display text-xl font-semibold text-silver-100 sm:text-2xl md:mt-0">
                {event.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-silver-400 sm:text-base">{event.description}</p>
              {event.highlights.length > 0 ? (
                <ul className="mt-5 space-y-2 border-t border-white/10 pt-5">
                  {event.highlights.map((highlight) => (
                    <li key={highlight} className="flex items-start gap-2.5 text-sm text-silver-300">
                      <Check className="mt-0.5 size-4 shrink-0 text-silver-100" aria-hidden />
                      {highlight}
                    </li>
                  ))}
                </ul>
              ) : null}
            </motion.article>
          </li>
        );
      })}
      </ol>
    </div>
  );
}
