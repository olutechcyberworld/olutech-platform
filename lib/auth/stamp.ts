import { createHmac, timingSafeEqual } from "node:crypto";
import { isRole, type Stamp } from "@/lib/auth/policy";

/**
 * The session stamp: a small signed cookie that records, for this browser, which role
 * signed in, when the sign-in began and when the visitor was last seen. It exists
 * because Supabase's own session limits are a paid feature, and because the app must
 * know the role at the proxy, which cannot query the database cheaply.
 *
 * It is signed (HMAC-SHA-256) so a visitor cannot lengthen their own session or claim a
 * different role; it holds nothing secret. It is a session cookie (gone when the
 * browser closes), httpOnly, and never read by the browser. Format:
 *   v1.<role>.<started>.<seen>.<64 hex characters of signature>
 * The key is INTAKE_HMAC_SECRET (already required for the request form), with its own
 * message prefix so a signature made for one purpose is useless for the other.
 */

export const STAMP_COOKIE = "olu_session";

export function stampSecret(): string | null {
  const secret = process.env.INTAKE_HMAC_SECRET ?? "";
  return secret.length >= 32 ? secret : null;
}

function sign(role: string, started: number, seen: number, secret: string): string {
  return createHmac("sha256", secret).update(`olu-session:v1:${role}:${started}:${seen}`).digest("hex");
}

export function signStamp(stamp: Stamp, secret: string): string {
  return `v1.${stamp.role}.${stamp.started}.${stamp.seen}.${sign(stamp.role, stamp.started, stamp.seen, secret)}`;
}

/** Returns the stamp, or null when it is missing, malformed, forged or unsigned. */
export function readStamp(value: string | undefined | null, secret: string | null | undefined): Stamp | null {
  if (!value || !secret) return null;
  const parts = value.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return null;
  const [, role, startedRaw, seenRaw, mac] = parts;
  if (!isRole(role) || !/^[0-9]{1,12}$/.test(startedRaw) || !/^[0-9]{1,12}$/.test(seenRaw) || !/^[0-9a-f]{64}$/.test(mac)) {
    return null;
  }
  const started = Number(startedRaw);
  const seen = Number(seenRaw);
  const expected = Buffer.from(sign(role, started, seen, secret), "hex");
  const given = Buffer.from(mac, "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { role, started, seen };
}

export function stampCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

/** How often a request rewrites the cookie. Fewer writes, same idle accuracy to the minute. */
export const STAMP_TOUCH_SECONDS = 60;
