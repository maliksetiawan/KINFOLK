import { features } from "@/config/features";
import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import HeroSparkles from "@/components/home/HeroSparkles";
import Reveal from "@/components/Reveal";

export default function NotFound() {
  return (
    <section className="relative flex min-h-[calc(100svh-5rem)] items-center overflow-hidden px-4 pb-16 pt-28 sm:px-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute left-1/2 top-1/3 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 animate-float-glow rounded-full bg-azure-600/25 blur-[120px]" />
      </div>
      <HeroSparkles />
      <Reveal className="relative mx-auto max-w-2xl text-center">
        <p className="font-display text-[9rem] font-semibold leading-none text-chrome sm:text-[12rem]">404</p>
        <p className="mt-2 flex items-center justify-center gap-3 text-xs uppercase tracking-[0.35em] text-azure-300">
          <Compass className="size-4" aria-hidden />
          Tersesat di luar rumah
        </p>
        <h1 className="mt-4 font-display text-3xl font-semibold text-silver-50 sm:text-4xl">
          Halaman ini tidak punya kuncinya
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-silver-400">
          Mungkin link-nya salah ketik, atau halamannya sudah pindah. Tenang — pintu rumah KINFOLK selalu terbuka.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {features.home ? (
          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-7 py-3 text-sm font-semibold text-ink-950 transition hover:shadow-[0_0_40px_rgba(255,255,255,0.3)]"
          >
            Pulang ke Beranda
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
          </Link>
          ) : null}
          {features.members ? (
          <Link
            href="/anggota"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.03] px-7 py-3 text-sm font-medium text-silver-200 transition hover:border-white/35 hover:text-white"
          >
            Temui keluarga kami
          </Link>
          ) : null}
        </div>
      </Reveal>
    </section>
  );
}
