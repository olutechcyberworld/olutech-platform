import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, StatusBadge } from "@/app/admin/_components/shell";
import { isClientKey } from "@/lib/admin/clients";
import {
  STATUS_LABEL,
  eventLine,
  formatWhen,
  mailtoHref,
  referenceOf,
  whatsappHref,
} from "@/lib/admin/desk";
import { getClient, getClientActivity, getClientRequests } from "@/lib/admin/client-queries";
import { requireAdmin } from "@/lib/auth/admin";

type Params = Promise<{ key: string }>;

export default function ClientPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <ClientContent params={params} />
    </Suspense>
  );
}

async function ClientContent({ params }: { params: Params }) {
  const { key } = await params;
  const { db } = await requireAdmin(`/admin/clients/${isClientKey(key) ? key : ""}`);
  if (!isClientKey(key)) notFound();

  let client, requests, activity;
  try {
    client = await getClient(db, key);
    if (client) {
      requests = await getClientRequests(db, key);
      activity = await getClientActivity(db, requests.map((r) => r.id));
    }
  } catch (e) {
    console.error("[admin] client page failed:", e instanceof Error ? e.message : "unknown");
    return (
      <AdminShell>
        <p role="alert" className="rounded-md border border-[#c4554d] bg-[#fbeceb] p-4 text-sm text-[#7a1913]">
          This client could not be loaded just now. Reload the page.
        </p>
      </AdminShell>
    );
  }
  if (!client || !requests || !activity) notFound();

  const wa = whatsappHref(client.whatsapp);
  const mail = mailtoHref(client.email);
  const refOf = new Map(requests.map((r) => [r.id, referenceOf(r.id)]));

  return (
    <AdminShell>
      <p className="text-sm">
        <Link href="/admin/clients" className="underline underline-offset-4">Back to clients</Link>
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{client.name}</h1>
        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${client.kind === "account" ? "bg-[#e3edfb] text-[#173f7d]" : "bg-[#e7eaed] text-[#3a464f]"}`}>
          {client.kind === "account" ? "Account" : "Guest"}
        </span>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <section aria-labelledby="reqs-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="reqs-h" className="text-base font-semibold">Requests ({client.requestCount})</h2>
            {requests.length === 0 ? (
              <p className="mt-2 text-sm">This client has not sent a request yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Requests from this client</caption>
                  <thead className="text-xs uppercase tracking-wide text-[#3a464f]">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-semibold">Request</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Service</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Received</th>
                      <th scope="col" className="py-2 font-semibold">Photos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r) => (
                      <tr key={r.id} className="border-t border-[#dde3e7] align-top">
                        <td className="py-3 pr-3">
                          <Link href={`/admin/requests/${r.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
                            {referenceOf(r.id)}
                          </Link>
                          <div className="text-xs text-[#4a5761]">
                            {r.sentSignedIn ? "Sent signed in" : "Sent as a guest"}
                          </div>
                          {!r.emailConfirmed && <div className="text-xs font-medium text-[#7a4b00]">Email not confirmed</div>}
                        </td>
                        <td className="py-3 pr-3">{r.serviceName ?? "Not chosen"}</td>
                        <td className="py-3 pr-3"><StatusBadge status={r.status} label={STATUS_LABEL[r.status]} /></td>
                        <td className="py-3 pr-3 whitespace-nowrap">{formatWhen(r.createdAt)}</td>
                        <td className="py-3">{r.photoCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {client.requestCount > requests.length && (
              <p className="mt-3 text-xs text-[#4a5761]">Showing the latest {requests.length} of {client.requestCount}.</p>
            )}
          </section>

          <section aria-labelledby="act-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="act-h" className="text-base font-semibold">Recent activity</h2>
            {activity.length === 0 ? (
              <p className="mt-2 text-sm">Nothing recorded yet.</p>
            ) : (
              <ol className="mt-3 space-y-3 text-sm">
                {activity.map((e) => (
                  <li key={e.id} className="border-l-2 border-[#c9d1d6] pl-3">
                    <p className="font-medium">
                      {eventLine(e)}{" "}
                      <Link href={`/admin/requests/${e.requestId}`} className="font-mono text-xs underline underline-offset-4">
                        {refOf.get(e.requestId) ?? referenceOf(e.requestId)}
                      </Link>
                    </p>
                    {e.note && <p className="mt-0.5 whitespace-pre-wrap break-words">{e.note}</p>}
                    <p className="text-xs text-[#4a5761]">{formatWhen(e.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="contact-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="contact-h" className="text-base font-semibold">Contact</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="font-medium">Email</dt>
                <dd className="break-all">
                  {client.email ? (mail ? <a href={mail} className="underline underline-offset-4">{client.email}</a> : client.email) : "Not given"}
                </dd>
              </div>
              <div>
                <dt className="font-medium">WhatsApp</dt>
                <dd>
                  {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Open chat with {client.whatsapp}</a> : "Not given"}
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="sum-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="sum-h" className="text-base font-semibold">Summary</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="font-medium">Requests</dt>
              <dd>{client.requestCount} ({client.openCount} open)</dd>
              <dt className="font-medium">Photos</dt>
              <dd>{client.photoCount}</dd>
              <dt className="font-medium">First seen</dt>
              <dd>{client.firstSeenAt ? formatWhen(client.firstSeenAt) : "Unknown"}</dd>
              <dt className="font-medium">Last activity</dt>
              <dd>{client.lastActivityAt ? formatWhen(client.lastActivityAt) : "Unknown"}</dd>
            </dl>
            {client.kind === "account" && (
              <p className="mt-3 text-xs text-[#4a5761]">
                Requests sent as a guest with this account&apos;s email address are grouped here too. They are only grouped for
                your view; nothing is attached to the account, and the email may not be confirmed.
              </p>
            )}
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
