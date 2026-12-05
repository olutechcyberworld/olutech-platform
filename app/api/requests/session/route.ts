import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Tells the request page whether the visitor is signed in, and with which
 * email. Returns only the caller's own details, never anyone else's.
 */
export async function GET() {
  const noStore = { "content-type": "application/json", "cache-control": "no-store" };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response(JSON.stringify({ signedIn: false }), { status: 200, headers: noStore });

  try {
    const store = await cookies();
    const supabase = createServerClient(url, key, {
      cookies: { getAll: () => store.getAll(), setAll: () => {} },
    });
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return new Response(JSON.stringify({ signedIn: false }), { status: 200, headers: noStore });
    const email = typeof claims.email === "string" ? claims.email : null;
    return new Response(JSON.stringify({ signedIn: true, email }), { status: 200, headers: noStore });
  } catch {
    return new Response(JSON.stringify({ signedIn: false }), { status: 200, headers: noStore });
  }
}
