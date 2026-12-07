import "server-only";
import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/queries";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export type AdminContext = {
  user: CurrentUser;
  /** The admin's own session. Row-level security still applies to it. */
  db: Awaited<ReturnType<typeof createClient>>;
};

/**
 * For pages. Signed-out visitors go to sign-in; a signed-in person who is not
 * the admin gets an ordinary "not found" page, so the area does not announce
 * itself. The answer comes from the database (is_admin), not from anything
 * the browser sent. Call this inside every page, next to the data.
 */
export async function requireAdmin(returnTo = "/admin/requests"): Promise<AdminContext> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  const db = await createClient();
  if (!(await isAdmin(db))) notFound();
  return { user, db };
}

/**
 * For server actions and route handlers, which are separate entry points that
 * a page-level check does not cover. Returns null for any failure; the caller
 * refuses.
 */
export async function getAdminContext(): Promise<AdminContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await createClient();
  return (await isAdmin(db)) ? { user, db } : null;
}
