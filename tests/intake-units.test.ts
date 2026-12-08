import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { extractClientIp, normalizeIp, parseClientIp } from "@/lib/intake/net";
import { TOKEN_PATTERN, hmacKey, newToken, safeEqual, sha256Hex } from "@/lib/intake/crypto";
import { verifyTurnstile, type TurnstileOptions } from "@/lib/intake/turnstile";
import { ImageRejected, rebuildImage, sniffType } from "@/lib/intake/images";
import { prepareBody, safeFileName, submitBody } from "@/lib/intake/schemas";
import { readIntakeEnv } from "@/lib/intake/config";

// ---------- net ----------
test("ipv4 plain, with port, in a list (last entry wins)", () => {
  assert.equal(extractClientIp("203.0.113.7"), "203.0.113.7");
  assert.equal(extractClientIp("203.0.113.7:51234"), "203.0.113.7");
  assert.equal(extractClientIp("6.6.6.6, 203.0.113.7"), "203.0.113.7", "a forged first entry must not be used");
  assert.equal(extractClientIp("6.6.6.6,   198.51.100.2 "), "198.51.100.2");
});
test("ipv6: one key per /64, different /64 differ", () => {
  const a = extractClientIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
  const b = extractClientIp("2001:db8:1:2:1111:2222:3333:4444");
  const c = extractClientIp("2001:db8:1:3:aaaa:bbbb:cccc:dddd");
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(extractClientIp("2001:DB8:1:2::1"), a, "case and :: compression must not matter");
  assert.equal(extractClientIp("[2001:db8:1:2::9]:443"), a);
  assert.equal(extractClientIp("fe80::1%eth0"), extractClientIp("fe80::2"));
});
test("ipv4-mapped ipv6 equals the ipv4 key", () => {
  assert.equal(extractClientIp("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(extractClientIp("::ffff:cb00:7107"), "203.0.113.7");
});
test("garbage and empty are refused", () => {
  for (const bad of [null, undefined, "", " ", "unknown", "999.1.1.1", "1.2.3", "::g", "1:2:3:4:5:6:7:8:9", "[::1", "<script>", "1.2.3.4.5"]) {
    assert.equal(extractClientIp(bad as string), null, String(bad));
  }
  assert.equal(normalizeIp("nonsense"), null);
  assert.deepEqual(parseClientIp("203.0.113.7:80"), { raw: "203.0.113.7", key: "203.0.113.7" });
});

// ---------- crypto ----------
test("tokens: 43 url-safe chars, unique; hash is hex-64; hmac scoped", () => {
  const t = newToken();
  assert.match(t, TOKEN_PATTERN);
  assert.notEqual(t, newToken());
  assert.match(sha256Hex(t), /^[0-9a-f]{64}$/);
  assert.notEqual(sha256Hex(t), t);
  const s = "x".repeat(32);
  assert.notEqual(hmacKey(s, "ip", "1.2.3.4"), hmacKey(s, "email", "1.2.3.4"));
  assert.notEqual(hmacKey(s, "ip", "1.2.3.4"), hmacKey("y".repeat(32), "ip", "1.2.3.4"));
  assert.equal(hmacKey(s, "ip", "1.2.3.4"), hmacKey(s, "ip", "1.2.3.4"));
  assert.ok(safeEqual("abc", "abc"));
  assert.ok(!safeEqual("abc", "abd"));
  assert.ok(!safeEqual("abc", "abcd"));
});

// ---------- turnstile ----------
function res(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
const base = (over: Partial<TurnstileOptions> = {}): TurnstileOptions => ({
  token: "tok", secret: "sec", remoteIp: "203.0.113.7", expectedAction: "request",
  allowedHostnames: ["olutech.test"], strict: true, ...over,
});
test("turnstile: success with right action and hostname", async () => {
  let sent: URLSearchParams | undefined;
  const r = await verifyTurnstile(base({ fetchImpl: (async (_u: unknown, init: RequestInit) => { sent = init.body as URLSearchParams; return res(200, { success: true, action: "request", hostname: "olutech.test" }); }) as typeof fetch }));
  assert.deepEqual(r, { ok: true });
  assert.equal(sent!.get("secret"), "sec");
  assert.equal(sent!.get("response"), "tok");
  assert.equal(sent!.get("remoteip"), "203.0.113.7");
  assert.ok(sent!.get("idempotency_key"));
});
test("turnstile: wrong action or hostname is invalid in strict mode, ignored in dev", async () => {
  const wrongAction = (async () => res(200, { success: true, action: "login", hostname: "olutech.test" })) as unknown as typeof fetch;
  const wrongHost = (async () => res(200, { success: true, action: "request", hostname: "evil.test" })) as unknown as typeof fetch;
  const noHost = (async () => res(200, { success: true, action: "request" })) as unknown as typeof fetch;
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: wrongAction })), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: wrongHost })), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: noHost })), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: wrongHost, strict: false })), { ok: true });
});
test("turnstile: visitor errors are invalid, our errors are unavailable", async () => {
  const f = (codes: string[]) => (async () => res(200, { success: false, "error-codes": codes })) as unknown as typeof fetch;
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: f(["timeout-or-duplicate"]) })), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: f(["invalid-input-response"]) })), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: f(["invalid-input-secret"]) })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: f(["missing-input-secret"]) })), { ok: false, reason: "unavailable" });
});
test("turnstile fails CLOSED: network error, 5xx, bad json; retry reuses the idempotency key", async () => {
  const keys: string[] = []; let calls = 0;
  const flaky = (async (_u: unknown, init: RequestInit) => { calls++; keys.push((init.body as URLSearchParams).get("idempotency_key")!); throw new Error("boom"); }) as unknown as typeof fetch;
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: flaky })), { ok: false, reason: "unavailable" });
  assert.equal(calls, 2); assert.equal(keys[0], keys[1]);
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: (async () => res(503, {})) as unknown as typeof fetch })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: (async () => res(403, {})) as unknown as typeof fetch })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch })), { ok: false, reason: "unavailable" });
  let n = 0;
  const recovers = (async () => (++n === 1 ? res(500, {}) : res(200, { success: true, action: "request", hostname: "olutech.test" }))) as unknown as typeof fetch;
  assert.deepEqual(await verifyTurnstile(base({ fetchImpl: recovers })), { ok: true });
  const hang = ((_u: unknown, init: RequestInit) => new Promise((_ok, bad) => init.signal!.addEventListener("abort", () => bad(new Error("aborted"))))) as unknown as typeof fetch;
  // AbortSignal.timeout uses an unreferenced timer; a real socket keeps the process alive in production, so keep it alive here.
  const keepAlive = setInterval(() => {}, 25);
  try {
    assert.deepEqual(await verifyTurnstile(base({ fetchImpl: hang, timeoutMs: 20 })), { ok: false, reason: "unavailable" });
  } finally {
    clearInterval(keepAlive);
  }
});

// ---------- images ----------
const px = (w: number, h: number) => ({ create: { width: w, height: h, channels: 3 as const, background: { r: 200, g: 30, b: 30 } } });
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function pngHeaderOnly(w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([PNG_SIG, chunk("IHDR", ihdr), chunk("IEND", Buffer.alloc(0))]);
}
async function reject(buf: Buffer, code: string, opts = {}) {
  await assert.rejects(() => rebuildImage(buf, opts), (e: unknown) => e instanceof ImageRejected && e.code === code, `expected ${code}`);
}

test("images: sniff accepts only jpeg/png/webp signatures", async () => {
  assert.equal(sniffType(await sharp(px(8, 8)).jpeg().toBuffer()), "jpeg");
  assert.equal(sniffType(await sharp(px(8, 8)).png().toBuffer()), "png");
  assert.equal(sniffType(await sharp(px(8, 8)).webp().toBuffer()), "webp");
  for (const bad of [Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), Buffer.from("%PDF-1.7\n"), Buffer.from("GIF89a"), Buffer.from("PK\u0003\u0004"), Buffer.from("MZ"), Buffer.alloc(0), Buffer.from([0xff, 0xd8])]) {
    assert.equal(sniffType(bad), null);
  }
});
test("images: every accepted format is rebuilt as a fresh webp", async () => {
  for (const make of [() => sharp(px(300, 200)).jpeg().toBuffer(), () => sharp(px(300, 200)).png().toBuffer(), () => sharp(px(300, 200)).webp().toBuffer()]) {
    const out = await rebuildImage(await make());
    assert.equal(sniffType(out.data), "webp");
    const m = await sharp(out.data).metadata();
    assert.equal(m.format, "webp");
    assert.equal(out.width, 300); assert.equal(out.height, 200);
  }
});
test("images: metadata (EXIF, comments) does not survive", async () => {
  const withMeta = await sharp(px(120, 80)).jpeg().withExif({ IFD0: { Copyright: "SECRET-COPYRIGHT-TAG", Artist: "SECRET-ARTIST" } }).toBuffer();
  assert.ok(withMeta.includes(Buffer.from("SECRET-COPYRIGHT-TAG")), "test image must really contain the tag");
  const out = await rebuildImage(withMeta);
  assert.ok(!out.data.includes(Buffer.from("SECRET-COPYRIGHT-TAG")));
  assert.ok(!out.data.includes(Buffer.from("SECRET-ARTIST")));
  const m = await sharp(out.data).metadata();
  assert.equal(m.exif, undefined);
});
test("images: data appended after the picture, and hidden PNG text chunks, are dropped", async () => {
  const evil = Buffer.from("<?php system($_GET['c']); ?> PK\u0003\u0004 MZ-PAYLOAD");
  const jpg = Buffer.concat([await sharp(px(64, 64)).jpeg().toBuffer(), evil]);
  const out1 = await rebuildImage(jpg);
  assert.ok(!out1.data.includes(Buffer.from("system($_GET")));
  assert.ok(!out1.data.includes(Buffer.from("MZ-PAYLOAD")));

  const png = await sharp(px(64, 64)).png().toBuffer();
  const iend = png.length - 12;
  const poisoned = Buffer.concat([png.subarray(0, iend), chunk("tEXt", Buffer.from("Comment\0<script>alert(1)</script>")), png.subarray(iend), evil]);
  assert.ok(poisoned.includes(Buffer.from("<script>alert(1)</script>")));
  const out2 = await rebuildImage(poisoned);
  assert.ok(!out2.data.includes(Buffer.from("<script>")));
  assert.ok(!out2.data.includes(Buffer.from("MZ-PAYLOAD")));
});
test("images: non-images and wrong labels are rejected before decoding", async () => {
  await reject(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='1' height='1'><script>alert(1)</script></svg>"), "type");
  await reject(Buffer.from("%PDF-1.7\n1 0 obj<</JavaScript(app.alert(1))>>endobj"), "type");
  await reject(Buffer.from("GIF89a\x01\x00\x01\x00"), "type");
  await reject(Buffer.from("just text pretending to be a photo"), "type");
  await reject(Buffer.alloc(2000, 7), "type");
});
test("images: truncated or corrupt files are rejected", async () => {
  const jpg = await sharp(px(400, 400)).jpeg().toBuffer();
  await reject(jpg.subarray(0, Math.floor(jpg.length / 2)), "corrupt");
  await reject(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100, 1)]), "corrupt");
  const png = await sharp(px(50, 50)).png().toBuffer();
  png[40] ^= 0xff; png[41] ^= 0xff; png[42] ^= 0xff;
  await reject(png.subarray(0, 60), "corrupt");
});
test("images: pixel bombs are refused (a real, tiny-on-disk, 36-megapixel image)", async () => {
  const bomb = await sharp(px(6000, 6000)).png({ compressionLevel: 9 }).toBuffer();
  assert.ok(bomb.length < 300_000, "the bomb must be small on disk: " + bomb.length);
  await reject(bomb, "too_many_pixels"); // default limit is 25 megapixels
  // a header with no picture behind it is refused too, as corrupt
  await reject(pngHeaderOnly(40000, 40000), "corrupt");
  const bigButFine = await sharp(px(2400, 1600)).jpeg().toBuffer();
  const ok = await rebuildImage(bigButFine, { maxPixels: 5_000_000 });
  assert.equal(Math.max(ok.width, ok.height), 2000, "long side limited to 2000");
  await reject(bigButFine, "too_many_pixels", { maxPixels: 1_000_000 });
});
test("images: animated, over-size output, orientation, alpha", async () => {
  const f1 = await sharp(px(40, 40)).png().toBuffer();
  const f2 = await sharp({ create: { width: 40, height: 40, channels: 3, background: { r: 0, g: 0, b: 255 } } }).png().toBuffer();
  const animated = await sharp([f1, f2], { join: { animated: true } }).webp().toBuffer();
  assert.equal((await sharp(animated, { animated: true }).metadata()).pages, 2, "test file must really be animated");
  await reject(animated, "animated");

  const noisy = await sharp({ create: { width: 800, height: 800, channels: 3, background: { r: 128, g: 128, b: 128 }, noise: { type: "gaussian", mean: 128, sigma: 60 } } }).png().toBuffer();
  await reject(noisy, "too_big", { maxOutputBytes: 2000 });

  const rotated = await sharp(px(200, 100)).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const o = await rebuildImage(rotated);
  assert.equal(o.width, 100); assert.equal(o.height, 200, "EXIF rotation applied, then dropped");

  const alpha = await sharp({ create: { width: 30, height: 30, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 0.5 } } }).png().toBuffer();
  const a = await sharp((await rebuildImage(alpha)).data).metadata();
  assert.equal(a.hasAlpha, true);
});

// ---------- schemas ----------
const okFields = { name: "Ada", email: "Ada@Example.COM ", description: "Build me a smart meter please" };
const sub = (over: object = {}, fields: object = {}) => submitBody.safeParse({ ticket: "A".repeat(43), fields: { ...okFields, ...fields }, ...over });
test("schema: submit accepts a good body and normalises it", () => {
  const r = sub({}, { whatsapp: "+234 (801) 234-5678", serviceSlug: "iot-build", projectSlug: "", source: "" });
  assert.ok(r.success);
  assert.equal(r.data.fields.email, "ada@example.com");
  assert.equal(r.data.fields.whatsapp, "+2348012345678");
  assert.equal(r.data.fields.projectSlug, undefined);
  assert.equal(r.data.fields.source, undefined);
  assert.deepEqual(r.data.files, []);
});
test("schema: submit rejects bad input like the database would", () => {
  assert.ok(!sub({}, { description: "too short" }).success);
  assert.ok(!sub({}, { description: "x".repeat(5001) }).success);
  assert.ok(!sub({}, { name: "" }).success);
  assert.ok(!sub({}, { name: "n".repeat(121) }).success);
  for (const e of ["no-at-sign", "a@b", "a b@c.d", "@x.com", "a@.com ".replace(" ", "x x")]) assert.ok(!sub({}, { email: e }).success, e);
  assert.ok(!sub({}, { email: `${"a".repeat(250)}@b.co` }).success);
  assert.ok(!sub({}, { whatsapp: "12345" }).success);
  assert.ok(!sub({}, { whatsapp: "abcdefgh" }).success);
  assert.ok(!sub({}, { serviceSlug: "Bad Slug!" }).success);
  assert.ok(!sub({}, { serviceSlug: "../../etc" }).success);
  assert.ok(!sub({ ticket: "short" }).success);
  assert.ok(!sub({ ticket: "!".repeat(43) }).success);
  assert.ok(!sub({ extra: 1 }).success, "unknown top-level key");
  assert.ok(!sub({}, { role: "admin" }).success, "unknown field key");
  assert.ok(!sub({ files: Array.from({ length: 6 }, (_, i) => ({ path: `p${i}` })) }).success);
  assert.ok(!sub({ files: [{ path: "p", extra: 1 }] }).success);
  assert.ok(sub({}, { email: undefined }).success, "email optional for signed-in tickets");
});
test("schema: prepare limits", () => {
  const f = (over: object = {}) => ({ name: "a.jpg", size: 1000, type: "image/jpeg", ...over });
  assert.ok(prepareBody.safeParse({ turnstileToken: "t" }).success);
  assert.ok(prepareBody.safeParse({ turnstileToken: "t", files: [f()] }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "" }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t".repeat(2049) }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t", files: Array.from({ length: 6 }, () => f()) }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t", files: [f({ size: 10 * 1024 * 1024 + 1 })] }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t", files: [f({ size: 0 })] }).success);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t", files: [f({ size: 1.5 })] }).success);
  for (const type of ["application/pdf", "image/svg+xml", "image/gif", "text/plain"]) assert.ok(!prepareBody.safeParse({ turnstileToken: "t", files: [f({ type })] }).success, type);
  assert.ok(!prepareBody.safeParse({ turnstileToken: "t", extra: 1 }).success);
});
test("schema: safeFileName strips folders and control characters", () => {
  assert.equal(safeFileName("../../etc/passwd"), "passwd");
  assert.equal(safeFileName("C:\\Users\\me\\photo.jpg"), "photo.jpg");
  assert.equal(safeFileName("a\u0000b<c>.png"), "abc.png");
  assert.equal(safeFileName(""), "image");
  assert.equal(safeFileName(undefined), "image");
  assert.equal(safeFileName("x".repeat(400)).length, 255);
});

// ---------- env ----------
const goodEnv = { NEXT_PUBLIC_SITE_URL: "https://olutech.test/", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk", TURNSTILE_SECRET_KEY: "ts", INTAKE_HMAC_SECRET: "h".repeat(32), TRUSTED_IP_HEADER: "X-Real-IP", NODE_ENV: "production" };
test("env: parses, lowercases the header name, demands the secrets", () => {
  const e = readIntakeEnv(goodEnv);
  assert.equal(e.siteOrigin, "https://olutech.test");
  assert.equal(e.siteHostname, "olutech.test");
  assert.equal(e.trustedIpHeader, "x-real-ip");
  assert.equal(e.isProduction, true);
  for (const k of ["NEXT_PUBLIC_SITE_URL", "SUPABASE_SECRET_KEY", "TURNSTILE_SECRET_KEY", "INTAKE_HMAC_SECRET", "TRUSTED_IP_HEADER"]) {
    assert.throws(() => readIntakeEnv({ ...goodEnv, [k]: "" }), /./, k);
  }
  assert.throws(() => readIntakeEnv({ ...goodEnv, INTAKE_HMAC_SECRET: "short" }), /32/);
  assert.throws(() => readIntakeEnv({ ...goodEnv, INTAKE_PENDING_CAP_BYTES: "-1" }), /non-negative/);
  // A blank cap must mean "use the default", never zero (zero would refuse every file ticket).
  for (const blank of ["", "   "]) {
    assert.equal(readIntakeEnv({ ...goodEnv, INTAKE_PENDING_CAP_BYTES: blank }).pendingCapBytes, 300 * 1024 * 1024);
  }
  assert.equal(readIntakeEnv({ ...goodEnv, INTAKE_PENDING_CAP_BYTES: "0" }).pendingCapBytes, 0);
  const dev = readIntakeEnv({ ...goodEnv, NODE_ENV: "development", TRUSTED_IP_HEADER: "" });
  assert.equal(dev.isProduction, false);
  assert.equal(dev.cronSecret, undefined);
});
