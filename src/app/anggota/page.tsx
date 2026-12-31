import { features } from "@/config/features";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import MemberSections from "@/components/MemberSections";
import PageHeader from "@/components/PageHeader";
import { allMembers, memberGroups, totalMemberCount } from "@/data/kinfolk-data";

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
      <PageHeader
        eyebrow={`Anggota · ${totalMemberCount} orang`}
        title="Ini orang-orangnya"
        description={`Ministers, Boys, dan Girls. ${allMembers.length} udah ada fotonya — klik fotonya buat lihat profil masing-masing.`}
      />
      <div className="px-5 sm:px-8">
        <MemberSections groups={memberGroups} />
      </div>
    </>
  );
}
