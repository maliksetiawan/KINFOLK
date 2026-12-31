/**
 * Latar seluruh website: hitam kopi polos + butiran film (grain) + vignette tipis.
 * Sengaja tanpa cahaya/blob bergerak — yang "hidup" itu fotonya, bukan latarnya.
 * (Nama komponen dipertahankan supaya pemakainya tidak perlu diubah.)
 */
export default function AuroraBackground() {
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-ink-950" />
        <div className="aurora-grain" />
        <div className="aurora-vignette" />
      </div>
      {/* Grain tipis di atas semua konten (termasuk foto) biar terasa seperti cetakan film. */}
      <div aria-hidden className="film-grain pointer-events-none fixed inset-0 z-[70]" />
    </>
  );
}
