import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/auth/safe-next";
import { NEXT_COOKIE } from "@/lib/auth/constants";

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

  return redirectTo(next);
}
