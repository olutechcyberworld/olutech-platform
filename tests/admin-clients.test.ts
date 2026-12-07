import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLIENT_KINDS, CLIENT_PAGE_SIZE, CLIENT_SORTS, DEFAULT_CLIENT_PARAMS, clientHref, clientsHref, isClientKey, parseClientParams,
} from "@/lib/admin/clients";
import { getClient, getClientActivity, getClientRequests, getRequestClientKey, listClients } from "@/lib/admin/client-queries";

const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const GUEST = "guest-" + "a".repeat(32);

// ---------- parsing ----------
test("defaults", () => assert.deepEqual(parseClientParams({}), DEFAULT_CLIENT_PARAMS));
test("kind and sort come from fixed lists", () => {
  assert.equal(parseClientParams({ kind: "everyone" }).kind, "all");
  assert.equal(parseClientParams({ sort: "name; drop table profiles" }).sort, "activity");
  for (const k of CLIENT_KINDS) assert.equal(parseClientParams({ kind: k }).kind, k);
  for (const s of CLIENT_SORTS) assert.equal(parseClientParams({ sort: s }).sort, s);
  assert.equal(parseClientParams({ kind: ["guest", "account"] }).kind, "guest");
});
test("page is clamped, search is reduced to safe characters", () => {
  for (const [raw, want] of [["0", 1], ["-3", 1], ["x", 1], ["4", 4], ["999999999", 10000]] as const) assert.equal(parseClientParams({ page: raw }).page, want, raw);
  assert.equal(parseClientParams({ q: "a%,b)*_\\c" }).q, "abc");
  assert.equal(parseClientParams({ q: "  Ọlámidé  " }).q, "Ọlámidé");
});
test("clientsHref leaves out defaults", () => {
  assert.equal(clientsHref(DEFAULT_CLIENT_PARAMS), "/admin/clients");
  assert.equal(clientsHref({ kind: "guest", sort: "name", q: "ada", page: 2 }), "/admin/clients?kind=guest&sort=name&q=ada&page=2");
  assert.equal(clientsHref({ kind: "guest", sort: "name", q: "ada", page: 2 }, { kind: "all", page: 1 }), "/admin/clients?sort=name&q=ada");
});
test("client keys: only an account id or guest- plus 32 hex", () => {
  assert.ok(isClientKey(UUID) && isClientKey(GUEST));
  for (const bad of ["", "guest-", "guest-" + "a".repeat(31), "guest-" + "a".repeat(33), "guest-" + "g".repeat(32), UUID + "x", `${UUID}'`, "../x", "ADA@X.TEST", "GUEST-" + "a".repeat(32), "guest-" + "A".repeat(32), null, undefined, 4]) assert.equal(isClientKey(bad), false, String(bad));
  assert.equal(clientHref(GUEST), `/admin/clients/${GUEST}`);
});

// ---------- fakes ----------
type Call = [string, unknown];
function fakeRpc(results: Record<string, unknown>) {
  const calls: Call[] = [];
  return { calls, rpc: (name: string, args?: unknown) => { calls.push([name, args]); return Promise.resolve(results[name]); } };
}
const asDb = (d: unknown) => d as never;
const ROW = (o: Record<string, unknown> = {}) => ({ client_key: UUID, kind: "account", user_id: UUID, display_name: "Ada Obi", email: "ada@x.test", whatsapp: "+2348011111111", request_count: "2", open_count: 1, photo_count: 3, last_activity_at: "2026-12-02T09:00:00Z", first_seen_at: "2026-11-01T09:00:00Z", total_count: 8, ...o });

test("listClients passes fixed arguments and maps rows", async () => {
  const f = fakeRpc({ admin_client_directory: { error: null, data: [ROW(), ROW({ client_key: GUEST, kind: "guest", user_id: null, display_name: null, email: null, whatsapp: null })] } });
  const r = await listClients(asDb(f), { kind: "guest", sort: "requests", q: "ada", page: 3 });
  assert.deepEqual(f.calls[0], ["admin_client_directory", { p_search: "ada", p_kind: "guest", p_sort: "requests", p_limit: CLIENT_PAGE_SIZE, p_offset: 2 * CLIENT_PAGE_SIZE, p_key: null }]);
  assert.equal(r.total, 8);
  assert.deepEqual(r.rows[0], { key: UUID, kind: "account", userId: UUID, name: "Ada Obi", email: "ada@x.test", whatsapp: "+2348011111111", requestCount: 2, openCount: 1, photoCount: 3, lastActivityAt: "2026-12-02T09:00:00Z", firstSeenAt: "2026-11-01T09:00:00Z", total: 8 });
  assert.equal(r.rows[1].name, "(no name)");
  assert.equal(r.rows[1].userId, null);
  assert.equal(r.rows[1].kind, "guest");
});
test("listClients: empty search becomes null; empty page has total 0; errors throw a short code", async () => {
  const f = fakeRpc({ admin_client_directory: { error: null, data: [] } });
  const r = await listClients(asDb(f), DEFAULT_CLIENT_PARAMS);
  assert.equal((f.calls[0][1] as { p_search: unknown }).p_search, null);
  assert.deepEqual(r, { rows: [], total: 0 });
  await assert.rejects(() => listClients(asDb(fakeRpc({ admin_client_directory: { error: { code: "P0001" }, data: null } })), DEFAULT_CLIENT_PARAMS), /clients_failed:P0001/);
});
test("getClient: bad key never reaches the database; unknown key is null", async () => {
  const f0 = fakeRpc({});
  assert.equal(await getClient(asDb(f0), "x'; drop"), null);
  assert.equal(f0.calls.length, 0);
  const f1 = fakeRpc({ admin_client_directory: { error: null, data: [] } });
  assert.equal(await getClient(asDb(f1), GUEST), null);
  assert.deepEqual(f1.calls[0], ["admin_client_directory", { p_search: null, p_kind: "all", p_sort: "activity", p_limit: 1, p_offset: 0, p_key: GUEST }]);
  const f2 = fakeRpc({ admin_client_directory: { error: null, data: [ROW()] } });
  assert.equal((await getClient(asDb(f2), UUID))?.name, "Ada Obi");
  await assert.rejects(() => getClient(asDb(fakeRpc({ admin_client_directory: { error: { code: "42501" }, data: null } })), UUID), /client_failed:42501/);
});
test("getClientRequests maps flags; bad key returns nothing without a call", async () => {
  const f0 = fakeRpc({});
  assert.deepEqual(await getClientRequests(asDb(f0), "nope"), []);
  assert.equal(f0.calls.length, 0);
  const f = fakeRpc({ admin_client_requests: { error: null, data: [{ id: UUID, status: "quoted", contact_name: "Ada", contact_email: "ada@x.test", service_name: null, created_at: "a", last_activity_at: "b", photo_count: "2", email_confirmed: false, sent_signed_in: false }] } });
  const r = await getClientRequests(asDb(f), UUID);
  assert.deepEqual(f.calls[0], ["admin_client_requests", { p_key: UUID }]);
  assert.deepEqual(r[0], { id: UUID, status: "quoted", contactName: "Ada", contactEmail: "ada@x.test", serviceName: null, createdAt: "a", lastActivityAt: "b", photoCount: 2, emailConfirmed: false, sentSignedIn: false });
  await assert.rejects(() => getClientRequests(asDb(fakeRpc({ admin_client_requests: { error: { code: "P0001" }, data: null } })), UUID), /client_requests_failed:P0001/);
});

function fakeFrom(result: unknown) {
  const calls: Call[] = [];
  const q: unknown = new Proxy(function () {}, { get(_t, p) { if (p === "then") return (res: (v: unknown) => void) => res(result); return (...a: unknown[]) => { calls.push([String(p), a]); return q; }; } });
  return { calls, from: (t: string) => { calls.push(["from", [t]]); return q; } };
}
test("activity: only valid request ids reach the query, newest first, capped", async () => {
  const f0 = fakeFrom({ data: [], error: null });
  assert.deepEqual(await getClientActivity(asDb(f0), ["x", "' or 1=1"]), []);
  assert.equal(f0.calls.length, 0);
  const ids = Array.from({ length: 250 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  const f = fakeFrom({ data: [{ id: "e1", request_id: ids[0], kind: "note", from_status: null, to_status: null, note: "called", created_at: "t" }], error: null });
  const rows = await getClientActivity(asDb(f), ids, 40);
  const inCall = f.calls.find((c) => c[0] === "in")!;
  assert.equal((inCall[1] as [string, string[]])[1].length, 200);
  assert.deepEqual(f.calls.filter((c) => c[0] === "order").map((c) => c[1]), [["created_at", { ascending: false }], ["seq", { ascending: false }]]);
  assert.deepEqual(f.calls.find((c) => c[0] === "limit")![1], [40]);
  assert.deepEqual(rows[0], { id: "e1", requestId: ids[0], kind: "note", from_status: null, to_status: null, note: "called", createdAt: "t" });
  await assert.rejects(() => getClientActivity(asDb(fakeFrom({ data: null, error: { code: "42501" } })), ids), /activity_failed:42501/);
});
test("request-to-client key: invalid ids and bad answers give null", async () => {
  const f0 = fakeRpc({});
  assert.equal(await getRequestClientKey(asDb(f0), "zzz"), null);
  assert.equal(f0.calls.length, 0);
  assert.equal(await getRequestClientKey(asDb(fakeRpc({ admin_request_client_key: { error: null, data: GUEST } })), UUID), GUEST);
  assert.equal(await getRequestClientKey(asDb(fakeRpc({ admin_request_client_key: { error: null, data: "javascript:alert(1)" } })), UUID), null);
  assert.equal(await getRequestClientKey(asDb(fakeRpc({ admin_request_client_key: { error: { code: "P0001" }, data: null } })), UUID), null);
});
