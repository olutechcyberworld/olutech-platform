import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/auth/actions";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Your dashboard | Olutech Digital Lab",
};

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      {/* Everything below reads the session, so it streams in per request. */}
      <Suspense fallback={<p className="text-[#5a6670]">Loading your dashboard…</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

type ProfileRow = {
  full_name: string | null;
  role: "client" | "contributor" | "admin";
};

async function DashboardContent() {
  // Verified on the server, next to the data. Signed-out visitors are
  // redirected before anything private is read.
  const user = await requireUser();

  // Row-level security lets this query return only the visitor's own row.
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0e1317]">
        {profile?.full_name ? `Welcome, ${profile.full_name}` : "Welcome"}
      </h1>
      <dl className="mt-8 grid grid-cols-[8rem_1fr] gap-y-3 text-base">
        <dt className="text-[#5a6670]">Email</dt>
        <dd className="break-all text-[#0e1317]">{user.email ?? "Not provided"}</dd>
        <dt className="text-[#5a6670]">Account type</dt>
        <dd className="text-[#0e1317]">{profile?.role ?? "Profile not found"}</dd>
      </dl>
      {!profile && (
        <p role="alert" className="mt-6 border-l-4 border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#7a1913]">
          Your sign-in worked, but your profile record could not be read. This
          should not happen; contact support.
        </p>
      )}
      <form action={signOut} className="mt-10">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#9aa6ae] px-5 text-base font-medium text-[#0e1317] transition-colors hover:bg-[#e3e8eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]"
        >
          Sign out
        </button>
      </form>
    </>
  );
}
