import type { Metadata } from "next";
import { Suspense } from "react";
import { COPY } from "@/lib/intake/copy";
import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: `${COPY.title} | Olutech Cyberworld`,
  description: COPY.intro,
};

// The page itself is static; the form reads the address bar and the visitor's
// sign-in state in the browser, inside a Suspense boundary.
export default function RequestPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold sm:text-3xl">{COPY.title}</h1>
      <p className="mt-3">{COPY.intro}</p>
      <Suspense fallback={<p className="mt-8 text-sm">Loading the form...</p>}>
        <RequestForm />
      </Suspense>
    </main>
  );
}
