import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { limitsFor, stampVerdict, staffAreaFor } from "@/lib/auth/policy";
import { readStamp, signStamp, stampCookieOptions, stampSecret, STAMP_COOKIE, STAMP_TOUCH_SECONDS } from "@/lib/auth/stamp";

/**
 * Paths that need a signed-in visitor. This is an early, convenience gate so
 * signed-out visitors get a proper redirect. It is NOT the lock that protects
 * data: every page and action re-checks next to the data (lib/auth/dal.ts).
 * Add new private areas here, for example "/admin".
 */
const PRIVATE_PREFIXES = ["/dashboard", "/admin", "/contributor"];

function isPrivate(pathname: string) {
  return PRIVATE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/** Keeps the session fresh, and sends signed-out visitors away from private paths. */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not run any code between createServerClient and getClaims().
  // getClaims() verifies the token and refreshes it when it is close to expiry.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;
  // Built from our configured origin, never from request headers.
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin;

  // Carry over any cookies the refresh attempt wrote or cleared.
  const redirectWithCookies = (to: URL) => {
    const redirect = NextResponse.redirect(to);
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = supabaseResponse.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  };

  if (!signedIn && isPrivate(pathname)) {
    const login = new URL("/login", site);
    login.searchParams.set("next", pathname + search);
    return redirectWithCookies(login);
  }

  // Staff session limits (lib/auth/policy.ts). The sign-in pages are exempt, so a
  // fresh sign-in is never cut short by the stamp of an older one.
  const inSignInFlow = pathname === "/login" || pathname.startsWith("/auth");
  if (signedIn && !inSignInFlow) {
    const stamp = readStamp(request.cookies.get(STAMP_COOKIE)?.value, stampSecret());
    const now = Math.floor(Date.now() / 1000);
    const inStaffArea = staffAreaFor(pathname) !== null;

    // In a staff area the stamp is required: a session with none (signed in before the
    // stamp existed, or the cookie was removed) must start again. Elsewhere a stamp
    // is only judged when there is one.
    const ended =
      (inStaffArea && !stamp) || (stamp !== null && limitsFor(stamp.role) !== null && stampVerdict(stamp, now) !== "ok");

    if (ended) {
      // Ends this session at Supabase too, so a copied refresh token stops working.
      await supabase.auth.signOut({ scope: "local" });
      const login = new URL("/login", site);
      login.searchParams.set("reason", "session");
      if (isPrivate(pathname)) login.searchParams.set("next", pathname + search);
      const redirect = redirectWithCookies(login);
      redirect.cookies.delete(STAMP_COOKIE);
      return redirect;
    }

    // Record activity, at most once a minute.
    const secret = stampSecret();
    if (stamp && secret && now - stamp.seen >= STAMP_TOUCH_SECONDS) {
      supabaseResponse.cookies.set(STAMP_COOKIE, signStamp({ ...stamp, seen: now }, secret), stampCookieOptions());
    }
  }

  return supabaseResponse;
}
