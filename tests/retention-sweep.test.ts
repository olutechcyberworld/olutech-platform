import { test } from "node:test";
import assert from "node:assert/strict";
import { isDryRun, RETENTION } from "@/lib/retention/config";
import { closedEmailSender } from "@/lib/retention/email";
import { sweepRetention, type Candidate, type RetentionDeps } from "@/lib/retention/sweep";
import { requestClosedContent } from "@/lib/email/templates";
import { SCHEDULE } from "@/lib/site/schedule";
import type { FetchLike } from "@/lib/email/types";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-30T12:00:00Z");
const cand = (id: string, over: Partial<Candidate> = {}): Candidate => ({
  requestId: id, email: `${id}@example.org`, name: `Name ${id}`, status: "new",
  createdAt: new Date(NOW - 8 * DAY).toISOString(), notifiedAt: null, ...over,
});

/** A fake database and mailbox that record every call, in order. */
function fake(list: Candidate[], opts: { sendOk?: (c: Candidate) => boolean; deleteResult?: (id: string) => string[] | null | "error"; removeOk?: boolean; listNull?: boolean } = {}) {
  const calls: string[] = [];
  let remaining = [...list];
  const deps: RetentionDeps = {
    now: () => NOW,
    async candidates(days, limit) {
      calls.push(`candidates:${days}:${limit}`);
      return opts.listNull ? null : remaining.slice(0, limit);
    },
    async sendClosed(c) { calls.push(`send:${c.requestId}`); return (opts.sendOk ?? (() => true))(c); },
    async markNotified(id) { calls.push(`mark:${id}`); return true; },
    async deleteRequest(id) {
      calls.push(`delete:${id}`);
      const r = (opts.deleteResult ?? (() => []))(id);
      if (Array.isArray(r)) remaining = remaining.filter((c) => c.requestId !== id);
      return r;
    },
    async removeFiles(paths) { calls.push(`files:${paths.length}`); return opts.removeOk ?? true; },
  };
  return { deps, calls };
}

test("the retention period is 7 days and the public schedule says the same", () => {
  assert.equal(RETENTION.days, 7);
  const text = SCHEDULE.flatMap((s) => s.items.map((i) => i.text)).join(" ");
  assert.match(text, /does not become an order is closed and deleted after 7 days/);
  assert.match(text, /email/i);
  assert.ok(!/6 months/.test(text), "the old 6 months promise is gone");
});

test("dry run is the default; only the exact value false turns deletion on", () => {
  assert.equal(isDryRun({}), true);
  for (const v of ["", "FALSE", "False", "0", "no", "off", "true", "yes", " false", "false "]) assert.equal(isDryRun({ RETENTION_DRY_RUN: v }), true, `"${v}"`);
  assert.equal(isDryRun({ RETENTION_DRY_RUN: "false" }), false);
});

test("dry run counts and changes nothing: no email, no mark, no delete, no file removal", async () => {
  const { deps, calls } = fake([cand("a"), cand("b", { status: "spam" }), cand("c")]);
  const r = await sweepRetention(deps, { dryRun: true });
  assert.deepEqual(calls, ["candidates:7:50"]);
  assert.equal(r.dryRun, true);
  assert.equal(r.due, 3);
  assert.equal(r.spam, 1);
  assert.equal(r.deleted + r.notified, 0);
  assert.equal(r.failed, false);
});

test("a due request is emailed first, the send is recorded, then the row is deleted, then the files", async () => {
  const { deps, calls } = fake([cand("a")], { deleteResult: () => ["a/1.webp", "a/2.webp"] });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.deepEqual(calls.slice(0, 5), ["candidates:7:50", "send:a", "mark:a", "delete:a", "files:2"]);
  assert.deepEqual([r.due, r.notified, r.deleted, r.filesRemoved, r.deferred, r.failed], [1, 1, 1, 2, 0, false]);
});

test("spam is deleted without an email", async () => {
  const { deps, calls } = fake([cand("s", { status: "spam" })]);
  const r = await sweepRetention(deps, { dryRun: false });
  assert.ok(!calls.some((c) => c.startsWith("send:") || c.startsWith("mark:")));
  assert.deepEqual([r.spam, r.notified, r.deleted], [1, 0, 1]);
});

test("a request whose notice was already sent is not emailed again, only deleted", async () => {
  const { deps, calls } = fake([cand("a", { notifiedAt: new Date(NOW - DAY).toISOString() })]);
  const r = await sweepRetention(deps, { dryRun: false });
  assert.ok(!calls.some((c) => c.startsWith("send:")), "no second email");
  assert.deepEqual([r.notified, r.deleted], [0, 1]);
});

test("the email comes before the delete for every request, never after", async () => {
  const { deps, calls } = fake([cand("a"), cand("b"), cand("c")]);
  await sweepRetention(deps, { dryRun: false });
  for (const id of ["a", "b", "c"]) assert.ok(calls.indexOf(`send:${id}`) < calls.indexOf(`delete:${id}`), id);
});

test("if the email fails inside the grace period, nothing is deleted and the request waits for the next run", async () => {
  const young = cand("a", { createdAt: new Date(NOW - 7 * DAY - 3_600_000).toISOString() }); // 1 hour past the deadline
  const { deps, calls } = fake([young], { sendOk: () => false });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.ok(!calls.some((c) => c.startsWith("delete:")));
  assert.deepEqual([r.emailFailed, r.deferred, r.deleted, r.failed], [1, 1, 0, false]);
});

test("if the email still fails after the grace period, the request is deleted anyway and the report says so", async () => {
  const old = cand("a", { createdAt: new Date(NOW - 7 * DAY - 25 * 3_600_000).toISOString() }); // 25 hours past
  const { deps } = fake([old], { sendOk: () => false });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.deepEqual([r.emailFailed, r.deferred, r.deleted, r.deletedWithoutNotice], [1, 0, 1, 1]);
});

test("the grace period ends exactly 24 hours after the deadline", async () => {
  const at = (hoursPast: number) => cand("a", { createdAt: new Date(NOW - 7 * DAY - hoursPast * 3_600_000).toISOString() });
  const before = await sweepRetention(fake([at(23.99)], { sendOk: () => false }).deps, { dryRun: false });
  assert.deepEqual([before.deferred, before.deleted], [1, 0]);
  const exactly = await sweepRetention(fake([at(24)], { sendOk: () => false }).deps, { dryRun: false });
  assert.deepEqual([exactly.deferred, exactly.deleted], [0, 1]);
});

test("a request that is no longer due when the delete runs (accepted a moment ago) is skipped, not failed", async () => {
  const { deps } = fake([cand("a")], { deleteResult: () => null });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.deepEqual([r.skipped, r.deleted, r.failed], [1, 0, false]);
});

test("a database error on one request is reported as failed, and the others still go on", async () => {
  const { deps } = fake([cand("a"), cand("b")], { deleteResult: (id) => (id === "a" ? "error" : []) });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.deepEqual([r.deleted, r.failed], [1, true]);
});

test("a file removal failure is reported but does not make the run fail (the hourly cleanup catches orphans)", async () => {
  const { deps } = fake([cand("a")], { deleteResult: () => ["a/1.webp"], removeOk: false });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.deepEqual([r.deleted, r.fileFailures, r.filesRemoved, r.failed], [1, 1, 0, false]);
});

test("a request with no photos does not call the file removal at all", async () => {
  const { deps, calls } = fake([cand("a")], { deleteResult: () => [] });
  await sweepRetention(deps, { dryRun: false });
  assert.ok(!calls.some((c) => c.startsWith("files:")));
});

test("if the list cannot be read, the run fails and nothing else happens", async () => {
  const { deps, calls } = fake([cand("a")], { listNull: true });
  const r = await sweepRetention(deps, { dryRun: false });
  assert.equal(r.failed, true);
  assert.deepEqual(calls, ["candidates:7:50"]);
});

test("a long backlog is worked through in rounds, and deferred requests do not loop forever", async () => {
  const list = Array.from({ length: 120 }, (_, i) => cand(`r${i}`));
  const { deps } = fake(list);
  const r = await sweepRetention(deps, { dryRun: false, batch: 50, maxRounds: 4 });
  assert.equal(r.deleted, 120);
  const justDue = Array.from({ length: 5 }, (_, i) => cand(`j${i}`, { createdAt: new Date(NOW - 7 * DAY - 3_600_000).toISOString() }));
  const stuck = fake(justDue, { sendOk: () => false });
  const r2 = await sweepRetention(stuck.deps, { dryRun: false, batch: 50, maxRounds: 4 });
  assert.equal(r2.deferred, 5);
  assert.ok(stuck.calls.filter((c) => c.startsWith("candidates")).length <= 2, "stops when a round made no progress");
});

test("the closing email: reference only, no tracking link, escaped, no header injection", () => {
  const c = requestClosedContent({ name: "Ada <b>x</b>\r\nBcc: evil@example.org", reference: "OLU-1A2B3C4D", requestUrl: "https://lab.olutechworld.com/request", days: 7 });
  assert.match(c.subject, /^Your request has been closed \| Olutech Digital Lab$/);
  assert.match(c.text, /OLU-1A2B3C4D/);
  assert.match(c.text, /within 7 days/);
  assert.match(c.text, /deleted the details of the request and any photos/);
  assert.ok(c.text.includes("https://lab.olutechworld.com/request"));
  assert.ok(!c.text.includes("/track/"), "no tracking link: it no longer works");
  assert.ok(!c.html.includes("<b>x</b>"), "name is escaped in html");
  assert.ok(!/\r|\n.*Bcc/.test(c.text.split("\n")[0]), "the greeting is one line");
  assert.ok(!c.text.includes("\u2014") && !c.html.includes("\u2014"));
  assert.throws(() => requestClosedContent({ name: "A", reference: "R", requestUrl: "javascript:alert(1)", days: 7 }));
});

test("the closing sender uses the configured provider and never logs an address or a key", async () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const f: FetchLike = async (url, init) => { sent.push({ url, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify({ messageId: "<m>" }), { status: 201 }); };
  const src = { EMAIL_PROVIDER: "brevo", BREVO_API_KEY: "xkeysib-SECRET-do-not-leak", EMAIL_FROM_ADDRESS: "hello@olutechworld.com" };
  const send = closedEmailSender({ src, isProduction: true, siteUrl: "https://lab.olutechworld.com", fetch: f });
  assert.equal(await send(cand("abcdef12-0000-4000-8000-000000000000"), 7), true);
  assert.equal(sent.length, 1);
  assert.ok(JSON.stringify(sent[0].body).includes("OLU-ABCDEF12"));
  assert.ok(JSON.stringify(sent[0].body).includes("https://lab.olutechworld.com/request"));

  const lines: string[] = [];
  const saved = console.error;
  console.error = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  try {
    const failing: FetchLike = async () => new Response("{}", { status: 500 });
    assert.equal(await closedEmailSender({ src, isProduction: true, siteUrl: "https://x.test", fetch: failing })(cand("a"), 7), false);
    assert.equal(await closedEmailSender({ src: {}, isProduction: true, siteUrl: "https://x.test" })(cand("a"), 7), false, "no provider configured: false, not a crash");
  } finally { console.error = saved; }
  const log = lines.join("\n");
  assert.ok(!log.includes("SECRET") && !log.includes("@example.org"), "no key and no address in the log");
});
