import type { Metadata } from "next";
import { notFound } from "next/navigation";
import KarakterGate from "@/components/character/KarakterGate";
import { supabaseConfig } from "@/config/site";
import { features } from "@/config/features";

const description = "Rakit karakter 3D KINFOLK-mu sendiri — campur kepala, badan, dan kaki, pilih bahan, aura, dan suasana — lalu simpan kartunya.";

export const metadata: Metadata = {
  title: "Create Your Character",
  description,
  openGraph: { title: "Create Your Character — KINFOLK", description },
  twitter: { card: "summary_large_image", title: "Create Your Character — KINFOLK", description },
};

export default function KarakterPage() {
  if (!features.characters) notFound();
  // Kunci publishable aman dikirim ke browser (dibatasi RLS). Tanpa Supabase → studio tanpa akun.
  const account = supabaseConfig.url && supabaseConfig.publishableKey ? { url: supabaseConfig.url, key: supabaseConfig.publishableKey } : null;

  return (
    <section aria-label="Studio karakter">
      <h1 className="sr-only">Create Your Character</h1>
      <KarakterGate config={account} />
    </section>
  );
}
