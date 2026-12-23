import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/auth/safe-next";
import { NEXT_COOKIE } from "@/lib/auth/constants";
import { getRole } from "@/lib/auth/dal";
import { limitsFor, postSignInPath } from "@/lib/auth/policy";
import { signStamp, stampCookieOptions, stampSecret, STAMP_COOKIE } from "@/lib/auth/stamp";

function redirectTo(path: string) {
  // Build every redirect from our own configured origin, never from request
  // headers, so a spoofed Host or X-Forwarded-Host cannot steer the visitor.
  const response = NextResponse.redirect(new URL(path, getSiteUrl()));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");

  const jar = await cookies();
  const next = safeNextPath(jar.get(NEXT_COOKIE)?.value);
  // The destination is single-use: clear it whatever happens next.
  jar.set(NEXT_COOKIE, "", { path: "/auth", maxAge: 0 });

  // Google or Supabase reported a problem (for example the visitor cancelled).
  if (params.get("error") || !code) {
    return redirectTo("/auth/auth-code-error");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return redirectTo("/auth/auth-code-error");
  }

  // Who just signed in, and what role does the database give them? A staff role is
  // sent to its own home, and to the authenticator step first.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const aalClaim = (data?.claims as Record<string, unknown> | undefined)?.aal;
  const role = userId ? await getRole(supabase, userId) : null;

  // Start the session stamp (lib/auth/stamp.ts). Without the signing key a staff
  // session could not be limited, so refuse to start one rather than run unguarded.
  const secret = stampSecret();
  if (role && secret) {
    const now = Math.floor(Date.now() / 1000);
    jar.set(STAMP_COOKIE, signStamp({ role, started: now, seen: now }, secret), stampCookieOptions());
  } else if (limitsFor(role)) {
    console.error("[auth] INTAKE_HMAC_SECRET is missing or too short; a staff sign-in was refused");
    await supabase.auth.signOut({ scope: "local" });
    return redirectTo("/auth/auth-code-error");
  }

  return redirectTo(postSignInPath(role, next, typeof aalClaim === "string" ? aalClaim : null));
}
