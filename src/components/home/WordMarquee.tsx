import { Sparkle } from "lucide-react";
import { cn } from "@/lib/format";

const words = [
  "Keluarga",
  "Mabar",
  "Kopdar",
  "Turnamen",
  "Movie Night",
  "Charity",
  "Meetup",
  "Retreat",
] as const;

function WordRow({ hidden = false }: { hidden?: boolean }) {
  return (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {words.map((word, index) => (
        <li key={word} className="flex items-center">
          <span
            className={cn(
              "px-6 font-display text-2xl font-semibold uppercase tracking-[0.2em] sm:px-10 sm:text-4xl",
              index % 2 === 0 ? "text-chrome" : "text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.35)]",
            )}
          >
            {word}
          </span>
          <Sparkle className="size-4 shrink-0 text-silver-500 sm:size-5" aria-hidden />
        </li>
      ))}
    </ul>
  );
}

/** Strip teks berjalan sebagai pemisah antar-section. */
export default function WordMarquee() {
  return (
    <div className="relative overflow-hidden border-y border-white/10 bg-linear-to-r from-azure-600/10 via-azure-400/15 to-azure-600/10 py-5 sm:py-7">
      <div className="fade-x">
        <div className="flex w-max animate-marquee">
          <WordRow />
          <WordRow hidden />
        </div>
      </div>
    </div>
  );
}
