import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, MatchedMessage, RevealMessage, ServerMessage } from "../shared/types";

export type Floater = { id: string; emoji: string; x: number };

export type Phase =
  | { name: "landing" }
  | {
      name: "draw";
      match: MatchedMessage;
      done: boolean;
      partnerDone: boolean;
      partnerLeft: boolean;
    }
  | { name: "reveal"; reveal: RevealMessage; reactions: Floater[] }
  | { name: "lost" };

const STORAGE_KEY = "hh-country";

function socketUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
}

export function useGame() {
  const [phase, setPhase] = useState<Phase>({ name: "landing" });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [online, setOnline] = useState<number | null>(null);
  const [country, setCountry] = useState(() => localStorage.getItem(STORAGE_KEY) || "");
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef<ClientMessage[]>([]);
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
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) socket.send(JSON.stringify({ type: "hello", country: stored } satisfies ClientMessage));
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
        if (message.type === "welcome") {
          offset.current = message.serverNow - Date.now();
          setOnline(message.online);
          if (!localStorage.getItem(STORAGE_KEY)) setCountry(message.country);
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
          setPhase({ name: "draw", match: message, done: false, partnerDone: false, partnerLeft: false });
          return;
        }
        if (message.type === "reveal") {
          setPhase({ name: "reveal", reveal: message, reactions: [] });
          return;
        }
        if (message.type === "partner_done") {
          setPhase((current) => (current.name === "draw" ? { ...current, partnerDone: true } : current));
          return;
        }
        if (message.type === "partner_left") {
          setPhase((current) => (current.name === "draw" ? { ...current, partnerLeft: true, partnerDone: true } : current));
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
        retry = window.setTimeout(connect, 700);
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
    send({ type: "queue" });
  }, [send]);

  const sendStrokes = useCallback((strokes: ClientMessage & { type: "strokes" }) => send(strokes), [send]);

  const finish = useCallback(() => {
    setPhase((current) => (current.name === "draw" ? { ...current, done: true } : current));
    send({ type: "done" });
  }, [send]);

  const react = useCallback((emoji: string) => send({ type: "react", emoji }), [send]);

  const next = useCallback(() => {
    send({ type: "leave" });
    send({ type: "queue" });
  }, [send]);

  const setPlayerCountry = useCallback(
    (code: string) => {
      localStorage.setItem(STORAGE_KEY, code);
      setCountry(code);
      send({ type: "hello", country: code });
    },
    [send],
  );

  const goHome = useCallback(() => {
    if (phaseRef.current.name === "lost") {
      setPhase({ name: "landing" });
      connectRef.current();
      return;
    }
    send({ type: "cancel" });
    send({ type: "leave" });
    setPhase({ name: "landing" });
  }, [send]);

  const remaining = (() => {
    if (phase.name !== "draw") return 0;
    return Math.max(0, phase.match.startedAt + phase.match.durationMs - (now + offset.current));
  })();

  return {
    phase,
    online,
    country: country || "US",
    connected,
    remaining,
    start,
    sendStrokes,
    finish,
    react,
    next,
    setPlayerCountry,
    goHome,
  };
}
