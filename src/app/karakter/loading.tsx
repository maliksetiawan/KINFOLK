import { Loader2 } from "lucide-react";

/** Tampil seketika saat menu Karakter diklik, selagi halaman studio disiapkan. */
export default function KarakterLoading() {
  return (
    <div className="grid h-[100svh] place-items-center bg-[radial-gradient(ellipse_90%_70%_at_50%_30%,#1d2433,#07080c)] text-silver-300">
      <p className="flex items-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat karakter…
      </p>
    </div>
  );
}
