"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, Lock, LogIn, LogOut, UserPlus } from "lucide-react";
import { accountClient, friendlyError, NotConfirmedError, signIn, signOut, type AccountConfig } from "@/lib/character/account";
import { cn } from "@/lib/format";

type Reg = { nama: string; nickname: string } | null;
type Info = { jumlah: number; tutup: string; kuota: number | null; buka: boolean };

const fmtTutup = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso)) + " WIB";

const input =
  "w-full rounded-md border border-white/10 bg-black/60 px-3 py-2.5 text-sm text-white placeholder:text-white/35 outline-none transition focus:border-red-500/70 focus:ring-2 focus:ring-red-500/20";
const btn =
  "inline-flex items-center justify-center gap-2 rounded-md bg-linear-to-b from-red-500 to-red-700 px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-white shadow-[0_0_24px_rgba(239,68,68,0.35)] transition hover:from-red-400 hover:to-red-600 disabled:opacity-50";

/**
 * Pendaftaran Liga KINFOLK: wajib login (akun KINFOLK yang sama dengan menu Karakter) → isi nama & nickname.
 * Satu akun & satu orang hanya bisa daftar sekali (tidak bisa diubah), sebelum batas waktu dan selama kuota ada.
 * Semua aturan dicek di server (liga_daftar); tampilan di sini hanya cerminannya.
 */
export default function Registration({ config, signupHref }: { config: AccountConfig | null; signupHref: string | null }) {
  const [phase, setPhase] = useState<"loading" | "out" | "in">("loading");
  const [username, setUsername] = useState<string | null>(null);
  const [reg, setReg] = useState<Reg>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [nama, setNama] = useState("");
  const [nick, setNick] = useState("");

  useEffect(() => {
    if (!config) return;
    const sb = accountClient(config);
    let alive = true;
    const load = async (userId: string | null) => {
      if (!alive) return;
      if (!userId) {
        setPhase("out");
        setReg(null);
        return;
      }
      const [{ data: prof }, { data: mine }] = await Promise.all([
        sb.from("profiles").select("username").eq("id", userId).maybeSingle(),
        sb.from("liga_peserta").select("nama, nickname").eq("user_id", userId).maybeSingle(),
      ]);
      if (!alive) return;
      setUsername((prof?.username as string | undefined) ?? null);
      const r = (mine as Reg) ?? null;
      setReg(r);
      setPhase("in");
    };
    sb.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => void load(session?.user.id ?? null));
    sb.rpc("liga_info").then(({ data, error: e }) => alive && !e && data && setInfo(data as Info));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [config]);

  if (!config) {
    return <p className="text-sm text-white/60">Pendaftaran belum tersedia (server akun belum dikonfigurasi).</p>;
  }

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(config, id, pw);
      setPw("");
    } catch (err) {
      setError(err instanceof NotConfirmedError ? "Akun belum diaktifkan. Cek email kamu dan klik link aktivasi dulu." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const daftar = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);
    const { data, error: err } = await accountClient(config).rpc("liga_daftar", { p_nama: nama, p_nickname: nick });
    setBusy(false);
    if (err) {
      const m = err.message.toLowerCase();
      setError(m.includes("could not find") || m.includes("does not exist") ? "Pendaftaran belum dibuka (database liga belum disiapkan)." : friendlyError(err.message));
      return;
    }
    const r = data as { nama: string; nickname: string };
    setInfo((i) => (i ? { ...i, jumlah: i.jumlah + 1, buka: i.kuota === null || i.jumlah + 1 < i.kuota } : i));
    setReg({ nama: r.nama, nickname: r.nickname });
    setDone(true);
  };

  return (
    <div className="rounded-lg border border-red-500/25 bg-linear-to-b from-red-950/40 to-black/70 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-[family-name:var(--font-oswald)] text-2xl uppercase tracking-wide text-white">Daftar Liga</h3>
        {info ? (
          <span className="rounded-sm bg-white/10 px-2 py-1 text-xs text-white/75">
            {info.jumlah}
            {info.kuota ? `/${info.kuota}` : ""} peserta terdaftar
          </span>
        ) : null}
      </div>
      {info ? (
        <p className={cn("mt-2 flex items-center gap-1.5 text-xs", info.buka ? "text-white/60" : "text-rose-300")}>
          {info.buka ? <Clock className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
          {info.buka ? `Pendaftaran ditutup ${fmtTutup(info.tutup)}` : new Date(info.tutup) < new Date() ? `Pendaftaran sudah ditutup (${fmtTutup(info.tutup)})` : "Kuota peserta sudah penuh"}
        </p>
      ) : null}

      {phase === "loading" ? (
        <p className="mt-4 inline-flex items-center gap-2 text-sm text-white/60">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Memeriksa login…
        </p>
      ) : phase === "out" ? (
        <form onSubmit={login} className="mt-4 space-y-3">
          <p className="text-sm text-white/70">Login dulu dengan akun KINFOLK-mu untuk mendaftar.</p>
          <input className={input} placeholder="ID atau email" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} required />
          <input className={input} type="password" placeholder="Password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={btn} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />} Login
            </button>
            {signupHref ? (
              <Link href={signupHref} className="text-sm text-white/60 underline-offset-4 hover:text-white hover:underline">
                Belum punya akun? Buat akun dulu
              </Link>
            ) : null}
          </div>
        </form>
      ) : (
        <form onSubmit={daftar} className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-white/70">
            <span>
              Login sebagai <b className="text-white">{username ?? "akunmu"}</b>
            </span>
            <button type="button" onClick={() => void signOut(config)} className="inline-flex items-center gap-1.5 text-xs text-white/50 hover:text-white">
              <LogOut className="size-3.5" aria-hidden /> Keluar
            </button>
          </div>
          {reg ? (
            <div className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
              <p className="flex items-center gap-2 font-semibold text-emerald-200">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {done ? "Pendaftaran berhasil!" : "Kamu sudah terdaftar"}
              </p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-emerald-200/60">Nama</dt>
                <dd className="font-medium text-white">{reg.nama}</dd>
                <dt className="text-emerald-200/60">Nickname</dt>
                <dd className="font-medium text-white">{reg.nickname}</dd>
              </dl>
              <p className="mt-2 text-xs text-emerald-200/60">Satu akun hanya bisa daftar sekali. Kalau ada data yang salah, hubungi panitia.</p>
            </div>
          ) : info && !info.buka ? (
            <p className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2 text-sm text-white/70">
              <Lock className="size-4 shrink-0" aria-hidden /> Pendaftaran sudah ditutup — sampai jumpa di musim berikutnya!
            </p>
          ) : (
            <>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/50">
                Nama
                <input className={cn(input, "mt-1.5 normal-case tracking-normal")} placeholder="Nama lengkap" value={nama} onChange={(e) => setNama(e.target.value)} minLength={2} maxLength={40} required />
              </label>
              <label className="block text-xs uppercase tracking-[0.18em] text-white/50">
                Nickname
                <input className={cn(input, "mt-1.5 normal-case tracking-normal")} placeholder="Nama di dalam game" value={nick} onChange={(e) => setNick(e.target.value)} minLength={2} maxLength={20} required />
              </label>
              <p className="text-xs text-white/50">Cek lagi sebelum kirim — pendaftaran hanya bisa sekali dan tidak bisa diubah.</p>
              {error ? <p className="text-sm text-rose-300">{error}</p> : null}
              <button type="submit" className={btn} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />} Daftar sekarang
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
