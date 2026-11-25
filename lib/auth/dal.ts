import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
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
  return { id: data.claims.sub, email };
}

/** Like getCurrentUser, but sends signed-out visitors to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
