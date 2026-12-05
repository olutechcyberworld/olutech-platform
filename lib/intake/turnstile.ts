export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "unavailable" };

export type TurnstileOptions = {
  token: string;
  secret: string;
  remoteIp?: string | null;
  expectedAction: string;
  allowedHostnames: string[];
  /** Production checks action and hostname; development skips both (test keys return neither reliably). */
  strict: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Validate a Turnstile token on the server. Fails CLOSED: any network
 * problem, timeout or server error is "unavailable", never "passed".
 * One retry reuses the same idempotency key, which Cloudflare provides so a
 * retry cannot be mistaken for token reuse.
 */
export async function verifyTurnstile(opts: TurnstileOptions): Promise<TurnstileResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const key = crypto.randomUUID();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const body = new URLSearchParams({
        secret: opts.secret,
        response: opts.token,
        idempotency_key: key,
      });
      if (opts.remoteIp) body.set("remoteip", opts.remoteIp);

      const res = await doFetch(SITEVERIFY, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status >= 500 && attempt === 0) continue;
        return { ok: false, reason: "unavailable" };
      }
      const data = (await res.json()) as {
        success?: boolean;
        hostname?: string;
        action?: string;
        "error-codes"?: string[];
      };

      if (!data.success) {
        const codes = data["error-codes"] ?? [];
        // A bad secret or a Cloudflare fault is OUR problem, not the visitor's.
        if (codes.includes("internal-error")) {
          if (attempt === 0) continue;
          return { ok: false, reason: "unavailable" };
        }
        if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) {
          return { ok: false, reason: "unavailable" };
        }
        return { ok: false, reason: "invalid" };
      }

      if (opts.strict) {
        if (data.action !== opts.expectedAction) return { ok: false, reason: "invalid" };
        if (!data.hostname || !opts.allowedHostnames.includes(data.hostname)) {
          return { ok: false, reason: "invalid" };
        }
      }
      return { ok: true };
    } catch {
      if (attempt === 0) continue;
      return { ok: false, reason: "unavailable" };
    }
  }
  return { ok: false, reason: "unavailable" };
}
