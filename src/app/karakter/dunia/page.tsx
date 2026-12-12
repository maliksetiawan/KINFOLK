import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WorldView from "@/components/character/WorldView";
import { features } from "@/config/features";
import { supabaseConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "KINFOLK: Realms of the Abyss",
  description: "KINFOLK: Realms of the Abyss — MMORPG dark fantasy: enam dunia dari Whispering Woods sampai Abyssal Demon Realm.",
};

export default function DuniaPage() {
  if (!features.characters) notFound();
  // Kunci publishable aman dikirim ke browser (dibatasi RLS). Tanpa Supabase → dunia tanpa akun (mode lokal).
  const account = supabaseConfig.url && supabaseConfig.publishableKey ? { url: supabaseConfig.url, key: supabaseConfig.publishableKey } : null;

  return (
    <section aria-label="KINFOLK: Realms of the Abyss">
      <h1 className="sr-only">KINFOLK: Realms of the Abyss</h1>
      <WorldView account={account} history={features.history} />
    </section>
  );
}
