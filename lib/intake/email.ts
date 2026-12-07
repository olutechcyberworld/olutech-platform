import "server-only";
import { createEmailProvider, readEmailEnv } from "@/lib/email";
import { trackingEmailContent } from "@/lib/email/templates";
import type { FetchLike } from "@/lib/email/types";

export type TrackingEmail = { to: string; trackingUrl: string };

/** Returns true when the message was handed to a provider. */
export type EmailSender = (m: TrackingEmail) => Promise<boolean>;

export type TrackingSenderOptions = {
  /** Settings source; defaults to process.env. */
  src?: Record<string, string | undefined>;
  isProduction?: boolean;
  /** Replaceable for tests. */
  fetch?: FetchLike;
};

/**
 * The intake flow's sender: it builds the wording and hands it to whichever
 * provider the settings name (see lib/email/config.ts). It never throws and
 * never blocks a request: a missing or broken setup, or a provider failure,
 * is logged as a short code (never a secret, never the link) and answers
 * false, and the request itself is still saved.
 */
export function trackingEmailSender(options: TrackingSenderOptions = {}): EmailSender {
  const src = options.src ?? process.env;
  const isProduction = options.isProduction ?? src.NODE_ENV === "production";

  return async ({ to, trackingUrl }) => {
    try {
      const provider = createEmailProvider(readEmailEnv(src, isProduction), options.fetch);
      if (!provider) {
        console.error("[intake] no email provider configured; tracking link was not sent");
        return false;
      }
      const result = await provider.send({ to, ...trackingEmailContent({ trackingUrl }) });
      if (!result.ok) {
        console.error(
          `[intake] email provider ${provider.name} failed: ${result.code}${result.retryable ? " (retryable)" : ""}`,
        );
        return false;
      }
      return true;
    } catch (e) {
      console.error("[intake] email setup problem:", e instanceof Error ? e.message : "unknown");
      return false;
    }
  };
}
