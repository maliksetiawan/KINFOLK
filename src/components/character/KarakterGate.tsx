"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2, MailCheck, RotateCw } from "lucide-react";
import CharacterStudio, { type GameAccount } from "@/components/character/CharacterStudio";
import CharacterSelect from "@/components/character/CharacterSelect";
import { gameState } from "@/lib/character/account";
import { parseGear } from "@/lib/character/gear";
import { costumeLook, parseCostume } from "@/lib/character/costumes";
import {
  MAX_SLOTS,
  NotConfirmedError,
  USERNAME_RE,
  accountClient,
  deleteSlot,
  gameNameAvailable,
  getUsername,
  listItems,
  listSlots,
  resendActivation,
  saveSlot,
  signIn,
  signOut,
  signUp,
  type AccountConfig,
} from "@/lib/character/account";
import { cn } from "@/lib/format";
import { GameLogo, GAME_TITLE } from "@/components/character/rpg/GameLogo";
import { AbyssImageBackdrop } from "@/components/character/rpg/AbyssBackdrop";

type Mode = "login" | "register" | "sent";

/**
 * Gerbang menu Karakter: harus login dulu (akun game KINFOLK).
 * Alur: Daftar (ID, email, password) → email aktivasi → klik link → kembali ke sini → Login
 * → Pilih Karakter (3 slot) → buat/edit karakter → Masuk dunia.
 */
export default function KarakterGate({ config }: { config: AccountConfig | null }) {
  const [session, setSession] = useState<{ userId: string; username: string } | null | undefined>(config ? undefined : null);

  useEffect(() => {
    if (!config) return;
    const sb = accountClient(config);
    let cancelled = false;
    const apply = async (userId: string | undefined) => {
      if (!userId) return !cancelled && setSession(null);
      const username = (await getUsername(config, userId)) ?? "pemain";
      if (!cancelled) setSession((prev) => (prev?.userId === userId && prev.username === username ? prev : { userId, username }));
    };
    sb.auth.getSession().then(({ data }) => apply(data.session?.user.id));
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => {
      void apply(s?.user.id);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [config]);

  const account = useMemo<GameAccount | null>(
    () =>
      config && session
        ? {
            username: session.username,
            signOut: () => signOut(config),
            listSlots: () => listSlots(config),
            saveSlot: (input) => saveSlot(config, input),
            deleteSlot: (id) => deleteSlot(config, id),
            nameAvailable: (name, except) => gameNameAvailable(config, name, except),
            maxSlots: MAX_SLOTS,
            listItems: () => listItems(config),
            gearOf: (id) =>
              gameState(config, id).then((st) => ({
                gear: parseGear(st.gear),
                costume: costumeLook(parseCostume(st.costume), st.costumes ?? []),
              })),
          }
        : null,
    [config, session],
  );

  // Supabase belum diatur (mis. lokal tanpa .env) → studio tetap bisa dipakai tanpa akun.
  if (!config) return <CharacterStudio />;

  if (session === undefined) {
    return (
      <div className="grid h-[100svh] place-items-center bg-ink-950 text-silver-300">
        <Loader2 className="size-5 animate-spin" aria-label="Memeriksa akun" />
      </div>
    );
  }

  if (!session || !account) return <AuthScreen config={config} />;
  return <CharacterSelect account={account} />;
}

const inputClass =
  "mt-1.5 w-full rounded-xl border border-violet-300/20 bg-black/55 px-4 py-2.5 text-sm text-white placeholder:text-silver-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] focus:border-rose-300/60 focus:bg-black/70 focus:shadow-[0_0_14px_rgba(225,29,72,0.25)] focus:outline-none";

function AuthScreen({ config }: { config: AccountConfig }) {
  const [mode, setMode] = useState<Mode>("login");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [sentTo, setSentTo] = useState("");
  /** Email akun yang belum aktif (dari login yang ditolak) — tampilkan tombol kirim ulang. */
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async (email: string) => {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      await resendActivation(config, email);
      setNotice(`Email aktivasi dikirim ulang ke ${email}.`);
      setCooldown(60);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResending(false);
    }
  };
  const [form, setForm] = useState({ id: "", email: "", password: "", confirm: "" });

  // Kembali dari link aktivasi di email (?aktif=1) atau link kedaluwarsa (?error_description=…).
  useEffect(() => {
    const url = new URL(window.location.href);
    const params = new URLSearchParams(url.search + "&" + url.hash.replace(/^#/, ""));
    const errDesc = params.get("error_description");
    if (params.get("aktif") || params.get("code")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pesan sekali dari URL aktivasi
      setNotice("Akun kamu sudah aktif! Silakan login.");
    } else if (errDesc) {
      setError(errDesc.toLowerCase().includes("expired") ? "Link aktivasi sudah kedaluwarsa. Coba login — atau daftar ulang untuk mengirim link baru." : errDesc);
    }
    if (params.get("aktif") || params.get("code") || errDesc) {
      url.search = "";
      url.hash = "";
      window.history.replaceState(null, "", url);
    }
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnconfirmed(null);
    if (mode === "register") {
      const id = form.id.trim().toLowerCase();
      if (!USERNAME_RE.test(id)) return setError("ID 3–20 karakter: huruf kecil, angka, atau garis bawah (_).");
      if (form.password.length < 8) return setError("Password minimal 8 karakter.");
      if (form.password !== form.confirm) return setError("Konfirmasi password tidak sama.");
    }
    setBusy(true);
    try {
      if (mode === "register") {
        await signUp(config, { username: form.id, email: form.email, password: form.password });
        setSentTo(form.email.trim());
        setMode("sent");
        setNotice(null);
        setCooldown(60);
      } else {
        await signIn(config, form.id, form.password);
      }
    } catch (err) {
      if (err instanceof NotConfirmedError) setUnconfirmed(err.email);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
    setUnconfirmed(null);
  };

  const resendButton = (email: string) => (
    <button
      type="button"
      disabled={resending || cooldown > 0}
      onClick={() => resend(email)}
      className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 py-2.5 text-sm text-white transition hover:border-white/40 disabled:opacity-50"
    >
      {resending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RotateCw className="size-4" aria-hidden />}
      {cooldown > 0 ? `Kirim ulang email (${cooldown} dtk)` : "Kirim ulang email aktivasi"}
    </button>
  );

  return (
    <div className="relative flex min-h-[100svh] justify-center overflow-hidden bg-[#08030d] px-4 pb-10 pt-[max(9rem,24vh)] text-white">
      {/* Latar gerbang Abyss (gambar penuh + napas zoom + bara api) */}
      <AbyssImageBackdrop />
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center">
      {/* Logo resmi tepat di bawah Gerhana Merah latar; tepi kotak logo dilebur ke kabut (mask + blend lighten) */}
      <GameLogo priority sizes="(max-width: 640px) 90vw, 420px" className="-mb-2 w-[min(24rem,88vw)] drop-shadow-[0_0_28px_rgba(220,38,38,0.35)]" />
      {/* Kartu login: kaca obsidian + bingkai gradien ungu→merah yang mengalir pelan + ornamen sudut runik */}
      <div className="abyss-card-border relative w-full rounded-[1.6rem] p-px shadow-[0_0_40px_-6px_rgba(139,92,246,0.35),0_0_60px_-20px_rgba(220,38,38,0.45)]">
      {(["left-2 top-2 border-l-2 border-t-2", "right-2 top-2 border-r-2 border-t-2", "left-2 bottom-2 border-l-2 border-b-2", "right-2 bottom-2 border-r-2 border-b-2"] as const).map((c) => (
        <span key={c} className={`pointer-events-none absolute z-10 size-4 rounded-[3px] border-rose-300/70 ${c}`} aria-hidden />
      ))}
      <span className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-violet-300/70 bg-[#12061c] p-1" aria-hidden>
        <span className="block size-1.5 bg-rose-400 shadow-[0_0_8px_#fb7185]" />
      </span>
      <div className="w-full rounded-[calc(1.6rem-1px)] bg-[rgba(12,8,22,0.72)] p-6 backdrop-blur-[12px] sm:p-7">
        <div className="flex flex-col items-center text-center">
          <p className="text-[10px] uppercase tracking-[0.4em] text-rose-200/70">{GAME_TITLE}</p>
          <h2 className="mt-2 font-display text-xl font-semibold tracking-wide text-white [text-shadow:0_0_18px_rgba(168,85,247,0.45)]">
            {mode === "login" ? "Masuk ke akun game" : mode === "register" ? "Buat akun game" : "Cek email kamu"}
          </h2>
        </div>

        {mode === "sent" ? (
          <div className="mt-6 space-y-4 text-center text-sm text-silver-300">
            <MailCheck className="mx-auto size-10 text-azure-300" strokeWidth={1.4} aria-hidden />
            <p>
              Link aktivasi sudah dikirim ke <b className="text-white">{sentTo}</b>. Buka emailnya (cek juga folder Spam/Promosi), klik{" "}
              <b className="text-white">Aktifkan akun</b>, lalu login di sini.
            </p>
            {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">{notice}</p>}
            {error && (
              <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}
            <p className="text-xs text-silver-500">Belum masuk juga?</p>
            {resendButton(sentTo)}
            <button type="button" onClick={() => switchTo("login")} className="w-full rounded-full bg-white py-2.5 text-sm font-medium text-ink-950 transition hover:bg-silver-100">
              Ke halaman login
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-3.5" noValidate>
            {notice && (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-sm text-emerald-200">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {notice}
              </p>
            )}
            <label className="block">
              <span className="text-xs text-silver-400">{mode === "login" ? "ID atau email" : "ID pemain"}</span>
              <input
                value={form.id}
                onChange={set("id")}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder={mode === "login" ? "ID atau email" : "mis. ashura_01"}
                className={inputClass}
              />
              {mode === "register" && <span className="mt-1 block text-[11px] text-silver-500">3–20 huruf kecil, angka, atau _</span>}
            </label>
            {mode === "register" && (
              <label className="block">
                <span className="text-xs text-silver-400">Email</span>
                <input type="email" value={form.email} onChange={set("email")} autoComplete="email" required placeholder="nama@gmail.com" className={inputClass} />
              </label>
            )}
            <label className="block">
              <span className="text-xs text-silver-400">Password</span>
              <span className="relative block">
                <input
                  type={showPw ? "text" : "password"}
                  value={form.password}
                  onChange={set("password")}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  placeholder={mode === "register" ? "minimal 8 karakter" : "••••••••"}
                  className={cn(inputClass, "pr-11")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-3 top-1/2 mt-[3px] -translate-y-1/2 text-silver-400 hover:text-white"
                >
                  {showPw ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </span>
            </label>
            {mode === "register" && (
              <label className="block">
                <span className="text-xs text-silver-400">Ulangi password</span>
                <input type={showPw ? "text" : "password"} value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required className={inputClass} />
              </label>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2.5 text-sm text-rose-200">
                {error}
              </p>
            )}
            {unconfirmed && mode === "login" && resendButton(unconfirmed)}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#b91c1c] via-[#be185d] to-[#7c3aed] py-2.5 text-sm font-bold tracking-wide text-white shadow-[0_0_18px_rgba(220,38,38,0.55),0_0_30px_-6px_rgba(124,58,237,0.6)] ring-1 ring-rose-300/40 transition hover:brightness-115 hover:shadow-[0_0_26px_rgba(244,63,94,0.75),0_0_36px_-6px_rgba(139,92,246,0.8)] disabled:opacity-60"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {mode === "login" ? "Masuk" : "Daftar"}
            </button>

            <p className="pt-1 text-center text-xs text-silver-400">
              {mode === "login" ? (
                <>
                  Belum punya akun?{" "}
                  <button type="button" onClick={() => switchTo("register")} className="font-medium text-white underline-offset-4 hover:underline">
                    Daftar
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?{" "}
                  <button type="button" onClick={() => switchTo("login")} className="font-medium text-white underline-offset-4 hover:underline">
                    Masuk
                  </button>
                </>
              )}
            </p>
          </form>
        )}
      </div>
      </div>
      </div>
    </div>
  );
}
