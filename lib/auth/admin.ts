import "server-only";
import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/queries";
import { checkStaff } from "@/lib/auth/staff";
import type { CurrentUser } from "@/lib/auth/dal";
import type { createClient } from "@/lib/supabase/server";

export type AdminContext = {
  user: CurrentUser;
  /** The admin's own session. Row-level security still applies to it. */
  db: Awaited<ReturnType<typeof createClient>>;
};

/**
 * For pages. Signed-out visitors go to sign-in; a signed-in person who is not
 * the admin gets an ordinary "not found" page, so the area does not announce
 * itself; an admin who has not yet passed the authenticator step is sent to it; an
 * admin whose session has run out is sent to sign in again. The answer comes from the
 * database (profiles.role and is_admin), not from anything the browser sent. Call this
 * inside every page, next to the data.
 */
export async function requireAdmin(returnTo = "/admin/requests"): Promise<AdminContext> {
  const check = await checkStaff(["admin"]);
  if (!check.ok) {
    const back = encodeURIComponent(returnTo);
    if (check.reason === "signed_out") redirect(`/login?next=${back}`);
    if (check.reason === "mfa") redirect(`/auth/mfa?next=${back}`);
    if (check.reason === "session") redirect(`/login?reason=session&next=${back}`);
    notFound();
  }
  if (!(await isAdmin(check.db))) notFound();
  return { user: check.user, db: check.db };
}

/**
 * For server actions and route handlers, which are separate entry points that
 * a page-level check does not cover. Returns null for any failure; the caller
 * refuses.
 */
export async function getAdminContext(): Promise<AdminContext | null> {
  const check = await checkStaff(["admin"]);
  if (!check.ok) return null;
  return (await isAdmin(check.db)) ? { user: check.user, db: check.db } : null;
}
