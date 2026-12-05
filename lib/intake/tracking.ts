import { INTAKE, type IntakeEnv } from "@/lib/intake/config";
import { TOKEN_PATTERN, hmacKey, sha256Hex } from "@/lib/intake/crypto";
import { clientIp, hit, json, limited, readJson, type IntakeDeps } from "@/lib/intake/handlers";
import { parseClientIp } from "@/lib/intake/net";

export type VisitorStatus = "received" | "reviewing" | "quoted" | "accepted" | "closed";

/** Only what a visitor holding the link may see. No name, email, description or files. */
export type TrackingView = {
  reference: string;
  status: VisitorStatus;
  receivedAt: string;
  updatedAt: string;
  emailConfirmed: boolean;
  serviceName: string | null;
};

export type TrackingRow = {
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  email_verified_at: string | null;
  serviceName: string | null;
};

export interface TrackingDeps {
  env: IntakeEnv;
  rpc: IntakeDeps["rpc"];
  findByTokenHash(hash: string): Promise<TrackingRow | null>;
  /** Marks the email confirmed if it was not already. Returns false when no request matches. */
  confirmByTokenHash(hash: string): Promise<boolean>;
}

/** Internal states (declined, spam) are never shown as such; both read as "closed". */
export function visitorStatus(dbStatus: string): VisitorStatus {
  switch (dbStatus) {
    case "new": return "received";
    case "reviewing": return "reviewing";
    case "quoted": return "quoted";
    case "accepted": return "accepted";
    default: return "closed";
  }
}

export function referenceFor(id: string): string {
  return `OLU-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function toView(row: TrackingRow): TrackingView {
  return {
    reference: referenceFor(row.id),
    status: visitorStatus(row.status),
    receivedAt: row.created_at,
    updatedAt: row.updated_at,
    emailConfirmed: row.email_verified_at !== null,
    serviceName: row.serviceName,
  };
}

export type TrackingLookup =
  | { kind: "ok"; view: TrackingView }
  | { kind: "not_found" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" };

/** Look up a request by the token from the emailed link. */
export async function lookupTracking(
  token: string,
  headerValue: string | null,
  deps: TrackingDeps,
): Promise<TrackingLookup> {
  // A malformed token cannot match anything; answer without touching the database.
  if (!TOKEN_PATTERN.test(token)) return { kind: "not_found" };

  const ip = parseClientIp(headerValue);
  if (!ip && deps.env.isProduction) return { kind: "unavailable" };
  const key = hmacKey(deps.env.hmacSecret, "ip", ip?.key ?? "dev-local");
  const h = await hit(deps, INTAKE.limits.ipTrack, key);
  if (!h) return { kind: "unavailable" };
  if (!h.allowed) return { kind: "rate_limited" };

  try {
    const row = await deps.findByTokenHash(sha256Hex(token));
    return row ? { kind: "ok", view: toView(row) } : { kind: "not_found" };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * "Confirm my email" button. A button that sends a POST, never a plain link,
 * because mail scanners open every link in an email and would confirm for us.
 */
export async function handleConfirm(req: Request, deps: TrackingDeps): Promise<Response> {
  const body = await readJson(req, deps.env, 1024);
  if (!body.ok) return body.res;
  const token = (body.value as { token?: unknown } | null)?.token;
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return json(404, { error: "not_found" });

  const ip = clientIp(req, deps.env);
  if (!ip.ok) return ip.res;
  const limit = await limited(deps, [[INTAKE.limits.ipTrack, ip.key]]);
  if (limit) return limit;

  try {
    const found = await deps.confirmByTokenHash(sha256Hex(token));
    return found ? json(200, { ok: true }) : json(404, { error: "not_found" });
  } catch {
    console.error("[intake] confirming an email failed");
    return json(500, { error: "internal" });
  }
}
