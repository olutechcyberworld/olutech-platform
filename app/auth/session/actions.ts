"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkStaff } from "@/lib/auth/staff";
import { signStamp, stampCookieOptions, stampSecret, STAMP_COOKIE } from "@/lib/auth/stamp";
import { verifyAgainst } from "@/lib/auth/totp";
import { createClient } from "@/lib/supabase/server";

export type RenewState = { ok?: boolean; ended?: boolean; error?: string } | null;

/**
 * The authenticator re-check near the end of the hour. A correct code from any of the
 * person's confirmed devices starts a new hour (sign-in time and last-seen both move to
 * now). Re-checks who is asking: a Server Action is a public endpoint.
 */
export async function renewSession(_previous: RenewState, form: FormData): Promise<RenewState> {
  const check = await checkStaff(["admin", "contributor"]);
  const secret = stampSecret();
  if (!check.ok || !secret) return { ended: true };

  const code = String(form.get("code") ?? "").replace(/\s+/g, "");
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." };

  const { data: list } = await check.db.auth.mfa.listFactors();
  const ids = (list?.totp ?? []).map((f) => f.id);
  if (ids.length === 0 || !(await verifyAgainst(check.db, ids, code))) {
    return { error: "That code did not match. Try the next code from your app." };
  }

  const now = Math.floor(Date.now() / 1000);
  (await cookies()).set(STAMP_COOKIE, signStamp({ role: check.role, started: now, seen: now }, secret), stampCookieOptions());
  return { ok: true };
}

/** Ends the session on this device and shows the sign-in page with an explanation. */
export async function endSession(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(STAMP_COOKIE);
  redirect("/login?reason=session");
}
