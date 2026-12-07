import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WorldView from "@/components/character/WorldView";
import { features } from "@/config/features";

export const metadata: Metadata = {
  title: "Dunia KINFOLK",
  description: "Jelajahi padang rumput KINFOLK dengan karakter buatanmu sendiri.",
};

export default function DuniaPage() {
  if (!features.characters) notFound();

  return (
    <section aria-label="Dunia KINFOLK">
      <h1 className="sr-only">Dunia KINFOLK</h1>
      <WorldView />
    </section>
  );
}
