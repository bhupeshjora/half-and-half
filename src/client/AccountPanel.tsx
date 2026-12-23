import { useState, type FormEvent } from "react";
import { useAccount } from "./account";

export function AccountEntry() {
  const account = useAccount();
  return (
    <button
      type="button"
      data-testid="account-entry"
      onClick={account.openPanel}
      className="inline-flex h-7 shrink-0 items-center rounded-full border border-ink/15 bg-white px-2 text-[11px] font-semibold text-ink"
    >
      {account.signedIn ? "You" : "Log in"}
    </button>
  );
}

export function AccountPanel() {
  const account = useAccount();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!account.panelOpen) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const message = mode === "signup" ? await account.signup(email, password) : await account.login(email, password);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setPassword("");
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-4" role="presentation">
      <button type="button" aria-label="Close account dialog" className="absolute inset-0 bg-ink/40" onClick={account.closePanel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
        data-testid="account-panel"
        className="relative w-[min(24rem,calc(100vw-2rem))] rounded-3xl border-2 border-ink bg-card p-5 shadow-[8px_8px_0_#1a120b]"
      >
        {account.signedIn && account.progress ? (
          <div data-testid="account-progress">
            <h2 id="account-title" className="font-serif text-3xl leading-none tracking-tight">
              Your progress
            </h2>
            <p className="mt-2 truncate text-sm text-ink/60">{account.email}</p>
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-ink/10 bg-white px-3 py-3">
                <dt className="text-[11px] font-semibold tracking-wide text-ink/45 uppercase">Streak</dt>
                <dd data-testid="account-streak" className="mt-1 font-serif text-3xl leading-none">
                  {account.progress.visibleStreak}
                </dd>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white px-3 py-3">
                <dt className="text-[11px] font-semibold tracking-wide text-ink/45 uppercase">Rounds</dt>
                <dd data-testid="account-rounds" className="mt-1 font-serif text-3xl leading-none">
                  {account.progress.roundsPlayed}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-ink/60">Saved to your account, so this follows you to another browser.</p>
            <button
              type="button"
              data-testid="account-logout"
              onClick={() => {
                void account.logout().then(() => account.closePanel());
              }}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper"
            >
              Log out
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            <h2 id="account-title" className="font-serif text-3xl leading-none tracking-tight">
              {mode === "signup" ? "Sign up" : "Log in"}
            </h2>
            <p className="mt-2 text-sm text-ink/60">Optional. Guests can keep playing without an account. An account only saves your streak and rounds.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="account-mode-login"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`h-10 rounded-full text-sm font-semibold ${mode === "login" ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}
              >
                Log in
              </button>
              <button
                type="button"
                data-testid="account-mode-signup"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`h-10 rounded-full text-sm font-semibold ${mode === "signup" ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}
              >
                Sign up
              </button>
            </div>
            <label className="mt-4 block text-sm font-semibold">
              Email
              <input
                data-testid="account-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium"
                required
              />
            </label>
            <label className="mt-3 block text-sm font-semibold">
              Password
              <input
                data-testid="account-password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium"
                minLength={mode === "signup" ? 8 : 1}
                required
              />
            </label>
            {error ? (
              <p data-testid="account-error" className="mt-3 text-sm font-medium text-verm">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              data-testid="account-submit"
              disabled={busy}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper disabled:opacity-60"
            >
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
            </button>
          </form>
        )}
        <button
          type="button"
          data-testid="account-close"
          onClick={account.closePanel}
          className="mt-3 flex h-10 w-full items-center justify-center rounded-full border border-ink/15 bg-white text-sm font-semibold"
        >
          Close
        </button>
      </div>
    </div>
  );
}
