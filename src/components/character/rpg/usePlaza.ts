"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { accountClient, type AccountConfig } from "@/lib/character/account";
import type { Pose, World } from "@/lib/character/world";

export interface ChatMessage {
  id: string;
  name: string;
  text: string;
  at: number;
  me?: boolean;
}

interface Me {
  /** Unik per pemain + karakter. */
  id: string;
  name: string;
  code: string;
  /** Level karakter (nameplate & gelar di layar pemain lain). */
  level: number;
  /** Id karakter di server (untuk undangan party). */
  charId?: number;
}

/** Pemain lain di peta ini (untuk daftar undangan party). */
export interface PlazaPlayer {
  id: string;
  name: string;
  level?: number;
  charId?: number;
  x: number;
  z: number;
}

interface PeerInfo {
  name: string;
  code: string;
  level?: number;
  charId?: number;
  pose: Pose;
}

const CHANNEL = "kinfolk-plaza";
const CHAT_MAX = 120;

/**
 * Multiplayer plaza lewat Supabase Realtime:
 * - presence = siapa saja yang online (nama + tampilan),
 * - broadcast "pose" ±8×/detik = posisi & animasi,
 * - broadcast "chat" = pesan (juga muncul sebagai gelembung di atas kepala).
 */
/** `map` = peta yang sedang dimuat: tiap peta punya channel sendiri (pemain & chat per peta). */
export function usePlaza(cfg: AccountConfig | null, me: Me | null, worldRef: RefObject<World | null>, ready: boolean, map = "plaza") {
  const [online, setOnline] = useState(1);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const peers = useRef(new Map<string, PeerInfo>());
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);

  const push = useCallback((m: ChatMessage) => setMessages((list) => [...list.slice(-29), m]), []);

  const applyPeer = useCallback(
    (id: string) => {
      const p = peers.current.get(id);
      if (!p) return;
      worldRef.current?.upsertPeer({ id, name: p.name, code: p.code, l: p.level, ...p.pose });
    },
    [worldRef],
  );

  const meId = me?.id;
  useEffect(() => {
    if (!cfg || !meId || !ready) return;
    const sb = accountClient(cfg);
    const channel = sb.channel(map === "plaza" ? CHANNEL : `${CHANNEL}:${map}`, { config: { presence: { key: meId }, broadcast: { self: false } } });
    channelRef.current = channel;
    const known = peers.current;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ name: string; code: string; level?: number; charId?: number; pose?: Pose }>();
        const ids = new Set(Object.keys(state).filter((k) => k !== meId));
        for (const id of [...known.keys()]) {
          if (!ids.has(id)) {
            known.delete(id);
            worldRef.current?.removePeer(id);
          }
        }
        for (const id of ids) {
          const meta = state[id]?.[0];
          if (!meta) continue;
          const prev = known.get(id);
          const level = typeof meta.level === "number" && Number.isFinite(meta.level) ? meta.level : undefined;
          const charId = typeof meta.charId === "number" && Number.isFinite(meta.charId) ? meta.charId : undefined;
          known.set(id, { name: meta.name, code: meta.code, level, charId, pose: prev?.pose ?? meta.pose ?? { x: 0, y: 0, z: 52, f: 0, a: "idle" } });
          applyPeer(id);
        }
        setOnline(ids.size + 1);
      })
      .on("broadcast", { event: "pose" }, ({ payload }) => {
        const p = payload as Pose & { id: string };
        const info = known.get(p.id);
        if (!info) return;
        info.pose = { x: p.x, y: p.y, z: p.z, f: p.f, a: p.a };
        applyPeer(p.id);
      })
      .on("broadcast", { event: "chat" }, ({ payload }) => {
        const m = payload as ChatMessage;
        if (typeof m.text !== "string" || typeof m.id !== "string") return;
        const text = m.text.slice(0, CHAT_MAX);
        worldRef.current?.bubble(m.id, text);
        push({ id: m.id, name: String(m.name ?? "?").slice(0, 24), text, at: Date.now() });
      })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        const cur = meRef.current;
        if (cur) void channel.track({ name: cur.name, code: cur.code, level: cur.level, charId: cur.charId, pose: worldRef.current?.getPose() });
      });

    // Kirim posisi bila berubah (maks ±8×/detik), plus "detak" tiap 2 detik untuk pemain yang baru masuk.
    let last = "";
    let lastSent = 0;
    const timer = window.setInterval(() => {
      const pose = worldRef.current?.getPose();
      if (!pose) return;
      const sig = `${pose.x},${pose.z},${pose.y},${pose.f},${pose.a}`;
      const now = performance.now();
      if (sig === last && now - lastSent < 2000) return;
      last = sig;
      lastSent = now;
      void channel.send({ type: "broadcast", event: "pose", payload: { id: meId, ...pose } });
    }, 125);

    return () => {
      window.clearInterval(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja: hapus peer dari dunia yang aktif saat ini
      for (const id of known.keys()) worldRef.current?.removePeer(id);
      known.clear();
      void sb.removeChannel(channel);
      channelRef.current = null;
    };
  }, [cfg, meId, ready, worldRef, applyPeer, push, map]);

  // Ganti tampilan (lemari) / naik level → kabari pemain lain.
  const code = me?.code;
  const name = me?.name;
  const level = me?.level;
  useEffect(() => {
    const ch = channelRef.current;
    if (!ch || !code || !name) return;
    void ch.track({ name, code, level, charId: meRef.current?.charId, pose: worldRef.current?.getPose() });
  }, [code, name, level, worldRef]);

  /** Daftar pemain lain di peta ini (posisi terakhir) — dibaca saat panel party dibuka. */
  const players = useCallback(
    (): PlazaPlayer[] => [...peers.current.entries()].map(([id, p]) => ({ id, name: p.name, level: p.level, charId: p.charId, x: p.pose.x, z: p.pose.z })),
    [],
  );

  const sendChat = useCallback(
    (raw: string) => {
      const text = raw.replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
      const cur = meRef.current;
      if (!text || !cur) return;
      worldRef.current?.bubble("me", text);
      push({ id: cur.id, name: cur.name, text, at: Date.now(), me: true });
      void channelRef.current?.send({ type: "broadcast", event: "chat", payload: { id: cur.id, name: cur.name, text } });
    },
    [worldRef, push],
  );

  return { online, messages, sendChat, players };
}
