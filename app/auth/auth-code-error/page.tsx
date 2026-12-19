import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sign-in problem | Olutech Digital Lab",
};

export default function AuthCodeErrorPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-[#0e1317]">
        We could not finish signing you in
      </h1>
      <p className="mt-3 max-w-prose text-base leading-7 text-[#3a464f]">
        The sign-in link may have expired, or the request was cancelled. Start
        again from the sign-in page. Nothing was changed on your account.
      </p>
      <Link
        href="/login"
        className="mt-8 inline-flex min-h-12 w-fit items-center justify-center rounded-md bg-[#0e1317] px-6 text-base font-medium text-white transition-colors hover:bg-[#25313a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]"
      >
        Back to sign in
      </Link>
    </main>
  );
}
