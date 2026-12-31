import type { ReactNode } from "react";
import Reveal from "@/components/Reveal";

interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
}

/**
 * Header halaman dalam (Sejarah, Anggota, Kegiatan) gaya sampul majalah:
 * judul raksasa rata kiri, label + deskripsi di kolom kanan, dipisah garis tipis.
 */
export default function PageHeader({ eyebrow, title, description }: PageHeaderProps) {
  return (
    <header className="relative px-5 pb-12 pt-28 sm:px-8 sm:pb-16 sm:pt-36">
      <Reveal className="mx-auto max-w-6xl">
        <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-brick-bright">
          <span className="h-px w-6 bg-brick-bright" aria-hidden />
          {eyebrow}
        </p>
        <div className="mt-5 grid items-end gap-6 border-b border-silver-100/15 pb-8 md:grid-cols-[1.6fr_1fr] md:gap-12">
          <h1 className="font-display text-[clamp(3.5rem,11vw,9rem)] leading-[0.86] text-silver-50">{title}</h1>
          {description ? (
            <p className="max-w-md font-serif text-xl italic leading-snug text-silver-300 md:pb-2">{description}</p>
          ) : null}
        </div>
      </Reveal>
    </header>
  );
}
