"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Gamepad2, Menu, Swords, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import ScrollProgress from "@/components/motion/ScrollProgress";
import { gameLink, navItems, realmsLink } from "@/components/navigation";
import Logo from "@/components/Logo";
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
    <header className="fixed inset-x-0 top-0 z-50">
      <nav
        aria-label="Navigasi utama"
        className={cn(
          // Bar editorial datar: garis tipis di bawah, tanpa kaca/pendaran.
          "relative flex h-14 items-center justify-between border-b px-5 transition-[background-color,border-color] duration-300 sm:h-16 sm:px-8",
          scrolled || menuOpen ? "border-silver-100/12 bg-ink-950/92 backdrop-blur-sm" : "border-transparent bg-transparent",
          pathname.startsWith("/karakter") && "border-purple-500/20 bg-black/60",
        )}
      >
        <Link href="/" onNavigate={closeMenu} aria-label="KINFOLK — Beranda" className="shrink-0">
          {/* Logo resmi KINFOLK (latar hitam JPEG menyatu lewat mix-blend-screen). */}
          <Logo className="w-28 sm:w-36" sizes="144px" priority />
        </Link>

        {/* Desktop */}
        <ul className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  {...lazyPrefetch(item.href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative inline-flex items-center px-3 py-2 text-[13px] font-medium uppercase tracking-[0.14em] transition-colors",
                    active ? "text-silver-50" : "text-silver-400 hover:text-silver-50",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="absolute inset-x-3 -bottom-px h-[2px] bg-brick-bright"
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
          className="flex size-10 items-center justify-center border border-silver-100/15 text-silver-200 transition hover:border-silver-100/40 lg:hidden"
        >
          {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>

        <ScrollProgress className="inset-x-0 -bottom-px" />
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
            className="relative overflow-hidden border-b border-silver-100/12 bg-ink-950 lg:hidden"
          >
            <ul className="flex flex-col px-5 py-4">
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
                        "flex items-center justify-between border-b border-silver-100/10 py-3 font-display text-3xl transition-colors",
                        active ? "text-brick-bright" : "text-silver-100 hover:text-brick-bright",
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
                      {active ? <span className="text-xs font-sans uppercase tracking-[0.2em] text-silver-400">Di sini</span> : null}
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
