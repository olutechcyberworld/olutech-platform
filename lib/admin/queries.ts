import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTENTION,
  PAGE_SIZE,
  SORT_SPEC,
  buildOrFilter,
  isUuid,
  tabStatuses,
  type EventRow,
  type ListParams,
  type RequestStatus,
} from "@/lib/admin/desk";

/**
 * Every call here runs under the SIGNED-IN admin's own session, never the
 * server key. Row-level security is therefore the second lock: if a page
 * ever forgot its admin check, the database would still return nothing to
 * anyone else.
 */
export type Db = SupabaseClient;

const BUCKET = "request-files";
export const SIGNED_URL_SECONDS = 60;

/** Asks the database whether the caller is the admin. Anything unclear means no. */
export async function isAdmin(db: Pick<Db, "rpc">): Promise<boolean> {
  const { data, error } = await db.rpc("is_admin");
  return !error && data === true;
}

// ---------------------------------------------------------------- overview

export type Overview = {
  total: number;
  byStatus: Record<RequestStatus, number>;
  needsReply: number;
  staleQuotes: number;
};

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

export async function getOverview(db: Pick<Db, "rpc">): Promise<Overview> {
  const { data, error } = await db.rpc("admin_request_overview", {
    p_new_after_hours: ATTENTION.newAfterHours,
    p_quoted_after_days: ATTENTION.quotedAfterDays,
  });
  if (error) throw new Error(`overview_failed:${error.code ?? "unknown"}`);
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) throw new Error("overview_failed:empty");
  return {
    total: n(row.total_count),
    byStatus: {
      new: n(row.new_count),
      reviewing: n(row.reviewing_count),
      quoted: n(row.quoted_count),
      accepted: n(row.accepted_count),
      declined: n(row.declined_count),
      spam: n(row.spam_count),
    },
    needsReply: n(row.needs_reply_count),
    staleQuotes: n(row.stale_quote_count),
  };
}

// -------------------------------------------------------------------- list

export type ListRow = {
  id: string;
  contactName: string;
  contactEmail: string;
  status: RequestStatus;
  createdAt: string;
  lastActivityAt: string;
  emailConfirmed: boolean;
  hasAccount: boolean;
  serviceName: string | null;
  photoCount: number;
};

export type ListResult = { rows: ListRow[]; total: number; outOfRange: boolean };

type Embedded = { name?: unknown } | Array<{ name?: unknown }> | null | undefined;
function embeddedName(v: Embedded): string | null {
  const o = Array.isArray(v) ? v[0] : v;
  return o && typeof o.name === "string" ? o.name : null;
}
function countOf(v: unknown): number {
  const o = Array.isArray(v) ? v[0] : v;
  return o && typeof o === "object" && "count" in o ? n((o as { count: unknown }).count) : 0;
}

export async function listRequests(db: Pick<Db, "from">, params: ListParams, now: Date): Promise<ListResult> {
  let query = db
    .from("requests")
    .select(
      "id, contact_name, contact_email, status, created_at, last_activity_at, email_verified_at, user_id, services(name), request_attachments(count)",
      { count: "exact" },
    );

  const statuses = tabStatuses(params.tab);
  if (statuses) query = query.in("status", [...statuses]);

  const or = buildOrFilter(params.tab, params.q, now);
  if (or) query = query.or(or);

  for (const s of SORT_SPEC[params.sort]) query = query.order(s.column, { ascending: s.ascending });
  query = query.order("id", { ascending: true });

  const from = (params.page - 1) * PAGE_SIZE;
  query = query.range(from, from + PAGE_SIZE - 1);

  const { data, error, count } = await query;
  if (error) {
    // PostgREST refuses a range that starts beyond the last row.
    if (error.code === "PGRST103") return { rows: [], total: 0, outOfRange: true };
    throw new Error(`list_failed:${error.code ?? "unknown"}`);
  }

  const rows = (data ?? []).map((r: Record<string, unknown>): ListRow => ({
    id: String(r.id),
    contactName: String(r.contact_name ?? ""),
    contactEmail: String(r.contact_email ?? ""),
    status: r.status as RequestStatus,
    createdAt: String(r.created_at),
    lastActivityAt: String(r.last_activity_at),
    emailConfirmed: r.email_verified_at != null,
    hasAccount: r.user_id != null,
    serviceName: embeddedName(r.services as Embedded),
    photoCount: countOf(r.request_attachments),
  }));
  return { rows, total: n(count), outOfRange: false };
}

// ------------------------------------------------------------------ detail

export type Attachment = { id: string; fileName: string; mimeType: string | null; sizeBytes: number | null };
export type LogEntry = EventRow & { id: string; actorId: string | null; createdAt: string };

export type RequestDetail = {
  id: string;
  contactName: string;
  contactEmail: string;
  contactWhatsapp: string | null;
  description: string;
  status: RequestStatus;
  source: string | null;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  emailConfirmed: boolean;
  hasAccount: boolean;
  serviceName: string | null;
  inspiredBy: string | null;
  attachments: Attachment[];
  log: LogEntry[];
};

export async function getRequestDetail(db: Pick<Db, "from">, id: string): Promise<RequestDetail | null> {
  if (!isUuid(id)) return null;

  const [reqRes, attRes, logRes] = await Promise.all([
    db
      .from("requests")
      .select(
        "id, contact_name, contact_email, contact_whatsapp, description, status, source, created_at, updated_at, last_activity_at, email_verified_at, user_id, services(name), projects!inspired_by_project_id(title)",
      )
      .eq("id", id)
      .maybeSingle(),
    db
      .from("request_attachments")
      .select("id, file_name, mime_type, size_bytes")
      .eq("request_id", id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    db
      .from("request_events")
      .select("id, kind, actor_id, from_status, to_status, note, created_at")
      .eq("request_id", id)
      .order("seq", { ascending: true }),
  ]);

  if (reqRes.error) throw new Error(`detail_failed:${reqRes.error.code ?? "unknown"}`);
  if (attRes.error) throw new Error(`detail_failed:${attRes.error.code ?? "unknown"}`);
  if (logRes.error) throw new Error(`detail_failed:${logRes.error.code ?? "unknown"}`);
  const r = reqRes.data as Record<string, unknown> | null;
  if (!r) return null;

  const project = r.projects as { title?: unknown } | Array<{ title?: unknown }> | null;
  const p = Array.isArray(project) ? project[0] : project;

  return {
    id: String(r.id),
    contactName: String(r.contact_name ?? ""),
    contactEmail: String(r.contact_email ?? ""),
    contactWhatsapp: typeof r.contact_whatsapp === "string" ? r.contact_whatsapp : null,
    description: String(r.description ?? ""),
    status: r.status as RequestStatus,
    source: typeof r.source === "string" ? r.source : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    lastActivityAt: String(r.last_activity_at),
    emailConfirmed: r.email_verified_at != null,
    hasAccount: r.user_id != null,
    serviceName: embeddedName(r.services as Embedded),
    inspiredBy: p && typeof p.title === "string" ? p.title : null,
    attachments: (attRes.data ?? []).map((a: Record<string, unknown>) => ({
      id: String(a.id),
      fileName: String(a.file_name ?? "image"),
      mimeType: typeof a.mime_type === "string" ? a.mime_type : null,
      sizeBytes: typeof a.size_bytes === "number" ? a.size_bytes : null,
    })),
    log: (logRes.data ?? []).map((e: Record<string, unknown>) => ({
      id: String(e.id),
      kind: e.kind as LogEntry["kind"],
      actorId: typeof e.actor_id === "string" ? e.actor_id : null,
      from_status: (e.from_status ?? null) as RequestStatus | null,
      to_status: (e.to_status ?? null) as RequestStatus | null,
      note: typeof e.note === "string" ? e.note : null,
      createdAt: String(e.created_at),
    })),
  };
}

// ------------------------------------------------------------- attachments

/**
 * A link to one attachment that works for one minute. The attachment must
 * belong to the request named in the address, must not be in the closed
 * holding folder, and the link must point at our own storage origin.
 */
export async function signedAttachmentUrl(
  db: Pick<Db, "from" | "storage">,
  requestId: string,
  fileId: string,
  storageOrigin: string,
): Promise<string | null> {
  if (!isUuid(requestId) || !isUuid(fileId)) return null;

  const { data, error } = await db
    .from("request_attachments")
    .select("storage_path")
    .eq("id", fileId)
    .eq("request_id", requestId)
    .maybeSingle();
  const path = !error && data && typeof data.storage_path === "string" ? data.storage_path : null;
  if (!path || path.startsWith("pending/") || !path.startsWith(`${requestId}/`)) return null;

  const signed = await db.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  const url = signed.data?.signedUrl;
  if (signed.error || !url) return null;
  try {
    return new URL(url).origin === storageOrigin ? url : null;
  } catch {
    return null;
  }
}
