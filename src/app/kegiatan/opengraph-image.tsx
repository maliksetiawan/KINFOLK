import { notFound } from "next/navigation";
import { features } from "@/config/features";
import { ogContentType, ogSize, renderPageOg } from "@/lib/og";

export const alt = "Kegiatan KINFOLK — jejak kebersamaan dari tahun ke tahun";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  if (!features.activities) notFound();
  return renderPageOg({
    eyebrow: "Jejak Kebersamaan",
    title: "Kegiatan",
    description: "Bukber, karaoke, movie date, sampai mini gathering — jejak kegiatan KINFOLK dari tahun ke tahun.",
  });
}
