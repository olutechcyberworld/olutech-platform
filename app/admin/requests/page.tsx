import Link from "next/link";
import { Suspense } from "react";
import { AdminShell, StatusBadge } from "@/app/admin/_components/shell";
import {
  PAGE_SIZE,
  SORT_KEYS,
  SORT_LABEL,
  STATUS_LABEL,
  TAB_KEYS,
  TAB_LABEL,
  ATTENTION,
  DEFAULT_PARAMS,
  SEARCH_MAX,
  formatWhen,
  listHref,
  parseListParams,
  referenceOf,
  type ListParams,
  type TabKey,
} from "@/lib/admin/desk";
import { getOverview, listRequests, type ListResult, type Overview } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/admin";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function RequestsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <RequestsContent searchParams={searchParams} />
    </Suspense>
  );
}

function tabCount(tab: TabKey, o: Overview): number {
  switch (tab) {
    case "open": return o.byStatus.new + o.byStatus.reviewing + o.byStatus.quoted;
    case "attention": return o.needsReply + o.staleQuotes;
    case "all": return o.total;
    default: return o.byStatus[tab];
  }
}

async function RequestsContent({ searchParams }: { searchParams: SearchParams }) {
  // The admin check comes first, and it also makes this render per request.
  const { db } = await requireAdmin("/admin/requests");
  const params = parseListParams(await searchParams);
  const now = new Date();

  let list: ListResult | null = null;
  let overview: Overview | null = null;
  try {
    [list, overview] = await Promise.all([listRequests(db, params, now), getOverview(db)]);
  } catch (e) {
    console.error("[admin] request desk failed:", e instanceof Error ? e.message : "unknown");
  }

  return (
    <AdminShell>
      <h1 className="text-2xl font-semibold">Requests</h1>

      {!list || !overview ? (
        <p role="alert" className="mt-6 rounded-md border border-[#c4554d] bg-[#fbeceb] p-4 text-sm text-[#7a1913]">
          The request list could not be loaded just now. Reload the page; if it keeps happening, check the server log.
        </p>
      ) : (
        <>
          <AttentionStrip overview={overview} params={params} />
          <Tabs params={params} overview={overview} />
          <Controls params={params} />
          <ResultTable list={list} params={params} />
        </>
      )}
    </AdminShell>
  );
}

function AttentionStrip({ overview, params }: { overview: Overview; params: ListParams }) {
  const total = overview.needsReply + overview.staleQuotes;
  return (
    <section aria-label="Needs attention" className="mt-4 rounded-md border border-[#c9d1d6] bg-white p-4 text-sm">
      {total === 0 ? (
        <p>Nothing needs attention right now.</p>
      ) : (
        <p>
          <Link href={listHref(params, { tab: "attention", page: 1 })} className="font-semibold underline underline-offset-4">
            {total} {total === 1 ? "request needs" : "requests need"} attention
          </Link>
          {": "}
          {overview.needsReply} new for more than {ATTENTION.newAfterHours} hours, {overview.staleQuotes} quoted with no
          activity for {ATTENTION.quotedAfterDays} days.
        </p>
      )}
    </section>
  );
}

function Tabs({ params, overview }: { params: ListParams; overview: Overview }) {
  return (
    <nav aria-label="Filter by status" className="mt-4 overflow-x-auto">
      <ul className="flex min-w-max gap-2">
        {TAB_KEYS.map((tab) => {
          const current = params.tab === tab;
          return (
            <li key={tab}>
              <Link
                href={listHref(params, { tab, page: 1 })}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf] ${
                  current ? "border-[#0e1317] bg-[#0e1317] text-white" : "border-[#9aa6ae] bg-white hover:bg-[#eef1f3]"
                }`}
              >
                {TAB_LABEL[tab]}
                <span className={`text-xs ${current ? "text-[#dfe5e9]" : "text-[#4a5761]"}`}>{tabCount(tab, overview)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Controls({ params }: { params: ListParams }) {
  const field = "min-h-11 rounded-md border border-[#9aa6ae] bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]";
  return (
    <form method="get" action="/admin/requests" className="mt-4 flex flex-wrap items-end gap-3">
      {params.tab !== DEFAULT_PARAMS.tab && <input type="hidden" name="tab" value={params.tab} />}
      <div className="flex flex-col gap-1">
        <label htmlFor="q" className="text-sm font-medium">Search name or email</label>
        <input id="q" name="q" type="search" defaultValue={params.q} maxLength={SEARCH_MAX} autoComplete="off" className={`${field} w-64 max-w-full`} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="sort" className="text-sm font-medium">Sort by</label>
        <select id="sort" name="sort" defaultValue={params.sort} className={field}>
          {SORT_KEYS.map((k) => (
            <option key={k} value={k}>{SORT_LABEL[k]}</option>
          ))}
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-md bg-[#0e1317] px-4 text-sm font-medium text-white hover:bg-[#25313a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]">
        Apply
      </button>
      {params.q && (
        <Link href={listHref(params, { q: "", page: 1 })} className="min-h-11 content-center text-sm underline underline-offset-4">
          Clear search
        </Link>
      )}
    </form>
  );
}

function ResultTable({ list, params }: { list: ListResult; params: ListParams }) {
  if (list.outOfRange) {
    return (
      <p className="mt-6 text-sm">
        There is nothing on this page. <Link href={listHref(params, { page: 1 })} className="underline underline-offset-4">Go to the first page</Link>.
      </p>
    );
  }
  if (list.rows.length === 0) {
    return <p className="mt-6 text-sm">No requests match these settings.</p>;
  }

  const first = (params.page - 1) * PAGE_SIZE + 1;
  const last = first + list.rows.length - 1;
  const hasPrev = params.page > 1;
  const hasNext = last < list.total;

  return (
    <section className="mt-6">
      <div className="overflow-x-auto rounded-md border border-[#c9d1d6] bg-white">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <caption className="sr-only">Requests</caption>
          <thead className="bg-[#eef1f3] text-xs uppercase tracking-wide text-[#3a464f]">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">Request</th>
              <th scope="col" className="px-3 py-2 font-semibold">Service</th>
              <th scope="col" className="px-3 py-2 font-semibold">Status</th>
              <th scope="col" className="px-3 py-2 font-semibold">Received</th>
              <th scope="col" className="px-3 py-2 font-semibold">Last activity</th>
              <th scope="col" className="px-3 py-2 font-semibold">Photos</th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((r) => (
              <tr key={r.id} className="border-t border-[#dde3e7] align-top">
                <td className="px-3 py-3">
                  <Link href={`/admin/requests/${r.id}`} className="font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
                    {r.contactName}
                  </Link>
                  <div className="text-xs text-[#4a5761]">{r.contactEmail}</div>
                  <div className="font-mono text-xs text-[#4a5761]">{referenceOf(r.id)}</div>
                  {!r.emailConfirmed && <div className="text-xs font-medium text-[#7a4b00]">Email not confirmed</div>}
                </td>
                <td className="px-3 py-3">{r.serviceName ?? "Not chosen"}</td>
                <td className="px-3 py-3"><StatusBadge status={r.status} label={STATUS_LABEL[r.status]} /></td>
                <td className="px-3 py-3 whitespace-nowrap">{formatWhen(r.createdAt)}</td>
                <td className="px-3 py-3 whitespace-nowrap">{formatWhen(r.lastActivityAt)}</td>
                <td className="px-3 py-3">{r.photoCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>Showing {first} to {last} of {list.total}</p>
        <div className="flex gap-2">
          {hasPrev ? (
            <Link href={listHref(params, { page: params.page - 1 })} rel="prev" className="inline-flex min-h-11 items-center rounded-md border border-[#9aa6ae] bg-white px-4 hover:bg-[#eef1f3]">Previous</Link>
          ) : null}
          {hasNext ? (
            <Link href={listHref(params, { page: params.page + 1 })} rel="next" className="inline-flex min-h-11 items-center rounded-md border border-[#9aa6ae] bg-white px-4 hover:bg-[#eef1f3]">Next</Link>
          ) : null}
        </div>
      </nav>
    </section>
  );
}
