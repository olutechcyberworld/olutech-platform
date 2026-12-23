import "server-only";
import { cookies } from "next/headers";
import { getCurrentUser, getRole, type CurrentUser } from "@/lib/auth/dal";
import { limitsFor, requiresMfa, stampVerdict, type Role } from "@/lib/auth/policy";
import { readStamp, stampSecret, STAMP_COOKIE } from "@/lib/auth/stamp";
import { createClient } from "@/lib/supabase/server";

export type StaffCheck =
  | { ok: true; user: CurrentUser; role: Role; db: Awaited<ReturnType<typeof createClient>> }
  | { ok: false; reason: "signed_out" | "forbidden" | "mfa" | "session" };

/**
 * The single answer to "may this visitor act as one of these roles right now?".
 * Order matters: who they are, what the database says their role is, whether they have
 * passed the second factor, and whether their session is still within its limits.
 * Pages, actions and route handlers all call this (through lib/auth/admin.ts), so the
 * rules cannot drift apart. The proxy applies the same limits earlier, for speed.
 */
export async function checkStaff(allowed: readonly Role[]): Promise<StaffCheck> {
  const user = await getCurrentUser(); // also marks everything after it as request-time work
  if (!user) return { ok: false, reason: "signed_out" };

  const db = await createClient();
  const role = await getRole(db, user.id);
  if (!role || !allowed.includes(role)) return { ok: false, reason: "forbidden" };

  if (requiresMfa(role) && user.aal !== "aal2") return { ok: false, reason: "mfa" };

  if (limitsFor(role)) {
    const jar = await cookies();
    const stamp = readStamp(jar.get(STAMP_COOKIE)?.value, stampSecret());
    // No stamp, a stamp from another role (for example from before a promotion), or one
    // past its limits: the session must be started again.
    if (!stamp || stamp.role !== role || stampVerdict(stamp, Math.floor(Date.now() / 1000)) !== "ok") {
      return { ok: false, reason: "session" };
    }
  }
  return { ok: true, user, role, db };
}
