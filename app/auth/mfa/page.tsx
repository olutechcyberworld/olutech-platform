import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getRole, requireUser } from "@/lib/auth/dal";
import { landingTarget, requiresMfa } from "@/lib/auth/policy";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { EnrollPanel, VerifyPanel } from "./mfa-forms";

export const metadata: Metadata = {
  title: "Second step | Olutech Digital Lab",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type SearchParams = Promise<{ next?: string; add?: string }>;

export default function MfaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <Suspense fallback={<div className="h-24" aria-hidden="true" />}>
        <MfaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function MfaContent({ searchParams }: { searchParams: SearchParams }) {
  const { next, add } = await searchParams;
  const user = await requireUser();
  const db = await createClient();
  const role = await getRole(db, user.id);
  const target = landingTarget(role, next);

  // Only staff roles have this step. Anyone else, and anyone who has already passed it
  // (unless they came to add a second device), goes on to where they were heading.
  if (!requiresMfa(role)) redirect(target);
  const adding = add === "1" && user.aal === "aal2";
  if (user.aal === "aal2" && !adding) redirect(target);

  const { data } = await db.auth.mfa.listFactors();
  const confirmed = data?.totp[0] ?? null;
  const enrolling = !confirmed || adding;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0e1317]">
        {enrolling ? "Set up your authenticator" : "Enter your code"}
      </h1>
      <p className="mt-3 max-w-prose text-base leading-7 text-[#3a464f]">
        {enrolling
          ? adding
            ? "Add a second device so losing one phone does not lock you out."
            : "Staff accounts need a second step after Google sign-in. You set it up once, then enter a 6-digit code each time you sign in."
          : "Open your authenticator app and enter the 6-digit code for Olutech Digital Lab."}
      </p>
      {enrolling ? <EnrollPanel next={adding ? "/admin" : target} /> : <VerifyPanel factorId={confirmed!.id} next={target} />}
      <form action={signOut} className="mt-10">
        <button type="submit" className="text-sm text-[#5a6670] underline underline-offset-2 hover:text-[#0e1317]">
          Sign out
        </button>
      </form>
    </>
  );
}
