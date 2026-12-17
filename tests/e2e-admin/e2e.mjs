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


// ======================= portfolio editor (admin) =======================
const P1 = "5a1f7d2c-1111-4aaa-8bbb-000000000001", P2 = "5a1f7d2c-2222-4aaa-8bbb-000000000002";
const V1 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a1", M1 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a2", M2 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a3";
const formsIn = (html) => html.match(/<form[\s\S]*?<\/form>/g) || [];
const actionIdOf = (f) => (f.match(/name="(\$ACTION_ID_[^"]+)"/) || [])[1];
const pickForm = (html, ...needles) => formsIn(html).find((f) => needles.every((n) => f.includes(n)));
const postTo = (path, cookie, actionId, fields, origin = BASE) => {
  const fd = new FormData(); fd.append(actionId, ""); for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fetch(BASE + path, { method: "POST", body: fd, redirect: "manual", headers: { ...(cookie ? { cookie } : {}), origin } });
};
const writes = (lg) => lg.rest.filter((x) => x.method && x.method !== "GET" && x.method !== "HEAD");

// ---- signed out
for (const path of ["/admin/projects", "/admin/projects/new", `/admin/projects/${P1}`]) {
  const r0 = await get(path);
  ok(`signed out ${path} redirects to sign-in`, r0.status === 307 && new URL(r0.headers.get("location")).pathname === "/login", `${r0.status}`);
}
{
  const rm = await get(`/admin/projects/${P1}/media/${M1}`);
  ok("signed out media route is turned away at the door (sign-in redirect), like the request photo route", rm.status === 307 && new URL(rm.headers.get("location")).pathname === "/login", `${rm.status}`);
}

// ---- signed in but not admin
await reset();
for (const path of ["/admin/projects", "/admin/projects/new", `/admin/projects/${P1}`]) {
  const r1 = await get(path, clientC); const t1 = await r1.text();
  ok(`non-admin ${path}: not-found page, no data`, /could not be found|404/i.test(t1) && !t1.includes("Smart") && !t1.includes("Olutech admin"), `${r1.status}`);
}
ok("non-admin media route is 404", (await get(`/admin/projects/${P1}/media/${M1}`, clientC)).status === 404);
lg = await log();
ok("non-admin never read projects or media, never got a signed link", !lg.rest.some((x) => ["projects", "project_media"].includes(x.table)) && lg.sign.length === 0, JSON.stringify(lg.rest.map((x) => x.table)));

// ---- admin: list and new
await reset();
r = await get("/admin/projects", adminC); t = await r.text();
ok("projects list 200 with chrome, rows and counts", r.status === 200 && t.includes("Olutech admin") && t.includes("Projects") && t.includes("Empty one") && t.includes(`/admin/projects/${P1}`));
ok("project title is escaped, not rendered", t.includes("Smart &lt;b&gt;meter&lt;/b&gt;") && !t.includes("<b>meter</b>"));
ok("list shows Draft and Published and counts", plain(t).includes("Draft") && plain(t).includes("Published") && /Pictures/.test(plain(t)) && /\b3\b/.test(plain(t)) && /\b0\b/.test(plain(t)));
ok("list is not indexable", /noindex/.test(t) && /no-referrer/.test(t));
lg = await log();
ok("list ran under the admin's own session", lg.rest.filter((x) => x.table === "projects").every((x) => x.sub === ADMIN));

r = await get("/admin/projects/new", adminC); t = await r.text();
ok("new project page has the form", r.status === 200 && ["name=\"title\"", "name=\"slug\"", "name=\"outcome\"", "name=\"tags\"", "name=\"consentBasis\"", "name=\"consentNote\""].every((n) => t.includes(n)));
ok("service name is escaped in the dropdown", t.includes("Firmware &lt;i&gt;build&lt;/i&gt;") && !t.includes("<i>build</i>"));
ok("the order basis cannot be chosen by hand", !t.includes('value="order"'));

// ---- admin: editor
await reset();
r = await get(`/admin/projects/${P1}`, adminC); t = await r.text();
ok("editor 200", r.status === 200, String(r.status));
ok("editor escapes the title and caption", t.includes("Smart &lt;b&gt;meter&lt;/b&gt;") && !t.includes("<b>meter</b>") && t.includes("Demo &lt;i&gt;clip&lt;/i&gt;") && !t.includes("<i>clip</i>"));
ok("editor explains draft status", plain(t).includes("Draft") && plain(t).includes("not shown on the site"));
ok("editor shows details, video, pictures and upload sections", ["Details", "Video", "Pictures", "Add a picture"].every((x) => plain(t).includes(x)));
ok("thumbnails go through the admin-only media route", t.includes(`/admin/projects/${P1}/media/${M1}`) && t.includes(`/admin/projects/${P1}/media/${M2}`) && t.includes(`/admin/projects/${P1}/media/${V1}`));
ok("video link shown, poster upload option enabled", t.includes("https://youtu.be/dQw4w9WgXcQ") && /<option value="poster"(?![^>]*disabled)/.test(t));
ok("tags are joined for editing", t.includes("ESP32, IoT"));
ok("no add-video form while a video exists", !pickForm(t, 'name="url"'));

r = await get(`/admin/projects/${P1}?done=saved`, adminC); t = await r.text();
ok("known done flash shows", plain(t).includes("Changes saved."));
r = await get(`/admin/projects/${P1}?done=%3Cscript%3Ealert(1)%3C%2Fscript%3E&error=video_exists`, adminC); t = await r.text();
ok("unknown flash text is never reflected; known error shows", !t.includes("<script>alert(1)") && plain(t).includes("already has a video"));

r = await get(`/admin/projects/${P2}`, adminC); t = await r.text();
ok("published legacy project: status, note, add-video form, poster option disabled", plain(t).includes("Published") && t.includes("WhatsApp, 3 Dec 2026") && !!pickForm(t, 'name="url"') && /<option value="poster"[^>]*disabled/.test(t));
r = await get("/admin/projects/5a1f7d2c-9999-4aaa-8bbb-000000000009", adminC); t = await r.text();
ok("unknown project id is a not-found page", /could not be found|404/i.test(t));
r = await get("/admin/projects/not-a-uuid", adminC); t = await r.text();
ok("bad project id is a not-found page", /could not be found|404/i.test(t));

// ---- admin: media route
await reset();
r = await get(`/admin/projects/${P1}/media/${M1}`, adminC);
lg = await log();
ok("media route redirects to a short-lived signed link", r.status === 302 && (r.headers.get("location") || "").includes(`/object/sign/portfolio-private/${P1}/${M1}.webp`), `${r.status} ${r.headers.get("location")}`);
ok("media link is not cached and sends no referrer", /no-store/.test(r.headers.get("cache-control") || "") && r.headers.get("referrer-policy") === "no-referrer");
ok("signed link was requested under the admin's session for the right key", lg.sign.length === 1 && lg.sign[0].sub === ADMIN && lg.sign[0].path === `${P1}/${M1}.webp`, JSON.stringify(lg.sign));
await reset();
r = await get(`/admin/projects/${P2}/media/${M1}`, adminC);
ok("a picture of another project is 404 and gets no link", r.status === 404 && (await log()).sign.length === 0, String(r.status));
r = await get(`/admin/projects/${P1}/media/not-a-uuid`, adminC);
ok("bad media id is 404", r.status === 404);

// ---- admin: formsIn that change things
r = await get(`/admin/projects/${P2}`, adminC); const p2html = await r.text();
r = await get(`/admin/projects/${P1}`, adminC); const p1html = await r.text();
const addForm = pickForm(p2html, 'name="url"'), addId = actionIdOf(addForm);
const upForm = pickForm(p1html, 'name="dir"', 'value="up"', `value="${M1}"`), downForm = pickForm(p1html, 'name="dir"', 'value="down"', `value="${M1}"`);
const downLast = pickForm(p1html, 'name="dir"', 'value="down"', `value="${M2}"`);
const updForm = pickForm(p1html, 'name="caption"', `value="${M1}"`, 'name="kind"');
const delForm = pickForm(p1html, `value="${M1}"`, "Yes, remove it");
ok("the change formsIn carry action ids", [addForm, upForm, downForm, updForm, delForm].every(Boolean) && [addForm, downForm, updForm, delForm].every((f) => !!actionIdOf(f)));
const addIdV = addId, downId = actionIdOf(downForm), updId = actionIdOf(updForm), delId = actionIdOf(delForm);

// add video
await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, addIdV, { id: P2, url: "https://youtu.be/dQw4w9WgXcQ", caption: "  Demo  " });
lg = await log();
let w = writes(lg).find((x) => x.table === "project_media");
ok("add video: redirects with done=video", (r.headers.get("location") || "").endsWith(`/admin/projects/${P2}?done=video`), r.headers.get("location"));
ok("add video: inserted a video row for this project, as the admin", !!w && w.method === "POST" && w.body.project_id === P2 && w.body.kind === "video" && w.body.video_url === "https://youtu.be/dQw4w9WgXcQ" && w.body.caption === "Demo" && w.sub === ADMIN, JSON.stringify(w));
await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, addIdV, { id: P2, url: "https://vimeo.com/123", caption: "" });
ok("add video: a non-YouTube link is refused, nothing written", (r.headers.get("location") || "").endsWith("error=video_invalid") && writes(await log()).length === 0, r.headers.get("location"));
await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, addIdV, { id: "../x", url: "https://youtu.be/dQw4w9WgXcQ", caption: "" });
ok("add video: a bad project id goes back to the list, nothing written", (r.headers.get("location") || "").endsWith("/admin/projects") && writes(await log()).length === 0, r.headers.get("location"));

// move
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, downId, { id: P1, mediaId: M1, dir: "down" });
lg = await log();
const patches = writes(lg).filter((x) => x.table === "project_media" && x.method === "PATCH");
ok("move later: renumbers the whole list with the two swapped", patches.length === 3 && patches.map((x) => x.body.sort_order).join() === "1,2,3" && patches[0].query.includes(V1) && patches[1].query.includes(M2) && patches[2].query.includes(M1), JSON.stringify(patches.map((x) => [x.query, x.body])));
ok("move later: redirects with done=media", (r.headers.get("location") || "").endsWith("done=media"));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, actionIdOf(downLast), { id: P1, mediaId: M2, dir: "down" });
ok("move later on the last picture changes nothing", writes(await log()).length === 0 && (r.headers.get("location") || "").endsWith("done=media"));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, downId, { id: P1, mediaId: M1, dir: "sideways" });
ok("move with an invalid direction is refused, nothing written", writes(await log()).length === 0);

// update details
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, updId, { id: P1, mediaId: M1, kind: "diagram", caption: "  New caption ", alt: "" });
w = writes(await log()).find((x) => x.table === "project_media");
ok("update details: patch has trimmed caption, null alt, new kind, scoped to this picture and project", !!w && w.method === "PATCH" && w.body.caption === "New caption" && w.body.alt_text === null && w.body.kind === "diagram" && w.query.includes(M1) && w.query.includes(P1), JSON.stringify(w));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, updId, { id: P1, mediaId: M1, kind: "video", caption: "x", alt: "" });
w = writes(await log()).find((x) => x.table === "project_media");
ok("update details: a picture cannot be turned into a video", !!w && !("kind" in w.body), JSON.stringify(w));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, updId, { id: P1, mediaId: M1, kind: "image", caption: "c".repeat(301), alt: "" });
ok("update details: too long a caption is refused, nothing written", (r.headers.get("location") || "").endsWith("error=invalid") && writes(await log()).length === 0);

// delete
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, delId, { id: P1, mediaId: M1 });
lg = await log();
const del = writes(lg).find((x) => x.table === "project_media" && x.method === "DELETE");
ok("remove: deletes the row, scoped to this picture and project", !!del && del.query.includes(M1) && del.query.includes(P1), JSON.stringify(del));
ok("remove: deletes the private master and any public copy", lg.store.length === 2 && lg.store.some((x) => x.bucket === "portfolio-private" && x.body.prefixes.includes(`${P1}/${M1}.webp`)) && lg.store.some((x) => x.bucket === "portfolio-public" && x.body.prefixes.includes(`${P1}/${M1}.webp`)), JSON.stringify(lg.store));
ok("remove: redirects with done=removed", (r.headers.get("location") || "").endsWith("done=removed"), r.headers.get("location"));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, delId, { id: P1, mediaId: "5a1f7d2c-0000-4aaa-8bbb-0000000000ff" });
lg = await log();
ok("remove: an unknown picture is not found, nothing deleted", (r.headers.get("location") || "").endsWith("error=not_found") && writes(lg).length === 0 && lg.store.length === 0, r.headers.get("location"));

// who may post
await reset();
r = await postTo(`/admin/projects/${P1}`, clientC, delId, { id: P1, mediaId: M1 });
lg = await log();
ok("non-admin posting a delete is refused, nothing written or removed", (/could not be found|404/i.test(await r.text()) || r.status === 404) && writes(lg).length === 0 && lg.store.length === 0);
await reset();
{
  const M3 = "6b2e8e3d-0000-4ccc-9ddd-0000000000b1";
  r = await postTo(`/admin/projects/${P1}`, clientC, delId, { id: P2, mediaId: M3 });
  lg = await log();
  ok("non-admin cannot delete a PUBLISHED project's picture, even though they can read it: no write, no storage removal", writes(lg).length === 0 && lg.store.length === 0, JSON.stringify({ w: writes(lg).map((x) => x.method), s: lg.store }));
}
await reset();
r = await postTo(`/admin/projects/${P2}`, clientC, addIdV, { id: P2, url: "https://youtu.be/dQw4w9WgXcQ", caption: "" });
ok("non-admin adding a video is refused, nothing written", writes(await log()).length === 0);
await reset();
r = await postTo(`/admin/projects/${P1}`, null, delId, { id: P1, mediaId: M1 });
lg = await log();
ok("signed-out delete is turned away and does nothing", r.status === 307 && writes(lg).length === 0 && lg.store.length === 0, String(r.status));
await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, delId, { id: P1, mediaId: M1 }, "http://evil.example");
lg = await log();
ok("forged Origin is refused, nothing written or removed", r.status >= 400 && writes(lg).length === 0 && lg.store.length === 0, String(r.status));


// ======================= publishing: withdraw, delete, cleanup =======================
r = await get(`/admin/projects/${P2}`, adminC); const pub2 = await r.text();
r = await get(`/admin/projects/${P1}`, adminC); const drf1 = await r.text();
const withdrawForm = pickForm(pub2, "Yes, withdraw it");
const deleteProjForm = pickForm(drf1, "Yes, delete it for good");
ok("published project shows Publishing, Rebuild button and a Withdraw form, and no Delete", plain(pub2).includes("Rebuild public copies") && !!withdrawForm && !pickForm(pub2, "Yes, delete it for good") && pub2.includes(`/portfolio/empty-one`));
ok("draft project shows Publish button and a Delete form, and no Withdraw", plain(drf1).includes("Publish to the site") && !!deleteProjForm && !pickForm(drf1, "Yes, withdraw it"));
const wdId = actionIdOf(withdrawForm), delProjId = actionIdOf(deleteProjForm);
const M3 = "6b2e8e3d-0000-4ccc-9ddd-0000000000b1";

await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, wdId, { id: P2 });
lg = await log();
const off = lg.rest.find((x) => x.table === "projects" && x.method === "PATCH");
const gone = lg.store.filter((x) => x.bucket === "portfolio-public");
ok("withdraw: switches the project off, as the admin, scoped to this project", !!off && off.body.is_published === false && off.query.includes(P2) && off.sub === ADMIN, JSON.stringify(off));
ok("withdraw: public copies deleted, including a stray file found in the folder", gone.length === 1 && gone[0].body.prefixes.includes(`${P2}/${M3}.webp`) && gone[0].body.prefixes.includes(`${P2}/stray.webp`), JSON.stringify(gone));
ok("withdraw: the project is switched off BEFORE any file is deleted", !!off && gone.length === 1 && off.seq < gone[0].seq, `${off && off.seq} vs ${gone[0] && gone[0].seq}`);
ok("withdraw: private masters are not touched", lg.store.every((x) => x.bucket === "portfolio-public"));
ok("withdraw: redirects with done=withdrawn", (r.headers.get("location") || "").endsWith("done=withdrawn"), r.headers.get("location"));

await reset();
r = await postTo(`/admin/projects/${P1}`, adminC, delProjId, { id: P1 });
lg = await log();
const delRow = lg.rest.find((x) => x.table === "projects" && x.method === "DELETE");
const rmPriv = lg.store.find((x) => x.bucket === "portfolio-private");
ok("delete project: deletes the row, scoped to this project", !!delRow && delRow.query.includes(P1) && delRow.sub === ADMIN, JSON.stringify(delRow));
ok("delete project: removes the private master found in storage, after the row", !!rmPriv && rmPriv.body.prefixes.includes(`${P1}/${M1}.webp`) && delRow.seq < rmPriv.seq, JSON.stringify(rmPriv));
ok("delete project: redirects to the list with done=deleted", (r.headers.get("location") || "").endsWith("/admin/projects?done=deleted"), r.headers.get("location"));
r = await get("/admin/projects?done=deleted", adminC); t = await r.text();
ok("list shows the deletion notice, and not a made-up one", plain(t).includes("Project deleted, with its pictures.") && !plain(await (await get("/admin/projects?done=%3Cb%3Ex", adminC)).text()).includes("<b>x"));

await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, delProjId, { id: P2 });
lg = await log();
ok("delete project: a PUBLISHED project is refused, nothing deleted", (r.headers.get("location") || "").endsWith("error=is_published") && writes(lg).length === 0 && lg.store.length === 0, r.headers.get("location"));

// who may withdraw or delete
await reset();
r = await postTo(`/admin/projects/${P2}`, clientC, wdId, { id: P2 });
lg = await log();
ok("non-admin cannot withdraw a PUBLISHED project (which they can read): nothing changed, nothing deleted", writes(lg).length === 0 && lg.store.length === 0, JSON.stringify({ w: writes(lg).map((x) => x.method + x.table), s: lg.store.length }));
await reset();
r = await postTo(`/admin/projects/${P1}`, clientC, delProjId, { id: P1 });
lg = await log();
ok("non-admin cannot delete a project: nothing changed, nothing deleted", writes(lg).length === 0 && lg.store.length === 0);
await reset();
r = await postTo(`/admin/projects/${P2}`, null, wdId, { id: P2 });
lg = await log();
ok("signed-out withdraw is turned away", r.status === 307 && writes(lg).length === 0 && lg.store.length === 0, String(r.status));
await reset();
r = await postTo(`/admin/projects/${P2}`, adminC, wdId, { id: P2 }, "http://evil.example");
lg = await log();
ok("forged Origin on withdraw is refused", r.status >= 400 && writes(lg).length === 0 && lg.store.length === 0, String(r.status));

// the scheduled cleanup endpoint
const sweep = (headers = {}, method = "POST") => fetch(`${BASE}/api/cron/portfolio-sweep`, { method, headers });
ok("cleanup endpoint: no secret is refused", (await sweep()).status === 401);
ok("cleanup endpoint: a wrong secret is refused", (await sweep({ authorization: "Bearer nope" })).status === 401);
ok("cleanup endpoint: the right word without 'Bearer' is refused", (await sweep({ authorization: "e2e-cron-secret-0123456789" })).status === 401);
await reset();
r = await sweep({ authorization: "Bearer e2e-cron-secret-0123456789" }); t = await r.text();
lg = await log();
ok("cleanup endpoint: the right secret runs it and reports counts", r.status === 200 && /"failed":false/.test(t) && /"publicRemoved":0/.test(t) && !/secret|token|key/i.test(t.replace(/Removed/g, "")), `${r.status} ${t}`);
ok("cleanup endpoint: it listed the buckets and read the picture rows", lg.lists.some((x) => x.bucket === "portfolio-public") && lg.lists.some((x) => x.bucket === "portfolio-private") && lg.rest.some((x) => x.table === "project_media"));
ok("cleanup endpoint: GET works too (host schedulers differ) and is guarded the same way", (await sweep({}, "GET")).status === 401 && (await sweep({ authorization: "Bearer e2e-cron-secret-0123456789" }, "GET")).status === 200);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
