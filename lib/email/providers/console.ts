import type { EmailMessage, EmailProvider, SendResult } from "@/lib/email/types";

/**
 * Development only: prints the message to the server console instead of
 * sending it. The configuration refuses this provider in production,
 * because a tracking link is a private link and must never reach a log.
 */
export function consoleProvider(): EmailProvider {
  return {
    name: "console",
    async send(m: EmailMessage): Promise<SendResult> {
      console.info(`[email:console] to=${m.to} subject=${m.subject}\n${m.text}`);
      return { ok: true, id: null };
    },
  };
}
