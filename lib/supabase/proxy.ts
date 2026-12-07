import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Paths that need a signed-in visitor. This is an early, convenience gate so
 * signed-out visitors get a proper redirect. It is NOT the lock that protects
 * data: every page and action re-checks next to the data (lib/auth/dal.ts).
 * Add new private areas here, for example "/admin".
 */
const PRIVATE_PREFIXES = ["/dashboard", "/admin"];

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
  if (!signedIn && isPrivate(pathname)) {
    // Built from our configured origin, never from request headers.
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin;
    const login = new URL("/login", site);
    login.searchParams.set("next", pathname + search);

    // Carry over any cookies the refresh attempt wrote or cleared.
    const redirect = NextResponse.redirect(login);
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = supabaseResponse.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  }

  return supabaseResponse;
}
