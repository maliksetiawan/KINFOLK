"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, Send, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { submitGuestbook, type GuestbookState } from "./actions";

const initialState: GuestbookState = { status: "idle", message: "" };
const MAX = 400;

export default function GuestbookForm({ enabled }: { enabled: boolean }) {
  const [state, formAction, pending] = useActionState(submitGuestbook, initialState);
  const [length, setLength] = useState(0);
  const sent = state.status === "success";

  if (!enabled) {
    return (
      <div className="surface rounded-3xl p-7 text-center text-sm leading-relaxed text-silver-400">
        Buku tamu sedang disiapkan dan akan segera bisa diisi. Sementara itu, sapa kami di Instagram @bykinfolk!
      </div>
    );
  }

  return (
    <form action={formAction} className="surface relative space-y-4 rounded-3xl p-6 sm:p-7" key={sent ? "sent" : "form"}>
      {/* Jebakan bot: disembunyikan dari manusia */}
      <div className="absolute -left-[9999px]" aria-hidden>
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div>
        <label htmlFor="gb-name" className="text-xs font-medium uppercase tracking-[0.2em] text-silver-400">
          Nama
        </label>
        <input
          id="gb-name"
          name="name"
          required
          minLength={2}
          maxLength={40}
          autoComplete="nickname"
          placeholder="Nama atau nickname"
          className="mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-silver-100 placeholder:text-silver-600 transition focus:border-white/35 focus:outline-none"
        />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="gb-message" className="text-xs font-medium uppercase tracking-[0.2em] text-silver-400">
            Pesan
          </label>
          <span className="text-[11px] tabular-nums text-silver-600">
            {length}/{MAX}
          </span>
        </div>
        <textarea
          id="gb-message"
          name="message"
          required
          minLength={3}
          maxLength={MAX}
          rows={4}
          onChange={(event) => setLength(event.target.value.length)}
          placeholder="Tulis kenangan, ucapan, atau sapaan untuk keluarga KINFOLK…"
          className="mt-2 w-full resize-none rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-silver-100 placeholder:text-silver-600 transition focus:border-white/35 focus:outline-none"
        />
      </div>

      <AnimatePresence>
        {state.status !== "idle" ? (
          <motion.p
            key={state.message}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
            className={
              state.status === "success"
                ? "flex items-start gap-2 text-sm text-emerald-300"
                : "flex items-start gap-2 text-sm text-rose-300"
            }
          >
            {state.status === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            {state.message}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-white to-silver-300 px-6 py-3 text-sm font-semibold text-ink-950 transition hover:shadow-[0_0_30px_rgba(255,255,255,0.3)] disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
        {pending ? "Mengirim…" : "Kirim pesan"}
      </button>
      <p className="text-center text-[11px] text-silver-600">
        Pesan langsung tampil. Pesan yang melanggar Pedoman Keluarga akan disembunyikan para Minister.
      </p>
    </form>
  );
}
