import { Crown, Shield, User, type LucideIcon } from "lucide-react";
import type { MemberRole } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

const roleStyles: Record<MemberRole, { icon: LucideIcon; className: string }> = {
  Founder: {
    icon: Crown,
    className:
      "border-brick-bright bg-brick-bright text-coal",
  },
  Minister: {
    icon: Shield,
    className: "border-silver-50/70 bg-ink-950/60 text-silver-50",
  },
  Member: {
    icon: User,
    className: "border-silver-100/20 bg-ink-950/60 text-silver-300",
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
        "inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] [text-shadow:none]",
        roleClassName,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {role}
    </span>
  );
}
