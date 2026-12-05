import type { TrackingView } from "@/lib/intake/tracking";
import { TRACK_COPY } from "@/lib/intake/tracking-copy";
import { ConfirmEmailButton } from "./confirm-email-button";

const ORDER = ["received", "reviewing", "quoted", "accepted"] as const;

// Fixed time zone so the same moment reads the same on the server and for the visitor.
function when(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));
}

export function TrackingCard({ view, token }: { view: TrackingView; token: string }) {
  const closed = view.status === "closed";
  const current = closed ? -1 : ORDER.indexOf(view.status as (typeof ORDER)[number]);

  return (
    <section className="mt-6 space-y-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-medium">{TRACK_COPY.reference}</dt>
        <dd className="font-mono">{view.reference}</dd>
        {view.serviceName && (
          <>
            <dt className="font-medium">{TRACK_COPY.service}</dt>
            <dd>{view.serviceName}</dd>
          </>
        )}
        <dt className="font-medium">{TRACK_COPY.received}</dt>
        <dd>{when(view.receivedAt)}</dd>
        <dt className="font-medium">{TRACK_COPY.updated}</dt>
        <dd>{when(view.updatedAt)}</dd>
      </dl>

      {!closed && (
        <ol className="space-y-2" aria-label="Progress">
          {ORDER.map((key, i) => (
            <li key={key} className="flex items-center gap-3 text-sm" aria-current={i === current ? "step" : undefined}>
              <span
                aria-hidden="true"
                className={`inline-block h-3 w-3 rounded-full border border-neutral-500 ${i <= current ? "bg-neutral-900 dark:bg-neutral-100" : ""}`}
              />
              <span className={i === current ? "font-semibold" : i < current ? "" : "text-neutral-500"}>
                {TRACK_COPY.steps[key]}
              </span>
            </li>
          ))}
        </ol>
      )}

      <p role="status" className="rounded-md border border-neutral-300 p-3 text-sm dark:border-neutral-700">
        {TRACK_COPY.stepText[view.status]}
      </p>

      {!view.emailConfirmed && (
        <div className="space-y-2 rounded-md border border-neutral-300 p-4 dark:border-neutral-700">
          <h2 className="text-sm font-semibold">{TRACK_COPY.confirm.heading}</h2>
          <p className="text-sm">{TRACK_COPY.confirm.body}</p>
          <ConfirmEmailButton token={token} />
        </div>
      )}
    </section>
  );
}
