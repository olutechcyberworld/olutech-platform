import "server-only";
import type { EmailEnv } from "@/lib/email/config";
import { brevoProvider } from "@/lib/email/providers/brevo";
import { consoleProvider } from "@/lib/email/providers/console";
import { resendProvider } from "@/lib/email/providers/resend";
import type { EmailProvider, FetchLike } from "@/lib/email/types";

export type { EmailMessage, EmailProvider, SendResult } from "@/lib/email/types";
export { readEmailEnv } from "@/lib/email/config";

/**
 * The single place that knows which provider exists. To add a provider,
 * write one adapter in lib/email/providers and add one line here.
 * Returns null for "none" (nothing configured).
 */
export function createEmailProvider(env: EmailEnv, fetchImpl?: FetchLike): EmailProvider | null {
  switch (env.provider) {
    case "resend":
      return resendProvider({
        apiKey: env.resendApiKey ?? "",
        from: env.from,
        replyTo: env.replyTo,
        fetch: fetchImpl,
        timeoutMs: env.timeoutMs,
      });
    case "brevo":
      return brevoProvider({
        apiKey: env.brevoApiKey ?? "",
        from: env.from,
        replyTo: env.replyTo,
        fetch: fetchImpl,
        timeoutMs: env.timeoutMs,
      });
    case "console":
      return consoleProvider();
    case "none":
      return null;
  }
}
