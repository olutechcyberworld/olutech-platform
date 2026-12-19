import "server-only";
import type { Sender } from "@/lib/email/types";
import { cleanDisplayName, isPlainAddress } from "@/lib/email/providers/shared";

export const EMAIL_PROVIDER_NAMES = ["resend", "brevo", "console", "none"] as const;
export type EmailProviderName = (typeof EMAIL_PROVIDER_NAMES)[number];

export type EmailEnv = {
  provider: EmailProviderName;
  from: Sender;
  replyTo: string | undefined;
  resendApiKey: string | undefined;
  brevoApiKey: string | undefined;
  timeoutMs: number;
};

const DEFAULT_FROM_NAME = "Olutech Digital Lab";

function clean(src: Record<string, string | undefined>, name: string): string | undefined {
  const v = src[name]?.trim();
  return v ? v : undefined;
}

/**
 * Reads the email settings. The provider is chosen by EMAIL_PROVIDER alone,
 * so changing provider is a settings change, not a code change.
 *
 *   EMAIL_PROVIDER      resend | brevo | console | none
 *                       (unset: console in development, none in production)
 *   EMAIL_FROM_ADDRESS  sender address on a domain verified with the provider
 *   EMAIL_FROM_NAME     optional display name (default Olutech Digital Lab)
 *   EMAIL_REPLY_TO      optional reply address
 *   RESEND_API_KEY      needed when EMAIL_PROVIDER=resend
 *   BREVO_API_KEY       needed when EMAIL_PROVIDER=brevo
 *   EMAIL_TIMEOUT_MS    optional, default 8000
 */
export function readEmailEnv(
  src: Record<string, string | undefined> = process.env,
  isProduction: boolean = src.NODE_ENV === "production",
): EmailEnv {
  const raw = (clean(src, "EMAIL_PROVIDER") ?? (isProduction ? "none" : "console")).toLowerCase();
  if (!(EMAIL_PROVIDER_NAMES as readonly string[]).includes(raw)) {
    throw new Error(`EMAIL_PROVIDER must be one of ${EMAIL_PROVIDER_NAMES.join(", ")}`);
  }
  const provider = raw as EmailProviderName;
  if (provider === "console" && isProduction) {
    throw new Error("EMAIL_PROVIDER=console is not allowed in production (it would print private links into logs)");
  }

  const address = clean(src, "EMAIL_FROM_ADDRESS") ?? "";
  const replyTo = clean(src, "EMAIL_REPLY_TO");
  const name = cleanDisplayName(clean(src, "EMAIL_FROM_NAME") ?? DEFAULT_FROM_NAME);

  const resendApiKey = clean(src, "RESEND_API_KEY");
  const brevoApiKey = clean(src, "BREVO_API_KEY");

  if (provider === "resend" || provider === "brevo") {
    if (!isPlainAddress(address)) {
      throw new Error("EMAIL_FROM_ADDRESS must be one plain email address (for example no-reply@yourdomain.com)");
    }
    if (provider === "resend" && !resendApiKey) throw new Error("Missing environment variable RESEND_API_KEY");
    if (provider === "brevo" && !brevoApiKey) throw new Error("Missing environment variable BREVO_API_KEY");
  }
  if (replyTo && !isPlainAddress(replyTo)) {
    throw new Error("EMAIL_REPLY_TO must be one plain email address");
  }

  const timeoutMs = Number(src.EMAIL_TIMEOUT_MS ?? 8000);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 500 || timeoutMs > 30000) {
    throw new Error("EMAIL_TIMEOUT_MS must be between 500 and 30000");
  }

  return {
    provider,
    from: { address, name },
    replyTo,
    resendApiKey,
    brevoApiKey,
    timeoutMs,
  };
}
