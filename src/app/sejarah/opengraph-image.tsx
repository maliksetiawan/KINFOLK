import { communityProfile, timelineEvents } from "@/data/kinfolk-data";
import { features } from "@/config/features";
import { ComingSoonBadge, ogContentType, ogSize, renderPageOg } from "@/lib/og";

export const alt = "Sejarah KINFOLK — perjalanan dari tujuh teman menjadi keluarga lintas kota";
export const size = ogSize;
export const contentType = ogContentType;

// Tahun unik dari data sejarah, mis. 2023, 2024, 2025, 2026.
const years = [...new Set(timelineEvents.map((event) => event.year.slice(0, 4)))];

export default function Image() {
  if (!features.history) {
    return renderPageOg({
      eyebrow: "Sejarah KINFOLK",
      title: "Sejarah",
      description: "Kisah perjalanan KINFOLK sedang kami tulis bersama seluruh keluarga. Nantikan ceritanya!",
      aside: <ComingSoonBadge />,
    });
  }
  return renderPageOg({
    eyebrow: `${communityProfile.foundedYear} — Sekarang`,
    title: "Sejarah",
    description: "Setiap pohon tumbuh dari benih kecil. Kisah bagaimana akar keluarga kami menjalar, era demi era.",
    aside: (
      <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
        <div
          style={{
            position: "absolute",
            left: 10,
            top: 20,
            bottom: 20,
            width: 2,
            backgroundImage: "linear-gradient(180deg, #ffffff, rgba(157,180,255,0.3))",
          }}
        />
        {years.map((year, index) => (
          <div key={year} style={{ display: "flex", alignItems: "center", gap: 24, height: 96 }}>
            <div
              style={{
                flexShrink: 0,
                width: 22,
                height: 20,
                borderRadius: 9999,
                border: "2px solid rgba(255,255,255,0.8)",
                backgroundColor: index === years.length - 1 ? "#ffffff" : "#050b1a",
                boxShadow: "0 0 14px rgba(255,255,255,0.6)",
              }}
            />
            <span
              style={{
                fontFamily: "Cinzel",
                fontSize: 64,
                color: index === years.length - 1 ? "#f1f3fa" : "rgba(241,243,250,0.45)",
              }}
            >
              {year}
            </span>
          </div>
        ))}
      </div>
    ),
  });
}
