import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isRole, type Role } from "@/lib/auth/policy";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
  /** Authenticator assurance level of this session: "aal1" is Google only, "aal2" has passed a second factor. */
  aal: string | null;
};

/**
 * The one place that answers "who is this visitor?" on the server.
 * getClaims() verifies the session token's signature on every call, so a
 * forged cookie cannot pass. Every protected page and every future server
 * action should call this (or requireUser) next to the data it protects.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Checking a session reads the clock (token expiry), and with Cache Components
  // a value that changes per request must not be computed while the page is
  // being prepared in advance. connection() marks everything after this line as
  // request-time work, so any page that asks "who is this?" stays dynamic.
  await connection();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return null;
  }
  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;
  const aalClaim = (data.claims as Record<string, unknown>).aal;
  return { id: data.claims.sub, email, aal: typeof aalClaim === "string" ? aalClaim : null };
}

/**
 * The visitor's role, read from their own profile row (row-level security lets a
 * person read only that row). Null when the row cannot be read, which every caller
 * treats as "no special rights".
 */
export async function getRole(
  db: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<Role | null> {
  const { data } = await db.from("profiles").select("role").eq("id", userId).maybeSingle<{ role: unknown }>();
  return isRole(data?.role) ? data.role : null;
}

/** Like getCurrentUser, but sends signed-out visitors to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
