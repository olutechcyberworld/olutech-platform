/**
 * Pure logic of the client directory: kind, sort, search, page and the
 * client key. As on the request desk, nothing from the address bar is passed
 * on as typed: kind and sort come from fixed lists, the page is clamped,
 * search text is reduced to safe characters, and a client key must match the
 * exact two shapes the database issues.
 */
import { MAX_PAGE, sanitizeSearch } from "@/lib/admin/desk";

export const CLIENT_KINDS = ["all", "account", "guest"] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];
export const CLIENT_KIND_LABEL: Record<ClientKind, string> = {
  all: "All",
  account: "Accounts",
  guest: "Guests",
};

export const CLIENT_SORTS = ["activity", "newest", "oldest", "name", "requests"] as const;
export type ClientSort = (typeof CLIENT_SORTS)[number];
export const CLIENT_SORT_LABEL: Record<ClientSort, string> = {
  activity: "Recent activity",
  newest: "Newest client",
  oldest: "Oldest client",
  name: "Name, A to Z",
  requests: "Most requests",
};

export const CLIENT_PAGE_SIZE = 25;

export type ClientParams = { kind: ClientKind; sort: ClientSort; q: string; page: number };
export const DEFAULT_CLIENT_PARAMS: ClientParams = { kind: "all", sort: "activity", q: "", page: 1 };

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseClientParams(raw: Raw): ClientParams {
  const kindRaw = first(raw.kind) ?? "";
  const sortRaw = first(raw.sort) ?? "";
  const kind = (CLIENT_KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as ClientKind) : DEFAULT_CLIENT_PARAMS.kind;
  const sort = (CLIENT_SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as ClientSort) : DEFAULT_CLIENT_PARAMS.sort;
  const pageNum = Number.parseInt(first(raw.page) ?? "", 10);
  const page = Number.isFinite(pageNum) ? Math.min(Math.max(pageNum, 1), MAX_PAGE) : 1;
  return { kind, sort, q: sanitizeSearch(first(raw.q)), page };
}

export function clientsHref(current: ClientParams, change: Partial<ClientParams> = {}): string {
  const p = { ...current, ...change };
  const qs = new URLSearchParams();
  if (p.kind !== DEFAULT_CLIENT_PARAMS.kind) qs.set("kind", p.kind);
  if (p.sort !== DEFAULT_CLIENT_PARAMS.sort) qs.set("sort", p.sort);
  if (p.q) qs.set("q", p.q);
  if (p.page > 1) qs.set("page", String(p.page));
  const s = qs.toString();
  return s ? `/admin/clients?${s}` : "/admin/clients";
}

/** An account's id, or "guest-" and 32 hex characters. Nothing else is accepted. */
const CLIENT_KEY =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|guest-[0-9a-f]{32})$/;
export function isClientKey(v: unknown): v is string {
  return typeof v === "string" && CLIENT_KEY.test(v);
}

export function clientHref(key: string): string {
  return `/admin/clients/${key}`;
}
