"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { setAudioScene, setGameAudioSuspended } from "@/lib/character/audio";
import { MusicDock } from "./GameMusic";

/** Musik lobi (Pilih Karakter & pembuat karakter). Di dunia, HUD punya pemutar sendiri. */
export function LobbyMusic() {
  const path = usePathname();
  const inWorld = !!path?.startsWith("/karakter/dunia");
  useEffect(() => {
    if (!inWorld) setAudioScene("lobby");
  }, [inWorld]);
  // Layout /karakter: musik game hanya di bagian game. Keluar ke halaman web lain → semua audio game dijeda;
  // kembali → dilanjutkan.
  useEffect(() => {
    setGameAudioSuspended(false);
    return () => setGameAudioSuspended(true);
  }, []);
  return inWorld ? null : <MusicDock />;
}
