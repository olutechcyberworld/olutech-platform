import Link from "next/link";
import { Suspense } from "react";
import { AdminShell } from "@/app/admin/_components/shell";
import {
  CLIENT_KINDS,
  CLIENT_KIND_LABEL,
  CLIENT_PAGE_SIZE,
  CLIENT_SORTS,
  CLIENT_SORT_LABEL,
  DEFAULT_CLIENT_PARAMS,
  clientHref,
  clientsHref,
  parseClientParams,
  type ClientParams,
} from "@/lib/admin/clients";
import { SEARCH_MAX, formatWhen } from "@/lib/admin/desk";
import { listClients, type ClientList } from "@/lib/admin/client-queries";
import { requireAdmin } from "@/lib/auth/admin";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ClientsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <ClientsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ClientsContent({ searchParams }: { searchParams: SearchParams }) {
  const { db } = await requireAdmin("/admin/clients");
  const params = parseClientParams(await searchParams);

  let list: ClientList | null = null;
  try {
    list = await listClients(db, params);
  } catch (e) {
    console.error("[admin] client directory failed:", e instanceof Error ? e.message : "unknown");
  }

  return (
    <AdminShell>
      <h1 className="text-2xl font-semibold">Clients</h1>
      <p className="mt-1 text-sm text-[#4a5761]">
        A client is a signed-in account or, for people who sent a request without signing in, one guest per email address.
        A guest whose email matches an account is shown under that account.
      </p>

      {!list ? (
        <p role="alert" className="mt-6 rounded-md border border-[#c4554d] bg-[#fbeceb] p-4 text-sm text-[#7a1913]">
          The client list could not be loaded just now. Reload the page; if it keeps happening, check the server log.
        </p>
      ) : (
        <>
          <KindTabs params={params} />
          <Controls params={params} />
          <ResultTable list={list} params={params} />
        </>
      )}
    </AdminShell>
  );
}

function KindTabs({ params }: { params: ClientParams }) {
  return (
    <nav aria-label="Filter by type" className="mt-4">
      <ul className="flex gap-2">
        {CLIENT_KINDS.map((kind) => {
          const current = params.kind === kind;
          return (
            <li key={kind}>
              <Link
                href={clientsHref(params, { kind, page: 1 })}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf] ${
                  current ? "border-[#0e1317] bg-[#0e1317] text-white" : "border-[#9aa6ae] bg-white hover:bg-[#eef1f3]"
                }`}
              >
                {CLIENT_KIND_LABEL[kind]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Controls({ params }: { params: ClientParams }) {
  const field = "min-h-11 rounded-md border border-[#9aa6ae] bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]";
  return (
    <form method="get" action="/admin/clients" className="mt-4 flex flex-wrap items-end gap-3">
      {params.kind !== DEFAULT_CLIENT_PARAMS.kind && <input type="hidden" name="kind" value={params.kind} />}
      <div className="flex flex-col gap-1">
        <label htmlFor="q" className="text-sm font-medium">Search name or email</label>
        <input id="q" name="q" type="search" defaultValue={params.q} maxLength={SEARCH_MAX} autoComplete="off" className={`${field} w-64 max-w-full`} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="sort" className="text-sm font-medium">Sort by</label>
        <select id="sort" name="sort" defaultValue={params.sort} className={field}>
          {CLIENT_SORTS.map((k) => (
            <option key={k} value={k}>{CLIENT_SORT_LABEL[k]}</option>
          ))}
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-md bg-[#0e1317] px-4 text-sm font-medium text-white hover:bg-[#25313a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]">
        Apply
      </button>
      {params.q && (
        <Link href={clientsHref(params, { q: "", page: 1 })} className="min-h-11 content-center text-sm underline underline-offset-4">
          Clear search
        </Link>
      )}
    </form>
  );
}

function ResultTable({ list, params }: { list: ClientList; params: ClientParams }) {
  if (list.rows.length === 0) {
    return params.page > 1 ? (
      <p className="mt-6 text-sm">
        There is nothing on this page. <Link href={clientsHref(params, { page: 1 })} className="underline underline-offset-4">Go to the first page</Link>.
      </p>
    ) : (
      <p className="mt-6 text-sm">No clients match these settings.</p>
    );
  }

  const first = (params.page - 1) * CLIENT_PAGE_SIZE + 1;
  const last = first + list.rows.length - 1;

  return (
    <section className="mt-6">
      <div className="overflow-x-auto rounded-md border border-[#c9d1d6] bg-white">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <caption className="sr-only">Clients</caption>
          <thead className="bg-[#eef1f3] text-xs uppercase tracking-wide text-[#3a464f]">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">Client</th>
              <th scope="col" className="px-3 py-2 font-semibold">Type</th>
              <th scope="col" className="px-3 py-2 font-semibold">Requests</th>
              <th scope="col" className="px-3 py-2 font-semibold">Photos</th>
              <th scope="col" className="px-3 py-2 font-semibold">Last activity</th>
              <th scope="col" className="px-3 py-2 font-semibold">First seen</th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((c) => (
              <tr key={c.key} className="border-t border-[#dde3e7] align-top">
                <td className="px-3 py-3">
                  <Link href={clientHref(c.key)} className="font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
                    {c.name}
                  </Link>
                  {c.email && <div className="break-all text-xs text-[#4a5761]">{c.email}</div>}
                </td>
                <td className="px-3 py-3">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${c.kind === "account" ? "bg-[#e3edfb] text-[#173f7d]" : "bg-[#e7eaed] text-[#3a464f]"}`}>
                    {c.kind === "account" ? "Account" : "Guest"}
                  </span>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {c.requestCount}
                  {c.openCount > 0 && <span className="text-xs text-[#4a5761]"> ({c.openCount} open)</span>}
                </td>
                <td className="px-3 py-3">{c.photoCount}</td>
                <td className="px-3 py-3 whitespace-nowrap">{c.lastActivityAt ? formatWhen(c.lastActivityAt) : ""}</td>
                <td className="px-3 py-3 whitespace-nowrap">{c.firstSeenAt ? formatWhen(c.firstSeenAt) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>Showing {first} to {last} of {list.total}</p>
        <div className="flex gap-2">
          {params.page > 1 ? (
            <Link href={clientsHref(params, { page: params.page - 1 })} rel="prev" className="inline-flex min-h-11 items-center rounded-md border border-[#9aa6ae] bg-white px-4 hover:bg-[#eef1f3]">Previous</Link>
          ) : null}
          {last < list.total ? (
            <Link href={clientsHref(params, { page: params.page + 1 })} rel="next" className="inline-flex min-h-11 items-center rounded-md border border-[#9aa6ae] bg-white px-4 hover:bg-[#eef1f3]">Next</Link>
          ) : null}
        </div>
      </nav>
    </section>
  );
}
