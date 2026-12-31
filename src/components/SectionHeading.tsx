import type { ReactNode } from "react";
import { cn } from "@/lib/format";

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}

/**
 * Judul bagian gaya editorial: label kecil oranye bata, judul huruf tegak rapat (Anton) besar,
 * deskripsi pendek. Rata kiri secara bawaan — layout majalah, bukan template tengah-tengah.
 */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  as: Heading = "h2",
  className,
}: SectionHeadingProps) {
  const centered = align === "center";

  return (
    <div className={cn(centered ? "mx-auto text-center" : "text-left", "max-w-3xl", className)}>
      <p
        className={cn(
          "relative z-10 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright",
          centered && "justify-center",
        )}
      >
        <span className="h-px w-6 bg-brick-bright" aria-hidden />
        {eyebrow}
      </p>
      <Heading
        className={cn(
          "mt-4 font-display leading-[0.92] text-silver-50",
          Heading === "h1" ? "text-6xl sm:text-7xl lg:text-8xl" : "text-5xl sm:text-6xl",
        )}
      >
        {title}
      </Heading>
      {description ? (
        <p className={cn("mt-5 max-w-xl text-base leading-relaxed text-silver-300 sm:text-lg", centered && "mx-auto")}>
          {description}
        </p>
      ) : null}
    </div>
  );
}
