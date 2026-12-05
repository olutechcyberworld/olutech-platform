import { test } from "node:test";
import assert from "node:assert/strict";
import { readIntakeEnv } from "@/lib/intake/config";
import { newToken, sha256Hex } from "@/lib/intake/crypto";
import { handleConfirm, lookupTracking, referenceFor, toView, visitorStatus, type TrackingDeps, type TrackingRow } from "@/lib/intake/tracking";

const ORIGIN = "https://olutech.test";
const baseEnv = { NEXT_PUBLIC_SITE_URL: ORIGIN, NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk", TURNSTILE_SECRET_KEY: "ts", INTAKE_HMAC_SECRET: "h".repeat(32) };
const ID = "3f2a9c1e-1111-4222-8333-444455556666";
const row = (over: Partial<TrackingRow> = {}): TrackingRow => ({ id: ID, status: "new", created_at: "2026-11-30T23:30:00Z", updated_at: "2026-12-01T09:05:00Z", email_verified_at: null, serviceName: "IoT build", ...over });

function world(o: { production?: boolean; rows?: Map<string, TrackingRow>; rpcDown?: boolean; findThrows?: boolean; confirmThrows?: boolean } = {}) {
  const rows = o.rows ?? new Map<string, TrackingRow>();
  const counters = new Map<string, number>();
  const log = { rpc: 0, finds: [] as string[], confirms: [] as string[] };
  const deps: TrackingDeps = {
    env: readIntakeEnv({ ...baseEnv, NODE_ENV: o.production ? "production" : "test", TRUSTED_IP_HEADER: "x-forwarded-for" }),
    async rpc(_fn, args) {
      log.rpc++;
      if (o.rpcDown) return { data: null, error: { message: "down" } };
      const k = `${args.p_bucket}|${args.p_key}`; const hits = (counters.get(k) ?? 0) + 1; counters.set(k, hits);
      return { data: [{ is_allowed: hits <= (args.p_limit as number), hit_count: hits, retry_after_seconds: 5 }], error: null };
    },
    async findByTokenHash(h) { log.finds.push(h); if (o.findThrows) throw new Error("db"); return rows.get(h) ?? null; },
    async confirmByTokenHash(h) {
      log.confirms.push(h); if (o.confirmThrows) throw new Error("db");
      const r = rows.get(h); if (!r) return false;
      if (r.email_verified_at === null) r.email_verified_at = "2026-12-01T10:00:00Z";
      return true;
    },
  };
  return { deps, rows, log };
}
const post = (body: unknown, headers: Record<string, string | null> = {}) => {
  const h: Record<string, string> = { origin: ORIGIN, "content-type": "application/json", "x-forwarded-for": "203.0.113.7" };
  for (const [k, v] of Object.entries(headers)) { if (v === null) delete h[k]; else h[k] = v; }
  return new Request(`${ORIGIN}/api/requests/track/confirm`, { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
};

test("status wording: internal states never reach the visitor", () => {
  assert.equal(visitorStatus("new"), "received");
  assert.equal(visitorStatus("reviewing"), "reviewing");
  assert.equal(visitorStatus("quoted"), "quoted");
  assert.equal(visitorStatus("accepted"), "accepted");
  for (const s of ["declined", "spam", "", "anything-else"]) assert.equal(visitorStatus(s), "closed", s);
});
test("view: reference is short and the view holds no personal data", () => {
  assert.equal(referenceFor(ID), "OLU-3F2A9C1E");
  const v = toView(row());
  assert.deepEqual(Object.keys(v).sort(), ["emailConfirmed", "receivedAt", "reference", "serviceName", "status", "updatedAt"]);
  assert.equal(v.emailConfirmed, false);
  assert.equal(toView(row({ email_verified_at: "2026-12-01T10:00:00Z" })).emailConfirmed, true);
  assert.ok(!JSON.stringify(v).includes(ID), "the full request id is not exposed");
});
test("lookup: malformed tokens never touch the database or the counter", async () => {
  const w = world();
  for (const t of ["", "short", "!".repeat(43), "A".repeat(42), "A".repeat(44), "../etc/passwd", "<script>"]) {
    assert.deepEqual(await lookupTracking(t, "203.0.113.7", w.deps), { kind: "not_found" }, t);
  }
  assert.equal(w.log.rpc, 0); assert.equal(w.log.finds.length, 0);
});
test("lookup: unknown token is not_found; known token is found by its HASH only", async () => {
  const t = newToken(); const w = world();
  assert.deepEqual(await lookupTracking(t, "203.0.113.7", w.deps), { kind: "not_found" });
  w.rows.set(sha256Hex(t), row({ status: "quoted" }));
  const r = await lookupTracking(t, "203.0.113.7", w.deps);
  assert.equal(r.kind, "ok"); assert.equal(r.kind === "ok" && r.view.status, "quoted");
  assert.ok(w.log.finds.every((h) => h === sha256Hex(t)));
  assert.ok(!w.log.finds.includes(t), "the raw token never reaches the database layer");
});
test("lookup: 60 visits an hour per network, then refused; failures are reported as unavailable", async () => {
  const t = newToken(); const w = world(); w.rows.set(sha256Hex(t), row());
  for (let i = 0; i < 60; i++) assert.equal((await lookupTracking(t, "203.0.113.7", w.deps)).kind, "ok");
  assert.deepEqual(await lookupTracking(t, "203.0.113.7", w.deps), { kind: "rate_limited" });
  assert.equal((await lookupTracking(t, "198.51.100.1", w.deps)).kind, "ok", "another network is unaffected");
  assert.equal((await lookupTracking(t, "203.0.113.7", world({ production: true }).deps)).kind, "not_found", "production with a good header works (this world has no rows)");
  assert.deepEqual(await lookupTracking(t, null, world({ production: true }).deps), { kind: "unavailable" });
  assert.deepEqual(await lookupTracking(t, "garbage", world({ production: true }).deps), { kind: "unavailable" });
  assert.deepEqual(await lookupTracking(t, "203.0.113.7", world({ rpcDown: true }).deps), { kind: "unavailable" });
  assert.deepEqual(await lookupTracking(t, "203.0.113.7", world({ findThrows: true }).deps), { kind: "unavailable" });
});
test("confirm: boundary checks first, then the token, then the counter", async () => {
  const t = newToken(); const w = world(); w.rows.set(sha256Hex(t), row());
  assert.equal((await handleConfirm(post({ token: t }, { origin: null }), w.deps)).status, 403);
  assert.equal((await handleConfirm(post({ token: t }, { origin: "https://evil.test" }), w.deps)).status, 403);
  assert.equal((await handleConfirm(post({ token: t }, { "content-type": "text/plain" }), w.deps)).status, 415);
  assert.equal((await handleConfirm(post("{bad"), w.deps)).status, 400);
  assert.equal((await handleConfirm(post("x".repeat(2000)), w.deps)).status, 413);
  for (const bad of [{}, { token: 5 }, { token: "short" }, { token: "!".repeat(43) }, null]) {
    assert.equal((await handleConfirm(post(bad), w.deps)).status, 404, JSON.stringify(bad));
  }
  assert.equal(w.log.confirms.length, 0, "nothing was confirmed by any of those");
  assert.equal(w.rows.get(sha256Hex(t))!.email_verified_at, null);
});
test("confirm: works, is repeatable, refuses unknown links, and hides internals", async () => {
  const t = newToken(); const w = world(); w.rows.set(sha256Hex(t), row());
  const r1 = await handleConfirm(post({ token: t }), w.deps);
  assert.equal(r1.status, 200); assert.deepEqual(await r1.json(), { ok: true });
  assert.notEqual(w.rows.get(sha256Hex(t))!.email_verified_at, null);
  assert.equal((await handleConfirm(post({ token: t }), w.deps)).status, 200, "pressing twice is harmless");
  assert.ok(w.log.confirms.every((h) => h === sha256Hex(t)));
  assert.equal((await handleConfirm(post({ token: newToken() }), w.deps)).status, 404);
  const boom = await handleConfirm(post({ token: t }), world({ confirmThrows: true, rows: new Map([[sha256Hex(t), row()]]) }).deps);
  assert.equal(boom.status, 500); assert.deepEqual(await boom.json(), { error: "internal" });
});
test("confirm: limited per network", async () => {
  const t = newToken(); const w = world(); w.rows.set(sha256Hex(t), row());
  for (let i = 0; i < 60; i++) assert.equal((await handleConfirm(post({ token: t }), w.deps)).status, 200);
  assert.equal((await handleConfirm(post({ token: t }), w.deps)).status, 429);
  const prod = world({ production: true });
  assert.equal((await handleConfirm(post({ token: t }, { "x-forwarded-for": null }), prod.deps)).status, 503);
});
