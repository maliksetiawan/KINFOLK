import Image from "next/image";
import { ExternalLink, Headphones } from "lucide-react";
import OpenMusicButton from "@/components/home/OpenMusicButton";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import type { SoundtrackPlaylist } from "@/data/kinfolk-data";

/** Section "Soundtrack KINFOLK" di Beranda — membuka mini player soundtrack. */
export default function SoundtrackSection({ playlist }: { playlist: SoundtrackPlaylist }) {
  return (
    <section className="relative border-t border-silver-100/15 px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="soundtrack-title">
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        {/* Cover + piringan hitam */}
        <Reveal y={40} className="mx-auto w-full max-w-sm">
            <div className="group relative aspect-square">
              <div className="absolute inset-y-[6%] right-[-14%] aspect-square rounded-full bg-[radial-gradient(circle,#2a221b_0%,#0b0907_38%,#1c1712_40%,#0b0907_42%,#1c1712_60%,#0b0907_62%,#1c1712_80%,#0b0907_100%)] shadow-[0_20px_60px_rgba(0,0,0,0.6)] transition duration-700 group-hover:right-[-26%] motion-safe:animate-spin motion-safe:[animation-duration:12s]">
                <span className="absolute left-1/2 top-1/2 size-1/4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brick" />
              </div>
              <div className="relative size-full overflow-hidden shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)]">
                <Image
                  src={playlist.cover}
                  alt={`Cover playlist ${playlist.title}`}
                  fill
                  sizes="(min-width: 768px) 384px, 90vw"
                  className="object-cover"
                />
              </div>
            </div>
        </Reveal>

        <Reveal delay={0.1}>
          <SectionHeading
            eyebrow="Side A"
            title={<span id="soundtrack-title">Lagu wajib tiap ngumpul</span>}
            description={playlist.description}
          />
          <p className="mt-6 flex items-center gap-2 text-sm text-silver-300">
            <Headphones className="size-4 text-brick-bright" aria-hidden />
            {playlist.title}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <OpenMusicButton />
            <a
              href={playlist.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-silver-100/20 px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-silver-200 transition hover:border-brick-bright hover:text-brick-bright"
            >
              Buka di YouTube
              <ExternalLink className="size-4" aria-hidden />
              <span className="sr-only">(tab baru)</span>
            </a>
          </div>
          <p className="mt-4 text-xs text-silver-500">
            Pemutarnya nongol di pojok kanan bawah dan tetap jalan walau kamu pindah halaman.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
