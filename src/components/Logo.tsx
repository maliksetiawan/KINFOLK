import Image from "next/image";
import { cn } from "@/lib/format";

export const LOGO_SRC = "/images/kinfolk-logo.jpeg";

const variantAspect = {
  wordmark: "aspect-[12/5]",
  hero: "aspect-[16/10]",
  full: "aspect-square",
} as const;

interface LogoProps {
  /**
   * Kelas untuk wadah logo. Atur lebar (mis. `w-36`) — tinggi mengikuti
   * rasio aspek yang dipotong dari ruang hitam di sekitar tulisan.
   */
  className?: string;
  /**
   * "wordmark" memotong ruang kosong di atas & bawah (untuk navbar/footer),
   * "hero" sedikit lebih lega, "full" menampilkan gambar persegi utuh.
   */
  variant?: "wordmark" | "hero" | "full";
  priority?: boolean;
  sizes?: string;
}

/**
 * Logo resmi KINFOLK. Latar hitam pada file JPEG dihilangkan secara visual
 * dengan `mix-blend-screen` sehingga menyatu dengan background gelap.
 */
export default function Logo({
  className,
  variant = "wordmark",
  priority = false,
  sizes = "200px",
}: LogoProps) {
  return (
    <span
      className={cn(
        "relative block overflow-hidden",
        variantAspect[variant],
        className,
      )}
    >
      <Image
        src={LOGO_SRC}
        alt="KINFOLK"
        fill
        priority={priority}
        sizes={sizes}
        className="object-cover mix-blend-screen"
      />
    </span>
  );
}
