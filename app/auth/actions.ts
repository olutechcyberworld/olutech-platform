"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl, getSupabaseUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/auth/safe-next";
import { NEXT_COOKIE } from "@/lib/auth/constants";
import { STAMP_COOKIE } from "@/lib/auth/stamp";

// The post-sign-in destination travels in a short-lived cookie (NEXT_COOKIE), so
// the redirect URL given to Supabase is always exactly "<site>/auth/callback",
// which is what the allow list holds.

export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const siteUrl = getSiteUrl();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl}/auth/callback` },
  });

  // Only ever send the browser to our own Supabase project.
  const urlIsOurs =
    !!data?.url && new URL(data.url).origin === new URL(getSupabaseUrl()).origin;
  if (error || !urlIsOurs) {
    redirect("/login?error=signin_failed");
  }

  const jar = await cookies();
  jar.set(NEXT_COOKIE, next, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/auth",
    maxAge: 60 * 10,
  });

  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  // "local" ends this device's session only; other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(STAMP_COOKIE);
  redirect("/");
}
