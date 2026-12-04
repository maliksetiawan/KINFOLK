import { features } from "@/config/features";
import { ComingSoonBadge, ogContentType, ogSize, renderPageOg } from "@/lib/og";

export const alt = "Kegiatan KINFOLK — jejak kebersamaan dari tahun ke tahun";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  if (!features.activities) {
    return renderPageOg({
      eyebrow: "Kegiatan KINFOLK",
      title: "Kegiatan",
      description: "Galeri gathering, meetup, dan event online KINFOLK sedang disiapkan.",
      aside: <ComingSoonBadge />,
    });
  }
  return renderPageOg({
    eyebrow: "Jejak Kebersamaan",
    title: "Kegiatan",
    description: "Bukber, karaoke, movie date, sampai mini gathering — jejak kegiatan KINFOLK dari tahun ke tahun.",
  });
}
