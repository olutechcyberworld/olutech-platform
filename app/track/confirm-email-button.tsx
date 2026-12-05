"use client";

import { useState } from "react";
import { TRACK_COPY } from "@/lib/intake/tracking-copy";

/** Sends a POST (never a link) so that a mail scanner cannot confirm for the visitor. */
export function ConfirmEmailButton({
  token,
  onDone = () => window.location.reload(),
}: {
  token: string;
  onDone?: () => void;
}) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  async function confirm() {
    setState("working");
    try {
      const res = await fetch("/api/requests/track/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      });
      if (res.ok) {
        onDone();
        return;
      }
    } catch {
      /* fall through to the failure message */
    }
    setState("failed");
  }

  return (
    <div>
      <button
        type="button"
        onClick={confirm}
        disabled={state === "working"}
        className="rounded-md border border-neutral-500 px-4 py-2 text-sm font-medium disabled:opacity-50"
      >
        {state === "working" ? TRACK_COPY.confirm.working : TRACK_COPY.confirm.button}
      </button>
      {state === "failed" && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {TRACK_COPY.confirm.failed}
        </p>
      )}
    </div>
  );
}
