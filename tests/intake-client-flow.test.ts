/* eslint-disable @typescript-eslint/no-explicit-any -- loose typing is fine for test doubles */
import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY } from "@/lib/intake/copy";
import {
  cleanWhatsapp, messageFor, sendRequest, validateFields,
  type FlowDeps, type FormFields, type PickedFile, type Step,
} from "@/lib/intake/client-flow";

const good: FormFields = { name: "Ada", email: "ada@x.test", whatsapp: "+234 801 234 5678", description: "Build me a smart energy meter", serviceSlug: "iot", projectSlug: "", source: "" };
const pic = (name = "a.jpg", over: Partial<PickedFile> = {}): PickedFile => ({ name, size: 5000, type: "image/jpeg", blob: new Blob(["x"]), ...over });
const meta = (f: PickedFile[]) => f.map(({ name, size, type }) => ({ name, size, type }));

// ---------- validation ----------
test("validate: a good guest form passes; a good signed-in form passes without email", () => {
  assert.deepEqual(validateFields(good, { signedIn: false, files: [] }), {});
  assert.deepEqual(validateFields({ ...good, email: "" }, { signedIn: true, files: meta([pic()]) }), {});
});
test("validate: each field refuses what the server would refuse", () => {
  const v = (over: Partial<FormFields>, signedIn = false, files: any[] = []) => validateFields({ ...good, ...over }, { signedIn, files });
  assert.ok(v({ name: "  " }).name);
  assert.ok(v({ name: "n".repeat(121) }).name);
  for (const e of ["", "x", "a@b", "a b@c.d", "@x.com", `${"a".repeat(250)}@b.co`]) assert.ok(v({ email: e }).email, e);
  assert.equal(v({ email: "" }, true).email, undefined, "signed-in users are not asked for an email");
  assert.ok(v({ whatsapp: "12345" }).whatsapp);
  assert.ok(v({ whatsapp: "call me" }).whatsapp);
  assert.equal(v({ whatsapp: "" }).whatsapp, undefined);
  assert.equal(v({ whatsapp: "(0801) 234-5678" }).whatsapp, undefined);
  assert.ok(v({ description: "too short" }).description);
  assert.ok(v({ description: "x".repeat(5001) }).description);
  assert.equal(v({ description: "x".repeat(5000) }).description, undefined);
});
test("validate: files", () => {
  const v = (signedIn: boolean, files: any[]) => validateFields(good, { signedIn, files }).files;
  assert.ok(v(false, meta([pic()])), "attachments need sign-in");
  assert.equal(v(true, []), undefined);
  assert.ok(v(true, meta(Array.from({ length: 6 }, () => pic()))));
  assert.equal(v(true, meta(Array.from({ length: 5 }, () => pic()))), undefined);
  for (const type of ["application/pdf", "image/svg+xml", "image/gif", ""]) assert.ok(v(true, meta([pic("x", { type })])), type || "(empty type)");
  assert.ok(v(true, meta([pic("big.jpg", { size: 10 * 1024 * 1024 + 1 })])));
  assert.equal(v(true, meta([pic("edge.jpg", { size: 10 * 1024 * 1024 })])), undefined);
  assert.ok(v(true, meta([pic("empty.jpg", { size: 0 })])));
  assert.equal(cleanWhatsapp(" +234 (801)-234.5678 "), "+2348012345678");
});

// ---------- error messages ----------
test("messages: every server answer becomes one plain sentence, never raw server text", () => {
  const cases: Array<[number, Record<string, unknown>, RegExp]> = [
    [401, { error: "sign_in_required" }, /sign in with Google/i],
    [400, { error: "verification_failed" }, /human/i],
    [429, { error: "rate_limited", retryAfterSeconds: 600 }, /10 minutes/],
    [429, { error: "rate_limited", retryAfterSeconds: 30 }, /1 minute\b/],
    [429, { error: "too_many_open_tickets" }, /several uploads/i],
    [429, {}, /Too many attempts/],
    [410, { error: "ticket_expired" }, /timed out/i],
    [410, { error: "ticket_invalid" }, /timed out/i],
    [422, { error: "unknown_service" }, /no longer available/i],
    [422, { error: "unknown_project" }, /no longer available/i],
    [422, { error: "invalid_input" }, /check the form/i],
    [503, { error: "verification_unavailable", message: "SECRET-INTERNAL" }, /our side/i],
    [503, { error: "attachments_unavailable" }, /our side/i],
    [500, { error: "internal", detail: "stack trace" }, /our side/i],
    [403, { error: "forbidden" }, /our side/i],
    [200, {}, /our side/i],
  ];
  for (const [status, body, re] of cases) {
    const m = messageFor(status, body);
    assert.match(m.message, re, JSON.stringify(body));
    assert.ok(!/SECRET-INTERNAL|stack trace|forbidden|internal/.test(m.message), "no raw server wording");
  }
});
test("messages: a rejected photo names the photo and the reason, and clears the list", () => {
  const names = ["one.jpg", "two.png", "three.webp"];
  const m = messageFor(422, { error: "file_rejected", index: 1, reason: "type" }, names);
  assert.match(m.message, /"two\.png" is not a JPEG, PNG or WebP/);
  assert.equal(m.resetFiles, true);
  for (const reason of ["corrupt", "too_many_pixels", "animated", "too_big", "missing"]) {
    assert.match(messageFor(422, { error: "file_rejected", index: 0, reason }, names).message, /"one\.jpg"/, reason);
  }
  assert.match(messageFor(422, { error: "file_rejected", index: 9, reason: "type" }, names).message, /a photo/);
  assert.match(messageFor(422, { error: "file_rejected", reason: "weird" }, names).message, /could not be accepted/);
  assert.equal(messageFor(410, { error: "ticket_expired" }).resetFiles, true);
  assert.equal(messageFor(400, { error: "verification_failed" }).resetFiles, false);
});
test("messages: wording is free of em dashes", () => {
  const all = JSON.stringify(COPY) + COPY.errors.rate(100) + COPY.errors.file("x", "type") + COPY.steps.uploading(1, 2);
  assert.ok(!all.includes("\u2014"));
});

// ---------- the send flow ----------
type Call = { url: string; body: any };
function world(script: { prepare?: any; submit?: any; uploadOk?: boolean[]; throwOn?: "prepare" | "submit" | "upload" } = {}) {
  const calls: Call[] = [];
  const uploads: Array<{ path: string; token: string }> = [];
  let u = 0;
  const deps: FlowDeps = {
    async postJson(url, body) {
      calls.push({ url, body: JSON.parse(JSON.stringify(body)) });
      if (url.endsWith("/prepare")) {
        if (script.throwOn === "prepare") throw new Error("offline");
        return script.prepare ?? { status: 200, body: { ticket: "T".repeat(43), expiresInSeconds: 1800, uploads: (body as any).files.map((_: unknown, i: number) => ({ path: `pending/id/${i}.jpg`, token: `tok${i}` })) } };
      }
      if (script.throwOn === "submit") throw new Error("offline");
      return script.submit ?? { status: 200, body: { ok: true } };
    },
    async uploadToSignedUrl(path, token) {
      if (script.throwOn === "upload") throw new Error("offline");
      uploads.push({ path, token });
      return script.uploadOk?.[u++] ?? true;
    },
  };
  return { deps, calls, uploads };
}
const input = (over: object = {}) => ({ turnstileToken: "TS-TOKEN", fields: good, files: [] as PickedFile[], signedIn: false, ...over });

test("flow: guest without photos goes prepare then submit; the human-check token is used exactly once", async () => {
  const w = world(); const steps: Step[] = [];
  const r = await sendRequest(w.deps, input(), (s) => steps.push(s));
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(w.calls.map((c) => c.url), ["/api/requests/prepare", "/api/requests"]);
  assert.deepEqual(w.calls[0].body, { turnstileToken: "TS-TOKEN", files: [] });
  assert.ok(!JSON.stringify(w.calls[1].body).includes("TS-TOKEN"), "the Turnstile token is never sent to submit");
  assert.equal(w.calls[1].body.ticket, "T".repeat(43));
  assert.equal(w.calls[1].body.fields.email, "ada@x.test");
  assert.deepEqual(steps.map((s) => s.kind), ["checking", "sending"]);
});
test("flow: signed-in visitor with photos uploads each one in order, sends no email, and names the files", async () => {
  const w = world(); const steps: Step[] = [];
  const files = [pic("a.jpg"), pic("b.png", { type: "image/png" })];
  const r = await sendRequest(w.deps, input({ files, signedIn: true }), (s) => steps.push(s));
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(w.calls[0].body.files, meta(files));
  assert.deepEqual(w.uploads, [{ path: "pending/id/0.jpg", token: "tok0" }, { path: "pending/id/1.jpg", token: "tok1" }]);
  assert.equal("email" in w.calls[1].body.fields, false, "signed-in tickets use the account email");
  assert.deepEqual(w.calls[1].body.files, [{ path: "pending/id/0.jpg", name: "a.jpg" }, { path: "pending/id/1.jpg", name: "b.png" }]);
  assert.deepEqual(steps, [{ kind: "checking" }, { kind: "uploading", index: 1, total: 2 }, { kind: "uploading", index: 2, total: 2 }, { kind: "sending" }]);
});
test("flow: stops at the first problem and does not go on to the next step", async () => {
  const noSignIn = world({ prepare: { status: 401, body: { error: "sign_in_required" } } });
  const r1 = await sendRequest(noSignIn.deps, input({ files: [pic()], signedIn: true }));
  assert.equal(r1.ok, false); assert.match((r1 as any).message, /sign in/i);
  assert.equal(noSignIn.calls.length, 1); assert.equal(noSignIn.uploads.length, 0);

  const upFail = world({ uploadOk: [true, false] });
  const r2 = await sendRequest(upFail.deps, input({ files: [pic("a.jpg"), pic("b.jpg"), pic("c.jpg")], signedIn: true }));
  assert.equal(r2.ok, false); assert.equal((r2 as any).resetFiles, true); assert.equal(r2.ok === false && r2.message, COPY.errors.upload);
  assert.equal(upFail.uploads.length, 2, "no third upload after a failure");
  assert.equal(upFail.calls.filter((c) => c.url === "/api/requests").length, 0, "nothing submitted");

  const rate = world({ prepare: { status: 429, body: { error: "rate_limited", retryAfterSeconds: 1800 } } });
  assert.match(((await sendRequest(rate.deps, input())) as any).message, /30 minutes/);
});
test("flow: a rejected photo comes back with its name and resets the list", async () => {
  const w = world({ submit: { status: 422, body: { error: "file_rejected", index: 1, reason: "corrupt" } } });
  const r = await sendRequest(w.deps, input({ files: [pic("good.jpg"), pic("bad.jpg")], signedIn: true }));
  assert.equal(r.ok, false);
  assert.match((r as any).message, /"bad\.jpg" could not be read/);
  assert.equal((r as any).resetFiles, true);
});
test("flow: network failures at every step become one friendly message", async () => {
  for (const throwOn of ["prepare", "upload", "submit"] as const) {
    const w = world({ throwOn });
    const r = await sendRequest(w.deps, input({ files: throwOn === "upload" ? [pic()] : [], signedIn: throwOn === "upload" }));
    assert.equal(r.ok, false, throwOn);
    assert.equal(r.ok === false && r.message, COPY.errors.network, throwOn);
  }
});
test("flow: a malformed prepare answer is a server problem, not a crash", async () => {
  for (const body of [{}, { ticket: "x" }, { ticket: "T".repeat(43), uploads: [] }, { uploads: [{ path: "p", token: "t" }] }]) {
    const w = world({ prepare: { status: 200, body } });
    const r = await sendRequest(w.deps, input({ files: [pic()], signedIn: true }));
    assert.equal(r.ok, false, JSON.stringify(body));
  }
  const w = world({ submit: { status: 200, body: {} } });
  assert.equal((await sendRequest(w.deps, input())).ok, false, "a 200 without ok:true is not success");
});
