import Link from "next/link";
import Logo from "@/components/Logo";
import { features } from "@/config/features";
import { gameLink, navItems, realmsLink } from "@/components/navigation";
import { SocialLinks } from "@/components/SocialIcon";
import { communityProfile, timelineEvents } from "@/data/kinfolk-data";

// Tahun terakhir diambil dari data sejarah agar tidak bergantung pada waktu render.
const latestYear = Math.max(
  communityProfile.foundedYear,
  ...timelineEvents.map((event) => Number.parseInt(event.year, 10)).filter(Number.isFinite),
);

export default function Footer() {
  return (
    <footer className="relative mt-24 border-t border-white/10 bg-ink-900/60">
      <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Link href="/" aria-label="KINFOLK — Beranda" className="inline-block">
            <Logo className="w-44" sizes="176px" />
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-silver-400">
            {communityProfile.shortDescription}
          </p>
        </div>

        <div>
          <h2 className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-silver-200">
            Jelajahi
          </h2>
          <ul className="mt-4 space-y-2 text-sm">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-silver-400 transition hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
            {features.join ? (
              <li>
                <Link href="/gabung" className="text-silver-400 transition hover:text-white">
                  Gabung KINFOLK
                </Link>
              </li>
            ) : null}
            {realmsLink ? (
              <li>
                <Link href={realmsLink.href} className="text-rose-300 transition hover:text-white">
                  KINFOLK: {realmsLink.label}
                </Link>
              </li>
            ) : null}
            {gameLink ? (
            <li>
              <a
                href={gameLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className={realmsLink ? "text-silver-400 transition hover:text-white" : "text-azure-300 transition hover:text-white"}
              >
                {gameLink.label} ↗<span className="sr-only"> (dibuka di tab baru)</span>
              </a>
            </li>
            ) : null}
          </ul>
        </div>

        <div>
          <h2 className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-silver-200">
            Terhubung
          </h2>
          <p className="mt-4 text-sm text-silver-400">Ikuti cerita KINFOLK di media sosial.</p>
          <SocialLinks socials={communityProfile.socials} withLabel className="mt-4" />
        </div>
      </div>

      <div className="border-t border-white/5">
        <p className="mx-auto max-w-6xl px-4 py-6 text-center text-xs tracking-wide text-silver-600 sm:px-6">
          © {features.history ? `${communityProfile.foundedYear}–${latestYear}` : latestYear} {communityProfile.name}. Dibuat dengan rasa
          kekeluargaan.
        </p>
      </div>
    </footer>
  );
}
