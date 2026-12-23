import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/intake/crypto";
import { isDryRun } from "@/lib/retention/config";
import { realRetentionDeps } from "@/lib/retention/real";
import { sweepRetention } from "@/lib/retention/sweep";

// Called by the host's scheduler (see netlify/functions/retention-sweep.mts) with the
// shared secret. Never reads the request body. Starts in dry-run mode: until the host
// setting RETENTION_DRY_RUN is exactly "false", it reports and deletes nothing.
// The response holds counts only, never an address or a name.
const NO_STORE = { "cache-control": "no-store" };

async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "not_configured" }, { status: 503, headers: NO_STORE });
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  try {
    const dryRun = isDryRun();
    const report = await sweepRetention(realRetentionDeps(), { dryRun });
    console.log(`[retention] ${JSON.stringify(report)}`);
    // A sweep that did not finish must not look healthy to whatever watches the schedule.
    return NextResponse.json(report, { status: report.failed ? 500 : 200, headers: NO_STORE });
  } catch (e) {
    console.error("[retention] sweep crashed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "sweep_failed" }, { status: 500, headers: NO_STORE });
  }
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
