// A tiny fake of the Supabase endpoints the admin desk uses. Test use only.
import http from "node:http";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
// A second admin who already has a confirmed authenticator, and a contributor.
const ADMIN2 = "aaaaaaaa-0000-4000-8000-000000000009", CONTRIB = "bbbbbbbb-0000-4000-8000-000000000002";
const FACTOR = "f0f0f0f0-0000-4000-8000-000000000001";
const R1 = "0f8fad5b-d9cb-469f-a165-70867728950e";
const A1 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ACCOUNT_KEY = "dddddddd-0000-4000-8000-000000000003";
const GUEST_KEY = "guest-ab12cd34ab12cd34ab12cd34ab12cd34";
const clientRows = [
  { client_key: ACCOUNT_KEY, kind: "account", user_id: ACCOUNT_KEY, display_name: "Ada <b>Obi</b>", email: "ada@example.com", whatsapp: "+2348011111111", request_count: 2, open_count: 1, photo_count: 3, last_activity_at: "2026-12-03T09:00:00Z", first_seen_at: "2026-11-01T09:00:00Z", total_count: 2 },
  { client_key: GUEST_KEY, kind: "guest", user_id: null, display_name: "Walk In", email: "walkin@example.com", whatsapp: null, request_count: 1, open_count: 0, photo_count: 0, last_activity_at: "2026-12-01T09:00:00Z", first_seen_at: "2026-12-01T09:00:00Z", total_count: 2 },
];
const P1 = "5a1f7d2c-1111-4aaa-8bbb-000000000001", P2 = "5a1f7d2c-2222-4aaa-8bbb-000000000002", SV1 = "5a1f7d2c-3333-4aaa-8bbb-000000000003";
const V1 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a1", M1 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a2", M2 = "6b2e8e3d-0000-4ccc-9ddd-0000000000a3";
const P1ROW = { id: P1, slug: "smart-meter", title: "Smart <b>meter</b>", problem_summary: "Needed accuracy.", outcome_summary: "Reads energy use.", tags: ["ESP32", "IoT"], service_id: SV1, consent_basis: "own_work", consent_note: null, is_published: false, updated_at: "2026-12-05T09:00:00Z", created_at: "2026-12-01T09:00:00Z", slug_: "x" };
const P2ROW = { ...P1ROW, id: P2, slug: "empty-one", title: "Empty one", tags: [], service_id: null, is_published: true, consent_basis: "legacy_client_permission", consent_note: "WhatsApp, 3 Dec 2026" };
const M3 = "6b2e8e3d-0000-4ccc-9ddd-0000000000b1";
const MEDIA2 = [{ id: M3, kind: "image", public_path: `${P2}/${M3}.webp`, video_url: null, caption: "Published picture", alt_text: null, sort_order: 1 }];
const MEDIA1 = [
  { id: V1, kind: "video", public_path: `${P1}/${V1}.webp`, video_url: "https://youtu.be/dQw4w9WgXcQ", caption: "Demo <i>clip</i>", alt_text: null, sort_order: 1 },
  { id: M1, kind: "image", public_path: `${P1}/${M1}.webp`, video_url: null, caption: "Front view", alt_text: "Front of the meter", sort_order: 2 },
  { id: M2, kind: "diagram", public_path: `${P1}/${M2}.webp`, video_url: null, caption: null, alt_text: null, sort_order: 3 },
];
let seq = 0;
const log = { rest: [], rpc: [], sign: [], store: [], lists: [] };
const subOf = (req) => {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).sub; } catch { return null; }
};
const aalOf = (req) => {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).aal ?? null; } catch { return null; }
};
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const detail = { id: R1, contact_name: "Ada <b>Bold</b>", contact_email: "ada@example.com", contact_whatsapp: "+2348012345678", description: "Need a smart meter.\nLine two <script>alert(1)</script>", status: "quoted", source: "request-page", created_at: "2026-12-01T09:00:00Z", updated_at: "2026-12-02T09:00:00Z", last_activity_at: "2026-12-03T09:00:00Z", email_verified_at: "2026-12-01T10:00:00Z", user_id: null, services: { name: "Firmware" }, projects: { title: "Smart energy meter" } };
const listRow = { id: R1, contact_name: "Ada <b>Bold</b>", contact_email: "ada@example.com", status: "quoted", created_at: "2026-12-01T09:00:00Z", last_activity_at: "2026-12-03T09:00:00Z", email_verified_at: null, user_id: null, services: { name: "Firmware" }, request_attachments: [{ count: 1 }] };
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  let body = ""; for await (const c of req) body += c;
  if (p === "/__log") { return send(res, 200, log); }
  if (p === "/__reset") { log.rest = []; log.rpc = []; log.sign = []; log.store = []; log.lists = []; return send(res, 200, {}); }
  if (p === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [] });
  if (p === "/auth/v1/user") {
    const sub = subOf(req); if (!sub) return send(res, 401, { msg: "no" });
    return send(res, 200, { id: sub, aud: "authenticated", role: "authenticated", email: sub === ADMIN ? "admin@x.test" : "client@x.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z", factors: sub === ADMIN2 ? [{ id: FACTOR, friendly_name: "Phone", factor_type: "totp", status: "verified", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }] : [] });
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const name = p.split("/").pop(); const sub = subOf(req);
    log.rpc.push({ name, sub, body: body ? JSON.parse(body) : null });
    // Like the real function after migration 0010: the admin role AND a second-factor session (aal2).
    if (name === "is_admin") return send(res, 200, (sub === ADMIN || sub === ADMIN2) && aalOf(req) === "aal2");
    if (name === "retention_candidates") return send(res, 200, [
      { request_id: "11111111-1111-4111-8111-111111111111", contact_email: "someone@x.test", contact_name: "Someone", status: "new", created_at: "2026-12-01T00:00:00Z", notified_at: null },
      { request_id: "22222222-2222-4222-8222-222222222222", contact_email: "spam@x.test", contact_name: "Spammer", status: "spam", created_at: "2026-12-01T00:00:00Z", notified_at: null },
    ]);
    if (name === "retention_mark_notified" || name === "retention_delete_request") return send(res, 200, name === "retention_mark_notified" ? true : []);
    if (name === "admin_request_overview") return send(res, 200, [{ total_count: 8, new_count: 1, reviewing_count: 2, quoted_count: 2, accepted_count: 1, declined_count: 1, spam_count: 1, needs_reply_count: 1, stale_quote_count: 1 }]);
    if (name === "admin_client_directory") {
      const a = body ? JSON.parse(body) : {};
      if (sub !== ADMIN) return send(res, 400, { message: "Admin only", code: "P0001" });
      if (a.p_key) return send(res, 200, clientRows.filter((c) => c.client_key === a.p_key));
      if (a.p_offset >= 100) return send(res, 200, []);
      return send(res, 200, clientRows);
    }
    if (name === "admin_client_requests") {
      return send(res, 200, [
        { id: R1, status: "quoted", contact_name: "Ada <b>Obi</b>", contact_email: "ada@example.com", service_name: "Firmware", created_at: "2026-12-01T09:00:00Z", last_activity_at: "2026-12-03T09:00:00Z", photo_count: 1, email_confirmed: true, sent_signed_in: true },
        { id: "11111111-1111-4111-8111-111111111111", status: "new", contact_name: "Ada G", contact_email: "ADA@example.com", service_name: null, created_at: "2026-12-04T09:00:00Z", last_activity_at: "2026-12-04T09:00:00Z", photo_count: 0, email_confirmed: false, sent_signed_in: false },
      ]);
    }
    if (name === "admin_request_client_key") return send(res, 200, ACCOUNT_KEY);
    if (name === "set_request_status" || name === "add_request_note") return sub === ADMIN ? send(res, 204) : send(res, 400, { message: "Admin only", code: "P0001" });
    return send(res, 404, {});
  }
  if (p.startsWith("/rest/v1/")) {
    const table = p.split("/").pop(); const sub = subOf(req);
    log.rest.push({ seq: ++seq, table, sub, method: req.method, body: body ? (() => { try { return JSON.parse(body); } catch { return body; } })() : null, query: decodeURIComponent(url.search) });
    if (table === "profiles") {
      const role = sub === ADMIN || sub === ADMIN2 ? "admin" : sub === CONTRIB ? "contributor" : "client";
      return (req.headers.accept || "").includes("pgrst.object") ? send(res, 200, { role }) : send(res, 200, [{ role }]);
    }
    if (sub !== ADMIN) {
      // Like the real public policy: anyone can read the media of a PUBLISHED project (P2). Writes change nothing.
      if (table === "project_media" && req.method === "GET" && url.searchParams.get("project_id") === `eq.${P2}`) {
        const asObj = (req.headers.accept || "").includes("pgrst.object");
        const hit = url.searchParams.get("id") ? MEDIA2.filter((m) => `eq.${m.id}` === url.searchParams.get("id")) : MEDIA2;
        return asObj ? (hit.length ? send(res, 200, hit[0]) : send(res, 406, { code: "PGRST116", message: "none" })) : send(res, 200, hit);
      }
      if (table === "projects" && req.method === "GET" && url.searchParams.get("id") === `eq.${P2}`) {
        const asObj2 = (req.headers.accept || "").includes("pgrst.object");
        return asObj2 ? send(res, 200, P2ROW) : send(res, 200, [P2ROW]);
      }
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 204);
      return send(res, 200, []);
    }
    const idEq = url.searchParams.get("id");
    const reqEq = url.searchParams.get("request_id");
    const asObject = (req.headers.accept || "").includes("pgrst.object");
    const out = (arr) => asObject ? (arr.length ? send(res, 200, arr[0]) : send(res, 406, { code: "PGRST116", message: "none" })) : send(res, 200, arr);
    if (table === "requests") {
      if (idEq) return out(idEq === `eq.${R1}` ? [detail] : []);
      if (Number(url.searchParams.get("offset") || 0) >= 100) return send(res, 416, { code: "PGRST103", message: "Requested range not satisfiable" });
      return send(res, 200, [listRow], { "content-range": "0-0/1" });
    }
    if (table === "request_attachments") {
      if (idEq) return out(idEq === `eq.${A1}` && reqEq === `eq.${R1}` ? [{ storage_path: `${R1}/aaaa.webp` }] : []);
      return send(res, 200, reqEq === `eq.${R1}` ? [{ id: A1, file_name: "meter.webp", mime_type: "image/webp", size_bytes: 71598 }] : []);
    }
    if (table === "request_events") return send(res, 200, [
      { id: "e1", kind: "created", actor_id: null, from_status: null, to_status: "new", note: null, created_at: "2026-12-01T09:00:00Z" },
      { id: "e2", kind: "status_change", actor_id: ADMIN, from_status: "new", to_status: "quoted", note: null, created_at: "2026-12-02T09:00:00Z" },
      { id: "e3", kind: "note", actor_id: ADMIN, from_status: null, to_status: null, note: "Sent quote <i>80,000</i>", created_at: "2026-12-02T09:00:01Z" }]);
    if (table === "services") return send(res, 200, [{ id: SV1, name: "Firmware <i>build</i>" }]);
    if (table === "projects") {
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 204);
      if (idEq) return out(idEq === `eq.${P1}` ? [P1ROW] : idEq === `eq.${P2}` ? [P2ROW] : []);
      return send(res, 200, [{ ...P1ROW, project_media: [{ count: 3 }] }, { ...P2ROW, project_media: [{ count: 0 }] }]);
    }
    if (table === "project_media") {
      const pid = url.searchParams.get("project_id");
      if (req.method === "HEAD") return send(res, 200, undefined, { "content-range": `*/${pid === `eq.${P1}` ? 3 : 0}` });
      if (req.method !== "GET") return send(res, req.method === "POST" ? 201 : 204);
      const rows = pid === `eq.${P1}` ? MEDIA1 : pid === `eq.${P2}` ? MEDIA2 : [];
      if (idEq) return out(rows.filter((m) => `eq.${m.id}` === idEq));
      if (url.searchParams.get("kind") === "eq.video") return out(rows.filter((m) => m.kind === "video"));
      return send(res, 200, rows);
    }
    if (table === "project_media_originals") return send(res, req.method === "GET" ? 200 : 204, req.method === "GET" ? [] : undefined);
    return send(res, 404, {});
  }
  if (p.startsWith("/storage/v1/object/sign/request-files/")) {
    log.sign.push({ path: decodeURIComponent(p.replace("/storage/v1/object/sign/request-files/", "")), sub: subOf(req), body });
    return send(res, 200, { signedURL: `/object/sign/request-files/${p.split("/request-files/")[1]}?token=abc` });
  }
  if (req.method === "POST" && /^\/storage\/v1\/object\/list\/portfolio-(private|public)$/.test(p)) {
    const bucket = p.split("/").pop(); const prefix = (body ? JSON.parse(body) : {}).prefix ?? "";
    log.lists.push({ bucket, prefix, sub: subOf(req) });
    const files = bucket === "portfolio-public" && prefix === P2 ? [{ name: "stray.webp", id: "s1", created_at: "2026-12-01T00:00:00Z" }]
      : bucket === "portfolio-private" && prefix === P1 ? [{ name: `${M1}.webp`, id: "m1", created_at: "2026-12-01T00:00:00Z" }] : [];
    return send(res, 200, files);
  }
  if (p.startsWith("/storage/v1/object/sign/portfolio-private/")) {
    log.sign.push({ path: decodeURIComponent(p.replace("/storage/v1/object/sign/portfolio-private/", "")), sub: subOf(req), body, bucket: "portfolio-private" });
    return send(res, 200, { signedURL: `/object/sign/portfolio-private/${p.split("/portfolio-private/")[1]}?token=abc` });
  }
  if (req.method === "DELETE" && /^\/storage\/v1\/object\/portfolio-(private|public)$/.test(p)) {
    log.store.push({ seq: ++seq, op: "remove", bucket: p.split("/").pop(), body: body ? JSON.parse(body) : null, sub: subOf(req) });
    return send(res, 200, []);
  }
  send(res, 404, { path: p });
}).listen(54399, "127.0.0.1", () => console.log("mock up"));
