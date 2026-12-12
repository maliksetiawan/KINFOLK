"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Mountain, Pencil, Trash2, User } from "lucide-react";
import CharacterStudio, { type GameAccount } from "@/components/character/CharacterStudio";
import type { GameCharacter } from "@/lib/character/account";
import { ExpBar, LevelName, TitleBadge } from "@/components/character/rpg/LevelTitle";
import { decodeConfig, eyeColors, hairColors, hexOf, roles, skins } from "@/lib/character/config";
import { fmt, gearLook, gearTotals, type GearItem } from "@/lib/character/gear";
import { costumeConfig, type CostumeLook } from "@/lib/character/costumes";
import { combatProfile, parseAlloc } from "@/lib/character/progression";
import type { RosterEntry } from "@/lib/character/glade";
import { cn } from "@/lib/format";
import { GladeBackdrop } from "./rpg/GladeBackdrop";
import { GameLogo } from "@/components/character/rpg/GameLogo";

type Screen = { kind: "select" } | { kind: "create"; slot: number; existing?: GameCharacter };

/**
 * Setelah login: layar Pilih Karakter (maks. 3 slot) → buat / edit / hapus / masuk dunia.
 * Pembuat karakter dibuka di atas layar ini untuk slot yang dipilih.
 */
export default function CharacterSelect({ account }: { account: GameAccount }) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ kind: "select" });
  const [items, setItems] = useState<GameCharacter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  // Belum punya karakter sama sekali → langsung ke layar Buat Karakter (sekali; "Batal" kembali ke daftar).
  const [autoCreate, setAutoCreate] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // Gear tiap karakter (id → daftar) untuk tampilan 3D & stat — sama seperti di dunia.
  const [gearMap, setGearMap] = useState<Record<number, { gear: GearItem[]; costume: CostumeLook | null }>>({});

  const refresh = useCallback(async () => {
    try {
      setItems(await account.listSlots());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setItems((prev) => prev ?? []);
    }
  }, [account]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat slot dari server saat layar dibuka
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!items || !account.gearOf) return;
    const missing = items.filter((i) => !(i.id in gearMap));
    if (!missing.length) return;
    let alive = true;
    void Promise.all(missing.map((i) => account.gearOf!(i.id).then((g) => [i.id, g] as const).catch(() => [i.id, { gear: [] as GearItem[], costume: null }] as const))).then((rows) => {
      if (alive) setGearMap((m) => ({ ...m, ...Object.fromEntries(rows) }));
    });
    return () => {
      alive = false;
    };
  }, [items, account, gearMap]);

  // Mesin 3D & kit karakter mulai diunduh di belakang layar selagi pemain memilih slot.
  useEffect(() => {
    void import("@/lib/character/modular").then((m) => m.preloadKits());
  }, []);

  const firstRun = screen.kind === "select" && autoCreate && !!items && items.length === 0 && !error;
  if (screen.kind === "create" || firstRun) {
    const slot = screen.kind === "create" ? screen.slot : 1;
    const existing = screen.kind === "create" ? screen.existing : undefined;
    return (
      <CharacterStudio
        target={{
          account,
          slot,
          existing,
          onDone: (saved) => {
            setAutoCreate(false);
            setScreen({ kind: "select" });
            if (saved) setItems((prev) => [...(prev ?? []).filter((i) => i.slot !== saved.slot), saved].sort((a, b) => a.slot - b.slot));
            // Karakter baru → langsung masuk dunia.
            if (saved && !existing) router.push(`/karakter/dunia?slot=${saved.id}`);
          },
        }}
      />
    );
  }

  const remove = async (item: GameCharacter) => {
    setBusy(item.id);
    setError(null);
    try {
      await account.deleteSlot(item.id);
      setConfirmDelete(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const enter = (item: GameCharacter) => {
    if (!decodeConfig(item.code)) return;
    router.push(`/karakter/dunia?slot=${item.id}`);
  };

  const slots = Array.from({ length: account.maxSlots }, (_, i) => i + 1);
  const roster: RosterEntry[] = items
    ? slots.map((slot) => {
        const item = items.find((i) => i.slot === slot);
        const base = item ? decodeConfig(item.code) : null;
        const worn = item ? gearMap[item.id] : undefined;
        // Sama dengan in-game: outfit/headwear kostum mengganti baju & rambut, lapisan kostum (sayap, aksen, skin) ikut.
        const config = base && worn ? costumeConfig(base, worn.costume) : base;
        const gear = base && worn ? { ...gearLook(worn.gear, base.role), costume: worn.costume, costumeFem: base.gender === "f" } : null;
        return { slot, name: item?.name ?? "", level: item?.level ?? 1, exp: item?.exp ?? 0, config, gear };
      })
    : [];
  const pick = (slot: number) => {
    const item = items?.find((i) => i.slot === slot);
    if (item) enter(item);
    else setScreen({ kind: "create", slot });
  };
  const focusSlot = hover ?? selected ?? items?.[0]?.slot ?? null;
  const focus = items?.find((i) => i.slot === focusSlot) ?? null;
  const focusCfg = focus ? decodeConfig(focus.code) : null;
  const focusRole = focusCfg ? roles.find((r) => r.id === focusCfg.role) : null;
  // Stat sama persis dengan di dunia/profil: level, Attribute Points & gear terpasang.
  const focusStats = focusCfg && focus ? combatProfile(focusCfg, focus.level ?? 1, parseAlloc(focus.stat_alloc), gearTotals(gearMap[focus.id]?.gear ?? [], focusCfg.role)) : null;

  return (
    <div className="relative h-[100svh] min-h-[600px] w-full overflow-hidden text-white">
      <GladeBackdrop
        className="fixed"
        roster={roster}
        onHover={(slot) => {
          setHover(slot);
          if (slot !== null && items?.some((i) => i.slot === slot)) setSelected(slot);
        }}
        onPick={pick}
        selected={selected ?? items?.[0]?.slot ?? null}
      />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-40 bg-linear-to-b from-ink-950/60 to-transparent" aria-hidden />

      {/* Logo resmi (kanan atas, di bawah tombol akun — kiri dipakai panel karakter) */}
      <div className="pointer-events-none absolute right-2 top-32 hidden sm:block">
        <GameLogo priority sizes="260px" className="w-56 lg:w-64" />
      </div>
      {/* Judul */}
      <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-4">
        <h1 className="rounded-full border border-amber-200/40 bg-ink-950/55 px-7 py-2 text-sm font-medium uppercase tracking-[0.3em] text-amber-50 shadow-[0_0_30px_-8px_rgba(251,191,36,0.5)] backdrop-blur-xl">
          Pilih Karakter
        </h1>
      </div>

      {/* Akun */}
      <div className="absolute right-4 top-24 flex items-center gap-1 rounded-full border border-white/15 bg-ink-950/55 py-1 pl-3.5 pr-1 text-xs backdrop-blur-xl sm:right-8">
        <User className="size-3.5 text-silver-400" aria-hidden />
        <span className="max-w-[10rem] truncate">{account.username}</span>
        <button
          type="button"
          onClick={() => void account.signOut()}
          title="Keluar"
          aria-label="Keluar dari akun"
          className="ml-1 grid size-7 place-items-center rounded-full text-silver-300 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-3.5" aria-hidden />
        </button>
      </div>

      {!items && (
        <div className="absolute inset-x-0 top-40 flex justify-center">
          <span className="flex items-center gap-2 rounded-full bg-ink-950/55 px-4 py-2 text-sm backdrop-blur-xl">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat karakter…
          </span>
        </div>
      )}
      {error && <p className="absolute inset-x-4 top-40 mx-auto max-w-md rounded-xl border border-rose-400/30 bg-rose-950/60 px-4 py-3 text-sm text-rose-100 backdrop-blur-xl">{error}</p>}

      {/* Panel info karakter yang disorot (kiri) */}
      {focus && (
        <div className="absolute bottom-4 left-4 right-4 rounded-[1.4rem] border border-white/15 bg-ink-950/60 p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:bottom-auto sm:left-6 sm:right-auto sm:top-40 sm:w-[17rem]">
          <div className="flex items-center gap-3">
            <Portrait code={focus.code} costume={gearMap[focus.id]?.costume ?? null} />
            <div className="min-w-0">
              <LevelName level={focus.level ?? 1} name={focus.name} className="max-w-full truncate text-base" />
              <p className="truncate text-[11px]" style={{ color: focusRole?.color }}>
                {focusRole ? `${focusRole.icon} ${focusRole.label} · ${focusRole.tag}` : "Karakter tidak dikenali"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <TitleBadge level={focus.level ?? 1} size="xs" />
            <span className="text-[10px] text-silver-400">Slot {focus.slot}</span>
          </div>
          <ExpBar level={focus.level ?? 1} exp={focus.exp ?? 0} className="mt-2" />
          {focusStats && (
            <div className="mt-3">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] uppercase tracking-[0.25em] text-silver-400">Total Power</span>
                <span className="font-display text-xl font-semibold tabular-nums text-amber-200">{fmt(focusStats.power)}</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
                {[
                  { label: "HP", value: focusStats.hp, color: "text-emerald-300" },
                  { label: "ATK", value: focusStats.atk, color: "text-rose-300" },
                  { label: "DEF", value: focusStats.def, color: "text-sky-300" },
                  { label: "SPD", value: focusStats.spd, color: "text-violet-200" },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border border-white/10 bg-white/[0.04] px-1 py-1.5">
                    <p className="text-[9px] uppercase tracking-[0.2em] text-silver-400">{s.label}</p>
                    <p className={cn("text-xs font-semibold tabular-nums", s.color)}>{fmt(s.value)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4 space-y-2">
            <button
              type="button"
              disabled={!focusCfg}
              onClick={() => enter(focus)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-silver-100 disabled:opacity-50"
            >
              <Mountain className="size-4" aria-hidden /> Masuk dunia
            </button>
            {confirmDelete === focus.id ? (
              <div className="flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-500/10 p-1 pl-3 text-xs">
                <span className="flex-1 text-rose-100">Hapus {focus.name}?</span>
                <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-full px-3 py-1.5 text-silver-300 hover:text-white">
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void remove(focus)}
                  disabled={busy === focus.id}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-3 py-1.5 font-medium text-white hover:bg-rose-400"
                >
                  {busy === focus.id ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Trash2 className="size-3" aria-hidden />} Hapus
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setScreen({ kind: "create", slot: focus.slot, existing: focus })}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full border border-white/15 py-2 text-xs text-silver-200 transition hover:border-white/40 hover:text-white"
                >
                  <Pencil className="size-3.5" aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(focus.id)}
                  aria-label={`Hapus ${focus.name}`}
                  className="flex items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs text-silver-300 transition hover:border-rose-400/60 hover:text-rose-200"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {items && (
        <p className="pointer-events-none absolute inset-x-0 bottom-5 hidden text-center text-xs text-white/85 [text-shadow:0_1px_8px_rgba(0,0,0,0.9)] sm:block">
          Arahkan kursor ke karakter · <b>klik</b> untuk langsung masuk dunia · klik lingkaran <b>+</b> untuk membuat karakter baru
        </p>
      )}
    </div>
  );
}

/** Potret wajah 3D (render offscreen, di-cache) sesuai tampilan & kostum karakter; Avatar warna selama memuat. */
function Portrait({ code, costume }: { code: string; costume: CostumeLook | null }) {
  const [img, setImg] = useState<{ key: string; url: string } | null>(null);
  const key = `${code}|${JSON.stringify(costume)}`;
  useEffect(() => {
    const cfg = decodeConfig(code);
    if (!cfg) return;
    let alive = true;
    import("@/lib/character/thumbs")
      .then(({ getThumbnailer }) => getThumbnailer().render({ ...costumeConfig(cfg, costume), pose: "stand" }, "face", costume))
      .then((url) => alive && setImg({ key, url }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [code, costume, key]);
  if (!img || img.key !== key) return <Avatar code={code} />;
  return (
    <span className="relative size-12 shrink-0 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#2a2240,#0b0912)] ring-2 ring-amber-300/50" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL hasil render WebGL */}
      <img src={img.url} alt="" className="size-full scale-125 object-cover" draggable={false} />
    </span>
  );
}

/** Avatar sederhana dari warna kulit, rambut & mata (tanpa 3D supaya layar ini ringan). */
function Avatar({ code }: { code: string }) {
  const cfg = decodeConfig(code);
  if (!cfg) return <span className="size-12 shrink-0 rounded-full bg-white/10" />;
  const skin = hexOf(skins, cfg.skin);
  const hair = cfg.hair === "none" ? skin : hexOf(hairColors, cfg.hairColor);
  const eye = hexOf(eyeColors, cfg.eyes);
  return (
    <span className={cn("relative size-12 shrink-0 overflow-hidden rounded-full ring-1 ring-white/20")} style={{ background: skin }} aria-hidden>
      <span className="absolute inset-x-0 top-0 h-[38%]" style={{ background: hair }} />
      <span className="absolute left-[30%] top-[52%] size-1.5 rounded-full" style={{ background: eye }} />
      <span className="absolute right-[30%] top-[52%] size-1.5 rounded-full" style={{ background: eye }} />
    </span>
  );
}
