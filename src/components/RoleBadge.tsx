import { Crown, Shield, User, type LucideIcon } from "lucide-react";
import type { MemberRole } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

const roleStyles: Record<MemberRole, { icon: LucideIcon; className: string }> = {
  Founder: {
    icon: Crown,
    className:
      "border-white/40 bg-linear-to-b from-white to-silver-300 text-ink-950 shadow-[0_0_16px_rgba(255,255,255,0.25)]",
  },
  Minister: {
    icon: Shield,
    className: "border-white/25 bg-white/10 text-silver-100",
  },
  Member: {
    icon: User,
    className: "border-white/10 bg-white/[0.03] text-silver-400",
  },
};

interface RoleBadgeProps {
  role: MemberRole;
  className?: string;
}

export default function RoleBadge({ role, className }: RoleBadgeProps) {
  const { icon: Icon, className: roleClassName } = roleStyles[role];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.15em]",
        roleClassName,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {role}
    </span>
  );
}
