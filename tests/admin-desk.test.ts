import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ATTENTION, PAGE_SIZE, SORT_KEYS, SORT_SPEC, TAB_KEYS, attentionCutoffs, buildOrFilter, eventLine,
  formatBytes, isUuid, listHref, mailtoHref, parseListParams, referenceOf, sanitizeSearch,
  tabStatuses, whatsappHref, DEFAULT_PARAMS,
} from "@/lib/admin/desk";
import { getOverview, getRequestDetail, isAdmin, listRequests, signedAttachmentUrl } from "@/lib/admin/queries";
import { referenceFor } from "@/lib/intake/tracking";

const NOW = new Date("2026-12-06T10:00:00.000Z");
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const FILE = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

// ---------- parsing ----------
test("defaults: open tab, newest first, no search, page 1", () => {
  assert.deepEqual(parseListParams({}), DEFAULT_PARAMS);
});
test("unknown tab and sort fall back to defaults; known ones pass", () => {
  assert.equal(parseListParams({ tab: "nope" }).tab, "open");
  assert.equal(parseListParams({ sort: "created_at; drop table requests" }).sort, "newest");
  assert.equal(parseListParams({ sort: "activity", tab: "attention" }).sort, "activity");
  for (const t of TAB_KEYS) assert.equal(parseListParams({ tab: t }).tab, t);
  for (const s of SORT_KEYS) assert.equal(parseListParams({ sort: s }).sort, s);
});
test("repeated parameters use the first value", () => {
  assert.equal(parseListParams({ tab: ["quoted", "spam"] }).tab, "quoted");
});
test("page is clamped to a sane integer", () => {
  for (const [raw, want] of [["0", 1], ["-5", 1], ["abc", 1], ["", 1], ["3", 3], ["99999999", 10000], ["2.9", 2]] as const) {
    assert.equal(parseListParams({ page: raw }).page, want, raw);
  }
});
test("every sort is a fixed column list, never user text", () => {
  const allowed = new Set(["created_at", "last_activity_at", "contact_name", "status"]);
  for (const k of SORT_KEYS) for (const s of SORT_SPEC[k]) assert.ok(allowed.has(s.column));
});

// ---------- search sanitising ----------
test("search keeps names, emails and accents; drops filter syntax", () => {
  assert.equal(sanitizeSearch("  Olumide  Adebayo "), "Olumide Adebayo");
  assert.equal(sanitizeSearch("Ọlámidé"), "Ọlámidé");
  assert.equal(sanitizeSearch("john.doe+test@example.com"), "john.doe+test@example.com");
  for (const bad of [",", "(", ")", "*", "%", "_", "\\", '"', "'", ";", "=", ":", "&", "#", "<", ">", "\n", "\t"]) {
    assert.equal(sanitizeSearch(`a${bad}b`).includes(bad.trim() || "x"), false, JSON.stringify(bad));
  }
  assert.equal(sanitizeSearch("a%,b)*c"), "abc");
  assert.equal(sanitizeSearch("x".repeat(500)).length, 60);
  assert.equal(sanitizeSearch(undefined), "");
  assert.equal(sanitizeSearch("   "), "");
});
test("an injection attempt ends up as harmless words in the or-filter", () => {
  const q = sanitizeSearch("x%),status.eq.spam,(contact_name.ilike.%");
  const f = buildOrFilter("open", q, NOW)!;
  assert.equal(f.split(",").length, 2, "exactly the two search terms, nothing smuggled in");
  assert.ok(!/[()*]/.test(f.replace(/^contact_name\.ilike\.%/, "")));
});

// ---------- filters ----------
test("tab statuses", () => {
  assert.deepEqual(tabStatuses("open"), ["new", "reviewing", "quoted"]);
  assert.deepEqual(tabStatuses("spam"), ["spam"]);
  assert.equal(tabStatuses("all"), null);
  assert.equal(tabStatuses("attention"), null);
});
test("cutoffs are ISO instants without milliseconds", () => {
  const c = attentionCutoffs(NOW);
  assert.equal(c.newBefore, "2026-12-05T10:00:00Z");
  assert.equal(c.quotedBefore, "2026-11-29T10:00:00Z");
  assert.equal(ATTENTION.newAfterHours, 24);
});
test("or-filter: none, search only, attention only, attention with search", () => {
  assert.equal(buildOrFilter("open", "", NOW), null);
  assert.equal(buildOrFilter("open", "ada", NOW), "contact_name.ilike.%ada%,contact_email.ilike.%ada%");
  assert.equal(
    buildOrFilter("attention", "", NOW),
    "and(status.eq.new,created_at.lt.2026-12-05T10:00:00Z),and(status.eq.quoted,last_activity_at.lt.2026-11-29T10:00:00Z)",
  );
  const both = buildOrFilter("attention", "ada", NOW)!;
  assert.equal(both.split("),and(").length, 4);
  assert.ok(both.includes("and(status.eq.new,created_at.lt.2026-12-05T10:00:00Z,contact_email.ilike.%ada%)"));
  assert.ok(both.includes("and(status.eq.quoted,last_activity_at.lt.2026-11-29T10:00:00Z,contact_name.ilike.%ada%)"));
});

// ---------- links and helpers ----------
test("listHref leaves out defaults and keeps the rest", () => {
  assert.equal(listHref(DEFAULT_PARAMS), "/admin/requests");
  assert.equal(listHref(DEFAULT_PARAMS, { tab: "quoted" }), "/admin/requests?tab=quoted");
  assert.equal(listHref({ tab: "quoted", sort: "name", q: "ada", page: 3 }), "/admin/requests?tab=quoted&sort=name&q=ada&page=3");
  assert.equal(listHref({ tab: "quoted", sort: "name", q: "ada", page: 3 }, { tab: "all", page: 1 }), "/admin/requests?tab=all&sort=name&q=ada");
});
test("uuid check", () => {
  assert.ok(isUuid(ID));
  for (const bad of ["", "abc", ID + "x", `${ID}'`, "../etc", undefined, 5, null]) assert.equal(isUuid(bad), false);
});
test("reference code matches the tracking page's", () => {
  assert.equal(referenceOf(ID), referenceFor(ID));
  assert.equal(referenceOf(ID), "OLU-0F8FAD5B");
});
test("whatsapp and mailto links only from valid values", () => {
  assert.equal(whatsappHref("+2348012345678"), "https://wa.me/2348012345678");
  assert.equal(whatsappHref("2348012345678"), "https://wa.me/2348012345678");
  for (const bad of [null, undefined, "", "123", "+234 801 234", "javascript:alert(1)", "2348012345678/../x", "+2348012345678?text=hi"]) assert.equal(whatsappHref(bad as string), null);
  assert.equal(mailtoHref("ada@example.com"), "mailto:ada@example.com");
  for (const bad of [null, "", "no-at", "a b@c.co", "a@b"]) assert.equal(mailtoHref(bad as string), null);
  assert.equal(mailtoHref("a+b@example.com"), "mailto:a%2Bb@example.com");
});
test("event lines and sizes", () => {
  assert.equal(eventLine({ kind: "created", from_status: null, to_status: "new", note: null }), "Request received");
  assert.equal(eventLine({ kind: "status_change", from_status: "new", to_status: "quoted", note: null }), "Status changed from New to Quoted");
  assert.equal(eventLine({ kind: "note", from_status: null, to_status: null, note: "x" }), "Note");
  assert.equal(formatBytes(71598), "70 KB");
  assert.equal(formatBytes(2_500_000), "2.4 MB");
  assert.equal(formatBytes(0), "");
});

// ---------- fakes for the query layer ----------
type Rec = { calls: Array<[string, unknown[]]>; };
function fakeQuery(result: unknown, rec: Rec) {
  const p: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === "then") return (res: (v: unknown) => void) => res(result);
      return (...args: unknown[]) => { rec.calls.push([String(prop), args]); return p; };
    },
  });
  return p;
}
function fakeDb(results: Record<string, unknown>, rec: Rec = { calls: [] }) {
  return {
    rec,
    from(table: string) { rec.calls.push(["from", [table]]); return fakeQuery(results[table], rec); },
    rpc(name: string, args?: unknown) { rec.calls.push(["rpc", [name, args]]); return Promise.resolve(results[`rpc:${name}`]); },
    storage: { from(b: string) { rec.calls.push(["bucket", [b]]); return { createSignedUrl: async (path: string, secs: number) => { rec.calls.push(["sign", [path, secs]]); return results.sign; } }; } },
  };
}
const asDb = (d: unknown) => d as never;

test("isAdmin: only an exact true counts", async () => {
  assert.equal(await isAdmin(asDb(fakeDb({ "rpc:is_admin": { data: true, error: null } }))), true);
  for (const r of [{ data: false, error: null }, { data: null, error: null }, { data: "true", error: null }, { data: true, error: { code: "x" } }, { data: 1, error: null }]) {
    assert.equal(await isAdmin(asDb(fakeDb({ "rpc:is_admin": r }))), false);
  }
});

test("overview maps the counts row and passes the thresholds", async () => {
  const db = fakeDb({ "rpc:admin_request_overview": { error: null, data: [{ total_count: "8", new_count: 1, reviewing_count: 2, quoted_count: 2, accepted_count: 1, declined_count: 1, spam_count: 1, needs_reply_count: 1, stale_quote_count: 1 }] } });
  const o = await getOverview(asDb(db));
  assert.deepEqual(o, { total: 8, byStatus: { new: 1, reviewing: 2, quoted: 2, accepted: 1, declined: 1, spam: 1 }, needsReply: 1, staleQuotes: 1 });
  assert.deepEqual(db.rec.calls[0], ["rpc", ["admin_request_overview", { p_new_after_hours: 24, p_quoted_after_days: 7 }]]);
  await assert.rejects(() => getOverview(asDb(fakeDb({ "rpc:admin_request_overview": { error: { code: "42501" }, data: null } }))), /overview_failed:42501/);
  await assert.rejects(() => getOverview(asDb(fakeDb({ "rpc:admin_request_overview": { error: null, data: [] } }))), /overview_failed:empty/);
});

const ROW = { id: ID, contact_name: "Ada", contact_email: "ada@example.com", status: "new", created_at: "2026-12-01T09:00:00Z", last_activity_at: "2026-12-02T09:00:00Z", email_verified_at: null, user_id: null, services: { name: "Firmware" }, request_attachments: [{ count: 2 }] };

test("list query: open tab, newest, page 1", async () => {
  const db = fakeDb({ requests: { data: [ROW], error: null, count: 1 } });
  const r = await listRequests(asDb(db), DEFAULT_PARAMS, NOW);
  const names = db.rec.calls.map((c) => c[0]);
  assert.deepEqual(names, ["from", "select", "in", "order", "order", "range"]);
  const get = (n: string) => db.rec.calls.filter((c) => c[0] === n).map((c) => c[1]);
  assert.deepEqual(get("in")[0], ["status", ["new", "reviewing", "quoted"]]);
  assert.deepEqual(get("order"), [["created_at", { ascending: false }], ["id", { ascending: true }]]);
  assert.deepEqual(get("range")[0], [0, PAGE_SIZE - 1]);
  assert.equal(r.total, 1);
  assert.deepEqual(r.rows[0], { id: ID, contactName: "Ada", contactEmail: "ada@example.com", status: "new", createdAt: "2026-12-01T09:00:00Z", lastActivityAt: "2026-12-02T09:00:00Z", emailConfirmed: false, hasAccount: false, serviceName: "Firmware", photoCount: 2 });
});
test("list query: attention tab with search and page 3 sorted by name", async () => {
  const db = fakeDb({ requests: { data: [], error: null, count: 60 } });
  await listRequests(asDb(db), { tab: "attention", sort: "name", q: "ada", page: 3 }, NOW);
  const get = (n: string) => db.rec.calls.filter((c) => c[0] === n).map((c) => c[1]);
  assert.equal(get("in").length, 0);
  assert.equal(get("or").length, 1, "one combined or-expression");
  assert.deepEqual(get("order"), [["contact_name", { ascending: true }], ["created_at", { ascending: false }], ["id", { ascending: true }]]);
  assert.deepEqual(get("range")[0], [2 * PAGE_SIZE, 3 * PAGE_SIZE - 1]);
});
test("list query: embedded rows as arrays, missing service and a range past the end", async () => {
  const odd = { ...ROW, services: [{ name: "Docs" }], request_attachments: [], email_verified_at: "2026-12-01T10:00:00Z", user_id: "u" };
  const r = await listRequests(asDb(fakeDb({ requests: { data: [odd], error: null, count: 1 } })), DEFAULT_PARAMS, NOW);
  assert.equal(r.rows[0].serviceName, "Docs");
  assert.equal(r.rows[0].photoCount, 0);
  assert.equal(r.rows[0].emailConfirmed, true);
  assert.equal(r.rows[0].hasAccount, true);
  const none = await listRequests(asDb(fakeDb({ requests: { data: [{ ...ROW, services: null }], error: null, count: 1 } })), DEFAULT_PARAMS, NOW);
  assert.equal(none.rows[0].serviceName, null);
  const past = await listRequests(asDb(fakeDb({ requests: { data: null, error: { code: "PGRST103" }, count: null } })), { ...DEFAULT_PARAMS, page: 99 }, NOW);
  assert.deepEqual(past, { rows: [], total: 0, outOfRange: true });
  await assert.rejects(() => listRequests(asDb(fakeDb({ requests: { data: null, error: { code: "42501" }, count: null } })), DEFAULT_PARAMS, NOW), /list_failed:42501/);
});

test("detail: invalid id never reaches the database; unknown id is null; fields are mapped", async () => {
  const db0 = fakeDb({});
  assert.equal(await getRequestDetail(asDb(db0), "x'; drop"), null);
  assert.equal(db0.rec.calls.length, 0);

  const db1 = fakeDb({
    requests: { data: null, error: null },
    request_attachments: { data: [], error: null },
    request_events: { data: [], error: null },
  });
  assert.equal(await getRequestDetail(asDb(db1), ID), null);

  const db = fakeDb({
    requests: { data: { id: ID, contact_name: "Ada", contact_email: "ada@example.com", contact_whatsapp: "+2348012345678", description: "needs a thing", status: "quoted", source: "page", created_at: "a", updated_at: "b", last_activity_at: "c", email_verified_at: "d", user_id: null, services: { name: "Firmware" }, projects: { title: "Smart meter" } }, error: null },
    request_attachments: { data: [{ id: FILE, file_name: "pic.webp", mime_type: "image/webp", size_bytes: 71598 }], error: null },
    request_events: { data: [{ id: "e1", kind: "created", actor_id: null, from_status: null, to_status: "new", note: null, created_at: "t1" }, { id: "e2", kind: "note", actor_id: "a1", from_status: null, to_status: null, note: "called", created_at: "t2" }], error: null },
  });
  const d = (await getRequestDetail(asDb(db), ID))!;
  assert.equal(d.inspiredBy, "Smart meter");
  assert.equal(d.serviceName, "Firmware");
  assert.equal(d.emailConfirmed, true);
  assert.equal(d.hasAccount, false);
  assert.deepEqual(d.attachments, [{ id: FILE, fileName: "pic.webp", mimeType: "image/webp", sizeBytes: 71598 }]);
  assert.equal(d.log.length, 2);
  assert.equal(d.log[1].note, "called");
  assert.equal(JSON.stringify(d).includes("storage_path"), false, "paths never reach the page");
  const orders = db.rec.calls.filter((c) => c[0] === "order").map((c) => c[1]);
  assert.deepEqual(orders.at(-1), ["seq", { ascending: true }]);
});

test("attachment link: only for this request's own file, never pending/, only our origin, one minute", async () => {
  const ORIGIN = "https://proj.supabase.co";
  const good = `${ID}/aaaa.webp`;
  const mk = (path: unknown, signed: unknown) => fakeDb({ request_attachments: { data: path === null ? null : { storage_path: path }, error: null }, sign: signed });

  const ok = mk(good, { data: { signedUrl: `${ORIGIN}/storage/v1/object/sign/request-files/${good}?token=t` }, error: null });
  assert.equal(await signedAttachmentUrl(asDb(ok), ID, FILE, ORIGIN), `${ORIGIN}/storage/v1/object/sign/request-files/${good}?token=t`);
  assert.deepEqual(ok.rec.calls.filter((c) => c[0] === "sign")[0][1], [good, 60]);
  assert.deepEqual(ok.rec.calls.filter((c) => c[0] === "eq").map((c) => c[1]), [["id", FILE], ["request_id", ID]], "looked up by file AND request");

  const s = { data: { signedUrl: `${ORIGIN}/x` }, error: null };
  assert.equal(await signedAttachmentUrl(asDb(mk(null, s)), ID, FILE, ORIGIN), null, "no such attachment");
  assert.equal(await signedAttachmentUrl(asDb(mk(`pending/abc/x.webp`, s)), ID, FILE, ORIGIN), null, "holding folder is closed");
  assert.equal(await signedAttachmentUrl(asDb(mk(`${FILE}/other.webp`, s)), ID, FILE, ORIGIN), null, "path in another request's folder");
  assert.equal(await signedAttachmentUrl(asDb(mk(good, { data: { signedUrl: "https://evil.example/x" }, error: null })), ID, FILE, ORIGIN), null, "foreign origin refused");
  assert.equal(await signedAttachmentUrl(asDb(mk(good, { data: { signedUrl: "not a url" }, error: null })), ID, FILE, ORIGIN), null);
  assert.equal(await signedAttachmentUrl(asDb(mk(good, { data: null, error: { message: "x" } })), ID, FILE, ORIGIN), null);
  const bad = fakeDb({});
  assert.equal(await signedAttachmentUrl(asDb(bad), "../x", FILE, ORIGIN), null);
  assert.equal(await signedAttachmentUrl(asDb(bad), ID, "x' or '1'='1", ORIGIN), null);
  assert.equal(bad.rec.calls.length, 0, "bad ids never reach the database");
});
