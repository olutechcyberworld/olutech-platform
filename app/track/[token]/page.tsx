import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { lookupTracking } from "@/lib/intake/tracking";
import { realTrackingDeps } from "@/lib/intake/tracking-deps";
import { TRACK_COPY } from "@/lib/intake/tracking-copy";
import { TrackingCard } from "../tracking-card";

// The address holds a private token: keep it out of search engines and out of Referer headers.
export const metadata: Metadata = {
  title: `${TRACK_COPY.title} | Olutech Cyberworld`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold sm:text-3xl">{TRACK_COPY.title}</h1>
      <Suspense fallback={<p className="mt-6 text-sm">Loading...</p>}>
        <TrackContent params={params} />
      </Suspense>
    </main>
  );
}

async function TrackContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  const h = await headers();

  let deps;
  try {
    deps = realTrackingDeps();
  } catch (e) {
    console.error("[intake] configuration problem:", e instanceof Error ? e.message : e);
    return <p className="mt-6 text-sm">{TRACK_COPY.unavailable}</p>;
  }

  const result = await lookupTracking(token, h.get(deps.env.trustedIpHeader), deps);
  if (result.kind === "ok") return <TrackingCard view={result.view} token={token} />;
  const text =
    result.kind === "rate_limited" ? TRACK_COPY.rateLimited
    : result.kind === "unavailable" ? TRACK_COPY.unavailable
    : TRACK_COPY.notFound;
  return <p className="mt-6 text-sm">{text}</p>;
}
