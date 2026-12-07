// End-to-end test of the admin request desk against the BUILT server and a fake
// Supabase (mock-supabase.mjs). Run it with tests/e2e-admin/run.sh after `next build`.
// It signs in as a fake admin and a fake client by writing a session cookie, so it
// proves how OUR code behaves (door, queries, actions); it cannot prove Supabase
// itself. The real project is checked by the verification queries in the migrations.
const BASE = process.env.E2E_BASE ?? "http://localhost:3101", MOCK = "http://127.0.0.1:54399";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001", CLIENT = "cccccccc-0000-4000-8000-000000000002";
const R1 = "0f8fad5b-d9cb-469f-a165-70867728950e", A1 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ACCOUNT_KEY = "dddddddd-0000-4000-8000-000000000003", GUEST_KEY = "guest-ab12cd34ab12cd34ab12cd34ab12cd34";
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
function cookieFor(sub, email) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = [b64({ alg: "HS256", typ: "JWT" }), b64({ sub, email, role: "authenticated", aud: "authenticated", exp, iat: exp - 60 }), "sig"].join(".");
  const session = { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user: { id: sub, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  return `sb-127-auth-token=base64-${b64(session)}`;
}
const adminC = cookieFor(ADMIN, "admin@x.test"), clientC = cookieFor(CLIENT, "client@x.test");
let pass = 0, fail = 0;
const ok = (n, c, d = "") => {
  if (c) pass++;
  else { fail++; console.log("FAIL:", n, d); }
};
const get = (path, cookie, init = {}) => fetch(BASE + path, { redirect: "manual", headers: { ...(cookie ? { cookie } : {}), ...(init.headers || {}) }, ...init });
const plain = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const log = async () => (await fetch(MOCK + "/__log")).json();
const reset = () => fetch(MOCK + "/__reset");

// ---- signed out
for (const path of ["/admin", "/admin/requests", `/admin/requests/${R1}`, `/admin/requests/${R1}/files/${A1}`, "/admin/clients", `/admin/clients/${ACCOUNT_KEY}`]) {
  const r = await get(path);
  ok(`signed out ${path} redirects to sign-in`, r.status === 307 && new URL(r.headers.get("location")).pathname === "/login", `${r.status} ${r.headers.get("location")}`);
  ok(`signed out ${path} remembers where to return`, (r.headers.get("location") || "").includes("next=" + encodeURIComponent(path)) || (r.headers.get("location") || "").includes("next=%2Fadmin"), r.headers.get("location"));
}

// ---- signed in but NOT admin
await reset();
for (const path of ["/admin/requests", `/admin/requests/${R1}`]) {
  const r = await get(path, clientC); const t = await r.text();
  ok(`non-admin ${path}: not-found page`, /could not be found|404/i.test(t), `${r.status}`);
  ok(`non-admin ${path}: no admin chrome or data`, !t.includes("Olutech admin") && !t.includes("Ada") && !t.includes("Sign out"));
}
for (const path of ["/admin/clients", `/admin/clients/${ACCOUNT_KEY}`]) {
  const r2 = await get(path, clientC); const t2 = await r2.text();
  ok(`non-admin ${path}: not-found page, no data`, /could not be found|404/i.test(t2) && !t2.includes("Walk In") && !t2.includes("Olutech admin"));
}
const nf = await get(`/admin/requests/${R1}/files/${A1}`, clientC);
ok("non-admin photo route is 404", nf.status === 404, String(nf.status));
const lg0 = await log();
ok("non-admin never triggered a data read of requests", !lg0.rest.some((x) => x.table === "requests"), JSON.stringify(lg0.rest.map((x) => x.table)));
ok("non-admin never got a signed link", lg0.sign.length === 0);
ok("non-admin never triggered a client query", !lg0.rpc.some((x) => x.name.startsWith("admin_client") || x.name === "admin_request_client_key"), JSON.stringify(lg0.rpc.map((x) => x.name)));

// ---- admin list
await reset();
let r = await get("/admin/requests", adminC); let t = await r.text();
ok("admin list 200", r.status === 200, String(r.status));
ok("admin list shows chrome, row, counts", t.includes("Olutech admin") && t.includes("Requests") && t.includes("OLU-0F8FAD5B") && t.includes("Email not confirmed"));
ok("hostile name is escaped, not rendered", t.includes("Ada &lt;b&gt;Bold&lt;/b&gt;") && !t.includes("<b>Bold</b>"));
ok("attention strip text", plain(t).includes("2 requests need attention") && plain(t).includes("1 new for more than 24 hours, 1 quoted with no activity for 7 days"), plain(t).slice(plain(t).indexOf("need attention")-30, plain(t).indexOf("need attention")+120));
ok("tab counts present (Open 5, All 8)", /Open<span[^>]*>5</.test(t) && /All<span[^>]*>8</.test(t));
ok("page is not indexable and has no-referrer", /noindex/.test(t) && /no-referrer/.test(t));
let lg = await log();
let q = lg.rest.find((x) => x.table === "requests")?.query ?? "";
ok("default query: open statuses, newest first, 25 per page", q.includes("status=in.(new,reviewing,quoted)") && q.includes("order=created_at.desc,id.asc") && q.includes("limit=25") && q.includes("offset=0"), q);
ok("queries ran under the admin's own session", lg.rest.every((x) => x.sub === ADMIN) && lg.rpc.every((x) => x.sub === ADMIN));

await reset();
r = await get("/admin/requests?tab=attention&sort=oldest&q=ada&page=2", adminC); t = await r.text();
lg = await log(); q = lg.rest.find((x) => x.table === "requests")?.query ?? "";
ok("attention+search+oldest+page2 query", /or=\(and\(status\.eq\.new,created_at\.lt\.[^,]+Z,contact_name\.ilike\.%ada%\)/.test(q) && q.includes("order=created_at.asc,id.asc") && q.includes("offset=25") && !q.includes("status=in."), q);
ok("form keeps the chosen values", t.includes('value="ada"') && /<option value="oldest" selected/.test(t) || t.includes('value="oldest" selected'));

await reset();
r = await get("/admin/requests?sort=created_at%3Bdrop%20table&tab=zzz&page=-4&q=x%25)%2Cstatus.eq.spam", adminC); await r.text();
lg = await log(); q = lg.rest.find((x) => x.table === "requests")?.query ?? "";
ok("hostile sort/tab/page fall back to defaults", q.includes("order=created_at.desc,id.asc") && q.includes("status=in.(new,reviewing,quoted)") && q.includes("offset=0"), q);
ok("hostile search is reduced to harmless text", /or=\(contact_name\.ilike\.%xstatus\.eq\.spam%,contact_email\.ilike\.%xstatus\.eq\.spam%\)/.test(q) && !q.includes(")," + "status.eq.spam,"), q);

await reset();
r = await get("/admin/requests?page=200", adminC); t = await r.text();
ok("page past the end shows a friendly message", r.status === 200 && t.includes("There is nothing on this page"), String(r.status));

// ---- admin clients list
await reset();
r = await get("/admin/clients", adminC); t = await r.text();
ok("clients list 200 with chrome and both rows", r.status === 200 && plain(t).includes("Olutech admin") && plain(t).includes("Walk In") && plain(t).includes("walkin@example.com"), String(r.status));
ok("hostile client name escaped", t.includes("Ada &lt;b&gt;Obi&lt;/b&gt;") && !t.includes("<b>Obi</b>"));
ok("types and counts shown", plain(t).includes("Account") && plain(t).includes("Guest") && plain(t).includes("2 (1 open)"));
ok("row links use the client key, never an email", t.includes(`href="/admin/clients/${ACCOUNT_KEY}"`) && t.includes(`href="/admin/clients/${GUEST_KEY}"`) && !/href="\/admin\/clients\/[^"]*@/.test(t));
ok("nav has Clients and Requests", plain(t).includes("Clients") && plain(t).includes("Requests"));
lg = await log(); let dir = lg.rpc.find((x) => x.name === "admin_client_directory");
ok("default directory call", dir && dir.sub === ADMIN && JSON.stringify(dir.body) === JSON.stringify({ p_search: null, p_kind: "all", p_sort: "activity", p_limit: 25, p_offset: 0, p_key: null }), JSON.stringify(dir));

await reset();
r = await get("/admin/clients?kind=guest&sort=requests&q=ada&page=3", adminC); t = await r.text();
lg = await log(); dir = lg.rpc.find((x) => x.name === "admin_client_directory");
ok("kind, sort, search and page reach the database function as fixed values", dir && dir.body.p_kind === "guest" && dir.body.p_sort === "requests" && dir.body.p_search === "ada" && dir.body.p_offset === 50, JSON.stringify(dir?.body));
ok("form keeps the chosen values", t.includes('value="ada"') && /<option value="requests" selected/.test(t) || t.includes('value="requests" selected'));

await reset();
r = await get("/admin/clients?kind=zzz&sort=x%3By&page=-2&q=x%25)%2C(y", adminC); await r.text();
lg = await log(); dir = lg.rpc.find((x) => x.name === "admin_client_directory");
ok("hostile kind, sort, page and search become defaults and harmless text", dir && dir.body.p_kind === "all" && dir.body.p_sort === "activity" && dir.body.p_offset === 0 && dir.body.p_search === "xy", JSON.stringify(dir?.body));

await reset();
r = await get("/admin/clients?page=200", adminC); t = await r.text();
ok("past the end shows a friendly message", r.status === 200 && plain(t).includes("There is nothing on this page"));

// ---- admin client panel
await reset();
r = await get(`/admin/clients/${ACCOUNT_KEY}`, adminC); t = await r.text();
ok("client panel 200", r.status === 200, String(r.status));
ok("client panel shows name escaped, contact, summary", t.includes("Ada &lt;b&gt;Obi&lt;/b&gt;") && plain(t).includes("Open chat with +2348011111111") && t.includes("https://wa.me/2348011111111") && plain(t).includes("2 (1 open)"));
ok("client panel lists both requests with references and flags", plain(t).includes("OLU-0F8FAD5B") && plain(t).includes("OLU-11111111") && plain(t).includes("Sent signed in") && plain(t).includes("Sent as a guest") && plain(t).includes("Email not confirmed"));
ok("request links go to the request pages", t.includes(`href="/admin/requests/${R1}"`));
ok("activity shows the note as plain text", plain(t).includes("Sent quote &lt;i&gt;80,000&lt;/i&gt;") || plain(t).includes("Sent quote <i>80,000</i>") === false && t.includes("Sent quote &lt;i&gt;80,000&lt;/i&gt;"));
ok("grouping caveat is shown for accounts", plain(t).includes("nothing is attached to the account"));
lg = await log();
ok("panel asked the database for exactly this key, as admin", lg.rpc.filter((x) => x.name === "admin_client_directory" && x.body.p_key === ACCOUNT_KEY).length === 1 && lg.rpc.some((x) => x.name === "admin_client_requests" && x.body.p_key === ACCOUNT_KEY) && lg.rpc.every((x) => x.sub === ADMIN));
ok("activity query used the client's request ids", lg.rest.some((x) => x.table === "request_events" && x.query.includes("request_id=in.(") && x.query.includes(R1) && x.query.includes("limit=40")), JSON.stringify(lg.rest.map((x) => x.query)));

await reset();
r = await get(`/admin/clients/${GUEST_KEY}`, adminC); t = await r.text();
ok("guest panel 200, no account caveat", r.status === 200 && plain(t).includes("Walk In") && !plain(t).includes("nothing is attached to the account"));

await reset();
for (const bad of ["not-a-key", "guest-xyz", `${ACCOUNT_KEY}x`, "ADA@EXAMPLE.COM"]) {
  r = await get(`/admin/clients/${encodeURIComponent(bad)}`, adminC); t = await r.text();
  ok(`bad client key ${bad} is a not-found page`, /could not be found|404/i.test(t));
}
lg = await log();
ok("bad keys never reached the database", !lg.rpc.some((x) => x.name === "admin_client_requests"));
r = await get(`/admin/clients/guest-00000000000000000000000000000000`, adminC); t = await r.text();
ok("well-formed but unknown key is a not-found page", /could not be found|404/i.test(t) && !plain(t).includes("Walk In"));

// ---- admin detail
await reset();
r = await get(`/admin/requests/${R1}`, adminC); t = await r.text();
ok("detail 200", r.status === 200, String(r.status));
ok("detail shows request, contact, logbook", plain(t).includes("Need a smart meter.") && plain(t).includes("Smart energy meter") && plain(t).includes("Open chat with +2348012345678") && t.includes("https://wa.me/2348012345678") && plain(t).includes("Status changed from New to Quoted") && plain(t).includes("by the system"));
ok("hostile description and note are escaped", t.includes("&lt;script&gt;alert(1)&lt;/script&gt;") && !t.includes("<script>alert(1)</script>") && t.includes("Sent quote &lt;i&gt;80,000&lt;/i&gt;"));
ok("photo points at our route, never at storage", t.includes(`src="/admin/requests/${R1}/files/${A1}"`) && !t.includes("/storage/v1") && !t.includes(`${R1}/aaaa.webp`));
ok("status form lists six statuses with quoted selected", /<option value="quoted" selected/.test(t) && ["new","reviewing","quoted","accepted","declined","spam"].every((s) => t.includes(`value="${s}"`)));
ok("tracking hint about Closed is shown", t.includes("both show as Closed"));
ok("request page links to its client panel", t.includes(`href="/admin/clients/${ACCOUNT_KEY}"`) && plain(t).includes("Open client panel"));
r = await get(`/admin/requests/${R1}?done=status`, adminC); t = await r.text();
ok("flash: saved", t.includes("Status saved."));
r = await get(`/admin/requests/${R1}?error=%3Cb%3EMARKERXYZ%3C/b%3E&done=zzz`, adminC); t = await r.text();
ok("flash: unknown values show nothing", !plain(t).includes("MARKERXYZ") && !plain(t).includes("Status saved.") && !plain(t).includes("was not saved"), JSON.stringify({m: t.includes("MARKERXYZ"), s: plain(t).includes("Status saved."), n: plain(t).includes("was not saved"), ctx: plain(t).slice(plain(t).indexOf("MARKERXYZ")-80, plain(t).indexOf("MARKERXYZ")+60)}));
r = await get(`/admin/requests/${R1}?error=invalid`, adminC); t = await r.text();
ok("flash: known error shows its fixed sentence", t.includes("That was not saved: check the status"));
r = await get(`/admin/requests/not-a-uuid`, adminC); t = await r.text();
ok("bad id is a not-found page", /could not be found|404/i.test(t));
r = await get(`/admin/requests/11111111-1111-4111-8111-111111111111`, adminC); t = await r.text();
ok("unknown id is a not-found page", /could not be found|404/i.test(t));

// ---- photo route
await reset();
r = await get(`/admin/requests/${R1}/files/${A1}`, adminC);
const loc = r.headers.get("location") || "";
ok("photo route redirects (302) to a signed link on our storage", r.status === 302 && loc.startsWith(`${MOCK}/storage/v1/object/sign/request-files/${R1}/aaaa.webp`) && loc.includes("token="), `${r.status} ${loc}`);
ok("photo redirect is never cached and sends no referrer", r.headers.get("cache-control") === "no-store" && r.headers.get("referrer-policy") === "no-referrer");
lg = await log();
ok("link was requested for exactly 60 seconds", lg.sign.length === 1 && JSON.parse(lg.sign[0].body).expiresIn === 60, JSON.stringify(lg.sign));
r = await get(`/admin/requests/${R1}/files/${"1".repeat(8)}-1111-4111-8111-111111111111`, adminC);
ok("photo of another/unknown id is 404", r.status === 404, String(r.status));
r = await get(`/admin/requests/${R1}/files/..%2F..%2Fx`, adminC);
ok("malformed photo id is 404", r.status === 404, String(r.status));

// ---- actions (progressive-enhancement form posts)
await reset();
r = await get(`/admin/requests/${R1}`, adminC); t = await r.text();
const forms = [...t.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1]);
const actionField = (html) => (html.match(/name="(\$ACTION_ID_[^"]+)"/) || [])[1];
const statusForm = forms.find((f) => f.includes('name="status"')); const noteForm = forms.find((f) => f.includes('id="note"'));
const sId = actionField(statusForm), nId = actionField(noteForm);
ok("both forms carry action ids", !!sId && !!nId && sId !== nId);
function post(cookie, actionId, fields, origin = BASE) {
  const fd = new FormData(); fd.append(actionId, ""); for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fetch(`${BASE}/admin/requests/${R1}`, { method: "POST", body: fd, redirect: "manual", headers: { cookie, origin } });
}
r = await post(adminC, sId, { id: R1, status: "accepted", note: "  client agreed by phone  " });
ok("status change redirects back with done=status", [302, 303].includes(r.status) && (r.headers.get("location") || "").endsWith(`/admin/requests/${R1}?done=status`), `${r.status} ${r.headers.get("location")}`);
lg = await log(); let call = lg.rpc.find((x) => x.name === "set_request_status");
ok("database function called with trimmed note, as admin", call && call.sub === ADMIN && call.body.p_request_id === R1 && call.body.p_status === "accepted" && call.body.p_note === "client agreed by phone", JSON.stringify(call));

await reset();
r = await post(adminC, sId, { id: R1, status: "hacked", note: "" });
lg = await log();
ok("invalid status is refused before the database", (r.headers.get("location") || "").endsWith("?error=invalid") && !lg.rpc.some((x) => x.name === "set_request_status"), `${r.status} ${r.headers.get("location")}`);
r = await post(adminC, sId, { id: R1, status: "spam", note: "x".repeat(2001) });
lg = await log();
ok("overlong note is refused before the database", (r.headers.get("location") || "").endsWith("?error=invalid") && !lg.rpc.some((x) => x.name === "set_request_status"));
r = await post(adminC, nId, { id: R1, note: "   " });
lg = await log();
ok("blank note is refused before the database", (r.headers.get("location") || "").endsWith("?error=invalid") && !lg.rpc.some((x) => x.name === "add_request_note"));
r = await post(adminC, nId, { id: "../../x", note: "hi" });
lg = await log();
ok("bad id in a post goes back to the list, no database call", (r.headers.get("location") || "").endsWith("/admin/requests") && !lg.rpc.some((x) => x.name === "add_request_note"), `${r.headers.get("location")}`);

await reset();
r = await post(adminC, nId, { id: R1, note: "called, will reply Monday" });
lg = await log(); call = lg.rpc.find((x) => x.name === "add_request_note");
ok("note added", (r.headers.get("location") || "").endsWith("?done=note") && call && call.body.p_note === "called, will reply Monday");

await reset();
r = await post(clientC, sId, { id: R1, status: "accepted", note: "" });
lg = await log(); t = await r.text();
ok("non-admin posting the action is refused with a not-found page", /could not be found|404/i.test(t) || r.status === 404, String(r.status));
ok("non-admin post never reached set_request_status", !lg.rpc.some((x) => x.name === "set_request_status"), JSON.stringify(lg.rpc.map((x) => x.name)));
r = await fetch(`${BASE}/admin/requests/${R1}`, { method: "POST", body: (() => { const fd = new FormData(); fd.append(sId, ""); fd.append("id", R1); fd.append("status", "spam"); return fd; })(), redirect: "manual" });
lg = await log();
ok("signed-out post is turned away (sign-in redirect) and never reaches the database", r.status === 307 && !lg.rpc.some((x) => x.name === "set_request_status"), String(r.status));

await reset();
r = await post(adminC, sId, { id: R1, status: "spam", note: "" }, "http://evil.example");
lg = await log();
ok("forged Origin is refused and never reaches the database", r.status >= 400 && !lg.rpc.some((x) => x.name === "set_request_status"), String(r.status));
r = await fetch(`${BASE}/admin/requests/${R1}`, { method: "PUT", redirect: "manual", headers: { cookie: adminC } });
ok("other HTTP methods do not trigger anything", !(await log()).rpc.some((x) => x.name === "set_request_status"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
