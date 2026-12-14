import { features } from "@/config/features";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import MemberSections from "@/components/MemberSections";
import { memberGroups } from "@/data/kinfolk-data";

export const metadata: Metadata = {
  title: "Anggota",
  description: "Kenali para Ministers, The Kinfolk Boys, dan The Kinfolk Girls — keluarga besar KINFOLK.",
  openGraph: { title: "Anggota — KINFOLK", description: "Kenali para Ministers, The Kinfolk Boys, dan The Kinfolk Girls — keluarga besar KINFOLK." },
  twitter: { card: "summary_large_image", title: "Anggota — KINFOLK", description: "Kenali para Ministers, The Kinfolk Boys, dan The Kinfolk Girls — keluarga besar KINFOLK." },
};

export default function AnggotaPage() {
  if (!features.members) notFound();
  return (
    <>
      <h1 className="sr-only">Anggota KINFOLK</h1>
      <div className="px-4 pt-28 sm:px-6 sm:pt-36">
        <MemberSections groups={memberGroups} />
      </div>
    </>
  );
}
