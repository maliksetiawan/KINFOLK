/**
 * Pembuat gambar preview link (Open Graph) bertema KINFOLK.
 * Dipakai oleh file `opengraph-image.tsx` di tiap route; gambar dibuat saat build.
 */
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import sharp from "sharp";

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

// Aset dibaca sekali per proses (tidak bergantung pada request). Path ditulis
// literal agar build hanya menyertakan folder src/assets/og, bukan seluruh proyek.
const [logoPng, cinzelFont, geistFont] = await Promise.all([
  readFile(join(process.cwd(), "src/assets/og/kinfolk-logo-alpha.png")),
  readFile(join(process.cwd(), "src/assets/og/Cinzel-SemiBold.woff")),
  readFile(join(process.cwd(), "src/assets/og/Geist-Regular.ttf")),
]);

/** Rasio logo transparan (960×459). */
const LOGO_RATIO = 459 / 960;
const logoSrc = `data:image/png;base64,${logoPng.toString("base64")}`;

const COLORS = {
  title: "#f1f3fa",
  body: "#aab4cc",
  muted: "#7c8aa8",
  azure: "#9db4ff",
};

/**
 * Poster/foto di-crop 3:4 lalu diperkecil — Satori tidak mendukung
 * object-position secara andal. `file` harus path literal (lihat pemanggil)
 * agar build bisa menganalisisnya tanpa menelusuri seluruh proyek.
 */
export async function posterDataUrl(
  file: string,
  gravity: "north" | "east" | "centre" = "centre",
): Promise<string> {
  const buffer = await sharp(file)
    .resize({ width: 300, height: 400, fit: "cover", position: gravity })
    .jpeg({ quality: 80 })
    .toBuffer();
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

function pseudoRandom(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const sparkles = Array.from({ length: 26 }, (_, index) => ({
  left: Math.round(pseudoRandom(index, 1) * 1200),
  top: Math.round(pseudoRandom(index, 2) * 630),
  size: 2 + Math.round(pseudoRandom(index, 3) * 3),
  opacity: 0.35 + pseudoRandom(index, 4) * 0.6,
}));

/** Latar navy + nebula biru + kilau + bingkai silver tipis. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: "#050b1a",
        backgroundImage:
          "radial-gradient(circle at 50% -10%, rgba(74,108,247,0.55), rgba(5,11,26,0) 55%), radial-gradient(circle at 0% 100%, rgba(47,79,214,0.35), rgba(5,11,26,0) 50%), radial-gradient(circle at 100% 90%, rgba(157,180,255,0.18), rgba(5,11,26,0) 45%)",
        fontFamily: "Geist",
        color: COLORS.body,
      }}
    >
      {sparkles.map((sparkle, index) => (
        <div
          key={index}
          style={{
            position: "absolute",
            left: sparkle.left,
            top: sparkle.top,
            width: sparkle.size,
            height: sparkle.size,
            borderRadius: 9999,
            backgroundColor: "white",
            opacity: sparkle.opacity,
            boxShadow: "0 0 8px 2px rgba(255,255,255,0.6)",
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 24,
          top: 24,
          right: 24,
          bottom: 24,
          borderRadius: 28,
          border: "1px solid rgba(255,255,255,0.14)",
        }}
      />
      {children}
    </div>
  );
}

function Footer() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontSize: 20,
        color: COLORS.muted,
        letterSpacing: 1,
      }}
    >
      <div style={{ width: 40, height: 1, backgroundColor: "rgba(255,255,255,0.35)" }} />
      <span>Instagram @bykinfolk · Facebook thekinfolkarea</span>
    </div>
  );
}

const fonts = [
  { name: "Geist", data: geistFont, weight: 400 as const, style: "normal" as const },
  { name: "Cinzel", data: cinzelFont, weight: 600 as const, style: "normal" as const },
];

/** Gambar preview Beranda: logo besar di tengah + tagline. */
export function renderHomeOg(tagline: string): ImageResponse {
  const logoWidth = 820;
  return new ImageResponse(
    (
      <Frame>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            padding: "40px 80px 70px",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 300,
              top: 120,
              width: 600,
              height: 300,
              borderRadius: 9999,
              backgroundColor: "rgba(111,143,255,0.18)",
              filter: "blur(70px)",
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori hanya mendukung <img> */}
          <img src={logoSrc} width={logoWidth} height={Math.round(logoWidth * LOGO_RATIO)} alt="" />
          <div
            style={{
              marginTop: 8,
              fontFamily: "Cinzel",
              fontSize: 34,
              color: "#dfe5f5",
              textAlign: "center",
              maxWidth: 900,
            }}
          >
            {tagline}
          </div>
          <div style={{ display: "flex", marginTop: 28 }}>
            <Footer />
          </div>
        </div>
      </Frame>
    ),
    { ...ogSize, fonts },
  );
}

interface PageOgOptions {
  eyebrow: string;
  title: string;
  description: string;
  /** Elemen tambahan di sisi kanan (foto, linimasa, agenda, ...). */
  aside?: ReactNode;
}

/** Gambar preview halaman dalam: logo kecil, eyebrow, judul, deskripsi, dan aside. */
export function renderPageOg({ eyebrow, title, description, aside }: PageOgOptions): ImageResponse {
  const logoWidth = 300;
  return new ImageResponse(
    (
      <Frame>
        <div style={{ display: "flex", width: "100%", height: "100%", padding: "64px 72px" }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Satori hanya mendukung <img> */}
            <img src={logoSrc} width={logoWidth} height={Math.round(logoWidth * LOGO_RATIO)} alt="" />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  fontSize: 20,
                  letterSpacing: 6,
                  textTransform: "uppercase",
                  color: COLORS.azure,
                }}
              >
                <div style={{ width: 36, height: 1, backgroundColor: COLORS.azure }} />
                {eyebrow}
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontFamily: "Cinzel",
                  fontSize: 76,
                  lineHeight: 1.05,
                  color: COLORS.title,
                }}
              >
                {title}
              </div>
              <div style={{ marginTop: 18, fontSize: 26, lineHeight: 1.45, color: COLORS.body, maxWidth: 620 }}>
                {description}
              </div>
            </div>
            <Footer />
          </div>
          {aside ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 400 }}>
              {aside}
            </div>
          ) : null}
        </div>
      </Frame>
    ),
    { ...ogSize, fonts },
  );
}

/** Lencana besar "Coming Soon" untuk sisi kanan gambar preview. */
export function ComingSoonBadge() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "36px 44px",
        borderRadius: 32,
        border: "1px solid rgba(157,180,255,0.4)",
        backgroundImage: "linear-gradient(160deg, rgba(74,108,247,0.35), rgba(10,22,48,0.6))",
        boxShadow: "0 30px 80px rgba(47,79,214,0.4)",
      }}
    >
      <span style={{ fontSize: 18, letterSpacing: 6, textTransform: "uppercase", color: "#9db4ff" }}>
        Coming Soon
      </span>
      <span style={{ marginTop: 12, fontFamily: "Cinzel", fontSize: 44, color: "#f1f3fa" }}>Segera Hadir</span>
    </div>
  );
}

/** URL dasar situs untuk mengambil aset publik saat gambar dibuat di server. */
function siteOrigin(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

/**
 * Foto portrait anggota (2:3) di-crop 3:4 di sekitar titik wajah. Diambil lewat
 * URL situs (CDN), karena file /public tidak tersedia di server function Vercel.
 * Mengembalikan null bila foto tidak bisa diambil.
 */
export async function portraitFromPublic(publicPath: string, focusY = 30): Promise<string | null> {
  try {
    const response = await fetch(new URL(publicPath, siteOrigin()), { cache: "force-cache" });
    if (!response.ok) return null;
    const image = sharp(Buffer.from(await response.arrayBuffer()));
    const { width = 0, height = 0 } = await image.metadata();
    const cropHeight = Math.min(height, Math.round((width * 4) / 3));
    const top = Math.round((height - cropHeight) * (focusY / 100));
    const buffer = await image
      .extract({ left: 0, top, width, height: cropHeight })
      .resize({ width: 330, height: 440 })
      .jpeg({ quality: 82 })
      .toBuffer();
    return `data:image/jpeg;base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Tiga foto portrait yang disusun menyerupai kipas (atau satu kartu besar dengan `single`). */
export function PhotoFan({ photos, single = false }: { photos: Array<{ src: string; name: string }>; single?: boolean }) {
  const rotations = [-9, 0, 9];
  const offsets = [-120, 0, 120];
  const first = photos[0];
  if (single && first) {
    return (
      <div
        style={{
          display: "flex",
          width: 300,
          height: 400,
          borderRadius: 28,
          overflow: "hidden",
          border: "2px solid rgba(255,255,255,0.4)",
          transform: "rotate(4deg)",
          boxShadow: "0 30px 80px rgba(47,79,214,0.5)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori hanya mendukung <img> */}
        <img src={first.src} width={300} height={400} alt="" />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", position: "relative", width: 400, height: 420 }}>
      {[0, 2, 1].map((index) => {
        const photo = photos[index];
        if (!photo) return null;
        return (
        <div
          key={photo.name}
          style={{
            position: "absolute",
            left: 90 + offsets[index],
            top: index === 1 ? 10 : 40,
            width: 220,
            height: 293,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            borderRadius: 22,
            overflow: "hidden",
            border: "2px solid rgba(255,255,255,0.35)",
            transform: `rotate(${rotations[index]}deg)`,
            boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori hanya mendukung <img> */}
          <img
            src={photo.src}
            width={220}
            height={293}
            alt=""
            style={{ position: "absolute", left: 0, top: 0 }}
          />
          <div
            style={{
              display: "flex",
              padding: "40px 14px 12px",
              backgroundImage: "linear-gradient(180deg, rgba(5,11,26,0), rgba(5,11,26,0.9))",
              fontFamily: "Cinzel",
              fontSize: 22,
              color: "#f1f3fa",
            }}
          >
            {photo.name}
          </div>
        </div>
        );
      })}
    </div>
  );
}
