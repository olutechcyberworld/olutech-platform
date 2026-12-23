"use server";

import { redirect } from "next/navigation";
import { getCurrentUser, getRole } from "@/lib/auth/dal";
import { landingTarget, requiresMfa } from "@/lib/auth/policy";
import { candidateFactors, verifyAgainst } from "@/lib/auth/totp";
import { createClient } from "@/lib/supabase/server";

/**
 * The authenticator (TOTP) step for staff. Both actions re-check who is asking: a
 * Server Action is a public endpoint, so nothing here trusts the page that rendered it.
 */

export type MfaState = {
  error?: string;
  enrollment?: { factorId: string; qr: string; secret: string };
} | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates a new, not yet confirmed authenticator and returns what the person needs to scan. */
export async function startEnrollment(_previous: MfaState, _form: FormData): Promise<MfaState> {
  void _form;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const role = await getRole(supabase, user.id);
  if (!requiresMfa(role)) return { error: "This account does not need an authenticator." };

  const { data: list } = await supabase.auth.mfa.listFactors();
  // With a confirmed authenticator already in place, adding another is allowed only
  // from a session that has passed it. Otherwise anyone holding a Google session could
  // register their own device.
  if ((list?.totp.length ?? 0) > 0 && user.aal !== "aal2") {
    return { error: "Enter the code from your existing authenticator first." };
  }
  // Remove abandoned, unconfirmed attempts so a leftover never blocks a new one.
  for (const factor of list?.all ?? []) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Olutech Digital Lab",
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
  });
  if (error || !data?.totp) return { error: "The authenticator could not be set up. Please try again." };
  return { enrollment: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

/** Checks a 6-digit code. On success the session becomes aal2 and the person moves on. */
export async function verifyCode(previous: MfaState, form: FormData): Promise<MfaState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const factorId = String(form.get("factorId") ?? "");
  const code = String(form.get("code") ?? "").replace(/\s+/g, "");
  const next = String(form.get("next") ?? "");
  // Keep showing the QR code while someone retries during enrolment.
  const keep = previous?.enrollment ? { enrollment: previous.enrollment } : {};
  if (!UUID.test(factorId) || !/^[0-9]{6}$/.test(code)) {
    return { ...keep, error: "Enter the 6-digit code from your authenticator app." };
  }

  const supabase = await createClient();
  const role = await getRole(supabase, user.id);
  if (!requiresMfa(role)) return { error: "This account does not need an authenticator." };

  // The factor must be this person's own. A confirmed one is tried first and then the
  // person's other devices, so a code from either phone works; a new, unconfirmed
  // one is tried alone.
  const { data: list } = await supabase.auth.mfa.listFactors();
  const candidates = list ? candidateFactors(list, factorId) : null;
  if (!candidates) return { ...keep, error: "That authenticator was not found. Start again." };

  if (!(await verifyAgainst(supabase, candidates, code))) {
    return { ...keep, error: "That code did not match. Check that your phone's clock is automatic and try the next code." };
  }
  redirect(landingTarget(role, next));
}
