import { Coffee, Gamepad2, Users, type LucideIcon } from "lucide-react";
import type { ActivityCategory } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

export const categoryIcons: Record<ActivityCategory, LucideIcon> = {
  Gathering: Users,
  Meetup: Coffee,
  Gaming: Gamepad2,
};

interface CategoryBadgeProps {
  category: ActivityCategory;
  label: string;
  className?: string;
}

export default function CategoryBadge({ category, label, className }: CategoryBadgeProps) {
  const Icon = categoryIcons[category];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-ink-950/70 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.15em] text-silver-100 backdrop-blur",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
