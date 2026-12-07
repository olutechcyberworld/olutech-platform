// A tiny fake of the Supabase endpoints the admin desk uses. Test use only.
import http from "node:http";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const R1 = "0f8fad5b-d9cb-469f-a165-70867728950e";
const A1 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ACCOUNT_KEY = "dddddddd-0000-4000-8000-000000000003";
const GUEST_KEY = "guest-ab12cd34ab12cd34ab12cd34ab12cd34";
const clientRows = [
  { client_key: ACCOUNT_KEY, kind: "account", user_id: ACCOUNT_KEY, display_name: "Ada <b>Obi</b>", email: "ada@example.com", whatsapp: "+2348011111111", request_count: 2, open_count: 1, photo_count: 3, last_activity_at: "2026-12-03T09:00:00Z", first_seen_at: "2026-11-01T09:00:00Z", total_count: 2 },
  { client_key: GUEST_KEY, kind: "guest", user_id: null, display_name: "Walk In", email: "walkin@example.com", whatsapp: null, request_count: 1, open_count: 0, photo_count: 0, last_activity_at: "2026-12-01T09:00:00Z", first_seen_at: "2026-12-01T09:00:00Z", total_count: 2 },
];
const log = { rest: [], rpc: [], sign: [] };
const subOf = (req) => {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).sub; } catch { return null; }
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
  if (p === "/__reset") { log.rest = []; log.rpc = []; log.sign = []; return send(res, 200, {}); }
  if (p === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [] });
  if (p === "/auth/v1/user") {
    const sub = subOf(req); if (!sub) return send(res, 401, { msg: "no" });
    return send(res, 200, { id: sub, aud: "authenticated", role: "authenticated", email: sub === ADMIN ? "admin@x.test" : "client@x.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const name = p.split("/").pop(); const sub = subOf(req);
    log.rpc.push({ name, sub, body: body ? JSON.parse(body) : null });
    if (name === "is_admin") return send(res, 200, sub === ADMIN);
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
    log.rest.push({ table, sub, query: decodeURIComponent(url.search) });
    if (sub !== ADMIN) return send(res, 200, []);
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
    return send(res, 404, {});
  }
  if (p.startsWith("/storage/v1/object/sign/request-files/")) {
    log.sign.push({ path: decodeURIComponent(p.replace("/storage/v1/object/sign/request-files/", "")), sub: subOf(req), body });
    return send(res, 200, { signedURL: `/object/sign/request-files/${p.split("/request-files/")[1]}?token=abc` });
  }
  send(res, 404, { path: p });
}).listen(54399, "127.0.0.1", () => console.log("mock up"));
