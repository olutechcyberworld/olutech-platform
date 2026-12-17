import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/intake/crypto";
import { realSweepDeps } from "@/lib/portfolio/real";
import { sweepPortfolio } from "@/lib/portfolio/sweep";

// Called by the host's scheduler (see netlify/functions/portfolio-sweep.mts)
// with the shared secret. Never reads the request body.
const NO_STORE = { "cache-control": "no-store" };

async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "not_configured" }, { status: 503, headers: NO_STORE });
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  try {
    const report = await sweepPortfolio(realSweepDeps());
    // A cleanup that did not finish must not look healthy to whatever watches the schedule.
    return NextResponse.json(report, { status: report.failed ? 500 : 200, headers: NO_STORE });
  } catch (e) {
    console.error("[portfolio] sweep crashed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "sweep_failed" }, { status: 500, headers: NO_STORE });
  }
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
