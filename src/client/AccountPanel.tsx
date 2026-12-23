import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAccount } from "./account";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: { theme: string; size: string; width: number; text: string }) => void;
        };
      };
    };
  }
}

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

function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  useEffect(() => {
    let cancelled = false;
    const mount = () => {
      if (cancelled || !host.current || !window.google) return;
      host.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) callback.current(response.credential);
        },
      });
      window.google.accounts.id.renderButton(host.current, {
        theme: "outline",
        size: "large",
        width: 280,
        text: "continue_with",
      });
    };
    if (window.google) {
      mount();
      return () => {
        cancelled = true;
      };
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = mount;
    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, [clientId]);
  return (
    <div className="mt-3">
      <p className="text-center text-xs font-semibold text-ink/55">Continue with Google</p>
      <div data-testid="account-google" ref={host} className="mt-2 flex min-h-10 justify-center" />
    </div>
  );
}

export function AccountPanel() {
  const account = useAccount();
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [step, setStep] = useState<"form" | "otp" | "reset">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!account.panelOpen) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (step === "otp") {
      const message = await account.verifySignup(email, code);
      setBusy(false);
      if (message) setError(message);
      else setCode("");
      return;
    }
    if (step === "reset") {
      const message = await account.finishReset(email, code, password);
      setBusy(false);
      if (message) {
        setError(message);
        return;
      }
      setStep("form");
      setMode("login");
      setCode("");
      setPassword("");
      setError("Password updated. Log in with the new password.");
      return;
    }
    if (mode === "reset") {
      const message = await account.startReset(email);
      setBusy(false);
      if (message) {
        setError(message);
        return;
      }
      setStep("reset");
      return;
    }
    if (mode === "signup") {
      const message = await account.startSignup(email, password);
      setBusy(false);
      if (message) {
        setError(message);
        return;
      }
      setStep("otp");
      setPassword("");
      return;
    }
    const message = await account.login(email, password);
    setBusy(false);
    if (message) setError(message);
    else setPassword("");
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
        ) : !account.methods.available ? (
          <div data-testid="account-unavailable">
            <h2 id="account-title" className="font-serif text-3xl leading-none tracking-tight">
              Accounts unavailable
            </h2>
            <p className="mt-2 text-sm text-ink/60">
              Play stays free without an account. Saving progress needs durable server storage, which is not configured yet.
            </p>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            <h2 id="account-title" className="font-serif text-3xl leading-none tracking-tight">
              {step === "otp" || step === "reset" ? "Check your email" : mode === "signup" ? "Sign up" : mode === "reset" ? "Reset password" : "Log in"}
            </h2>
            <p className="mt-2 text-sm text-ink/60">
              Optional. Guests can keep playing without an account. An account only saves your streak and rounds.
            </p>
            {step === "form" && mode !== "reset" ? (
              <>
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
                {account.methods.google && account.methods.googleClientId ? (
                  <GoogleButton
                    clientId={account.methods.googleClientId}
                    onCredential={(credential) => {
                      void account.google(credential).then((message) => {
                        if (message) setError(message);
                      });
                    }}
                  />
                ) : (
                  <p data-testid="account-google-off" className="mt-3 text-center text-xs text-ink/45">
                    Google sign-in is not configured yet.
                  </p>
                )}
                {mode === "signup" && !account.methods.emailSignup ? (
                  <p data-testid="account-email-off" className="mt-3 text-sm text-ink/60">
                    Email signup needs a mail sender, which is not configured yet.
                  </p>
                ) : (
                  <>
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
                  </>
                )}
              </>
            ) : step === "form" ? (
              <label className="mt-4 block text-sm font-semibold">
                Email
                <input
                  data-testid="account-reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium"
                  required
                />
              </label>
            ) : step === "reset" ? (
              <>
                <label className="mt-4 block text-sm font-semibold">
                  Reset code
                  <input
                    data-testid="account-reset-otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium tracking-[0.3em]"
                    required
                  />
                </label>
                <label className="mt-3 block text-sm font-semibold">
                  New password
                  <input
                    data-testid="account-reset-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium"
                    minLength={8}
                    required
                  />
                </label>
              </>
            ) : (
              <label className="mt-4 block text-sm font-semibold">
                Verification code
                <input
                  data-testid="account-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="mt-1 h-11 w-full rounded-2xl border border-ink/15 bg-white px-3 text-sm font-medium tracking-[0.3em]"
                  required
                />
              </label>
            )}
            {error ? (
              <p data-testid="account-error" className="mt-3 text-sm font-medium text-verm">
                {error}
              </p>
            ) : null}
            {step !== "form" || mode === "login" || mode === "reset" || account.methods.emailSignup ? (
              <button
                type="submit"
                data-testid="account-submit"
                disabled={busy}
                className="mt-4 flex h-11 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper disabled:opacity-60"
              >
                {busy
                  ? "Please wait…"
                  : step === "otp"
                    ? "Verify email"
                    : step === "reset"
                      ? "Save new password"
                      : mode === "signup"
                        ? "Send code"
                        : mode === "reset"
                          ? "Send reset code"
                          : "Log in"}
              </button>
            ) : null}
            {step === "form" && mode === "login" && account.methods.emailSignup ? (
              <button
                type="button"
                data-testid="account-forgot"
                onClick={() => {
                  setMode("reset");
                  setError("");
                }}
                className="mt-3 w-full text-center text-sm font-semibold text-ink/70"
              >
                Forgot password
              </button>
            ) : null}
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
