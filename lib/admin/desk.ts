/**
 * Pure logic of the admin request desk: which tab, which sort, which search,
 * which page, and how those become safe query settings. Nothing here touches
 * the network or the database, so every rule is tested on its own.
 *
 * Rule that matters most: values that come from the address bar are never
 * passed on as they are. A sort is looked up in a fixed list, a tab in a
 * fixed list, a page is clamped, and search text is reduced to characters
 * that cannot change the meaning of a database filter.
 */

export const STATUSES = ["new", "reviewing", "quoted", "accepted", "declined", "spam"] as const;
export type RequestStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<RequestStatus, string> = {
  new: "New",
  reviewing: "Reviewing",
  quoted: "Quoted",
  accepted: "Accepted",
  declined: "Declined",
  spam: "Spam",
};

/** Statuses that still need the owner's attention or a reply from the requester. */
export const OPEN_STATUSES: readonly RequestStatus[] = ["new", "reviewing", "quoted"];

export const TAB_KEYS = [
  "open", "attention", "new", "reviewing", "quoted", "accepted", "declined", "spam", "all",
] as const;
export type TabKey = (typeof TAB_KEYS)[number];

export const TAB_LABEL: Record<TabKey, string> = {
  open: "Open",
  attention: "Needs attention",
  new: "New",
  reviewing: "Reviewing",
  quoted: "Quoted",
  accepted: "Accepted",
  declined: "Declined",
  spam: "Spam",
  all: "All",
};

export const SORT_KEYS = ["newest", "oldest", "activity", "name", "status"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_LABEL: Record<SortKey, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  activity: "Recent activity",
  name: "Name, A to Z",
  status: "Status",
};

/** Column names are fixed here; the address bar can only choose a key. */
export const SORT_SPEC: Record<SortKey, ReadonlyArray<{ column: string; ascending: boolean }>> = {
  newest: [{ column: "created_at", ascending: false }],
  oldest: [{ column: "created_at", ascending: true }],
  activity: [{ column: "last_activity_at", ascending: false }],
  name: [{ column: "contact_name", ascending: true }, { column: "created_at", ascending: false }],
  // The status column sorts in the order the statuses were declared (new first).
  status: [{ column: "status", ascending: true }, { column: "created_at", ascending: false }],
};

export const PAGE_SIZE = 25;
export const MAX_PAGE = 10_000;
export const SEARCH_MAX = 60;

/** How long before a request or a quote is flagged. Mirrored in the overview call. */
export const ATTENTION = { newAfterHours: 24, quotedAfterDays: 7 } as const;

export type ListParams = { tab: TabKey; sort: SortKey; q: string; page: number };
export const DEFAULT_PARAMS: ListParams = { tab: "open", sort: "newest", q: "", page: 1 };

type Raw = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/**
 * Keep letters (any language, so names such as Olumide or Adebayo with
 * accents survive), digits, space and @ . + - only. Every character a
 * database filter treats as syntax (comma, brackets, quotes, asterisk,
 * percent, underscore, backslash) is removed.
 */
export function sanitizeSearch(input: string | undefined | null): string {
  if (!input) return "";
  return input
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} @.+-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX)
    .trim();
}

export function parseListParams(raw: Raw): ListParams {
  const tabRaw = first(raw.tab);
  const sortRaw = first(raw.sort);
  const tab = (TAB_KEYS as readonly string[]).includes(tabRaw ?? "") ? (tabRaw as TabKey) : DEFAULT_PARAMS.tab;
  const sort = (SORT_KEYS as readonly string[]).includes(sortRaw ?? "") ? (sortRaw as SortKey) : DEFAULT_PARAMS.sort;
  const pageNum = Number.parseInt(first(raw.page) ?? "", 10);
  const page = Number.isFinite(pageNum) ? Math.min(Math.max(pageNum, 1), MAX_PAGE) : 1;
  return { tab, sort, q: sanitizeSearch(first(raw.q)), page };
}

/** An address for the list with the given changes; settings at their default are left out. */
export function listHref(current: ListParams, change: Partial<ListParams> = {}): string {
  const p = { ...current, ...change };
  const qs = new URLSearchParams();
  if (p.tab !== DEFAULT_PARAMS.tab) qs.set("tab", p.tab);
  if (p.sort !== DEFAULT_PARAMS.sort) qs.set("sort", p.sort);
  if (p.q) qs.set("q", p.q);
  if (p.page > 1) qs.set("page", String(p.page));
  const s = qs.toString();
  return s ? `/admin/requests?${s}` : "/admin/requests";
}

/** Which statuses a tab shows. null means no status filter. */
export function tabStatuses(tab: TabKey): readonly RequestStatus[] | null {
  if (tab === "open") return OPEN_STATUSES;
  if (tab === "all" || tab === "attention") return null;
  return [tab];
}

/** ISO instants without milliseconds, so they are safe inside a filter. */
export function attentionCutoffs(now: Date): { newBefore: string; quotedBefore: string } {
  const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
  return {
    newBefore: iso(new Date(now.getTime() - ATTENTION.newAfterHours * 3_600_000)),
    quotedBefore: iso(new Date(now.getTime() - ATTENTION.quotedAfterDays * 86_400_000)),
  };
}

/**
 * One "or" expression covering the attention tab and the search together.
 * Two separate "or" parameters would also work, but spelling the combined
 * condition out in a single documented expression leaves nothing to chance:
 * (A or B) and (C or D) is written as (A and C) or (A and D) or (B and C) or (B and D).
 * q must already be sanitised.
 */
export function buildOrFilter(tab: TabKey, q: string, now: Date): string | null {
  const search = q ? [`contact_name.ilike.%${q}%`, `contact_email.ilike.%${q}%`] : [];
  if (tab !== "attention") return search.length ? search.join(",") : null;

  const c = attentionCutoffs(now);
  const attention = [
    [`status.eq.new`, `created_at.lt.${c.newBefore}`],
    [`status.eq.quoted`, `last_activity_at.lt.${c.quotedBefore}`],
  ];
  const terms: string[] = [];
  for (const a of attention) {
    if (search.length === 0) terms.push(`and(${a.join(",")})`);
    else for (const s of search) terms.push(`and(${[...a, s].join(",")})`);
  }
  return terms.join(",");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** Same formula as the tracking page, so the owner and the requester quote one code. */
export function referenceOf(id: string): string {
  return `OLU-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

/** A click-to-chat link, only for a number that passes the database's own pattern. */
export function whatsappHref(number: string | null | undefined): string | null {
  if (!number || !/^\+?[0-9]{7,15}$/.test(number)) return null;
  return `https://wa.me/${number.replace("+", "")}`;
}

export function mailtoHref(email: string | null | undefined): string | null {
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  return `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}`;
}

/** Fixed time zone, so the same moment reads the same on the server and for the owner. */
export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(iso));
}

export function formatBytes(n: number | null | undefined): string {
  if (!n || n < 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export type EventRow = {
  kind: "created" | "status_change" | "note";
  from_status: RequestStatus | null;
  to_status: RequestStatus | null;
  note: string | null;
};

/** One line of the logbook, in words. A note's text is returned separately by the page. */
export function eventLine(e: EventRow): string {
  if (e.kind === "created") return "Request received";
  if (e.kind === "status_change" && e.from_status && e.to_status) {
    return `Status changed from ${STATUS_LABEL[e.from_status]} to ${STATUS_LABEL[e.to_status]}`;
  }
  return "Note";
}

/** Flash messages after an action. Only these exact values are ever shown. */
export const FLASH_DONE = { status: "Status saved.", note: "Note added." } as const;
export const FLASH_ERROR = {
  invalid: "That was not saved: check the status and keep the note under 2000 characters.",
  not_found: "That request no longer exists.",
  failed: "That was not saved because of a problem on our side. Try again in a moment.",
} as const;
