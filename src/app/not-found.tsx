import { features } from "@/config/features";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Reveal from "@/components/Reveal";

export default function NotFound() {
  return (
    <section className="relative flex min-h-[calc(100svh-5rem)] items-end px-5 pb-16 pt-28 sm:px-8">
      <Reveal className="mx-auto w-full max-w-6xl">
        <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">
          <span className="h-px w-6 bg-brick-bright" aria-hidden />
          Nyasar
        </p>
        <p className="mt-4 font-display text-[clamp(9rem,34vw,26rem)] leading-[0.78] text-silver-50">404</p>
        <div className="mt-6 grid gap-6 border-t border-silver-100/15 pt-6 md:grid-cols-[1.4fr_1fr] md:items-end">
          <h1 className="font-serif text-3xl italic leading-snug text-silver-100 sm:text-4xl">
            Halamannya nggak ada. Mungkin salah ketik, mungkin udah dipindah.
          </h1>
          <div className="flex flex-wrap gap-x-8 gap-y-4 md:justify-end">
            {features.home ? (
              <Link
                href="/"
                className="group inline-flex items-center gap-2 border-b border-silver-50/40 pb-1 text-sm font-semibold uppercase tracking-[0.16em] text-silver-50 transition-colors hover:border-brick-bright hover:text-brick-bright"
              >
                Balik ke Beranda
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            ) : null}
            {features.members ? (
              <Link
                href="/anggota"
                className="group inline-flex items-center gap-2 border-b border-silver-50/40 pb-1 text-sm font-semibold uppercase tracking-[0.16em] text-silver-50 transition-colors hover:border-brick-bright hover:text-brick-bright"
              >
                Lihat anggota
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
