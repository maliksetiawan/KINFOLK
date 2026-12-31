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

const linkClass = "text-silver-300 transition hover:text-brick-bright";

export default function Footer() {
  return (
    <footer className="relative mt-28 border-t border-silver-100/15">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-10 pt-14 sm:px-8 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Link href="/" aria-label="KINFOLK — Beranda" className="inline-block">
            <Logo className="w-52" sizes="208px" />
          </Link>
          <p className="mt-4 max-w-sm font-serif text-2xl italic leading-snug text-silver-200">
            Tempat nongkrong, mabar, dan pulang. Sejak {communityProfile.foundedYear}.
          </p>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">Jelajahi</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>
                  {item.label}
                </Link>
              </li>
            ))}
            {features.join ? (
              <li>
                <Link href="/gabung" className={linkClass}>
                  Gabung KINFOLK
                </Link>
              </li>
            ) : null}
            {realmsLink ? (
              <li>
                <Link href={realmsLink.href} className={linkClass}>
                  KINFOLK: {realmsLink.label}
                </Link>
              </li>
            ) : null}
            {gameLink ? (
              <li>
                <a href={gameLink.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {gameLink.label} ↗<span className="sr-only"> (dibuka di tab baru)</span>
                </a>
              </li>
            ) : null}
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">Terhubung</h2>
          <p className="mt-4 text-sm text-silver-400">Kabar & foto terbaru ada di sini.</p>
          <SocialLinks socials={communityProfile.socials} withLabel className="mt-4" />
        </div>
      </div>

      {/* Wordmark raksasa selebar layar — penutup ala sampul belakang majalah. */}
      <div className="overflow-hidden px-3 sm:px-6" aria-hidden>
        <p className="select-none text-center font-display text-[24vw] leading-[0.78] text-silver-100/[0.07]">KINFOLK</p>
      </div>

      <div className="border-t border-silver-100/10">
        <p className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-5 text-xs uppercase tracking-[0.18em] text-silver-500 sm:px-8">
          <span>
            © {features.history ? `${communityProfile.foundedYear}–${latestYear}` : latestYear} {communityProfile.name}
          </span>
          <span>Dibuat bareng-bareng, pelan-pelan.</span>
        </p>
      </div>
    </footer>
  );
}
