import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { localDay, type StreakState } from "../shared/streak";
import { clientId } from "./id";
import { readLocalProgress, readStreak, writeLocalProgress } from "./streakStore";

export type AccountProgress = {
  streak: StreakState | null;
  roundsPlayed: number;
  visibleStreak: number;
};

export type AccountMethods = {
  available: boolean;
  reason: string | null;
  google: boolean;
  googleClientId: string | null;
  emailSignup: boolean;
  emailLogin: boolean;
};

type AccountState = {
  ready: boolean;
  signedIn: boolean;
  email: string | null;
  progress: AccountProgress | null;
  methods: AccountMethods;
  streak: number;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  refresh: () => Promise<void>;
  startSignup: (email: string, password: string) => Promise<string | null>;
  verifySignup: (email: string, code: string) => Promise<string | null>;
  startReset: (email: string) => Promise<string | null>;
  finishReset: (email: string, code: string, password: string) => Promise<string | null>;
  login: (email: string, password: string) => Promise<string | null>;
  google: (credential: string) => Promise<string | null>;
  logout: () => Promise<void>;
  syncRound: () => Promise<{ count: number; milestone: number | null } | null>;
};

const AccountContext = createContext<AccountState | null>(null);

const DEFAULT_METHODS: AccountMethods = {
  available: false,
  reason: null,
  google: false,
  googleClientId: null,
  emailSignup: false,
  emailLogin: false,
};

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asProgress(value: unknown): AccountProgress | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<AccountProgress>;
  if (typeof row.roundsPlayed !== "number" || typeof row.visibleStreak !== "number") return null;
  const streak =
    row.streak && typeof row.streak.count === "number" && typeof row.streak.lastDay === "string" ? row.streak : null;
  return { streak, roundsPlayed: row.roundsPlayed, visibleStreak: row.visibleStreak };
}

function carryFields() {
  const local = readLocalProgress();
  return {
    today: localDay(new Date()),
    clientId: clientId(),
    roundsPlayed: local.roundsPlayed,
    streak: local.streak,
  };
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [progress, setProgress] = useState<AccountProgress | null>(null);
  const [methods, setMethods] = useState<AccountMethods>(DEFAULT_METHODS);
  const [panelOpen, setPanelOpen] = useState(false);
  const [localStreak, setLocalStreak] = useState(() => readStreak());

  const applySession = useCallback((body: Record<string, unknown> | null) => {
    const nextProgress = asProgress(body?.progress);
    if (body?.signedIn === true && typeof body.email === "string" && nextProgress) {
      setSignedIn(true);
      setEmail(body.email);
      setProgress(nextProgress);
      writeLocalProgress(nextProgress);
      setLocalStreak(nextProgress.visibleStreak);
      return;
    }
    setSignedIn(false);
    setEmail(null);
    setProgress(null);
    setLocalStreak(readStreak());
  }, []);

  const refresh = useCallback(async () => {
    try {
      const today = localDay(new Date());
      const [statusRes, meRes] = await Promise.all([
        fetch("/api/account/status", { cache: "no-store" }),
        fetch(`/api/account/me?today=${encodeURIComponent(today)}`, { cache: "no-store", credentials: "include" }),
      ]);
      const status = await readJson(statusRes);
      if (status) {
        setMethods({
          available: status.available === true,
          reason: typeof status.reason === "string" ? status.reason : null,
          google: status.google === true,
          googleClientId: typeof status.googleClientId === "string" ? status.googleClientId : null,
          emailSignup: status.emailSignup === true,
          emailLogin: status.emailLogin === true,
        });
      }
      applySession(await readJson(meRes));
    } catch {
      setSignedIn(false);
      setEmail(null);
      setProgress(null);
      setLocalStreak(readStreak());
    } finally {
      setReady(true);
    }
  }, [applySession]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startSignup = useCallback(async (nextEmail: string, password: string) => {
    const response = await fetch("/api/account/signup/start", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: nextEmail, password, ...carryFields() }),
    });
    const body = await readJson(response);
    if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not start signup.";
    return null;
  }, []);

  const verifySignup = useCallback(
    async (nextEmail: string, code: string) => {
      const response = await fetch("/api/account/signup/verify", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: nextEmail, code, ...carryFields() }),
      });
      const body = await readJson(response);
      if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not verify that code.";
      applySession(body);
      return null;
    },
    [applySession],
  );

  const startReset = useCallback(async (nextEmail: string) => {
    const response = await fetch("/api/account/reset/start", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: nextEmail }),
    });
    const body = await readJson(response);
    if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not start a password reset.";
    return null;
  }, []);

  const finishReset = useCallback(async (nextEmail: string, code: string, password: string) => {
    const response = await fetch("/api/account/reset/finish", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: nextEmail, code, password }),
    });
    const body = await readJson(response);
    if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not reset that password.";
    setSignedIn(false);
    setEmail(null);
    setProgress(null);
    setLocalStreak(readStreak());
    return null;
  }, []);

  const login = useCallback(
    async (nextEmail: string, password: string) => {
      const response = await fetch("/api/account/login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: nextEmail, password, ...carryFields() }),
      });
      const body = await readJson(response);
      if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not log in.";
      applySession(body);
      return null;
    },
    [applySession],
  );

  const google = useCallback(
    async (credential: string) => {
      const response = await fetch("/api/account/google", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential, ...carryFields() }),
      });
      const body = await readJson(response);
      if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not sign in with Google.";
      applySession(body);
      return null;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/account/logout", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
    } catch {
      /* still return to guest play */
    }
    setSignedIn(false);
    setEmail(null);
    setProgress(null);
    setLocalStreak(readStreak());
  }, []);

  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  const syncRound = useCallback(async () => {
    if (!signedInRef.current) return null;
    try {
      const response = await fetch("/api/account/round", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ today: localDay(new Date()), clientId: clientId() }),
      });
      const body = await readJson(response);
      const next = asProgress(body?.progress);
      if (!response.ok || !next) return null;
      setProgress(next);
      writeLocalProgress(next);
      setLocalStreak(next.visibleStreak);
      return { count: next.visibleStreak, milestone: typeof body?.milestone === "number" ? body.milestone : null };
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<AccountState>(
    () => ({
      ready,
      signedIn,
      email,
      progress,
      methods,
      streak: signedIn && progress ? progress.visibleStreak : localStreak,
      panelOpen,
      openPanel: () => setPanelOpen(true),
      closePanel: () => setPanelOpen(false),
      refresh,
      startSignup,
      verifySignup,
      startReset,
      finishReset,
      login,
      google,
      logout,
      syncRound,
    }),
    [ready, signedIn, email, progress, methods, localStreak, panelOpen, refresh, startSignup, verifySignup, startReset, finishReset, login, google, logout, syncRound],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountState {
  const value = useContext(AccountContext);
  if (!value) throw new Error("AccountProvider missing");
  return value;
}
