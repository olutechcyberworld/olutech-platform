/**
 * Provider-neutral email types. The rest of the application only ever sees
 * these; nothing outside lib/email knows which provider is in use.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML version. Some providers send it instead of the text. */
  html?: string;
  /** Lets a provider that supports it drop a duplicate send of the same message. */
  idempotencyKey?: string;
};

/** Why a send failed, in words that never carry provider text or secrets. */
export type FailureCode =
  | "invalid_recipient"
  | "unauthorized"
  | "rejected"
  | "rate_limited"
  | "provider_error"
  | "timeout"
  | "network";

export type SendResult =
  | { ok: true; id: string | null }
  | { ok: false; code: FailureCode; retryable: boolean };

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<SendResult>;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type Sender = { address: string; name: string };
