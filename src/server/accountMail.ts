import { appendFile } from "node:fs/promises";

export type MailResult = { ok: true } | { ok: false; error: string };

export function testMailboxPath(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.NODE_ENV === "production") return null;
  const path = env.ACCOUNT_TEST_MAILBOX?.trim();
  return path ? path : null;
}

export function emailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  if (testMailboxPath(env)) return true;
  return Boolean(env.RESEND_API_KEY?.trim() && env.ACCOUNT_EMAIL_FROM?.trim());
}

export async function sendAccountCode(
  email: string,
  code: string,
  env: NodeJS.ProcessEnv = process.env,
  purpose: "signup" | "reset" = "signup",
): Promise<MailResult> {
  const mailbox = testMailboxPath(env);
  if (mailbox) {
    await appendFile(mailbox, `${JSON.stringify({ email, code, purpose, at: Date.now() })}\n`, { mode: 0o600 });
    return { ok: true };
  }
  if (env.NODE_ENV !== "production" && env.ACCOUNT_TEST_MAILBOX) {
    return { ok: false, error: "Test mailbox is not available." };
  }
  const key = env.RESEND_API_KEY?.trim();
  const from = env.ACCOUNT_EMAIL_FROM?.trim();
  if (!key || !from) return { ok: false, error: "Email signup is not configured." };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: purpose === "reset" ? "Your Half & Half password reset code" : "Your Half & Half code",
        text:
          purpose === "reset"
            ? `Your Half & Half password reset code is ${code}. It expires in 10 minutes. If you did not ask for this, you can ignore this email.`
            : `Your Half & Half verification code is ${code}. It expires in 10 minutes. If you did not ask for this, you can ignore this email.`,
      }),
    });
    if (!response.ok) return { ok: false, error: "Could not send the verification email." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not send the verification email." };
  }
}
