import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, StatusBadge } from "@/app/admin/_components/shell";
import { addNote, changeStatus } from "@/app/admin/requests/[id]/actions";
import {
  FLASH_DONE,
  FLASH_ERROR,
  STATUSES,
  STATUS_LABEL,
  eventLine,
  formatBytes,
  formatWhen,
  isUuid,
  mailtoHref,
  referenceOf,
  whatsappHref,
} from "@/lib/admin/desk";
import { clientHref } from "@/lib/admin/clients";
import { getRequestClientKey } from "@/lib/admin/client-queries";
import { getRequestDetail } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/admin";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function RequestPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <RequestContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const field = "w-full rounded-md border border-[#9aa6ae] bg-white px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]";
const primary = "min-h-11 rounded-md bg-[#0e1317] px-4 text-sm font-medium text-white hover:bg-[#25313a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]";

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function RequestContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/requests/${isUuid(id) ? id : ""}`);
  if (!isUuid(id)) notFound();

  let detail;
  let clientKey: string | null = null;
  try {
    [detail, clientKey] = await Promise.all([getRequestDetail(db, id), getRequestClientKey(db, id)]);
  } catch (e) {
    console.error("[admin] request page failed:", e instanceof Error ? e.message : "unknown");
    return (
      <AdminShell>
        <p role="alert" className="rounded-md border border-[#c4554d] bg-[#fbeceb] p-4 text-sm text-[#7a1913]">
          This request could not be loaded just now. Reload the page.
        </p>
      </AdminShell>
    );
  }
  if (!detail) notFound();

  const sp = await searchParams;
  const doneKey = one(sp.done);
  const errorKey = one(sp.error);
  const done = doneKey && doneKey in FLASH_DONE ? FLASH_DONE[doneKey as keyof typeof FLASH_DONE] : null;
  const failure = errorKey && errorKey in FLASH_ERROR ? FLASH_ERROR[errorKey as keyof typeof FLASH_ERROR] : null;

  const wa = whatsappHref(detail.contactWhatsapp);
  const mail = mailtoHref(detail.contactEmail);

  return (
    <AdminShell>
      <p className="text-sm">
        <Link href="/admin/requests" className="underline underline-offset-4">Back to requests</Link>
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{detail.contactName}</h1>
        <StatusBadge status={detail.status} label={STATUS_LABEL[detail.status]} />
        <span className="font-mono text-sm text-[#4a5761]">{referenceOf(detail.id)}</span>
      </div>

      {done && <p role="status" className="mt-4 rounded-md border border-[#3f8a55] bg-[#e7f5ec] p-3 text-sm text-[#17592b]">{done}</p>}
      {failure && <p role="alert" className="mt-4 rounded-md border border-[#c4554d] bg-[#fbeceb] p-3 text-sm text-[#7a1913]">{failure}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <section aria-labelledby="req-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="req-h" className="text-base font-semibold">Request</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="font-medium">Service</dt>
              <dd>{detail.serviceName ?? "Not chosen"}</dd>
              {detail.inspiredBy && (<><dt className="font-medium">Inspired by</dt><dd>{detail.inspiredBy}</dd></>)}
              <dt className="font-medium">Received</dt>
              <dd>{formatWhen(detail.createdAt)}</dd>
              <dt className="font-medium">Last activity</dt>
              <dd>{formatWhen(detail.lastActivityAt)}</dd>
              {detail.source && (<><dt className="font-medium">Source</dt><dd>{detail.source}</dd></>)}
            </dl>
            <h3 className="mt-4 text-sm font-medium">What they wrote</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{detail.description}</p>
          </section>

          <section aria-labelledby="photos-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="photos-h" className="text-base font-semibold">Photos ({detail.attachments.length})</h2>
            {detail.attachments.length === 0 ? (
              <p className="mt-2 text-sm">No photos were attached.</p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-3">
                {detail.attachments.map((a, i) => {
                  const src = `/admin/requests/${detail.id}/files/${a.id}`;
                  return (
                    <li key={a.id} className="w-40">
                      <a href={src} target="_blank" rel="noopener noreferrer" className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
                        {/* eslint-disable-next-line @next/next/no-img-element -- the address redirects to a one-minute signed link */}
                        <img src={src} alt={`Attachment ${i + 1}: ${a.fileName}`} loading="lazy" className="h-40 w-40 rounded border border-[#c9d1d6] object-cover" />
                      </a>
                      <p className="mt-1 break-words text-xs text-[#4a5761]">{a.fileName} {formatBytes(a.sizeBytes)}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="log-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="log-h" className="text-base font-semibold">Logbook</h2>
            <ol className="mt-3 space-y-3 text-sm">
              {detail.log.map((e) => (
                <li key={e.id} className="border-l-2 border-[#c9d1d6] pl-3">
                  <p className="font-medium">{eventLine(e)}</p>
                  {e.note && <p className="mt-0.5 whitespace-pre-wrap break-words">{e.note}</p>}
                  <p className="text-xs text-[#4a5761]">{formatWhen(e.createdAt)} by {e.actorId ? "admin" : "the system"}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="contact-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="contact-h" className="text-base font-semibold">Contact</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="font-medium">Email</dt>
                <dd className="break-all">
                  {mail ? <a href={mail} className="underline underline-offset-4">{detail.contactEmail}</a> : detail.contactEmail}
                  <span className="block text-xs text-[#4a5761]">{detail.emailConfirmed ? "Confirmed" : "Not confirmed yet"}</span>
                </dd>
              </div>
              <div>
                <dt className="font-medium">WhatsApp</dt>
                <dd>
                  {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Open chat with {detail.contactWhatsapp}</a> : "Not given"}
                </dd>
              </div>
              <div>
                <dt className="font-medium">Account</dt>
                <dd>{detail.hasAccount ? "Signed in when sending" : "Guest request"}</dd>
              </div>
              {clientKey && (
                <div>
                  <dt className="font-medium">Client</dt>
                  <dd><Link href={clientHref(clientKey)} className="underline underline-offset-4">Open client panel</Link></dd>
                </div>
              )}
            </dl>
          </section>

          <section aria-labelledby="status-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="status-h" className="text-base font-semibold">Change status</h2>
            <form action={changeStatus} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={detail.id} />
              <div>
                <label htmlFor="status" className="text-sm font-medium">Status</label>
                <select id="status" name="status" defaultValue={detail.status} className={`${field} mt-1 min-h-11`}>
                  {STATUSES.map((s) => (<option key={s} value={s}>{STATUS_LABEL[s]}</option>))}
                </select>
                <p className="mt-1 text-xs text-[#4a5761]">Declined and Spam both show as Closed on the requester&apos;s tracking page.</p>
              </div>
              <div>
                <label htmlFor="status-note" className="text-sm font-medium">Note (optional, private)</label>
                <textarea id="status-note" name="note" rows={3} maxLength={2000} className={`${field} mt-1`} />
              </div>
              <button type="submit" className={primary}>Save status</button>
            </form>
          </section>

          <section aria-labelledby="note-h" className="rounded-md border border-[#c9d1d6] bg-white p-4">
            <h2 id="note-h" className="text-base font-semibold">Add a note</h2>
            <form action={addNote} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={detail.id} />
              <div>
                <label htmlFor="note" className="text-sm font-medium">Private note</label>
                <textarea id="note" name="note" rows={3} maxLength={2000} required className={`${field} mt-1`} />
              </div>
              <button type="submit" className={primary}>Add note</button>
            </form>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
