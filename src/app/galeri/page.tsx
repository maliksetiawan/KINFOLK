import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { features } from "@/config/features";
import MemoryWall, { type Polaroid } from "@/components/MemoryWall";
import PageHeader from "@/components/PageHeader";
import { allMembers, memberGroups, memberLabel, memberSlug } from "@/data/kinfolk-data";

export const metadata: Metadata = {
  title: "Galeri",
  description: "Behind the photoshoot — kenangan sesi foto keluarga besar KINFOLK.",
  openGraph: { title: "Galeri — KINFOLK", description: "Behind the photoshoot — kenangan sesi foto keluarga besar KINFOLK." },
  twitter: { card: "summary_large_image", title: "Galeri — KINFOLK", description: "Behind the photoshoot — kenangan sesi foto keluarga besar KINFOLK." },
};

/** Campur poster grup & foto anggota secara merata (deterministik). */
function buildPolaroids(): Polaroid[] {
  const posters: Polaroid[] = memberGroups.map((group) => ({
    id: `poster-${group.id}`,
    src: group.poster.src,
    caption: `The Kinfolk ${group.title}`,
    href: `/anggota#${group.id}`,
    position: group.poster.cardPosition,
  }));
  const people: Polaroid[] = allMembers.map((member) => ({
    id: member.id,
    src: member.avatar,
    caption: `${member.name} · ${memberLabel(member)}`,
    href: `/anggota/${memberSlug(member)}`,
    position: member.avatarFocus ? `${member.avatarFocus.x}% ${member.avatarFocus.y}%` : undefined,
  }));
  // Sisipkan poster di posisi 1, 12, dan 23 agar tersebar di papan.
  const result = [...people];
  posters.forEach((poster, index) => result.splice(1 + index * 11, 0, poster));
  return result;
}

export default function GaleriPage() {
  // Galeri sedang diturunkan — nyalakan lagi lewat features.gallery.
  if (!features.gallery) notFound();

  return (
    <>
      <PageHeader
        eyebrow="Behind the Photoshoot"
        title="Galeri Kenangan"
        description="Potongan momen dari sesi foto keluarga besar KINFOLK. Foto gathering & kegiatan lainnya akan menyusul di sini."
      />
      <section className="px-4 sm:px-6" aria-label="Papan polaroid">
        <div className="mx-auto max-w-6xl">
          <MemoryWall items={buildPolaroids()} />
        </div>
      </section>
    </>
  );
}
