import { activities, activityCategoryLabels, upcomingEvents } from "@/data/kinfolk-data";
import { formatDate } from "@/lib/format";
import { features } from "@/config/features";
import { ComingSoonBadge, ogContentType, ogSize, renderPageOg } from "@/lib/og";

export const alt = "Kegiatan KINFOLK — gathering, meetup, dan gaming/online event";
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
  const next = upcomingEvents[0];

  return renderPageOg({
    eyebrow: "Jejak Kebersamaan",
    title: "Kegiatan",
    description: `${activities.length} momen terdokumentasi — dari kopdar santai hingga grand final liga.`,
    aside: next ? (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: 360,
          padding: 30,
          borderRadius: 28,
          border: "1px solid rgba(157,180,255,0.35)",
          backgroundImage: "linear-gradient(160deg, rgba(74,108,247,0.35), rgba(10,22,48,0.6))",
          boxShadow: "0 30px 80px rgba(47,79,214,0.35)",
        }}
      >
        <span style={{ fontSize: 18, letterSpacing: 5, textTransform: "uppercase", color: "#9db4ff" }}>
          Agenda berikutnya
        </span>
        <span style={{ marginTop: 18, fontFamily: "Cinzel", fontSize: 36, lineHeight: 1.15, color: "#f1f3fa" }}>
          {next.title}
        </span>
        <span style={{ marginTop: 18, fontSize: 22, color: "#dfe5f5" }}>{formatDate(next.date)}</span>
        <span style={{ marginTop: 4, fontSize: 20, color: "#aab4cc" }}>
          {next.location} · {activityCategoryLabels[next.category]}
        </span>
      </div>
    ) : undefined,
  });
}
