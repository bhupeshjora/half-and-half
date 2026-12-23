import { useCallback, useEffect, useRef, useState } from "react";
import { clientId, readBlocks } from "./id";
import type { ClientMessage, MatchedMessage, RevealMessage, ServerMessage, Stroke } from "../shared/types";
import { decodeStrokes, packStrokes } from "../shared/wire";

export type Floater = { id: string; emoji: string; x: number };

export type ChatLine = { id: string; role: "left" | "right"; text: string };

export type Phase =
  | { name: "landing" }
  | { name: "invite"; code: string; secretSanta?: boolean }
  | {
      name: "draw";
      match: MatchedMessage;
      done: boolean;
      partnerDone: boolean;
      partnerLeft: boolean;
    }
  | {
      name: "reveal";
      reveal: RevealMessage;
      reactions: Floater[];
      comments: ChatLine[];
      sent: number;
      partnerLeft: boolean;
      rematch: "idle" | "waiting" | "offer";
    }
  | { name: "lost" };

const ROOM_ERROR = "That room expired or is already full";

function roomFromUrl(): string | null {
  const code = new URLSearchParams(window.location.search).get("room");
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  return clean || null;
}

function clearRoomQuery(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("room")) return;
  url.searchParams.delete("room");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, "", next);
}

function hydrateReveal(message: RevealMessage, local: Stroke[]): RevealMessage {
  const left = decodeStrokes(message.left.strokes) ?? [];
  const right = decodeStrokes(message.right.strokes) ?? [];
  const reveal: RevealMessage = {
    ...message,
    left: { country: message.left.country, strokes: left },
    right: { country: message.right.country, strokes: right },
  };
  if (reveal.role === "left" && left.length === 0 && local.length > 0) reveal.left.strokes = local;
  if (reveal.role === "right" && right.length === 0 && local.length > 0) reveal.right.strokes = local;
  return reveal;
}

function socketUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
}

export function useGame() {
  const [phase, setPhase] = useState<Phase>({ name: "landing" });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [online, setOnline] = useState<number | null>(null);
  const [country, setCountry] = useState("");
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef<ClientMessage[]>([]);
  const localStrokes = useRef<Stroke[]>([]);
  const extras = useRef(new Set<(message: ServerMessage) => void>());
  const offset = useRef(0);
  const connectRef = useRef<() => void>(() => {});

  const send = useCallback((message: ClientMessage) => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    else pending.current.push(message);
  }, []);

  useEffect(() => {
    let stopped = false;
    let retry = 0;

    const connect = () => {
      if (stopped) return;
      const socket = new WebSocket(socketUrl());
      wsRef.current = socket;
      socket.onopen = () => {
        if (stopped) return;
        setConnected(true);
        for (const message of pending.current) socket.send(JSON.stringify(message));
        pending.current = [];
      };
      socket.onmessage = (event) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        for (const extra of extras.current) extra(message);
        if (message.type === "welcome") {
          offset.current = message.serverNow - Date.now();
          setOnline(message.online);
          setCountry(message.country);
          const code = roomFromUrl();
          if (code) socket.send(JSON.stringify({ type: "join", code } satisfies ClientMessage));
          return;
        }
        if (message.type === "online") {
          setOnline(message.count);
          return;
        }
        if (message.type === "country") {
          setCountry(message.country);
          return;
        }
        if (message.type === "matched") {
          offset.current = message.serverNow - Date.now();
          clearRoomQuery();
          setNotice(null);
          setPhase({ name: "draw", match: message, done: false, partnerDone: false, partnerLeft: false });
          return;
        }
        if (message.type === "invite") {
          setNotice(null);
          setPhase({ name: "invite", code: message.code, secretSanta: message.secretSanta === true });
          return;
        }
        if (message.type === "room_error") {
          clearRoomQuery();
          const name = phaseRef.current.name;
          if (name === "draw" || name === "reveal") return;
          setNotice(ROOM_ERROR);
          setPhase({ name: "landing" });
          return;
        }
        if (message.type === "reveal") {
          const current = phaseRef.current;
          if (current.name !== "draw") return;
          if (message.roomId && message.roomId !== current.match.roomId) return;
          const reveal = hydrateReveal(message, localStrokes.current);
          localStrokes.current = [];
          const partnerLeft = current.partnerLeft;
          setPhase({ name: "reveal", reveal, reactions: [], comments: [], sent: 0, partnerLeft, rematch: "idle" });
          return;
        }
        if (message.type === "rematch") {
          setPhase((current) => {
            if (current.name !== "reveal") return current;
            if (message.roomId && current.reveal.roomId && message.roomId !== current.reveal.roomId) return current;
            return { ...current, rematch: message.status };
          });
          return;
        }
        if (message.type === "partner_done") {
          setPhase((current) => (current.name === "draw" ? { ...current, partnerDone: true } : current));
          return;
        }
        if (message.type === "partner_left") {
          setPhase((current) => {
            if (current.name === "draw") {
              if (message.roomId && message.roomId !== current.match.roomId) return current;
              return { ...current, partnerLeft: true, partnerDone: true };
            }
            if (current.name === "reveal") {
              if (message.roomId && current.reveal.roomId && message.roomId !== current.reveal.roomId) return current;
              return { ...current, partnerLeft: true };
            }
            return current;
          });
          return;
        }
        if (message.type === "comment") {
          setPhase((current) => {
            if (current.name !== "reveal") return current;
            if (current.comments.some((line) => line.id === message.id)) return current;
            const mine = message.role === current.reveal.role;
            return {
              ...current,
              comments: [...current.comments, { id: message.id, role: message.role, text: message.text }],
              sent: mine ? current.sent + 1 : current.sent,
            };
          });
          return;
        }
        if (message.type === "reaction") {
          const floater = { id: message.id, emoji: message.emoji, x: 10 + Math.random() * 72 };
          setPhase((current) =>
            current.name === "reveal" ? { ...current, reactions: [...current.reactions, floater] } : current,
          );
          window.setTimeout(() => {
            setPhase((current) =>
              current.name === "reveal"
                ? { ...current, reactions: current.reactions.filter((item) => item.id !== floater.id) }
                : current,
            );
          }, 1600);
          return;
        }
        if (message.type === "cancelled") {
          setPhase({ name: "landing" });
        }
      };
      socket.onclose = () => {
        setConnected(false);
        if (stopped) return;
        const name = phaseRef.current.name;
        if (name === "draw" || name === "reveal") {
          setPhase({ name: "lost" });
          return;
        }
        if (name === "invite") setPhase({ name: "landing" });
        retry = window.setTimeout(connect, 700 + Math.floor(Math.random() * 800));
      };
    };

    connectRef.current = connect;
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (phase.name !== "draw") return;
    const id = window.setInterval(() => setNow(Date.now()), 80);
    return () => window.clearInterval(id);
  }, [phase.name]);

  const start = useCallback(() => {
    send({ type: "queue", clientId: clientId(), blocks: readBlocks() });
  }, [send]);

  const sendStrokes = useCallback(
    (strokes: Stroke[]) => {
      localStrokes.current = strokes;
      send({ type: "strokes", strokes: packStrokes(strokes) as unknown as Stroke[] });
    },
    [send],
  );

  const finish = useCallback(() => {
    setPhase((current) => (current.name === "draw" ? { ...current, done: true } : current));
    send({ type: "done" });
  }, [send]);

  const react = useCallback((emoji: string) => send({ type: "react", emoji, clientId: clientId() }), [send]);

  const comment = useCallback((text: string) => send({ type: "comment", text }), [send]);

  const next = useCallback(() => {
    send({ type: "leave" });
    send({ type: "queue", clientId: clientId(), blocks: readBlocks() });
  }, [send]);

  const hostFriend = useCallback((secretSanta = false) => {
    setNotice(null);
    send(secretSanta ? { type: "host", secretSanta: true } : { type: "host" });
  }, [send]);

  const joinFriend = useCallback((code: string) => {
    setNotice(null);
    send({ type: "join", code: code.trim().toUpperCase() });
  }, [send]);

  const askRematch = useCallback(() => {
    setPhase((current) => (current.name === "reveal" ? { ...current, rematch: "waiting" } : current));
    send({ type: "rematch" });
  }, [send]);

  const goHome = useCallback(() => {
    phaseRef.current = { name: "landing" };
    setPhase({ name: "landing" });
    if (phase.name === "lost") {
      connectRef.current();
      return;
    }
    send({ type: "cancel" });
    send({ type: "leave" });
  }, [phase.name, send]);

  const remaining = (() => {
    if (phase.name !== "draw") return 0;
    return Math.max(0, phase.match.startedAt + phase.match.durationMs - (now + offset.current));
  })();

  return {
    phase,
    online,
    country,
    connected,
    remaining,
    start,
    sendStrokes,
    finish,
    react,
    comment,
    next,
    hostFriend,
    joinFriend,
    askRematch,
    notice,
    goHome,
    send,
    subscribe: useCallback((fn: (message: ServerMessage) => void) => {
      extras.current.add(fn);
      return () => extras.current.delete(fn);
    }, []),
  };
}
