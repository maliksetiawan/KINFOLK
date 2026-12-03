"use server";

import { updateTag } from "next/cache";
import { insertMessage } from "@/lib/guestbook";

export interface GuestbookState {
  status: "idle" | "success" | "error";
  message: string;
}

/** Kirim pesan buku tamu. Field "website" adalah jebakan bot (harus kosong). */
export async function submitGuestbook(_previous: GuestbookState, formData: FormData): Promise<GuestbookState> {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const message = String(formData.get("message") ?? "").trim();
  const trap = String(formData.get("website") ?? "");

  if (trap) return { status: "success", message: "Terima kasih! Pesanmu sudah terkirim." };
  if (name.length < 2 || name.length > 40) return { status: "error", message: "Nama harus 2–40 karakter." };
  if (message.length < 3 || message.length > 400) return { status: "error", message: "Pesan harus 3–400 karakter." };

  const ok = await insertMessage(name, message);
  if (!ok) return { status: "error", message: "Maaf, pesan gagal terkirim. Coba lagi sebentar lagi." };

  // Segarkan daftar pesan agar pesan baru langsung tampil (tanpa menunggu cache).
  updateTag("guestbook");
  return { status: "success", message: "Terima kasih! Pesanmu sudah tampil di buku tamu. ✨" };
}
