import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { signInWithGoogle } from "@/app/auth/actions";
import { getCurrentUser, getRole } from "@/lib/auth/dal";
import { postSignInPath } from "@/lib/auth/policy";
import { safeNextPath } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Sign in | Olutech Digital Lab",
};

type SearchParams = Promise<{ next?: string; error?: string; reason?: string }>;

export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-[#0e1317]">
        Sign in to Olutech Digital Lab
      </h1>
      <p className="mt-3 max-w-prose text-base leading-7 text-[#3a464f]">
        Use your Google account to follow your request, see delivered work and
        manage your project. We never see your Google password.
      </p>
      {/* Reading the URL happens at request time, so it streams in here. */}
      <Suspense fallback={<div className="mt-8 h-12" aria-hidden="true" />}>
        <SignInPanel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SignInPanel({ searchParams }: { searchParams: SearchParams }) {
  const { next, error, reason } = await searchParams;
  const destination = safeNextPath(next);

  // Already signed in: skip the form. Staff go to their own home, after the
  // authenticator step if they have not passed it yet. Not when the visitor was just
  // sent here because their session was refused (reason=session): skipping the form
  // would send them straight back to the page that refused them, in a loop. They
  // sign in again instead, which also starts a fresh session stamp.
  const user = await getCurrentUser();
  if (user && reason !== "session") {
    const role = await getRole(await createClient(), user.id);
    redirect(postSignInPath(role, next, user.aal));
  }

  return (
    <div className="mt-8">
      {reason === "session" && (
        <p
          role="status"
          className="mb-4 border-l-4 border-[#1f5fbf] bg-[#eaf1fb] px-4 py-3 text-sm text-[#14336b]"
        >
          Your session ended to keep the account safe. Sign in again to continue.
        </p>
      )}
      {error === "signin_failed" && (
        <p
          role="alert"
          className="mb-4 border-l-4 border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#7a1913]"
        >
          Sign-in could not start. Try again, and if it keeps failing, contact
          us.
        </p>
      )}
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={destination} />
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center rounded-md bg-[#0e1317] px-6 text-base font-medium text-white transition-colors hover:bg-[#25313a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]"
        >
          Continue with Google
        </button>
      </form>
      <p className="mt-4 max-w-prose text-sm leading-6 text-[#5a6670]">
        We receive your name and verified email address from Google, and
        nothing else.
      </p>
    </div>
  );
}
