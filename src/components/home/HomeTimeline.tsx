"use client";

import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import type { TimelineEvent } from "@/data/kinfolk-data";

const frame = (index: number) => String(index + 1).padStart(2, "0");

/**
 * Linimasa Beranda yang "menempel": di desktop, scroll ke bawah menggeser kartu era ke samping
 * (pinned horizontal scroll) dengan garis progres oranye. Di HP jadi geser horizontal biasa.
 */
export default function HomeTimeline({ events }: { events: TimelineEvent[] }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  const [distance, setDistance] = useState(0);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setDistance(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  const x = useTransform(smooth, [0, 1], [0, -distance]);

  const cards = events.map((event, index) => (
    <li
      key={event.id}
      className="group relative flex w-[80vw] max-w-[380px] shrink-0 snap-start flex-col border-r border-silver-100/15 px-6 py-8 sm:px-8 lg:h-[62vh] lg:w-[30vw] lg:max-w-none lg:justify-between lg:py-10"
    >
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-silver-500">
        <span>{event.era}</span>
        <span className="tabular-nums">№ {frame(index)}</span>
      </div>
      <div>
        <p
          className={`mt-6 font-display leading-none whitespace-nowrap text-silver-50 transition-colors group-hover:text-brick-bright lg:leading-[0.85] ${
            event.year.length > 4 ? "text-5xl lg:text-7xl" : "text-7xl lg:text-[9rem]"
          }`}
        >
          {event.year}
        </p>
        <h3 className="mt-5 font-serif text-2xl italic leading-snug text-silver-100 lg:text-3xl">{event.title}</h3>
        <p className="mt-3 line-clamp-4 max-w-md text-sm leading-relaxed text-silver-400">{event.description}</p>
      </div>
    </li>
  ));

  return (
    <>
      {/* HP & tablet: geser biasa */}
      <ol
        className="no-scrollbar track-inset flex snap-x snap-mandatory overflow-x-auto border-y border-silver-100/15 lg:hidden"
        aria-label="Linimasa singkat KINFOLK"
      >
        {cards}
      </ol>

      {/* Desktop: menempel & bergeser mengikuti scroll */}
      <div ref={sectionRef} className="relative hidden lg:block" style={{ height: `calc(100vh + ${distance}px)` }}>
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
          <motion.ol
            ref={trackRef}
            style={{ x }}
            className="flex w-max border-y border-silver-100/15 pl-[max(2rem,calc((100vw-72rem)/2))] will-change-transform"
            aria-label="Linimasa KINFOLK"
          >
            {cards}
            <li className="w-[20vw] shrink-0" aria-hidden />
          </motion.ol>
          <div className="mx-auto mt-8 h-[2px] w-full max-w-6xl bg-silver-100/12 px-0">
            <motion.div style={{ scaleX: smooth }} className="h-full origin-left bg-brick-bright" />
          </div>
        </div>
      </div>
    </>
  );
}
