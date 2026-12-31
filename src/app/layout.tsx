import { features } from "@/config/features";
import type { Metadata, Viewport } from "next";
import { Anton, Cinzel, Geist, Instrument_Sans, Instrument_Serif } from "next/font/google";
import Footer from "@/components/Footer";
import { LOGO_SRC } from "@/components/Logo";
import { siteUrl } from "@/config/site";
import CursorLabel from "@/components/motion/CursorLabel";
import SmoothScroll from "@/components/motion/SmoothScroll";
import { Analytics } from "@vercel/analytics/next";
import MusicPlayer from "@/components/MusicPlayer";
import AuroraBackground from "@/components/motion/AuroraBackground";
import MotionProvider from "@/components/MotionProvider";
import Navbar from "@/components/Navbar";
import { communityProfile, soundtrack, soundtrackTracks } from "@/data/kinfolk-data";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Cinzel & Geist hanya untuk halaman game (tema lama, lihat .theme-classic).
const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
});

// Desain "editorial zine": judul Anton (seperti poster THE KINFOLK), teks Instrument Sans, aksen Instrument Serif.
const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const accent = Instrument_Serif({ variable: "--font-accent", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  // Isi NEXT_PUBLIC_SITE_URL dengan domain asli saat deploy (mis. https://kinfolk.id).
  metadataBase: new URL(siteUrl()),
  title: {
    default: "KINFOLK",
    template: "%s — KINFOLK",
  },
  description: communityProfile.shortDescription,
  icons: {
    icon: LOGO_SRC,
    apple: LOGO_SRC,
  },
  // Gambar preview dibuat oleh file opengraph-image.tsx di tiap route.
  openGraph: {
    title: "KINFOLK",
    description: communityProfile.shortDescription,
    siteName: "KINFOLK",
    locale: "id_ID",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "KINFOLK",
    description: communityProfile.shortDescription,
  },
};

export const viewport: Viewport = {
  themeColor: "#0f0c09",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${cinzel.variable} ${anton.variable} ${body.variable} ${accent.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <MotionProvider>
          <AuroraBackground />
          <a
            href="#konten"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:text-ink-950"
          >
            Lewati ke konten
          </a>
          <Navbar />
          {/* overflow-x-clip: hiasan glow yang melewati tepi layar tidak membuat halaman melebar di HP. */}
          <main id="konten" className="flex-1 overflow-x-clip">
            {children}
          </main>
          <Footer />
          {features.music ? <MusicPlayer playlist={soundtrack} tracks={soundtrackTracks} /> : null}
          <SmoothScroll />
          <CursorLabel />
          <Analytics />
        </MotionProvider>
      </body>
    </html>
  );
}
