import { test } from "node:test";
import assert from "node:assert/strict";
import { createEmailProvider, readEmailEnv } from "@/lib/email";
import { brevoProvider, BREVO_URL } from "@/lib/email/providers/brevo";
import { resendProvider, RESEND_URL } from "@/lib/email/providers/resend";
import { trackingEmailContent } from "@/lib/email/templates";
import { trackingEmailSender } from "@/lib/intake/email";
import type { FetchLike } from "@/lib/email/types";

const KEY = "re_SECRET_KEY_do_not_leak_123";
const BKEY = "xkeysib-SECRET_KEY_do_not_leak_456";
const FROM = { address: "no-reply@mail.example.com", name: "Olutech Cyberworld" };
const MSG = { to: "client@example.org", subject: "Hello", text: "plain body", html: "<p>html body</p>" };

type Call = { url: string; init: RequestInit };
function fakeFetch(status: number, json: unknown = {}, calls: Call[] = []): FetchLike {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  };
}
const headersOf = (c: Call) => Object.fromEntries(Object.entries(c.init.headers as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
const bodyOf = (c: Call) => JSON.parse(String(c.init.body)) as Record<string, unknown>;

function captureConsole() {
  const lines: string[] = [];
  const o = { e: console.error, i: console.info };
  console.error = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  console.info = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  return { lines, restore: () => { console.error = o.e; console.info = o.i; } };
}

// ---------- Resend adapter ----------
test("resend: request shape", async () => {
  const calls: Call[] = [];
  const p = resendProvider({ apiKey: KEY, from: FROM, replyTo: "help@example.com", fetch: fakeFetch(200, { id: "abc" }, calls) });
  const r = await p.send({ ...MSG, idempotencyKey: "track-1" });
  assert.deepEqual(r, { ok: true, id: "abc" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, RESEND_URL);
  assert.equal(calls[0].init.method, "POST");
  const h = headersOf(calls[0]);
  assert.equal(h.authorization, `Bearer ${KEY}`);
  assert.equal(h["content-type"], "application/json");
  assert.equal(h["idempotency-key"], "track-1");
  assert.deepEqual(bodyOf(calls[0]), {
    from: "Olutech Cyberworld <no-reply@mail.example.com>",
    to: ["client@example.org"],
    subject: "Hello",
    text: "plain body",
    html: "<p>html body</p>",
    reply_to: "help@example.com",
  });
});
test("resend: no html and no reply-to means neither field is sent; no idempotency header unless given", async () => {
  const calls: Call[] = [];
  await resendProvider({ apiKey: KEY, from: FROM, fetch: fakeFetch(200, { id: "x" }, calls) }).send({ to: MSG.to, subject: "S", text: "T" });
  const b = bodyOf(calls[0]);
  assert.equal("html" in b, false);
  assert.equal("reply_to" in b, false);
  assert.equal("idempotency-key" in headersOf(calls[0]), false);
});

// ---------- Brevo adapter ----------
test("brevo: request shape, html only when html exists", async () => {
  const calls: Call[] = [];
  const p = brevoProvider({ apiKey: BKEY, from: FROM, replyTo: "help@example.com", fetch: fakeFetch(201, { messageId: "<m1@brevo>" }, calls) });
  const r = await p.send(MSG);
  assert.deepEqual(r, { ok: true, id: "<m1@brevo>" });
  assert.equal(calls[0].url, BREVO_URL);
  const h = headersOf(calls[0]);
  assert.equal(h["api-key"], BKEY);
  assert.equal("authorization" in h, false);
  assert.deepEqual(bodyOf(calls[0]), {
    sender: { name: "Olutech Cyberworld", email: "no-reply@mail.example.com" },
    to: [{ email: "client@example.org" }],
    subject: "Hello",
    htmlContent: "<p>html body</p>",
    replyTo: { email: "help@example.com" },
  });
});
test("brevo: plain text is sent as textContent when there is no html", async () => {
  const calls: Call[] = [];
  await brevoProvider({ apiKey: BKEY, from: FROM, fetch: fakeFetch(201, {}, calls) }).send({ to: MSG.to, subject: "S", text: "only text" });
  const b = bodyOf(calls[0]);
  assert.equal(b.textContent, "only text");
  assert.equal("htmlContent" in b, false);
  assert.equal("replyTo" in b, false);
});

// ---------- failure mapping, both providers ----------
for (const [label, make] of [
  ["resend", (f: FetchLike) => resendProvider({ apiKey: KEY, from: FROM, fetch: f, timeoutMs: 50 })],
  ["brevo", (f: FetchLike) => brevoProvider({ apiKey: BKEY, from: FROM, fetch: f, timeoutMs: 50 })],
] as const) {
  test(`${label}: status codes map to plain failures`, async () => {
    const expect: Array<[number, string, boolean]> = [
      [400, "rejected", false], [422, "rejected", false], [404, "rejected", false],
      [401, "unauthorized", false], [403, "unauthorized", false],
      [429, "rate_limited", true], [408, "provider_error", true], [500, "provider_error", true], [503, "provider_error", true],
    ];
    for (const [status, code, retryable] of expect) {
      const r = await make(fakeFetch(status, { message: `echo ${KEY} ${BKEY}` })).send(MSG);
      assert.deepEqual(r, { ok: false, code, retryable }, `${label} ${status}`);
      assert.equal(JSON.stringify(r).includes("SECRET"), false);
    }
  });
  test(`${label}: a network error and a timeout are retryable and leak nothing`, async () => {
    const boom: FetchLike = async () => { throw new Error(`socket closed key=${KEY} ${BKEY}`); };
    const r1 = await make(boom).send(MSG);
    assert.deepEqual(r1, { ok: false, code: "network", retryable: true });
    assert.equal(JSON.stringify(r1).includes("SECRET"), false);

    // AbortSignal.timeout does not keep the event loop alive by itself, so the
    // fake holds a timer open until the abort fires (a real fetch does this).
    const hang: FetchLike = (_u, init) => new Promise((_res, rej) => {
      const keep = setInterval(() => {}, 10);
      (init.signal as AbortSignal).addEventListener("abort", () => {
        clearInterval(keep);
        rej((init.signal as AbortSignal).reason);
      });
    });
    const r2 = await make(hang).send(MSG);
    assert.deepEqual(r2, { ok: false, code: "timeout", retryable: true });
  });
  test(`${label}: a non-JSON success reply still counts as sent, with no id`, async () => {
    const f: FetchLike = async () => new Response("<html>ok</html>", { status: 200 });
    assert.deepEqual(await make(f).send(MSG), { ok: true, id: null });
  });
  test(`${label}: recipients that could inject headers or extra addresses are refused before any network call`, async () => {
    let called = 0;
    const f: FetchLike = async () => { called++; return new Response("{}", { status: 200 }); };
    for (const bad of ["a@b.co\r\nBcc: x@y.co", "a@b.co, c@d.co", "Name <a@b.co>", "a b@c.co", "no-at-sign", "", 'a"@b.co', "a@b"]) {
      const r = await make(f).send({ ...MSG, to: bad });
      assert.deepEqual(r, { ok: false, code: "invalid_recipient", retryable: false }, JSON.stringify(bad));
    }
    assert.equal(called, 0);
  });
}
test("display names cannot break out of the from field", async () => {
  const calls: Call[] = [];
  await resendProvider({ apiKey: KEY, from: { address: FROM.address, name: 'Evil" <x@y.co>\r\nBcc: z@y.co' }, fetch: fakeFetch(200, {}, calls) }).send(MSG);
  const from = String(bodyOf(calls[0]).from);
  assert.equal(/[\r\n]/.test(from), false);
  assert.equal((from.match(/</g) ?? []).length, 1, "only the address brackets remain");
});

// ---------- configuration ----------
const base = { EMAIL_FROM_ADDRESS: "no-reply@mail.example.com" };
test("config: provider defaults depend on environment", () => {
  assert.equal(readEmailEnv({}, false).provider, "console");
  assert.equal(readEmailEnv({}, true).provider, "none");
});
test("config: console is refused in production, allowed in development", () => {
  assert.throws(() => readEmailEnv({ EMAIL_PROVIDER: "console" }, true), /not allowed in production/);
  assert.equal(readEmailEnv({ EMAIL_PROVIDER: "console" }, false).provider, "console");
});
test("config: names are case-insensitive and trimmed; unknown names refused", () => {
  assert.equal(readEmailEnv({ ...base, EMAIL_PROVIDER: "  Resend ", RESEND_API_KEY: KEY }, true).provider, "resend");
  assert.equal(readEmailEnv({ ...base, EMAIL_PROVIDER: "BREVO", BREVO_API_KEY: BKEY }, true).provider, "brevo");
  assert.throws(() => readEmailEnv({ EMAIL_PROVIDER: "mailgun" }, true), /must be one of/);
});
test("config: each provider needs its own key and a plain from address", () => {
  assert.throws(() => readEmailEnv({ ...base, EMAIL_PROVIDER: "resend" }, true), /RESEND_API_KEY/);
  assert.throws(() => readEmailEnv({ ...base, EMAIL_PROVIDER: "brevo" }, true), /BREVO_API_KEY/);
  assert.throws(() => readEmailEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, true), /EMAIL_FROM_ADDRESS/);
  assert.throws(() => readEmailEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY, EMAIL_FROM_ADDRESS: "Name <a@b.co>" }, true), /EMAIL_FROM_ADDRESS/);
  assert.throws(() => readEmailEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY, EMAIL_FROM_ADDRESS: "a@b.co\r\nBcc: x@y.co" }, true), /EMAIL_FROM_ADDRESS/);
  assert.throws(() => readEmailEnv({ ...base, EMAIL_PROVIDER: "brevo", BREVO_API_KEY: BKEY, EMAIL_REPLY_TO: "x y" }, true), /EMAIL_REPLY_TO/);
  assert.throws(() => readEmailEnv({ ...base, EMAIL_PROVIDER: "brevo", BREVO_API_KEY: BKEY, EMAIL_TIMEOUT_MS: "5" }, true), /EMAIL_TIMEOUT_MS/);
});
test("config: the other provider's key is not required", () => {
  assert.equal(readEmailEnv({ ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, true).brevoApiKey, undefined);
  assert.equal(readEmailEnv({ EMAIL_PROVIDER: "none" }, true).provider, "none");
});
test("factory returns the named provider, and null for none", () => {
  assert.equal(createEmailProvider(readEmailEnv({ ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, true))?.name, "resend");
  assert.equal(createEmailProvider(readEmailEnv({ ...base, EMAIL_PROVIDER: "brevo", BREVO_API_KEY: BKEY }, true))?.name, "brevo");
  assert.equal(createEmailProvider(readEmailEnv({ EMAIL_PROVIDER: "console" }, false))?.name, "console");
  assert.equal(createEmailProvider(readEmailEnv({}, true)), null);
});

// ---------- templates ----------
test("tracking email: contains the link, escapes it in html, has no image or pixel", () => {
  const url = "https://olutechworld.com/track/abc_DEF-123?x=1&y=\"2\"";
  const c = trackingEmailContent({ trackingUrl: url });
  assert.ok(c.text.includes("https://olutechworld.com/track/abc_DEF-123"));
  assert.equal(/\r|\n/.test(c.subject), false);
  // The address is normalised first (quotes become %22) and then html-escaped (& becomes &amp;).
  assert.equal(c.html.includes('y="2"'), false, "a raw quote must never reach the html");
  assert.ok(c.html.includes("y=%222%22"));
  assert.ok(c.html.includes("x=1&amp;y="));
  assert.equal(/<img|<script|<iframe/i.test(c.html), false);
});
test("tracking email: refuses anything that is not an http or https web address", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "/track/abc", "not a url", "ftp://x.co/a"]) {
    assert.throws(() => trackingEmailContent({ trackingUrl: bad }), /web address|http/);
  }
});

// ---------- the intake sender: swapping provider is a settings change ----------
const URL_ = "https://olutechworld.com/track/TOKEN123";
test("the same sender code reaches Resend or Brevo purely by settings", async () => {
  const resendCalls: Call[] = [];
  const brevoCalls: Call[] = [];
  const asResend = trackingEmailSender({ src: { ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, isProduction: true, fetch: fakeFetch(200, { id: "1" }, resendCalls) });
  const asBrevo = trackingEmailSender({ src: { ...base, EMAIL_PROVIDER: "brevo", BREVO_API_KEY: BKEY }, isProduction: true, fetch: fakeFetch(201, { messageId: "2" }, brevoCalls) });
  assert.equal(await asResend({ to: "c@example.org", trackingUrl: URL_ }), true);
  assert.equal(await asBrevo({ to: "c@example.org", trackingUrl: URL_ }), true);
  assert.equal(resendCalls[0].url, RESEND_URL);
  assert.equal(brevoCalls[0].url, BREVO_URL);
  assert.ok(String(bodyOf(resendCalls[0]).text).includes(URL_));
  assert.ok(String(bodyOf(brevoCalls[0]).htmlContent).includes(URL_));
  assert.equal(bodyOf(resendCalls[0]).subject, bodyOf(brevoCalls[0]).subject, "identical wording through both");
});
test("sender: a provider failure answers false and logs only a short code, never the key or the link", async () => {
  const cap = captureConsole();
  try {
    const s = trackingEmailSender({ src: { ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, isProduction: true, fetch: fakeFetch(503, { message: KEY }) });
    assert.equal(await s({ to: "c@example.org", trackingUrl: URL_ }), false);
    const logged = cap.lines.join("\n");
    assert.ok(logged.includes("resend failed: provider_error (retryable)"));
    assert.equal(logged.includes("SECRET"), false);
    assert.equal(logged.includes("TOKEN123"), false);
  } finally { cap.restore(); }
});
test("sender: production with nothing configured sends nothing, says so, and does not print the link", async () => {
  const cap = captureConsole();
  try {
    let called = 0;
    const s = trackingEmailSender({ src: {}, isProduction: true, fetch: async () => { called++; return new Response("{}"); } });
    assert.equal(await s({ to: "c@example.org", trackingUrl: URL_ }), false);
    assert.equal(called, 0);
    assert.ok(cap.lines.join("\n").includes("no email provider configured"));
    assert.equal(cap.lines.join("\n").includes("TOKEN123"), false);
  } finally { cap.restore(); }
});
test("sender: a broken setting never throws and never prints the key", async () => {
  const cap = captureConsole();
  try {
    const s = trackingEmailSender({ src: { EMAIL_PROVIDER: "resend", RESEND_API_KEY: KEY }, isProduction: true });
    assert.equal(await s({ to: "c@example.org", trackingUrl: URL_ }), false);
    assert.ok(cap.lines.join("\n").includes("EMAIL_FROM_ADDRESS"));
    assert.equal(cap.lines.join("\n").includes("SECRET"), false);
  } finally { cap.restore(); }
});
test("sender: console provider in development prints the link and answers true; refused in production", async () => {
  const cap = captureConsole();
  try {
    const dev = trackingEmailSender({ src: {}, isProduction: false });
    assert.equal(await dev({ to: "c@example.org", trackingUrl: URL_ }), true);
    assert.ok(cap.lines.join("\n").includes("TOKEN123"));
    cap.lines.length = 0;
    const prod = trackingEmailSender({ src: { EMAIL_PROVIDER: "console" }, isProduction: true });
    assert.equal(await prod({ to: "c@example.org", trackingUrl: URL_ }), false);
    assert.equal(cap.lines.join("\n").includes("TOKEN123"), false);
  } finally { cap.restore(); }
});
test("sender: a recipient that fails the address check is refused without a network call", async () => {
  let called = 0;
  const cap = captureConsole();
  try {
    const s = trackingEmailSender({ src: { ...base, EMAIL_PROVIDER: "brevo", BREVO_API_KEY: BKEY }, isProduction: true, fetch: async () => { called++; return new Response("{}"); } });
    assert.equal(await s({ to: "a@b.co\r\nBcc: x@y.co", trackingUrl: URL_ }), false);
    assert.equal(called, 0);
  } finally { cap.restore(); }
});
