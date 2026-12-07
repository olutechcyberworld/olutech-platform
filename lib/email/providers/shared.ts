import type { FailureCode, FetchLike, SendResult } from "@/lib/email/types";

export const DEFAULT_TIMEOUT_MS = 8000;

/** One plain address: no spaces, commas, angle brackets or quotes. */
const ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

export function isPlainAddress(value: string): boolean {
  return value.length <= 254 && ADDRESS.test(value);
}

/** A display name that cannot break out of a header or an address field. */
export function cleanDisplayName(name: string): string {
  return name.replace(/[\r\n<>"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export type HttpOutcome =
  | { kind: "response"; status: number; json: unknown }
  | { kind: "failed"; code: "timeout" | "network" };

/**
 * POST JSON with a hard timeout. Never throws; a network failure becomes a
 * plain outcome, and no error text (which could echo a header) is kept.
 */
export async function postJson(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<HttpOutcome> {
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { kind: "response", status: res.status, json };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    return { kind: "failed", code: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network" };
  }
}

/** Map an HTTP status to a result. 2xx is success; the caller supplies the id. */
export function resultFromStatus(status: number, id: string | null): SendResult {
  if (status >= 200 && status < 300) return { ok: true, id };
  const fail = (code: FailureCode, retryable: boolean): SendResult => ({ ok: false, code, retryable });
  if (status === 401 || status === 403) return fail("unauthorized", false);
  if (status === 429) return fail("rate_limited", true);
  if (status === 408 || status >= 500) return fail("provider_error", true);
  return fail("rejected", false);
}

export function stringField(json: unknown, key: string): string | null {
  if (json && typeof json === "object" && key in json) {
    const v = (json as Record<string, unknown>)[key];
    return typeof v === "string" && v.length <= 200 ? v : null;
  }
  return null;
}
