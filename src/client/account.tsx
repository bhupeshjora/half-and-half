import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { localDay, type StreakState } from "../shared/streak";
import { clientId } from "./id";
import { readLocalProgress, readStreak, writeLocalProgress } from "./streakStore";

export type AccountProgress = {
  streak: StreakState | null;
  roundsPlayed: number;
  visibleStreak: number;
};

type AccountState = {
  ready: boolean;
  signedIn: boolean;
  email: string | null;
  progress: AccountProgress | null;
  streak: number;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  refresh: () => Promise<void>;
  signup: (email: string, password: string) => Promise<string | null>;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  syncRound: () => Promise<{ count: number; milestone: number | null } | null>;
};

const AccountContext = createContext<AccountState | null>(null);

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

function carryBody(email: string, password: string) {
  const local = readLocalProgress();
  return {
    email,
    password,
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
      const response = await fetch(`/api/account/me?today=${encodeURIComponent(today)}`, {
        cache: "no-store",
        credentials: "include",
      });
      applySession(await readJson(response));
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

  const signup = useCallback(
    async (nextEmail: string, password: string) => {
      const response = await fetch("/api/account/signup", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(carryBody(nextEmail, password)),
      });
      const body = await readJson(response);
      if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not create that account.";
      applySession(body);
      return null;
    },
    [applySession],
  );

  const login = useCallback(
    async (nextEmail: string, password: string) => {
      const response = await fetch("/api/account/login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(carryBody(nextEmail, password)),
      });
      const body = await readJson(response);
      if (!response.ok) return typeof body?.error === "string" ? body.error : "Could not log in.";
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
      streak: signedIn && progress ? progress.visibleStreak : localStreak,
      panelOpen,
      openPanel: () => setPanelOpen(true),
      closePanel: () => setPanelOpen(false),
      refresh,
      signup,
      login,
      logout,
      syncRound,
    }),
    [ready, signedIn, email, progress, localStreak, panelOpen, refresh, signup, login, logout, syncRound],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountState {
  const value = useContext(AccountContext);
  if (!value) throw new Error("AccountProvider missing");
  return value;
}
