import { INTAKE, PENDING_EXT, type IntakeEnv, type RateRule } from "@/lib/intake/config";
import { hmacKey, safeEqual, sha256Hex } from "@/lib/intake/crypto";
import type { EmailSender } from "@/lib/intake/email";
import { ImageRejected, rebuildImage, sniffType } from "@/lib/intake/images";
import { parseClientIp } from "@/lib/intake/net";
import { prepareBody, safeFileName, submitBody } from "@/lib/intake/schemas";
import type { TurnstileResult } from "@/lib/intake/turnstile";

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };

/**
 * Everything the handlers touch outside themselves. Production wires the
 * real services in deps.ts; tests pass fakes, which is how the order of
 * checks and the clean-up paths are tested without a network.
 */
export interface IntakeDeps {
  env: IntakeEnv;
  getSession(): Promise<{ userId: string; email: string | null } | null>;
  verifyTurnstile(token: string, remoteIp: string | null): Promise<TurnstileResult>;
  rpc(fn: string, args: Record<string, unknown>): Promise<RpcResult>;
  lookupSlug(table: "services" | "projects", slug: string): Promise<string | null>;
  storage: {
    createSignedUploadUrl(path: string): Promise<{ path: string; token: string } | null>;
    download(path: string): Promise<Buffer | null>;
    upload(path: string, data: Buffer, contentType: string): Promise<boolean>;
    remove(paths: string[]): Promise<boolean>;
  };
  sendEmail: EmailSender;
  newToken(): string;
  newUuid(): string;
}

const FALLBACK = "We could not verify your request right now. Please use the WhatsApp button instead.";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });
}

export async function readJson(
  req: Request,
  env: IntakeEnv,
  limit: number,
): Promise<{ ok: true; value: unknown } | { ok: false; res: Response }> {
  // Only our own pages may call these endpoints from a browser.
  if (req.headers.get("origin") !== env.siteOrigin) {
    return { ok: false, res: json(403, { error: "forbidden" }) };
  }
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.startsWith("application/json")) {
    return { ok: false, res: json(415, { error: "unsupported_media_type" }) };
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) {
    return { ok: false, res: json(413, { error: "too_large" }) };
  }
  let text = "";
  if (req.body) {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return { ok: false, res: json(413, { error: "too_large" }) };
      }
      chunks.push(value);
    }
    text = Buffer.concat(chunks).toString("utf8");
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, res: json(400, { error: "bad_json" }) };
  }
}

export function clientIp(
  req: Request,
  env: IntakeEnv,
): { ok: true; key: string; raw: string | null } | { ok: false; res: Response } {
  const parsed = parseClientIp(req.headers.get(env.trustedIpHeader));
  if (!parsed) {
    if (env.isProduction) {
      // Misconfigured host: refusing is safer than putting every visitor in one bucket.
      console.error(`[intake] header ${env.trustedIpHeader} is missing or not an address`);
      return { ok: false, res: json(503, { error: "unavailable" }) };
    }
    return { ok: true, key: hmacKey(env.hmacSecret, "ip", "dev-local"), raw: null };
  }
  return { ok: true, key: hmacKey(env.hmacSecret, "ip", parsed.key), raw: parsed.raw };
}

export async function hit(
  deps: Pick<IntakeDeps, "rpc">,
  rule: RateRule,
  key: string,
): Promise<{ allowed: boolean; retryAfter: number } | null> {
  const { data, error } = await deps.rpc("rate_limit_hit", {
    p_bucket: rule.bucket,
    p_key: key,
    p_window_seconds: rule.windowSeconds,
    p_limit: rule.limit,
  });
  const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (error || !row) return null;
  return {
    allowed: row.is_allowed === true,
    retryAfter: Number(row.retry_after_seconds) || 60,
  };
}

/** Run each counter in turn; the first refusal ends the request. A broken counter refuses too. */
export async function limited(deps: Pick<IntakeDeps, "rpc">, checks: Array<[RateRule, string]>): Promise<Response | null> {
  for (const [rule, key] of checks) {
    const h = await hit(deps, rule, key);
    if (!h) return json(503, { error: "unavailable" });
    if (!h.allowed) {
      return json(
        429,
        { error: "rate_limited", retryAfterSeconds: h.retryAfter },
        { "retry-after": String(h.retryAfter) },
      );
    }
  }
  return null;
}

async function sessionOrNull(deps: IntakeDeps) {
  try {
    return await deps.getSession();
  } catch {
    return null;
  }
}

/** Step 1: the visitor has passed the human check; hand out a ticket (and upload links if they signed in). */
export async function handlePrepare(req: Request, deps: IntakeDeps): Promise<Response> {
  const { env } = deps;
  const body = await readJson(req, env, INTAKE.bodyLimitPrepareBytes);
  if (!body.ok) return body.res;
  const parsed = prepareBody.safeParse(body.value);
  if (!parsed.success) return json(422, { error: "invalid_input" });
  const { turnstileToken, files } = parsed.data;

  const ip = clientIp(req, env);
  if (!ip.ok) return ip.res;

  // Cheap database counter first, then the external Turnstile call.
  const early = await limited(deps, [[INTAKE.limits.ipAny, ip.key]]);
  if (early) return early;

  const human = await deps.verifyTurnstile(turnstileToken, ip.raw);
  if (!human.ok) {
    return human.reason === "unavailable"
      ? json(503, { error: "verification_unavailable", message: FALLBACK })
      : json(400, { error: "verification_failed" });
  }

  const session = await sessionOrNull(deps);
  if (files.length > 0) {
    if (!session) return json(401, { error: "sign_in_required" });
    const more = await limited(deps, [
      [INTAKE.limits.ipFilesHour, ip.key],
      [INTAKE.limits.ipFilesDay, ip.key],
      [INTAKE.limits.userFiles, hmacKey(env.hmacSecret, "user", session.userId)],
    ]);
    if (more) return more;
  }

  const token = deps.newToken();
  const { data, error } = await deps.rpc("create_request_ticket", {
    p_token_hash: sha256Hex(token),
    p_user_id: session?.userId ?? null,
    p_ip_key: ip.key,
    p_max_files: files.length,
    p_max_bytes: files.length * INTAKE.maxOutputBytesPerFile,
    p_pending_cap_bytes: env.pendingCapBytes,
    p_ttl_seconds: INTAKE.ticketTtlSeconds,
  });
  if (error || typeof data !== "string") {
    const msg = error?.message ?? "";
    if (msg.includes("temporarily unavailable")) {
      return json(503, { error: "attachments_unavailable", message: FALLBACK });
    }
    if (msg.includes("Too many open upload tickets")) {
      return json(429, { error: "too_many_open_tickets" });
    }
    console.error("[intake] create_request_ticket failed", error?.code ?? "");
    return json(500, { error: "internal" });
  }
  const ticketId = data;

  const uploads: Array<{ path: string; token: string }> = [];
  for (const f of files) {
    const path = `pending/${ticketId}/${deps.newUuid()}.${PENDING_EXT[f.type]}`;
    const signed = await deps.storage.createSignedUploadUrl(path);
    if (!signed) {
      console.error("[intake] could not create a signed upload link");
      return json(500, { error: "internal" });
    }
    uploads.push({ path: signed.path, token: signed.token });
  }

  return json(200, { ticket: token, expiresInSeconds: INTAKE.ticketTtlSeconds, uploads });
}

type TicketRow = {
  ticket_id: string;
  user_id: string | null;
  max_files: number;
  max_bytes: number;
  is_expired: boolean;
  is_used: boolean;
  request_id: string | null;
};

/** Step 2: the visitor sends the form with the ticket; inspect any images, then save everything in one step. */
export async function handleSubmit(req: Request, deps: IntakeDeps): Promise<Response> {
  const { env } = deps;
  const body = await readJson(req, env, INTAKE.bodyLimitSubmitBytes);
  if (!body.ok) return body.res;
  const parsed = submitBody.safeParse(body.value);
  if (!parsed.success) return json(422, { error: "invalid_input" });
  const { ticket, fields, files } = parsed.data;

  const ip = clientIp(req, env);
  if (!ip.ok) return ip.res;
  const early = await limited(deps, [[INTAKE.limits.ipAny, ip.key]]);
  if (early) return early;

  const tokenHash = sha256Hex(ticket);
  const peek = await deps.rpc("peek_request_ticket", { p_token_hash: tokenHash });
  if (peek.error) return json(503, { error: "unavailable" });
  const row = (Array.isArray(peek.data) ? peek.data[0] : undefined) as TicketRow | undefined;
  if (!row) return json(410, { error: "ticket_invalid" });

  // Double-click or retry: the first result stands, nothing new is created.
  if (row.is_used) {
    return row.request_id ? json(200, { ok: true }) : json(410, { error: "ticket_invalid" });
  }
  if (row.is_expired) return json(410, { error: "ticket_expired" });

  const session = await sessionOrNull(deps);
  if (row.user_id && session?.userId !== row.user_id) {
    return json(401, { error: "sign_in_required" });
  }

  const contactEmail = row.user_id ? (session?.email ?? null) : (fields.email ?? null);
  if (!row.user_id && !fields.email) return json(422, { error: "invalid_input" });

  if (files.length > row.max_files) return json(422, { error: "too_many_files" });
  const ticketPrefix = new RegExp(`^pending/${row.ticket_id}/${UUID}\\.(jpg|png|webp)$`);
  const seen = new Set<string>();
  for (const f of files) {
    if (!/^[0-9a-f-]{36}$/.test(row.ticket_id) || !ticketPrefix.test(f.path) || seen.has(f.path)) {
      return json(422, { error: "invalid_input" });
    }
    seen.add(f.path);
  }

  const serviceId = fields.serviceSlug ? await deps.lookupSlug("services", fields.serviceSlug) : null;
  if (fields.serviceSlug && !serviceId) return json(422, { error: "unknown_service" });
  const projectId = fields.projectSlug ? await deps.lookupSlug("projects", fields.projectSlug) : null;
  if (fields.projectSlug && !projectId) return json(422, { error: "unknown_project" });

  const requestId = deps.newUuid();
  const trackingToken = deps.newToken();
  const pendingPaths = files.map((f) => f.path);
  const finals: Array<{ path: string; file_name: string }> = [];

  const discard = async (alsoPending: boolean) => {
    const paths = [...finals.map((f) => f.path), ...(alsoPending ? pendingPaths : [])];
    if (paths.length) await deps.storage.remove(paths).catch(() => false);
  };

  // Inspect each image, one at a time to keep memory low.
  for (let i = 0; i < files.length; i++) {
    const original = await deps.storage.download(files[i].path);
    if (!original) {
      await discard(true);
      return json(422, { error: "file_rejected", index: i, reason: "missing" });
    }
    let rebuilt: Buffer;
    try {
      if (original.length > INTAKE.maxInputBytesPerFile) throw new ImageRejected("too_big", "too large");
      if (!sniffType(original)) throw new ImageRejected("type", "type");
      rebuilt = (await rebuildImage(original)).data;
    } catch (e) {
      await discard(true);
      const reason = e instanceof ImageRejected ? e.code : "corrupt";
      return json(422, { error: "file_rejected", index: i, reason });
    }
    const finalPath = `${requestId}/${deps.newUuid()}.webp`;
    if (!(await deps.storage.upload(finalPath, rebuilt, "image/webp"))) {
      await discard(true);
      return json(500, { error: "internal" });
    }
    finals.push({ path: finalPath, file_name: safeFileName(files[i].name) });
  }

  // Count the request against its email address only NOW, when it is about to
  // be saved. Counting earlier would let anyone burn a stranger's daily
  // allowance with invalid attempts, and would punish a client whose photo
  // was rejected. (Attempts are still bounded by the per-IP counter.)
  const limitSubject = contactEmail ?? `user:${row.user_id}`;
  const perEmail = await limited(deps, [
    [INTAKE.limits.emailDay, hmacKey(env.hmacSecret, "email", limitSubject.toLowerCase())],
  ]);
  if (perEmail) {
    await discard(true);
    return perEmail;
  }

  const saved = await deps.rpc("submit_request", {
    p_token_hash: tokenHash,
    p_request_id: requestId,
    p_service_id: serviceId,
    p_inspired_by_project_id: projectId,
    p_contact_name: fields.name,
    p_contact_email: fields.email ?? null,
    p_contact_whatsapp: fields.whatsapp ?? null,
    p_description: fields.description,
    p_source: fields.source ?? null,
    p_tracking_token_hash: sha256Hex(trackingToken),
    p_files: finals,
  });

  const result = (Array.isArray(saved.data) ? saved.data[0] : undefined) as
    | { result_request_id: string; was_replay: boolean }
    | undefined;

  if (saved.error || !result) {
    await discard(false);
    const msg = saved.error?.message ?? "";
    if (/expired/i.test(msg)) return json(410, { error: "ticket_expired" });
    if (/Invalid ticket|already used/i.test(msg)) return json(410, { error: "ticket_invalid" });
    if (/Unknown service/.test(msg)) return json(422, { error: "unknown_service" });
    if (/Unknown project/.test(msg)) return json(422, { error: "unknown_project" });
    if (saved.error?.code === "23514") return json(422, { error: "invalid_input" });
    console.error("[intake] submit_request failed", saved.error?.code ?? "");
    return json(500, { error: "internal" });
  }

  if (result.was_replay) {
    // A simultaneous twin won the race; ours is a duplicate, so drop our copies.
    await discard(false);
    return json(200, { ok: true });
  }

  // Originals are never kept once the rebuilt copies are saved.
  if (pendingPaths.length) await deps.storage.remove(pendingPaths).catch(() => false);

  const to = row.user_id ? session?.email : fields.email;
  if (to) {
    const mail = await hit(deps, INTAKE.limits.emailMail, hmacKey(env.hmacSecret, "email", to.toLowerCase()));
    if (mail?.allowed) {
      try {
        await deps.sendEmail({ to, trackingUrl: `${env.siteUrl}/track/${trackingToken}` });
      } catch {
        console.error("[intake] sending the tracking email failed");
      }
    }
  }
  return json(200, { ok: true });
}

/** Scheduled clean-up: delete abandoned or orphaned files, then old counters and tickets. */
export async function handleSweep(req: Request, deps: IntakeDeps): Promise<Response> {
  const { env } = deps;
  if (!env.cronSecret) return json(503, { error: "not_configured" });
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${env.cronSecret}`)) {
    return json(401, { error: "unauthorized" });
  }

  let removedFiles = 0;
  let failed = false;
  for (let round = 0; round < INTAKE.sweepMaxRounds; round++) {
    const { data, error } = await deps.rpc("intake_sweep_candidates", {
      p_older_than_hours: INTAKE.sweepOlderThanHours,
    });
    if (error) {
      failed = true;
      break;
    }
    if (!Array.isArray(data) || data.length === 0) break;
    const names = data.map((r) => String((r as { object_name: string }).object_name));
    for (let i = 0; i < names.length; i += 100) {
      const chunk = names.slice(i, i + 100);
      if (!(await deps.storage.remove(chunk))) {
        failed = true;
        break;
      }
      removedFiles += chunk.length;
    }
    if (failed) break; // the same names would come back; try again next run
  }

  const rows = await deps.rpc("sweep_intake_rows", {});
  const r = (Array.isArray(rows.data) ? rows.data[0] : undefined) as
    | { counters_deleted: number; tickets_deleted: number }
    | undefined;
  // A clean-up that failed must not look healthy to whatever watches the schedule.
  if (failed || rows.error || !r) {
    console.error("[intake] sweep did not complete");
    return json(500, { error: "sweep_failed", removedFiles });
  }
  return json(200, {
    removedFiles,
    countersDeleted: Number(r?.counters_deleted ?? 0),
    ticketsDeleted: Number(r?.tickets_deleted ?? 0),
  });
}
