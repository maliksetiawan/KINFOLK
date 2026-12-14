import { features } from "@/config/features";
import { notFound } from "next/navigation";
import { allMembers, getMemberBySlug, memberGroupOf, memberLabel, memberSlug } from "@/data/kinfolk-data";
import { ogContentType, ogSize, PhotoFan, portraitFromPublic, renderPageOg } from "@/lib/og";

export const alt = "Profil anggota KINFOLK";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return allMembers.map((member) => ({ slug: memberSlug(member) }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  if (!features.members) notFound();
  const { slug } = await params;
  const member = getMemberBySlug(slug) ?? allMembers[0];
  if (!member) throw new Error("Data anggota kosong");
  const group = memberGroupOf(member);
  const photo = await portraitFromPublic(member.avatar, member.avatarFocus?.y);

  return renderPageOg({
    eyebrow: group ? `${group.eyebrow} ${group.title}` : "KINFOLK",
    title: member.name,
    description: member.bio ?? `${memberLabel(member)} · bagian dari keluarga besar KINFOLK.`,
    aside: photo ? <PhotoFan photos={[{ name: member.name, src: photo }]} single /> : undefined,
  });
}
