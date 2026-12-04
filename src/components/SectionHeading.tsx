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

export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  as: Heading = "h2",
  className,
}: SectionHeadingProps) {
  const centered = align === "center";

  return (
    <div className={cn(centered ? "mx-auto text-center" : "text-left", "max-w-2xl", className)}>
      <p
        className={cn(
          "relative z-10 flex items-center gap-3 text-xs font-medium uppercase tracking-[0.35em] text-silver-400",
          centered && "justify-center",
        )}
      >
        <span className="h-px w-8 silver-rule" aria-hidden />
        {eyebrow}
        <span className="h-px w-8 silver-rule" aria-hidden />
      </p>
      <Heading
        className={cn(
          "mt-4 animate-shimmer font-display font-semibold text-chrome",
          Heading === "h1" ? "text-4xl sm:text-5xl lg:text-6xl" : "text-3xl sm:text-4xl",
        )}
      >
        {title}
      </Heading>
      {description ? (
        <p className="mt-4 text-base leading-relaxed text-silver-400 sm:text-lg">{description}</p>
      ) : null}
    </div>
  );
}
