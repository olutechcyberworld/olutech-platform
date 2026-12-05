/* eslint-disable @typescript-eslint/no-explicit-any -- loose typing is fine for test doubles */
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readIntakeEnv } from "@/lib/intake/config";
import { newToken, sha256Hex } from "@/lib/intake/crypto";
import { handlePrepare, handleSubmit, handleSweep, type IntakeDeps } from "@/lib/intake/handlers";
import type { TurnstileResult } from "@/lib/intake/turnstile";
import { sniffType } from "@/lib/intake/images";

const ORIGIN = "https://olutech.test";
const baseEnv = { NEXT_PUBLIC_SITE_URL: ORIGIN, NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk", TURNSTILE_SECRET_KEY: "ts", INTAKE_HMAC_SECRET: "h".repeat(32), CRON_SECRET: "cron-secret-value" };
const USER_A = { userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "a@x.test" };
const USER_B = { userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email: "b@x.test" };

type Opts = {
  session?: { userId: string; email: string | null } | null;
  turnstile?: TurnstileResult;
  production?: boolean;
  createError?: { message: string; code?: string };
  submitError?: { message: string; code?: string };
  forceReplay?: boolean;
  signedFail?: boolean;
  rpcDown?: boolean;
  emailThrows?: boolean;
  removeFails?: boolean;
  slugs?: Record<string, string>;
  sweepRounds?: string[][];
};

function makeWorld(o: Opts = {}) {
  const counters = new Map<string, number>();
  const tickets = new Map<string, Record<string, unknown>>();
  const files = new Map<string, Buffer>();
  const log = { rpc: [] as Array<{ fn: string; args: Record<string, any> }>, turnstile: 0, emails: [] as Array<{ to: string; trackingUrl: string }>, removed: [] as string[][], uploads: [] as Array<{ path: string; ct: string }>, downloads: [] as string[], sweepCalls: 0 };
  let n = 0;
  const sweepQueue = [...(o.sweepRounds ?? [])];
  const env = readIntakeEnv({ ...baseEnv, NODE_ENV: o.production ? "production" : "test", TRUSTED_IP_HEADER: "x-forwarded-for" });
  const deps: IntakeDeps = {
    env,
    getSession: async () => (o.session === undefined ? null : o.session),
    verifyTurnstile: async () => { log.turnstile++; return o.turnstile ?? { ok: true }; },
    async rpc(fn, args) {
      log.rpc.push({ fn, args });
      if (o.rpcDown) return { data: null, error: { message: "down" } };
      switch (fn) {
        case "rate_limit_hit": {
          const k = `${args.p_bucket}|${args.p_key}`;
          const hits = (counters.get(k) ?? 0) + 1; counters.set(k, hits);
          return { data: [{ is_allowed: hits <= (args.p_limit as number), hit_count: hits, retry_after_seconds: hits <= (args.p_limit as number) ? 0 : 42 }], error: null };
        }
        case "create_request_ticket": {
          if (o.createError) return { data: null, error: o.createError };
          if ((args.p_max_files as number) > 0 && !args.p_user_id) return { data: null, error: { message: "Sign in to attach files" } };
          const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
          tickets.set(args.p_token_hash as string, { ticket_id: id, user_id: args.p_user_id, max_files: args.p_max_files, max_bytes: args.p_max_bytes, is_expired: false, is_used: false, request_id: null });
          return { data: id, error: null };
        }
        case "peek_request_ticket": {
          const t = tickets.get(args.p_token_hash as string);
          return { data: t ? [t] : [], error: null };
        }
        case "submit_request": {
          if (o.submitError) return { data: null, error: o.submitError };
          if (o.forceReplay) return { data: [{ result_request_id: "someone-else", was_replay: true }], error: null };
          const t = tickets.get(args.p_token_hash as string);
          if (!t) return { data: null, error: { message: "Invalid ticket" } };
          if (t.is_used) return { data: [{ result_request_id: t.request_id, was_replay: true }], error: null };
          t.is_used = true; t.request_id = args.p_request_id;
          return { data: [{ result_request_id: args.p_request_id, was_replay: false }], error: null };
        }
        case "intake_sweep_candidates": {
          log.sweepCalls++;
          const names = sweepQueue.shift();
          return { data: (names ?? []).map((object_name) => ({ object_name, reason: "x" })), error: null };
        }
        case "sweep_intake_rows": return { data: [{ counters_deleted: 2, tickets_deleted: 1 }], error: null };
      }
      return { data: null, error: { message: "unknown fn" } };
    },
    async lookupSlug(table, slug) { return o.slugs?.[`${table}:${slug}`] ?? null; },
    storage: {
      async createSignedUploadUrl(path) { return o.signedFail ? null : { path, token: `upl-${path}` }; },
      async download(path) { log.downloads.push(path); return files.get(path) ?? null; },
      async upload(path, data, ct) { files.set(path, data); log.uploads.push({ path, ct }); return true; },
      async remove(paths) { log.removed.push(paths); if (o.removeFails) return false; for (const p of paths) files.delete(p); return true; },
    },
    async sendEmail(m) { if (o.emailThrows) throw new Error("smtp down"); log.emails.push(m); return true; },
    newToken,
    newUuid: () => crypto.randomUUID(),
  };
  return { deps, counters, tickets, files, log };
}
type World = ReturnType<typeof makeWorld>;

function req(body: unknown, headers: Record<string, string | null> = {}, url = `${ORIGIN}/api/requests`): Request {
  const h: Record<string, string> = { origin: ORIGIN, "content-type": "application/json", "x-forwarded-for": "203.0.113.7" };
  for (const [k, v] of Object.entries(headers)) { if (v === null) delete h[k]; else h[k] = v; }
  return new Request(url, { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
}
const prep = (w: World, body: unknown = { turnstileToken: "tok" }, headers = {}) => handlePrepare(req(body, headers), w.deps);
const fields = (over: object = {}) => ({ name: "Ada", email: "ada@x.test", description: "Build me a smart energy meter", ...over });
const subm = (w: World, ticket: string, over: object = {}, headers = {}) => handleSubmit(req({ ticket, fields: fields(), ...over }, headers), w.deps);
const j = async (r: Response) => (await r.json()) as Record<string, any>;
const jpeg = (c = { r: 200, g: 30, b: 30 }) => sharp({ create: { width: 320, height: 240, channels: 3, background: c } }).jpeg().toBuffer();

async function signedInTicket(w: World, nFiles = 1) {
  const files = Array.from({ length: nFiles }, (_, i) => ({ name: `p${i}.jpg`, size: 1000, type: "image/jpeg" }));
  const r = await prep(w, { turnstileToken: "t", files });
  assert.equal(r.status, 200);
  const b = await j(r);
  for (const u of b.uploads) w.files.set(u.path, await jpeg());
  return b as { ticket: string; uploads: Array<{ path: string; token: string }> };
}
const noSecretsIn = (w: World, ...secrets: string[]) => {
  const all = JSON.stringify(w.log.rpc);
  for (const s of secrets) assert.ok(!all.includes(s), "a raw token reached the database call");
};

// ===================== prepare =====================
test("prepare: browser-boundary checks come first", async () => {
  const w = makeWorld();
  assert.equal((await prep(w, undefined, { origin: null })).status, 403);
  assert.equal((await prep(w, undefined, { origin: "https://evil.test" })).status, 403);
  assert.equal((await prep(w, undefined, { origin: ORIGIN + ".evil.test" })).status, 403);
  assert.equal((await prep(w, undefined, { "content-type": "text/plain" })).status, 415);
  assert.equal((await prep(w, undefined, { "content-type": null })).status, 415);
  assert.equal((await handlePrepare(req("{not json"), w.deps)).status, 400);
  assert.equal((await handlePrepare(req("x".repeat(9000)), w.deps)).status, 413, "content-length over the limit");
  assert.equal((await prep(w, { turnstileToken: "" })).status, 422);
  assert.equal((await prep(w, { turnstileToken: "t", admin: true })).status, 422);
  assert.equal(w.log.rpc.length, 0, "no database call before the request is accepted");
  assert.equal(w.log.turnstile, 0);
});
test("prepare: a body that lies about its length is cut off while streaming", async () => {
  const w = makeWorld();
  const chunk = new TextEncoder().encode("x".repeat(3000));
  let sent = 0;
  const stream = new ReadableStream({ pull(c) { if (sent++ < 10) c.enqueue(chunk); else c.close(); } });
  const r = new Request(`${ORIGIN}/api/requests/prepare`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", "x-forwarded-for": "203.0.113.7" }, body: stream, duplex: "half" } as RequestInit);
  assert.equal((await handlePrepare(r, w.deps)).status, 413);
});
test("prepare: IP counter runs BEFORE Turnstile; refusal carries Retry-After; broken counter fails closed", async () => {
  const w = makeWorld();
  for (let i = 0; i < 20; i++) assert.equal((await prep(w)).status, 200, `request ${i + 1}`);
  const before = w.log.turnstile;
  const r = await prep(w);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "42");
  assert.equal((await j(r)).error, "rate_limited");
  assert.equal(w.log.turnstile, before, "Turnstile must not be called once the IP is over its limit");
  const down = makeWorld({ rpcDown: true });
  assert.equal((await prep(down)).status, 503);
  assert.equal(down.log.turnstile, 0);
});
test("prepare: different visitors do not share a counter, same IPv6 /64 does", async () => {
  const w = makeWorld();
  for (let i = 0; i < 20; i++) await prep(w, undefined, { "x-forwarded-for": "2001:db8:1:2::" + (i + 1).toString(16) });
  assert.equal((await prep(w, undefined, { "x-forwarded-for": "2001:db8:1:2:ffff::1" })).status, 429, "same /64");
  assert.equal((await prep(w, undefined, { "x-forwarded-for": "2001:db8:1:3::1" })).status, 200, "other /64");
  assert.equal((await prep(w, undefined, { "x-forwarded-for": "198.51.100.9" })).status, 200);
  assert.equal((await prep(w, undefined, { "x-forwarded-for": "7.7.7.7, 198.51.100.9" })).status, 200, "forged first entry ignored");
});
test("prepare: Turnstile outcomes map to the right answers", async () => {
  const bad = makeWorld({ turnstile: { ok: false, reason: "invalid" } });
  const r1 = await prep(bad); assert.equal(r1.status, 400); assert.equal((await j(r1)).error, "verification_failed");
  assert.equal(bad.log.rpc.filter((c) => c.fn === "create_request_ticket").length, 0);
  const down = makeWorld({ turnstile: { ok: false, reason: "unavailable" } });
  const r2 = await prep(down); assert.equal(r2.status, 503);
  const b2 = await j(r2); assert.equal(b2.error, "verification_unavailable"); assert.match(b2.message, /WhatsApp/);
});
test("prepare: missing client-address header", async () => {
  const prod = makeWorld({ production: true });
  assert.equal((await prep(prod, undefined, { "x-forwarded-for": null })).status, 503, "production refuses");
  assert.equal((await prep(prod, undefined, { "x-forwarded-for": "not-an-ip" })).status, 503);
  const dev = makeWorld();
  assert.equal((await prep(dev, undefined, { "x-forwarded-for": null })).status, 200, "development allows");
});
test("prepare: guest text ticket; only the HASH reaches the database", async () => {
  const w = makeWorld();
  const r = await prep(w); assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const b = await j(r);
  assert.match(b.ticket, /^[A-Za-z0-9_-]{43}$/); assert.deepEqual(b.uploads, []); assert.equal(b.expiresInSeconds, 1800);
  const call = w.log.rpc.find((c) => c.fn === "create_request_ticket")!;
  assert.equal(call.args.p_token_hash, sha256Hex(b.ticket));
  assert.equal(call.args.p_user_id, null);
  assert.equal(call.args.p_max_files, 0); assert.equal(call.args.p_max_bytes, 0);
  assert.match(call.args.p_ip_key, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(call.args).includes("203.0.113.7"), "the raw address is never stored");
  noSecretsIn(w, b.ticket);
});
test("prepare: signed-in text ticket carries the account id", async () => {
  const w = makeWorld({ session: USER_A });
  await prep(w);
  assert.equal(w.log.rpc.find((c) => c.fn === "create_request_ticket")!.args.p_user_id, USER_A.userId);
});
test("prepare: attachments need a signed-in account", async () => {
  const w = makeWorld();
  const r = await prep(w, { turnstileToken: "t", files: [{ name: "a.jpg", size: 1000, type: "image/jpeg" }] });
  assert.equal(r.status, 401); assert.equal((await j(r)).error, "sign_in_required");
  assert.equal(w.log.rpc.filter((c) => c.fn === "create_request_ticket").length, 0);
});
test("prepare: signed-in file ticket and upload links", async () => {
  const w = makeWorld({ session: USER_A });
  const b = await j(await prep(w, { turnstileToken: "t", files: [{ name: "a.jpg", size: 1000, type: "image/jpeg" }, { name: "b.png", size: 2000, type: "image/png" }, { name: "c.webp", size: 3000, type: "image/webp" }] }));
  assert.equal(b.uploads.length, 3);
  const call = w.log.rpc.find((c) => c.fn === "create_request_ticket")!;
  const id = "00000000-0000-4000-8000-000000000001";
  assert.equal(call.args.p_max_files, 3); assert.equal(call.args.p_max_bytes, 3 * 4 * 1024 * 1024);
  assert.equal(call.args.p_pending_cap_bytes, 300 * 1024 * 1024); assert.equal(call.args.p_ttl_seconds, 1800);
  const re = new RegExp(`^pending/${id}/[0-9a-f-]{36}\\.(jpg|png|webp)$`);
  assert.deepEqual(b.uploads.map((u: any) => u.path.split(".").pop()), ["jpg", "png", "webp"]);
  for (const u of b.uploads) assert.match(u.path, re);
  assert.equal(new Set(b.uploads.map((u: any) => u.path)).size, 3);
});
test("prepare: per-IP and per-account file limits", async () => {
  const w = makeWorld({ session: USER_A });
  const body = { turnstileToken: "t", files: [{ name: "a.jpg", size: 1000, type: "image/jpeg" }] };
  for (let i = 0; i < 5; i++) assert.equal((await prep(w, body)).status, 200, `file ticket ${i + 1}`);
  assert.equal((await prep(w, body)).status, 429, "sixth within the hour");
  const other = makeWorld({ session: USER_B });
  for (let i = 0; i < 5; i++) await prep(other, body, { "x-forwarded-for": "198.51.100.1" });
  const w2 = makeWorld({ session: USER_A });
  for (let i = 0; i < 5; i++) await prep(w2, body, { "x-forwarded-for": `198.51.100.${i + 10}` });
  assert.equal((await prep(w2, body, { "x-forwarded-for": "198.51.100.99" })).status, 429, "per-account limit holds across addresses");
});
test("prepare: database refusals are mapped; internals never leak", async () => {
  const body = { turnstileToken: "t", files: [{ name: "a.jpg", size: 1000, type: "image/jpeg" }] };
  const full = makeWorld({ session: USER_A, createError: { message: "Attachments are temporarily unavailable" } });
  const r1 = await prep(full, body); assert.equal(r1.status, 503); assert.equal((await j(r1)).error, "attachments_unavailable");
  const many = makeWorld({ session: USER_A, createError: { message: "Too many open upload tickets for this account" } });
  assert.equal((await prep(many, body)).status, 429);
  const odd = makeWorld({ session: USER_A, createError: { message: 'relation "secret_table" does not exist', code: "42P01" } });
  const r3 = await prep(odd, body); assert.equal(r3.status, 500);
  assert.ok(!JSON.stringify(await j(r3)).includes("secret_table"));
  const nolink = makeWorld({ session: USER_A, signedFail: true });
  assert.equal((await prep(nolink, body)).status, 500);
});

// ===================== submit =====================
test("submit: guest text request is saved, emailed once, nothing secret stored or returned", async () => {
  const w = makeWorld({ slugs: { "services:iot-build": "11111111-1111-4111-8111-111111111111" } });
  const { ticket } = await j(await prep(w));
  const r = await subm(w, ticket, { fields: fields({ serviceSlug: "iot-build", whatsapp: "+234 801 234 5678", source: "home" }) });
  assert.equal(r.status, 200); assert.deepEqual(await j(r), { ok: true });
  const call = w.log.rpc.find((c) => c.fn === "submit_request")!;
  assert.equal(call.args.p_token_hash, sha256Hex(ticket));
  assert.equal(call.args.p_contact_email, "ada@x.test");
  assert.equal(call.args.p_contact_whatsapp, "+2348012345678");
  assert.equal(call.args.p_service_id, "11111111-1111-4111-8111-111111111111");
  assert.deepEqual(call.args.p_files, []);
  assert.equal(w.log.emails.length, 1);
  assert.equal(w.log.emails[0].to, "ada@x.test");
  const tracking = w.log.emails[0].trackingUrl.replace(`${ORIGIN}/track/`, "");
  assert.match(tracking, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(call.args.p_tracking_token_hash, sha256Hex(tracking), "database holds only the hash of the emailed token");
  noSecretsIn(w, ticket, tracking);
});
test("submit: same ticket twice (double click) creates and emails nothing the second time", async () => {
  const w = makeWorld();
  const { ticket } = await j(await prep(w));
  assert.equal((await subm(w, ticket)).status, 200);
  const submits = w.log.rpc.filter((c) => c.fn === "submit_request").length;
  const r = await subm(w, ticket);
  assert.equal(r.status, 200); assert.deepEqual(await j(r), { ok: true });
  assert.equal(w.log.rpc.filter((c) => c.fn === "submit_request").length, submits, "no second save attempt");
  assert.equal(w.log.emails.length, 1);
});
test("submit: ticket problems", async () => {
  const w = makeWorld();
  const unknown = await subm(w, newToken()); assert.equal(unknown.status, 410);
  const { ticket } = await j(await prep(w));
  w.tickets.get(sha256Hex(ticket))!.is_expired = true;
  const r = await subm(w, ticket); assert.equal(r.status, 410); assert.equal((await j(r)).error, "ticket_expired");
  const t2 = (await j(await prep(w))).ticket;
  Object.assign(w.tickets.get(sha256Hex(t2))!, { is_used: true, request_id: null });
  assert.equal((await subm(w, t2)).status, 410, "used without a result");
  assert.equal((await handleSubmit(req({ ticket: "short", fields: fields() }), w.deps)).status, 422);
  assert.equal((await handleSubmit(req({ ticket: newToken(), fields: fields({ description: "short" }) }), w.deps)).status, 422);
  assert.equal(w.log.rpc.filter((c) => c.fn === "submit_request").length, 0);
});
test("submit: browser-boundary checks apply here too", async () => {
  const w = makeWorld();
  assert.equal((await handleSubmit(req({}, { origin: "https://evil.test" }), w.deps)).status, 403);
  assert.equal((await handleSubmit(req({}, { "content-type": "text/plain" }), w.deps)).status, 415);
  assert.equal((await handleSubmit(req("y".repeat(40000)), w.deps)).status, 413);
});
test("submit: guests must give an email; signed-in tickets need the same signed-in account", async () => {
  const g = makeWorld();
  const { ticket } = await j(await prep(g));
  assert.equal((await subm(g, ticket, { fields: fields({ email: undefined }) })).status, 422);
  const w = makeWorld({ session: USER_A });
  const t = (await j(await prep(w))).ticket;
  w.deps.getSession = async () => null;
  assert.equal((await subm(w, t)).status, 401, "signed out");
  w.deps.getSession = async () => USER_B;
  assert.equal((await subm(w, t)).status, 401, "another account");
  w.deps.getSession = async () => USER_A;
  const ok = await subm(w, t, { fields: fields({ email: "victim@elsewhere.test" }) });
  assert.equal(ok.status, 200);
  assert.equal(w.log.emails[0].to, "a@x.test", "mail goes to the account's own address, never the form value");
});
test("submit: three requests a day per email address", async () => {
  const w = makeWorld();
  for (let i = 0; i < 3; i++) { const t = (await j(await prep(w))).ticket; assert.equal((await subm(w, t)).status, 200, `request ${i + 1}`); }
  const t4 = (await j(await prep(w))).ticket;
  const r = await subm(w, t4); assert.equal(r.status, 429);
  const t5 = (await j(await prep(w))).ticket;
  assert.equal((await subm(w, t5, { fields: fields({ email: "someone.else@x.test" }) })).status, 200, "other email unaffected");
  const t6 = (await j(await prep(w))).ticket;
  assert.equal((await subm(w, t6, { fields: fields({ email: "ADA@X.TEST" }) })).status, 429, "case does not dodge the limit");
});
test("submit: one confirmation email per ten minutes; the request is still saved", async () => {
  const w = makeWorld();
  const t1 = (await j(await prep(w))).ticket; const t2 = (await j(await prep(w))).ticket;
  assert.equal((await subm(w, t1)).status, 200); assert.equal((await subm(w, t2)).status, 200);
  assert.equal(w.log.emails.length, 1);
  assert.equal(w.log.rpc.filter((c) => c.fn === "submit_request").length, 2);
  const e = makeWorld({ emailThrows: true });
  assert.equal((await subm(e, (await j(await prep(e))).ticket)).status, 200, "a failing mailer never fails the request");
});
test("submit: unknown service or project", async () => {
  const w = makeWorld();
  const t = (await j(await prep(w))).ticket;
  const r = await subm(w, t, { fields: fields({ serviceSlug: "nope" }) });
  assert.equal(r.status, 422); assert.equal((await j(r)).error, "unknown_service");
  const r2 = await subm(w, t, { fields: fields({ projectSlug: "nope" }) });
  assert.equal((await j(r2)).error, "unknown_project");
  assert.equal(w.log.rpc.filter((c) => c.fn === "submit_request").length, 0);
});
test("submit: attachments are inspected, REBUILT, and only the rebuilt copy is saved", async () => {
  const w = makeWorld({ session: USER_A });
  const { ticket, uploads } = await signedInTicket(w, 2);
  const original = w.files.get(uploads[0].path)!;
  const r = await subm(w, ticket, { files: uploads.map((u, i) => ({ path: u.path, name: `../../Holiday ${i}.jpg` })) });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  const call = w.log.rpc.find((c) => c.fn === "submit_request")!;
  const requestId = call.args.p_request_id as string;
  assert.equal(call.args.p_files.length, 2);
  for (const [i, f] of (call.args.p_files as Array<{ path: string; file_name: string }>).entries()) {
    assert.match(f.path, new RegExp(`^${requestId}/[0-9a-f-]{36}\\.webp$`));
    assert.equal(f.file_name, `Holiday ${i}.jpg`);
    const stored = w.files.get(f.path)!;
    assert.equal(sniffType(stored), "webp", "stored copy is a fresh webp");
    assert.ok(!stored.equals(original));
  }
  assert.deepEqual(w.log.uploads.map((u) => u.ct), ["image/webp", "image/webp"]);
  for (const u of uploads) assert.ok(!w.files.has(u.path), "the untrusted original is deleted");
  assert.equal(w.log.emails.length, 1);
});
test("submit: file paths must belong to THIS ticket, exactly once, and fit its allowance", async () => {
  const w = makeWorld({ session: USER_A });
  const { ticket, uploads } = await signedInTicket(w, 1);
  const p = uploads[0].path;
  const id = p.split("/")[1];
  const other = `pending/00000000-0000-4000-8000-0000000000ff/${crypto.randomUUID()}.jpg`;
  w.files.set(other, await jpeg());
  const bad = [
    [{ path: other }], [{ path: p }, { path: p }], [{ path: p }, { path: p.replace(".jpg", ".png") }],
    [{ path: `${id}/${crypto.randomUUID()}.webp` }], [{ path: p.replace("pending/", "") }],
    [{ path: p.replace(".jpg", ".svg") }], [{ path: p.replace(".jpg", ".php") }], [{ path: `pending/${id}/../x.jpg` }],
    [{ path: `pending/${id}/${crypto.randomUUID()}.jpg/extra` }], [{ path: "" }],
  ];
  for (const files of bad) {
    const r = await subm(w, ticket, { files });
    assert.ok([422].includes(r.status), `${JSON.stringify(files)} -> ${r.status}`);
  }
  assert.equal(w.log.downloads.length, 0, "nothing is downloaded or created for a bad path");
  assert.equal(w.log.uploads.length, 0);
  const guest = makeWorld();
  const gt = (await j(await prep(guest))).ticket;
  const r = await subm(guest, gt, { files: [{ path: p }] });
  assert.equal(r.status, 422, "a text-only ticket cannot carry files");
});
test("submit: a hostile upload is rejected with a reason and everything is cleaned up", async () => {
  const cases: Array<[string, Buffer, string]> = [
    ["svg", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), "type"],
    ["pdf", Buffer.from("%PDF-1.7 /JavaScript"), "type"],
    ["text", Buffer.from("not an image at all"), "type"],
    ["truncated", (await jpeg()).subarray(0, 200), "corrupt"],
    ["too big", Buffer.concat([await jpeg(), Buffer.alloc(10 * 1024 * 1024)]), "too_big"],
  ];
  for (const [label, bytes, reason] of cases) {
    const w = makeWorld({ session: USER_A });
    const { ticket, uploads } = await signedInTicket(w, 2);
    w.files.set(uploads[1].path, bytes);
    const r = await subm(w, ticket, { files: uploads.map((u) => ({ path: u.path, name: "x.jpg" })) });
    const b = await j(r);
    assert.equal(r.status, 422, label); assert.equal(b.error, "file_rejected", label);
    assert.equal(b.index, 1, label); assert.equal(b.reason, reason, label);
    assert.equal(w.log.rpc.filter((c) => c.fn === "submit_request").length, 0, `${label}: nothing saved`);
    assert.equal(w.files.size, 0, `${label}: the good file's rebuilt copy and BOTH originals are gone`);
    assert.equal(w.log.emails.length, 0, label);
    assert.equal(w.tickets.get(sha256Hex(ticket))!.is_used, false, `${label}: ticket not spent`);
  }
});
test("submit: a file that was never uploaded is refused", async () => {
  const w = makeWorld({ session: USER_A });
  const { ticket, uploads } = await signedInTicket(w, 1);
  w.files.delete(uploads[0].path);
  const r = await subm(w, ticket, { files: [{ path: uploads[0].path }] });
  assert.equal(r.status, 422); assert.equal((await j(r)).reason, "missing");
});
test("submit: when the database refuses after files were stored, the stored copies are removed", async () => {
  const table: Array<[{ message: string; code?: string }, number, string]> = [
    [{ message: "Ticket expired" }, 410, "ticket_expired"], [{ message: "Invalid ticket" }, 410, "ticket_invalid"],
    [{ message: "Ticket already used" }, 410, "ticket_invalid"], [{ message: "Unknown service" }, 422, "unknown_service"],
    [{ message: "Unknown project" }, 422, "unknown_project"], [{ message: "violates check constraint", code: "23514" }, 422, "invalid_input"],
    [{ message: 'connection to "db-internal-host" failed', code: "08006" }, 500, "internal"],
  ];
  for (const [error, status, code] of table) {
    const w = makeWorld({ session: USER_A, submitError: error });
    const { ticket, uploads } = await signedInTicket(w, 1);
    const r = await subm(w, ticket, { files: [{ path: uploads[0].path }] });
    const b = await j(r);
    assert.equal(r.status, status, error.message); assert.equal(b.error, code, error.message);
    assert.ok(!JSON.stringify(b).includes("db-internal-host"));
    const finals = [...w.files.keys()].filter((k) => !k.startsWith("pending/"));
    assert.equal(finals.length, 0, `${error.message}: no orphaned rebuilt copy`);
    assert.equal(w.log.emails.length, 0);
  }
});
test("submit: losing a simultaneous race removes our duplicate copies and sends no email", async () => {
  const w = makeWorld({ session: USER_A, forceReplay: true });
  const { ticket, uploads } = await signedInTicket(w, 1);
  const r = await subm(w, ticket, { files: [{ path: uploads[0].path }] });
  assert.equal(r.status, 200);
  assert.equal([...w.files.keys()].filter((k) => !k.startsWith("pending/")).length, 0);
  assert.equal(w.log.emails.length, 0);
});


test("submit: invalid attempts do NOT use up an email address's daily allowance", async () => {
  const w = makeWorld();
  const { ticket } = await j(await prep(w));
  for (let i = 0; i < 6; i++) {
    const r = await subm(w, ticket, { fields: fields({ serviceSlug: "does-not-exist" }) });
    assert.equal(r.status, 422, `invalid attempt ${i + 1}`);
  }
  const ok = await subm(w, ticket);
  assert.equal(ok.status, 200, "the real request still goes through");
  const t2 = (await j(await prep(w))).ticket;
  assert.equal((await subm(w, t2)).status, 200);
});
test("submit: a rejected photo does not use up the allowance either; a refused-by-limit request cleans up", async () => {
  const w = makeWorld({ session: USER_A });
  // (file tickets are limited to 5 per hour per address, so: 1 rejected + 3 saved + 1 refused = 5)
  {
    const { ticket, uploads } = await signedInTicket(w, 1);
    w.files.set(uploads[0].path, Buffer.from("not an image"));
    assert.equal((await subm(w, ticket, { files: [{ path: uploads[0].path }] })).status, 422);
  }
  for (let i = 0; i < 3; i++) {
    const { ticket, uploads } = await signedInTicket(w, 1);
    assert.equal((await subm(w, ticket, { files: [{ path: uploads[0].path }] })).status, 200, `saved request ${i + 1}`);
  }
  const { ticket, uploads } = await signedInTicket(w, 1);
  const r = await subm(w, ticket, { files: [{ path: uploads[0].path }] });
  assert.equal(r.status, 429, "fourth SAVED request in a day is refused");
  const left = [...w.files.keys()].filter((k) => k.includes(uploads[0].path.split("/")[1]));
  assert.equal(left.length, 0, "its files were removed");
});

// ===================== sweep =====================
const sweepReq = (auth?: string) => new Request(`${ORIGIN}/api/cron/intake-sweep`, { method: "GET", headers: auth ? { authorization: auth } : {} });
test("sweep: needs the cron secret", async () => {
  const w = makeWorld();
  for (const a of [undefined, "", "Bearer wrong", "bearer cron-secret-value", "cron-secret-value"]) {
    assert.equal((await handleSweep(sweepReq(a), w.deps)).status, 401, String(a));
  }
  assert.equal(w.log.rpc.length, 0);
  const noSecret = makeWorld(); noSecret.deps.env = { ...noSecret.deps.env, cronSecret: undefined };
  assert.equal((await handleSweep(sweepReq("Bearer anything"), noSecret.deps)).status, 503);
});
test("sweep: deletes in chunks of 100, loops until empty, then clears old rows", async () => {
  const names = Array.from({ length: 250 }, (_, i) => `pending/t/${i}.jpg`);
  const w = makeWorld({ sweepRounds: [names, ["a/b.webp"], []] });
  const r = await handleSweep(sweepReq("Bearer cron-secret-value"), w.deps);
  assert.equal(r.status, 200);
  assert.deepEqual(await j(r), { removedFiles: 251, countersDeleted: 2, ticketsDeleted: 1 });
  assert.deepEqual(w.log.removed.map((c) => c.length), [100, 100, 50, 1]);
});
test("sweep: a failing delete stops the loop (no endless retry) but rows are still cleared", async () => {
  const w = makeWorld({ sweepRounds: [["a.webp"], ["a.webp"], ["a.webp"]], removeFails: true });
  const r = await handleSweep(sweepReq("Bearer cron-secret-value"), w.deps);
  assert.equal(r.status, 500, "a failed clean-up must not report success"); assert.equal((await j(r)).error, "sweep_failed");
  assert.equal(w.log.sweepCalls, 1);
  assert.ok(w.log.rpc.some((c) => c.fn === "sweep_intake_rows"));
});
test("sweep: never loops more than ten rounds", async () => {
  const w = makeWorld({ sweepRounds: Array.from({ length: 50 }, () => ["x.webp"]) });
  await handleSweep(sweepReq("Bearer cron-secret-value"), w.deps);
  assert.equal(w.log.sweepCalls, 10);
});

test("sweep: an unreachable database is reported as a failure, not as an empty success", async () => {
  const w = makeWorld({ rpcDown: true });
  const r = await handleSweep(sweepReq("Bearer cron-secret-value"), w.deps);
  assert.equal(r.status, 500);
  assert.equal((await j(r)).error, "sweep_failed");
});
