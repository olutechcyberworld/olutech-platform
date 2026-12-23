import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSiteUrl } from "@/lib/env";
import { sessionClock } from "@/lib/auth/policy";
import { checkStaff } from "@/lib/auth/staff";
import { readStamp, signStamp, stampCookieOptions, stampSecret, STAMP_COOKIE } from "@/lib/auth/stamp";

/**
 * The staff session's clock, for the page that shows "Are you still there?" and the
 * authenticator re-check (session-guard.tsx).
 *   GET   returns the times, in the server's clock.
 *   POST  records activity ("I am still here"): moves "last seen" to now. It never
 *         starts a new hour; only a correct authenticator code does that (actions.ts).
 * Both need a staff session that is still within its limits, otherwise 401 and the page
 * ends the session. Same-origin only; nothing here reads a request body.
 */
const NO_STORE = { "cache-control": "no-store" };

/**
 * 401: the session is not (or no longer) a valid staff session; the page ends it.
 * 403: the visitor is signed in but is not staff at all (for example a client who opened
 * an admin address). The page then stays silent and must never sign them out.
 */
function refusal(reason: "signed_out" | "forbidden" | "mfa" | "session") {
  return reason === "forbidden"
    ? NextResponse.json({ state: "not_staff" }, { status: 403, headers: NO_STORE })
    : NextResponse.json({ state: "ended" }, { status: 401, headers: NO_STORE });
}

async function clockResponse() {
  const check = await checkStaff(["admin", "contributor"]);
  if (!check.ok) return refusal(check.reason);
  const jar = await cookies();
  const stamp = readStamp(jar.get(STAMP_COOKIE)?.value, stampSecret());
  const clock = stamp ? sessionClock(stamp, Math.floor(Date.now() / 1000)) : null;
  if (!clock) return NextResponse.json({ state: "ended" }, { status: 401, headers: NO_STORE });
  return NextResponse.json({ state: "ok", clock }, { headers: NO_STORE });
}

export async function GET() {
  return clockResponse();
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== getSiteUrl()) {
    return NextResponse.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });
  }
  const check = await checkStaff(["admin", "contributor"]);
  const secret = stampSecret();
  const jar = await cookies();
  const stamp = readStamp(jar.get(STAMP_COOKIE)?.value, secret);
  if (!check.ok) return refusal(check.reason);
  if (!stamp || !secret) return NextResponse.json({ state: "ended" }, { status: 401, headers: NO_STORE });
  const now = Math.floor(Date.now() / 1000);
  const next = { ...stamp, seen: now };
  jar.set(STAMP_COOKIE, signStamp(next, secret), stampCookieOptions());
  const clock = sessionClock(next, now);
  return NextResponse.json({ state: "ok", clock }, { headers: NO_STORE });
}
