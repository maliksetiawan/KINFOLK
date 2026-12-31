"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { HeroPoster } from "@/components/home/HeroPhoto";
import { cn } from "@/lib/format";

const SLIDE_MS = 3800;

/**
 * Hero versi HP: tiga poster bergantian otomatis ala Story (bar progres di atas),
 * ketuk sisi kiri/kanan untuk mundur/maju. Poster tidak tertutup teks — teks ada di bawahnya.
 */
export default function HeroPosterStory({ posters }: { posters: HeroPoster[] }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % posters.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [active, posters.length]);

  const current = posters[active];

  return (
    <div className="relative h-full overflow-hidden bg-ink-800">
      {posters.map((poster, index) => (
        <Image
          key={poster.src}
          src={poster.src}
          alt={index === active ? poster.alt : ""}
          fill
          priority={index === 0}
          sizes="100vw"
          className={cn(
            "object-cover transition-[opacity,transform] duration-700 ease-out",
            index === active ? "scale-100 opacity-100" : "scale-[1.06] opacity-0",
          )}
          style={{ objectPosition: poster.mobilePosition ?? poster.position ?? "50% 30%" }}
        />
      ))}

      {/* Bar progres ala Story */}
      <div className="absolute inset-x-3 top-3 z-10 flex gap-1.5" aria-hidden>
        {posters.map((poster, index) => (
          <span key={poster.src} className="h-[3px] flex-1 overflow-hidden bg-silver-50/30">
            <span
              key={index === active ? `run-${active}` : "idle"}
              className={cn(
                "block h-full origin-left bg-silver-50",
                index < active ? "scale-x-100" : index === active ? "animate-[story_linear_forwards]" : "scale-x-0",
              )}
              style={index === active ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
            />
          </span>
        ))}
      </div>

      {/* Area ketuk kiri/kanan */}
      <button
        type="button"
        aria-label="Poster sebelumnya"
        onClick={() => setActive((index) => (index - 1 + posters.length) % posters.length)}
        className="absolute inset-y-0 left-0 z-10 w-1/3"
      />
      <button
        type="button"
        aria-label="Poster berikutnya"
        onClick={() => setActive((index) => (index + 1) % posters.length)}
        className="absolute inset-y-0 right-0 z-10 w-1/3"
      />

      {current?.href ? (
        <Link
          href={current.href}
          className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap bg-ink-950/85 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-50"
        >
          <span className="tabular-nums text-brick-bright">№ {String(active + 1).padStart(2, "0")}</span> {current.label} ·{" "}
          {current.count} orang ↗
        </Link>
      ) : null}
    </div>
  );
}
