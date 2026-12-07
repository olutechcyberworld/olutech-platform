import "server-only";
import { isClientKey, CLIENT_PAGE_SIZE, type ClientParams } from "@/lib/admin/clients";
import { isUuid, type EventRow, type RequestStatus } from "@/lib/admin/desk";
import type { Db } from "@/lib/admin/queries";

/**
 * Everything here asks the database's admin functions (migration 0009) under
 * the signed-in admin's own session. Who counts as one client is decided
 * there, in one place; this file only asks and maps the answer.
 */

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const s = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export type ClientRow = {
  key: string;
  kind: "account" | "guest";
  userId: string | null;
  name: string;
  email: string | null;
  whatsapp: string | null;
  requestCount: number;
  openCount: number;
  photoCount: number;
  lastActivityAt: string | null;
  firstSeenAt: string | null;
  total: number;
};

function mapClient(r: Record<string, unknown>): ClientRow {
  return {
    key: String(r.client_key),
    kind: r.kind === "guest" ? "guest" : "account",
    userId: s(r.user_id),
    name: s(r.display_name) ?? "(no name)",
    email: s(r.email),
    whatsapp: s(r.whatsapp),
    requestCount: n(r.request_count),
    openCount: n(r.open_count),
    photoCount: n(r.photo_count),
    lastActivityAt: s(r.last_activity_at),
    firstSeenAt: s(r.first_seen_at),
    total: n(r.total_count),
  };
}

export type ClientList = { rows: ClientRow[]; total: number };

export async function listClients(db: Pick<Db, "rpc">, params: ClientParams): Promise<ClientList> {
  const { data, error } = await db.rpc("admin_client_directory", {
    p_search: params.q || null,
    p_kind: params.kind,
    p_sort: params.sort,
    p_limit: CLIENT_PAGE_SIZE,
    p_offset: (params.page - 1) * CLIENT_PAGE_SIZE,
    p_key: null,
  });
  if (error) throw new Error(`clients_failed:${error.code ?? "unknown"}`);
  const rows = (Array.isArray(data) ? data : []).map(mapClient);
  return { rows, total: rows[0]?.total ?? 0 };
}

export async function getClient(db: Pick<Db, "rpc">, key: string): Promise<ClientRow | null> {
  if (!isClientKey(key)) return null;
  const { data, error } = await db.rpc("admin_client_directory", {
    p_search: null,
    p_kind: "all",
    p_sort: "activity",
    p_limit: 1,
    p_offset: 0,
    p_key: key,
  });
  if (error) throw new Error(`client_failed:${error.code ?? "unknown"}`);
  const row = Array.isArray(data) ? data[0] : null;
  return row ? mapClient(row as Record<string, unknown>) : null;
}

export type ClientRequest = {
  id: string;
  status: RequestStatus;
  contactName: string;
  contactEmail: string;
  serviceName: string | null;
  createdAt: string;
  lastActivityAt: string;
  photoCount: number;
  emailConfirmed: boolean;
  sentSignedIn: boolean;
};

export async function getClientRequests(db: Pick<Db, "rpc">, key: string): Promise<ClientRequest[]> {
  if (!isClientKey(key)) return [];
  const { data, error } = await db.rpc("admin_client_requests", { p_key: key });
  if (error) throw new Error(`client_requests_failed:${error.code ?? "unknown"}`);
  return (Array.isArray(data) ? data : []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    status: r.status as RequestStatus,
    contactName: String(r.contact_name ?? ""),
    contactEmail: String(r.contact_email ?? ""),
    serviceName: s(r.service_name),
    createdAt: String(r.created_at),
    lastActivityAt: String(r.last_activity_at),
    photoCount: n(r.photo_count),
    emailConfirmed: r.email_confirmed === true,
    sentSignedIn: r.sent_signed_in === true,
  }));
}

export type ActivityRow = EventRow & { id: string; requestId: string; createdAt: string };

/** The latest logbook rows across a client's requests, newest first. */
export async function getClientActivity(db: Pick<Db, "from">, requestIds: string[], limit = 40): Promise<ActivityRow[]> {
  const ids = requestIds.filter(isUuid).slice(0, 200);
  if (ids.length === 0) return [];
  const { data, error } = await db
    .from("request_events")
    .select("id, request_id, kind, from_status, to_status, note, created_at")
    .in("request_id", ids)
    .order("created_at", { ascending: false })
    .order("seq", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`activity_failed:${error.code ?? "unknown"}`);
  return (data ?? []).map((e: Record<string, unknown>) => ({
    id: String(e.id),
    requestId: String(e.request_id),
    kind: e.kind as ActivityRow["kind"],
    from_status: (e.from_status ?? null) as RequestStatus | null,
    to_status: (e.to_status ?? null) as RequestStatus | null,
    note: s(e.note),
    createdAt: String(e.created_at),
  }));
}

/** Which client a request belongs to, so its page can link to the client panel. */
export async function getRequestClientKey(db: Pick<Db, "rpc">, requestId: string): Promise<string | null> {
  if (!isUuid(requestId)) return null;
  const { data, error } = await db.rpc("admin_request_client_key", { p_request_id: requestId });
  return !error && isClientKey(data) ? data : null;
}
