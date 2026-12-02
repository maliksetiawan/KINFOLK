import Image from "next/image";
import { ExternalLink, Headphones } from "lucide-react";
import OpenMusicButton from "@/components/home/OpenMusicButton";
import TiltCard from "@/components/motion/TiltCard";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import type { SoundtrackPlaylist } from "@/data/kinfolk-data";

/** Section "Soundtrack KINFOLK" di Beranda — membuka mini player soundtrack. */
export default function SoundtrackSection({ playlist }: { playlist: SoundtrackPlaylist }) {
  return (
    <section className="relative px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="soundtrack-title">
      <div className="absolute inset-x-0 top-0 h-px silver-rule" aria-hidden />
      <div
        className="pointer-events-none absolute left-1/4 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full bg-azure-500/20 blur-3xl"
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        {/* Cover + piringan hitam */}
        <Reveal y={40} className="mx-auto w-full max-w-sm">
          <TiltCard className="rounded-3xl" maxTilt={8}>
            <div className="group relative aspect-square">
              <div className="absolute inset-y-[6%] right-[-14%] aspect-square rounded-full bg-[radial-gradient(circle,#1b2a52_0%,#050b1a_38%,#0f1f40_40%,#050b1a_42%,#0f1f40_60%,#050b1a_62%,#0f1f40_80%,#050b1a_100%)] shadow-[0_20px_60px_rgba(0,0,0,0.6)] transition duration-700 group-hover:right-[-26%] motion-safe:animate-spin motion-safe:[animation-duration:12s]">
                <span className="absolute left-1/2 top-1/2 size-1/4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-linear-to-br from-azure-400 to-azure-600" />
              </div>
              <div className="relative size-full overflow-hidden rounded-3xl border border-white/15 shadow-[0_30px_80px_-30px_rgba(74,108,247,0.6)]">
                <Image
                  src={playlist.cover}
                  alt={`Cover playlist ${playlist.title}`}
                  fill
                  sizes="(min-width: 768px) 384px, 90vw"
                  className="object-cover"
                />
              </div>
            </div>
          </TiltCard>
        </Reveal>

        <Reveal delay={0.1}>
          <SectionHeading
            align="left"
            eyebrow="Soundtrack KINFOLK"
            title={<span id="soundtrack-title">Lagu yang Membawa Kita Pulang</span>}
            description={playlist.description}
          />
          <p className="mt-6 flex items-center gap-2 text-sm text-silver-300">
            <Headphones className="size-4 text-azure-300" aria-hidden />
            {playlist.title}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <OpenMusicButton />
            <a
              href={playlist.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-sm text-silver-200 transition hover:border-white/35 hover:text-white"
            >
              Buka di YouTube
              <ExternalLink className="size-4" aria-hidden />
              <span className="sr-only">(tab baru)</span>
            </a>
          </div>
          <p className="mt-4 text-xs text-silver-500">
            Pemutar akan muncul di pojok kanan bawah dan tetap berjalan saat kamu menjelajahi halaman lain.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
