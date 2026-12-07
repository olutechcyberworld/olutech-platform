import type { EmailMessage, EmailProvider, FetchLike, SendResult, Sender } from "@/lib/email/types";
import {
  DEFAULT_TIMEOUT_MS,
  cleanDisplayName,
  isPlainAddress,
  postJson,
  resultFromStatus,
  stringField,
} from "@/lib/email/providers/shared";

export const RESEND_URL = "https://api.resend.com/emails";

export type ResendOptions = {
  apiKey: string;
  from: Sender;
  replyTo?: string;
  fetch?: FetchLike;
  timeoutMs?: number;
};

export function resendProvider(opts: ResendOptions): EmailProvider {
  const f: FetchLike = opts.fetch ?? ((url, init) => fetch(url, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const name = cleanDisplayName(opts.from.name);
  const from = name ? `${name} <${opts.from.address}>` : opts.from.address;

  return {
    name: "resend",
    async send(m: EmailMessage): Promise<SendResult> {
      if (!isPlainAddress(m.to)) return { ok: false, code: "invalid_recipient", retryable: false };
      const headers: Record<string, string> = { authorization: `Bearer ${opts.apiKey}` };
      if (m.idempotencyKey) headers["idempotency-key"] = m.idempotencyKey.slice(0, 256);

      const body: Record<string, unknown> = { from, to: [m.to], subject: m.subject, text: m.text };
      if (m.html) body.html = m.html;
      if (opts.replyTo) body.reply_to = opts.replyTo;

      const out = await postJson(f, RESEND_URL, headers, body, timeoutMs);
      if (out.kind === "failed") return { ok: false, code: out.code, retryable: true };
      return resultFromStatus(out.status, stringField(out.json, "id"));
    },
  };
}
