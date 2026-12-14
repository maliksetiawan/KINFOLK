"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Gamepad2, Menu, Swords, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import ScrollProgress from "@/components/motion/ScrollProgress";
import { gameLink, navItems, realmsLink } from "@/components/navigation";
import { cn } from "@/lib/format";

function subscribeToScroll(callback: () => void): () => void {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  // Studio karakter tidak diambil saat menu sekadar terlihat (biar web tetap enteng),
  // tapi mulai disiapkan begitu ada niat klik: kursor mendekat / jari menyentuh / fokus.
  // Mesin 3D-nya tetap baru dimuat setelah halaman terbuka.
  const lazyPrefetch = (href: string) => {
    if (href !== "/karakter") return {};
    const warm = () => router.prefetch(href);
    return { prefetch: false, onMouseEnter: warm, onTouchStart: warm, onFocus: warm } as const;
  };
  const scrolled = useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > 12,
    () => false,
  );

  // Tutup menu dengan Escape & kunci scroll body saat menu mobile terbuka.
  useEffect(() => {
    if (!menuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-2 sm:px-4 sm:pt-3">
      <nav
        aria-label="Navigasi utama"
        className={cn(
          "liquid-glass relative mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full pl-5 pr-2 transition-[background-color] duration-500 sm:h-16 sm:pl-7 sm:pr-3",
          // Di paling atas halaman kacanya lebih bening; saat di-scroll sedikit lebih pekat.
          scrolled || menuOpen ? "[--glass-tint:0.5]" : "[--glass-tint:0.28]",
          // Halaman game (Realms of the Abyss): kaca lebih gelap + pendaran ungu/merah tipis di tepinya.
          pathname.startsWith("/karakter") && "border border-purple-500/20 bg-black/40 backdrop-blur-md [--glass-tint:0.15] shadow-[0_0_24px_-6px_rgba(139,92,246,0.4)]",
        )}
      >
        <Link href="/" onNavigate={closeMenu} aria-label="KINFOLK — Beranda" className="shrink-0">
          {/* Wordmark teks — sama persis dengan kata di intro Beranda, jadi intro mendarat tepat di sini. */}
          <span
            data-intro-target
            className="block whitespace-nowrap font-display text-xl font-semibold leading-none tracking-[0.08em] text-chrome sm:text-2xl"
          >
            KINFOLK
          </span>
        </Link>

        {/* Desktop */}
        <ul className="hidden items-center gap-0.5 lg:flex">
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  {...lazyPrefetch(item.href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative inline-flex items-center rounded-full px-3.5 py-2 text-sm tracking-wide transition-colors",
                    active ? "text-white" : "text-silver-400 hover:text-white",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="absolute inset-0 rounded-full border border-white/15 bg-white/[0.06]"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      aria-hidden
                    />
                  ) : null}
                  <span className="relative flex items-center gap-1.5">
                    {item.label}
                    {item.soon ? (
                      <span className="rounded-full border border-azure-300/40 bg-azure-500/15 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-azure-300">
                        Soon
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          })}
          {realmsLink ? (
            <>
              {/* Game Gathering Memories: tab biasa (tautan luar) */}
              {gameLink ? (
              <li>
                <a
                  href={gameLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${gameLink.label} (tab baru)`}
                  className="relative inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-sm tracking-wide text-silver-400 transition-colors hover:text-white"
                >
                  <span className="hidden xl:inline">{gameLink.label}</span>
                  <span className="xl:hidden">Gathering</span>
                  <ArrowUpRight className="size-3 opacity-60" aria-hidden />
                  <span className="sr-only">(dibuka di tab baru)</span>
                </a>
              </li>
              ) : null}
              {/* Tombol unggulan: KINFOLK — Realms of the Abyss (gelap ala logo: obsidian, merah darah, rune ungu) */}
              <li className="ml-2">
                <Link
                  href={realmsLink.href}
                  {...lazyPrefetch(realmsLink.href)}
                  aria-current={isActivePath(pathname, realmsLink.href) ? "page" : undefined}
                  title="KINFOLK: Realms of the Abyss"
                  className={cn(
                    "group relative inline-flex items-center gap-2 overflow-hidden rounded-full border bg-linear-to-r from-[#1a0610] via-[#3b0712] to-[#2a0b4a] px-4 py-2 text-sm font-semibold tracking-wide text-rose-50 transition",
                    "shadow-[0_0_18px_rgba(225,29,72,0.4),inset_0_0_12px_rgba(168,85,247,0.25)] hover:shadow-[0_0_28px_rgba(225,29,72,0.65),inset_0_0_16px_rgba(168,85,247,0.4)]",
                    isActivePath(pathname, realmsLink.href) ? "border-rose-300/80" : "border-rose-400/45 hover:border-rose-300/80",
                  )}
                >
                  {/* kilau rune yang melintas */}
                  <span
                    className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-fuchsia-300/30 to-transparent transition-transform duration-700 group-hover:translate-x-[300%]"
                    aria-hidden
                  />
                  {/* bulan merah kecil */}
                  <span className="relative size-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" aria-hidden />
                  <Swords className="relative size-4 text-violet-200" aria-hidden />
                  <span className="relative hidden font-display uppercase tracking-[0.12em] xl:inline">{realmsLink.label}</span>
                  <span className="relative font-display uppercase tracking-[0.12em] xl:hidden">{realmsLink.short}</span>
                </Link>
              </li>
            </>
          ) : gameLink ? (
            <li className="ml-2">
            <a
              href={gameLink.href}
              target="_blank"
              rel="noopener noreferrer"
              title={`${gameLink.label} (tab baru)`}
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-azure-300/40 bg-linear-to-r from-azure-600/40 via-azure-500/30 to-azure-600/40 px-4 py-2 text-sm font-medium text-white shadow-[0_0_20px_rgba(74,108,247,0.35)] transition hover:border-azure-300/80 hover:shadow-[0_0_28px_rgba(111,143,255,0.6)]"
            >
              {/* kilau yang melintas */}
              <span
                className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-[300%]"
                aria-hidden
              />
              <Gamepad2 className="relative size-4" aria-hidden />
              <span className="relative hidden xl:inline">{gameLink.label}</span>
              <span className="relative xl:hidden">Game</span>
              <ArrowUpRight className="relative size-3.5 opacity-70 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
              <span className="sr-only">(dibuka di tab baru)</span>
            </a>
          </li>
          ) : null}
        </ul>

        {/* Mobile toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-silver-200 transition hover:border-white/30 lg:hidden"
        >
          {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>

        <ScrollProgress className="inset-x-8 bottom-0" />
      </nav>

      {/* Mobile menu */}
      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            id="mobile-menu"
            key="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="liquid-glass relative mx-auto mt-2 max-w-6xl overflow-hidden rounded-3xl [--glass-tint:0.7] lg:hidden"
          >
            <ul className="flex flex-col gap-1 px-4 py-4">
              {navItems.map((item, index) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <motion.li
                    key={item.href}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.04 * index }}
                  >
                    <Link
                      href={item.href}
                      {...lazyPrefetch(item.href)}
                      onNavigate={closeMenu}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-4 py-3 font-display text-lg tracking-wide transition-colors",
                        active
                          ? "border border-white/15 bg-white/[0.06] text-white"
                          : "border border-transparent text-silver-400 hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        {item.label}
                        {item.soon ? (
                          <span className="rounded-full border border-azure-300/40 bg-azure-500/15 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-azure-300">
                            Soon
                          </span>
                        ) : null}
                      </span>
                      {active ? <span className="size-1.5 rounded-full bg-white" aria-hidden /> : null}
                    </Link>
                  </motion.li>
                );
              })}
              {realmsLink ? (
                <>
                  {gameLink ? (
                  <motion.li initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * navItems.length }}>
                    <a
                      href={gameLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={closeMenu}
                      className="flex items-center justify-between rounded-xl border border-transparent px-4 py-3 font-display text-lg tracking-wide text-silver-400 transition-colors hover:bg-white/[0.04] hover:text-white"
                    >
                      {gameLink.label}
                      <ArrowUpRight className="size-4 opacity-60" aria-hidden />
                      <span className="sr-only">(dibuka di tab baru)</span>
                    </a>
                  </motion.li>
                  ) : null}
                  <motion.li initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * (navItems.length + 1) }} className="mt-2">
                    <Link
                      href={realmsLink.href}
                      {...lazyPrefetch(realmsLink.href)}
                      onNavigate={closeMenu}
                      aria-current={isActivePath(pathname, realmsLink.href) ? "page" : undefined}
                      className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/50 bg-linear-to-r from-[#1a0610] via-[#3b0712] to-[#2a0b4a] px-4 py-3 font-display text-lg uppercase tracking-[0.1em] text-rose-50 shadow-[0_0_18px_rgba(225,29,72,0.35)]"
                    >
                      <span className="flex items-center gap-3">
                        <span className="size-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" aria-hidden />
                        <Swords className="size-5 text-violet-200" aria-hidden />
                        {realmsLink.label}
                      </span>
                    </Link>
                  </motion.li>
                </>
              ) : gameLink ? (
              <motion.li
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 * navItems.length }}
                className="mt-2"
              >
                <a
                  href={gameLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={closeMenu}
                  className="flex items-center justify-between gap-3 rounded-xl border border-azure-300/40 bg-linear-to-r from-azure-600/40 to-azure-500/20 px-4 py-3 font-display text-lg tracking-wide text-white"
                >
                  <span className="flex items-center gap-3">
                    <Gamepad2 className="size-5" aria-hidden />
                    {gameLink.label}
                  </span>
                  <ArrowUpRight className="size-4 opacity-70" aria-hidden />
                  <span className="sr-only">(dibuka di tab baru)</span>
                </a>
              </motion.li>
              ) : null}
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
