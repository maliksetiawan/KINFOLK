import { features } from "@/config/features";
import { notFound } from "next/navigation";
import { join } from "node:path";
import { totalMemberCount } from "@/data/kinfolk-data";
import { ogContentType, ogSize, PhotoFan, posterDataUrl, renderPageOg } from "@/lib/og";

export const alt = "Anggota KINFOLK — Ministers, The Kinfolk Boys, dan The Kinfolk Girls";
export const size = ogSize;
export const contentType = ogContentType;

// Path ditulis literal (bukan dari data) agar gambar ini bisa dibuat statis saat build.
// Jika poster diganti, perbarui juga path di sini.
const photos = await Promise.all([
  posterDataUrl(join(process.cwd(), "public/memberboys/poster.jpeg"), "east").then((src) => ({ name: "Boys", src })),
  posterDataUrl(join(process.cwd(), "public/minister/poster.jpeg"), "north").then((src) => ({ name: "Ministers", src })),
  posterDataUrl(join(process.cwd(), "public/membergirl/Poster.jpeg"), "centre").then((src) => ({ name: "Girls", src })),
]);


export default function Image() {
  if (!features.members) notFound();
  return renderPageOg({
    eyebrow: "Keluarga Kami",
    title: "Anggota",
    description: `${totalMemberCount} anggota dalam tiga keluarga kecil — Ministers, Boys, dan Girls.`,
    aside: <PhotoFan photos={photos} />,
  });
}
