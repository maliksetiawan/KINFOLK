import { AtSign, Gamepad2, Globe, MessageCircle, Music2 } from "lucide-react";
import type { ComponentType } from "react";
import type { SocialLink, SocialPlatform } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

type IconComponent = ComponentType<{ className?: string }>;

/* lucide-react v1 tidak menyediakan ikon brand, jadi Instagram & Facebook digambar manual. */

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4V10.5H8v3h2.5V21h3z" />
    </svg>
  );
}

const platformIcons: Record<SocialPlatform, IconComponent> = {
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  x: AtSign,
  discord: MessageCircle,
  tiktok: Music2,
  steam: Gamepad2,
  website: Globe,
};

export const platformLabels: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  discord: "Discord",
  tiktok: "TikTok",
  steam: "Steam",
  website: "Website",
};

interface SocialLinksProps {
  socials: SocialLink[];
  className?: string;
  size?: "sm" | "md";
  /** Tampilkan nama platform & handle di samping ikon (tombol pill). */
  withLabel?: boolean;
}

export function SocialLinks({ socials, className, size = "sm", withLabel = false }: SocialLinksProps) {
  if (socials.length === 0) return null;

  return (
    <ul className={cn("flex flex-wrap items-center gap-2", className)}>
      {socials.map((social) => {
        const Icon = platformIcons[social.platform];
        const label = `${platformLabels[social.platform]}: ${social.handle}`;
        return (
          <li key={`${social.platform}-${social.handle}`}>
            <a
              href={social.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              title={label}
              className={cn(
                "flex items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-silver-300 transition hover:border-white/30 hover:bg-white/10 hover:text-white",
                withLabel ? "gap-2.5 px-5 py-2.5 text-sm" : size === "sm" ? "size-8" : "size-10",
              )}
            >
              <Icon className={size === "sm" && !withLabel ? "size-3.5" : "size-4"} />
              {withLabel ? (
                <span aria-hidden>
                  <span className="font-medium text-silver-100">{platformLabels[social.platform]}</span>
                  <span className="ml-1.5 text-silver-500">{social.handle}</span>
                </span>
              ) : null}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
