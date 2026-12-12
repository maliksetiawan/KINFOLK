import type { Metadata } from "next";
import { Quote } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import Reveal from "@/components/Reveal";
import { formatDate } from "@/lib/format";
import { getApprovedMessages, guestbookEnabled } from "@/lib/guestbook";
import GuestbookForm from "./GuestbookForm";
import { notFound } from "next/navigation";
import { features } from "@/config/features";

export const metadata: Metadata = {
  title: "Buku Tamu",
  description: "Tinggalkan pesan, kenangan, atau sapaan untuk keluarga KINFOLK.",
  openGraph: { title: "Buku Tamu — KINFOLK", description: "Tinggalkan pesan, kenangan, atau sapaan untuk keluarga KINFOLK." },
  twitter: { card: "summary_large_image", title: "Buku Tamu — KINFOLK", description: "Tinggalkan pesan, kenangan, atau sapaan untuk keluarga KINFOLK." },
};

export default async function BukuTamuPage() {
  // Buku Tamu sedang dimatikan — nyalakan lagi lewat features.guestbook.
  if (!features.guestbook) notFound();
  const messages = await getApprovedMessages();

  return (
    <>
      <PageHeader
        eyebrow="Pesan untuk KINFOLK"
        title="Buku Tamu"
        description="Kenangan, ucapan, atau sekadar sapaan — setiap pesan membuat rumah ini terasa lebih hangat."
      />
      <section className="px-4 sm:px-6" aria-label="Buku tamu">
        <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Reveal className="lg:sticky lg:top-28">
            <GuestbookForm enabled={guestbookEnabled} />
          </Reveal>

          <div>
            {messages.length > 0 ? (
              <ul className="columns-1 gap-4 sm:columns-2 [&>li]:mb-4">
                {messages.map((entry, index) => (
                  <li key={entry.id} className="break-inside-avoid">
                    <Reveal delay={Math.min(index, 8) * 0.05}>
                      <figure className="surface rounded-3xl p-6">
                        <Quote className="size-6 text-azure-300/60" aria-hidden />
                        <blockquote className="mt-3 whitespace-pre-line text-base leading-relaxed text-silver-100">
                          {entry.message}
                        </blockquote>
                        <figcaption className="mt-4 border-t border-white/10 pt-3">
                          <p className="font-display text-sm font-semibold text-silver-200">{entry.name}</p>
                          <p className="text-xs text-silver-500">{formatDate(entry.created_at.slice(0, 10))}</p>
                        </figcaption>
                      </figure>
                    </Reveal>
                  </li>
                ))}
              </ul>
            ) : (
              <Reveal className="surface flex flex-col items-center rounded-3xl px-6 py-16 text-center">
                <Quote className="size-8 text-azure-300/60" aria-hidden />
                <p className="mt-4 font-display text-xl text-silver-200">Belum ada pesan</p>
                <p className="mt-2 max-w-sm text-sm text-silver-500">
                  Jadilah yang pertama meninggalkan jejak di buku tamu keluarga KINFOLK!
                </p>
              </Reveal>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
