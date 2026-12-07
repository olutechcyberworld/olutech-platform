import type { EmailMessage, EmailProvider, FetchLike, SendResult, Sender } from "@/lib/email/types";
import {
  DEFAULT_TIMEOUT_MS,
  cleanDisplayName,
  isPlainAddress,
  postJson,
  resultFromStatus,
  stringField,
} from "@/lib/email/providers/shared";

export const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export type BrevoOptions = {
  apiKey: string;
  from: Sender;
  replyTo?: string;
  fetch?: FetchLike;
  timeoutMs?: number;
};

export function brevoProvider(opts: BrevoOptions): EmailProvider {
  const f: FetchLike = opts.fetch ?? ((url, init) => fetch(url, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const senderName = cleanDisplayName(opts.from.name);

  return {
    name: "brevo",
    async send(m: EmailMessage): Promise<SendResult> {
      if (!isPlainAddress(m.to)) return { ok: false, code: "invalid_recipient", retryable: false };

      const body: Record<string, unknown> = {
        sender: senderName
          ? { name: senderName, email: opts.from.address }
          : { email: opts.from.address },
        to: [{ email: m.to }],
        subject: m.subject,
      };
      // Brevo's documentation says to pick one body type per request, so send
      // the HTML when there is one and the plain text otherwise.
      if (m.html) body.htmlContent = m.html;
      else body.textContent = m.text;
      if (opts.replyTo) body.replyTo = { email: opts.replyTo };

      const out = await postJson(f, BREVO_URL, { "api-key": opts.apiKey }, body, timeoutMs);
      if (out.kind === "failed") return { ok: false, code: out.code, retryable: true };
      return resultFromStatus(out.status, stringField(out.json, "messageId"));
    },
  };
}
