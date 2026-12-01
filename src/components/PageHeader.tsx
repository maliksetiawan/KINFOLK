import type { ReactNode } from "react";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";

interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
}

/** Header halaman dalam (Sejarah, Anggota, Kegiatan). */
export default function PageHeader({ eyebrow, title, description }: PageHeaderProps) {
  return (
    <header className="relative overflow-hidden px-4 pb-14 pt-32 sm:px-6 sm:pb-20 sm:pt-40">
      <div
        className="pointer-events-none absolute left-1/2 top-16 h-56 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-azure-500/20 blur-3xl"
        aria-hidden
      />
      <Reveal className="relative">
        <SectionHeading as="h1" eyebrow={eyebrow} title={title} description={description} />
      </Reveal>
    </header>
  );
}
