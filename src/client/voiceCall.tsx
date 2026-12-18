import { useEffect, useRef, useState } from "react";
import { relayCandidateLine, relayIceServers, sanitizeSdp } from "../shared/ice";
import { VOICE_CAP_MS } from "../shared/voiceGate";
import { ReportButton } from "./extras";
import { blockClient, clientId } from "./id";
import type { ServerMessage } from "../shared/types";

const CONSENT = "hh-voice-ok";

export function VoiceCall({
  enabled,
  partnerClientId,
  drawingId,
  send,
  subscribe,
}: {
  enabled: boolean;
  partnerClientId?: string;
  drawingId: string;
  send: (message: { type: "voice_join" | "voice_signal" | "voice_end"; clientId?: string; payload?: unknown }) => void;
  subscribe: (fn: (message: ServerMessage) => void) => () => void;
}) {
  const [available, setAvailable] = useState(false);
  const [consent, setConsent] = useState(() => {
    try {
      return localStorage.getItem(CONSENT) === "1";
    } catch {
      return false;
    }
  });
  const [ask, setAsk] = useState(false);
  const [mode, setMode] = useState<"idle" | "wait" | "call" | "done">("idle");
  const [left, setLeft] = useState(VOICE_CAP_MS);
  const [muted, setMuted] = useState(false);
  const [talking, setTalking] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const role = useRef<"left" | "right">("left");

  useEffect(() => {
    let stop = false;
    void fetch("/api/voice", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { available?: boolean } | null) => {
        if (!stop) setAvailable(body?.available === true);
      })
      .catch(() => {
        if (!stop) setAvailable(false);
      });
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    return subscribe((message) => {
      if (message.type === "voice_wait") setMode("wait");
      if (message.type === "voice_denied" || message.type === "voice_expired" || message.type === "voice_end") {
        hangup(false);
        setMode(message.type === "voice_expired" ? "done" : "idle");
      }
      if (message.type === "voice_start") {
        role.current = message.role;
        void begin(message.role);
      }
      if (message.type === "voice_signal") void onSignal(message.payload);
    });
    // hangup closes the peer; the subscription is torn down with the reveal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribe]);

  useEffect(() => {
    if (mode !== "call") return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const remain = Math.max(0, VOICE_CAP_MS - (Date.now() - started));
      setLeft(remain);
      if (remain <= 0) hangup(true);
    }, 250);
    return () => window.clearInterval(timer);
  }, [mode]);

  if (!enabled || !available) return null;

  const join = () => {
    if (!consent) {
      setAsk(true);
      return;
    }
    send({ type: "voice_join", clientId: clientId() });
    setMode("wait");
  };

  const confirm = () => {
    try {
      localStorage.setItem(CONSENT, "1");
    } catch {
      /* private mode */
    }
    setConsent(true);
    setAsk(false);
    send({ type: "voice_join", clientId: clientId() });
    setMode("wait");
  };

  const begin = async (side: "left" | "right") => {
    const ice = await fetch("/api/voice/ice", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    const servers = relayIceServers((ice as { iceServers?: unknown } | null)?.iceServers);
    if (!servers.length) {
      send({ type: "voice_end" });
      setAvailable(false);
      setMode("idle");
      return;
    }
    setMode("call");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    mic.current = stream;
    const peer = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: "relay" });
    pc.current = peer;
    stream?.getTracks().forEach((track) => {
      track.enabled = false;
      peer.addTrack(track, stream);
    });
    peer.onicecandidate = (event) => {
      if (!event.candidate) {
        send({ type: "voice_signal", payload: { candidate: null } });
        return;
      }
      const line = relayCandidateLine(event.candidate.candidate);
      if (!line) return;
      send({
        type: "voice_signal",
        payload: {
          candidate: {
            candidate: line,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
            usernameFragment: event.candidate.usernameFragment,
          },
        },
      });
    };
    peer.ontrack = (event) => {
      const audio = new Audio();
      audio.srcObject = event.streams[0] ?? null;
      void audio.play().catch(() => undefined);
    };
    if (side === "left") {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const local = peer.localDescription;
      if (local?.sdp) send({ type: "voice_signal", payload: { description: { type: local.type, sdp: sanitizeSdp(local.sdp) } } });
    }
  };

  const onSignal = async (payload: unknown) => {
    const peer = pc.current;
    if (!peer || !payload || typeof payload !== "object") return;
    const body = payload as { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    if (body.description?.sdp) {
      const description = { type: body.description.type, sdp: sanitizeSdp(body.description.sdp) };
      await peer.setRemoteDescription(description);
      if (body.description.type === "offer") {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        const local = peer.localDescription;
        if (local?.sdp) send({ type: "voice_signal", payload: { description: { type: local.type, sdp: sanitizeSdp(local.sdp) } } });
      }
    }
    if (body.candidate?.candidate) {
      const line = relayCandidateLine(body.candidate.candidate);
      if (line) {
        await peer.addIceCandidate({ candidate: line, sdpMid: body.candidate.sdpMid, sdpMLineIndex: body.candidate.sdpMLineIndex }).catch(() => undefined);
      }
    } else if (body.candidate) {
      await peer.addIceCandidate(body.candidate).catch(() => undefined);
    }
  };

  const hangup = (notify: boolean) => {
    if (notify) send({ type: "voice_end" });
    mic.current?.getTracks().forEach((track) => track.stop());
    pc.current?.close();
    mic.current = null;
    pc.current = null;
    setTalking(false);
    setMode("done");
  };

  const setMic = (on: boolean) => {
    if (muted) return;
    mic.current?.getAudioTracks().forEach((track) => {
      track.enabled = on;
    });
    setTalking(on);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      {mode === "idle" || mode === "done" ? (
        <button type="button" data-testid="talk" onClick={join} disabled={mode === "done"} className="h-11 rounded-full border border-ink/20 bg-white px-4 text-sm font-semibold disabled:opacity-40">
          Talk for 30s
        </button>
      ) : null}
      {mode === "wait" ? <p className="text-xs font-semibold text-ink/70">Waiting for them to tap too.</p> : null}
      {mode === "call" ? (
        <div data-testid="voice-call" className="w-full max-w-sm rounded-3xl border border-ink/10 bg-white p-3 text-center">
          <p className="font-serif text-lg font-bold">{Math.ceil(left / 1000)}s</p>
          <p className="text-xs text-ink/60">Hold to talk. The call ends itself.</p>
          <button
            type="button"
            data-testid="ptt"
            onPointerDown={() => setMic(true)}
            onPointerUp={() => setMic(false)}
            onPointerLeave={() => setMic(false)}
            className={`mt-2 h-12 w-full rounded-full text-sm font-semibold ${talking ? "bg-verm text-white" : "bg-ink text-[#F6F1E7]"}`}
          >
            {talking ? "Talking" : "Hold to talk"}
          </button>
          <div className="mt-2 flex justify-center gap-2">
            <button type="button" onClick={() => setMuted((value) => !value)} className="h-9 rounded-full border border-ink/15 px-3 text-xs font-semibold">
              {muted ? "Unmute" : "Mute"}
            </button>
            <button type="button" onClick={() => hangup(true)} className="h-9 rounded-full border border-ink/15 px-3 text-xs font-semibold">
              Hang up
            </button>
            <ReportButton drawingId={drawingId} reportedClientId={partnerClientId || ""} reporterId={clientId()} label="Report" />
            <button
              type="button"
              onClick={() => {
                if (partnerClientId) blockClient(partnerClientId);
                hangup(true);
              }}
              className="h-9 rounded-full border border-ink/15 px-3 text-xs font-semibold"
            >
              Block
            </button>
          </div>
        </div>
      ) : null}
      {ask ? (
        <div data-testid="voice-consent" className="fixed inset-0 z-50 grid place-items-end bg-ink/40 sm:place-items-center">
          <div className="w-full max-w-sm rounded-t-3xl bg-[#F6F1E7] p-4 sm:rounded-3xl">
            <p className="font-serif text-xl font-bold">Talk for 30 seconds</p>
            <p className="mt-2 text-sm text-ink/75">
              Once both strangers finish their drawings, they'll have the option to talk for 30 seconds. Opt-in only, with strict safety guardrails.
            </p>
            <p className="mt-2 text-sm">You must be 18 or older. Either person can hang up, mute, or block. Nothing is recorded.</p>
            <button type="button" data-testid="voice-confirm" onClick={confirm} className="mt-4 h-11 w-full rounded-full bg-ink text-sm font-semibold text-[#F6F1E7]">
              I'm 18+ — continue
            </button>
            <button type="button" onClick={() => setAsk(false)} className="mt-2 h-10 w-full text-sm font-semibold text-ink/70">
              Not now
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
