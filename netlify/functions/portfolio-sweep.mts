// Runs on Netlify's scheduler (UTC) and calls the application's own cleanup
// endpoint, /api/cron/portfolio-sweep, with the shared secret. All the cleanup
// logic stays in the application (lib/portfolio/sweep.ts); this file only
// rings the bell. It is plain JavaScript-compatible TypeScript with no imports,
// so it adds no dependency.
//
// Needs these settings on the host (names only, values never in git):
//   NEXT_PUBLIC_SITE_URL   the live address, for example https://olutechworld.com
//   CRON_SECRET            the same secret the application checks
//
// The secret is sent only over https and is never written to a log.

const SWEEP_PATH = "/api/cron/portfolio-sweep";
const TIMEOUT_MS = 25_000;

export default async function sweep(): Promise<Response> {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;

  if (!site || !secret) {
    console.error("[sweep] NEXT_PUBLIC_SITE_URL or CRON_SECRET is not set");
    return new Response("misconfigured", { status: 500 });
  }

  let target: URL;
  try {
    target = new URL(SWEEP_PATH, site);
  } catch {
    console.error("[sweep] NEXT_PUBLIC_SITE_URL is not a valid address");
    return new Response("misconfigured", { status: 500 });
  }
  if (target.protocol !== "https:") {
    console.error("[sweep] refusing to send the secret over a non-https address");
    return new Response("misconfigured", { status: 500 });
  }

  try {
    const res = await fetch(target, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    console.log(`[sweep] answered ${res.status}`);
    return new Response(null, { status: res.ok ? 200 : 502 });
  } catch (e) {
    console.error("[sweep] request failed:", e instanceof Error ? e.name : "unknown");
    return new Response(null, { status: 502 });
  }
}

// Every hour at half past, UTC (the intake cleanup runs on the hour).
export const config = { schedule: "30 * * * *" };
