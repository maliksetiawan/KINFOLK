import { join } from "node:path";
import { memberGroups } from "@/data/kinfolk-data";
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

const total = memberGroups.reduce((sum, group) => sum + group.members.length, 0);

export default function Image() {
  return renderPageOg({
    eyebrow: "Keluarga Kami",
    title: "Anggota",
    description: `${total} kin dalam tiga keluarga kecil — Ministers, Boys, dan Girls.`,
    aside: <PhotoFan photos={photos} />,
  });
}
