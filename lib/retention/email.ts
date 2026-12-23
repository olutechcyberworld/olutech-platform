import "server-only";
import { createEmailProvider, readEmailEnv } from "@/lib/email";
import { requestClosedContent } from "@/lib/email/templates";
import type { FetchLike } from "@/lib/email/types";
import type { Candidate } from "./sweep";

export type ClosedSender = (c: Candidate, days: number) => Promise<boolean>;

/**
 * Sends the "your request has been closed" email through whichever provider the
 * settings name. Never throws; a failure is logged as a short code (never an address,
 * never a secret) and answers false, so the sweep can retry before it deletes.
 */
export function closedEmailSender(options: {
  src?: Record<string, string | undefined>;
  isProduction?: boolean;
  siteUrl: string;
  fetch?: FetchLike;
}): ClosedSender {
  const src = options.src ?? process.env;
  const isProduction = options.isProduction ?? src.NODE_ENV === "production";
  const requestUrl = new URL("/request", options.siteUrl).toString();

  return async (c, days) => {
    try {
      const provider = createEmailProvider(readEmailEnv(src, isProduction), options.fetch);
      if (!provider) {
        console.error("[retention] no email provider configured; the closing notice was not sent");
        return false;
      }
      const content = requestClosedContent({
        name: c.name,
        reference: `OLU-${c.requestId.slice(0, 8).toUpperCase()}`,
        requestUrl,
        days,
      });
      const result = await provider.send({ to: c.email, ...content });
      if (!result.ok) {
        console.error(`[retention] email provider ${provider.name} failed: ${result.code}${result.retryable ? " (retryable)" : ""}`);
        return false;
      }
      return true;
    } catch (e) {
      console.error("[retention] email setup problem:", e instanceof Error ? e.message : "unknown");
      return false;
    }
  };
}
