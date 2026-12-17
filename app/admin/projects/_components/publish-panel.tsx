"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { beginPublish, finishPublish, syncPicture } from "@/app/admin/projects/actions";
import { flashErr, flashOk, primary, secondary } from "@/app/admin/_components/styles";
import { messageFor } from "@/lib/portfolio/copy";

type Status = { kind: "idle" } | { kind: "working"; text: string } | { kind: "ok"; text: string } | { kind: "error"; text: string };

/**
 * Publishing runs as small steps (one picture per request), so a project with
 * many pictures never hits a request time limit. A failure stops the run and
 * leaves the project exactly as it was; running it again is always safe.
 */
export function PublishPanel({
  projectId,
  isPublished,
  slug,
}: {
  projectId: string;
  isPublished: boolean;
  slug: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "working";

  async function run(mode: "publish" | "rebuild") {
    if (busy) return;
    try {
      setStatus({ kind: "working", text: "Checking the project..." });
      const plan = await beginPublish({ projectId, mode });
      if (!plan.ok) {
        setStatus({ kind: "error", text: messageFor(plan.code) });
        return;
      }
      for (let i = 0; i < plan.mediaIds.length; i++) {
        setStatus({ kind: "working", text: `Stamping and copying picture ${i + 1} of ${plan.mediaIds.length}...` });
        const step = await syncPicture({ projectId, mediaId: plan.mediaIds[i] });
        if (!step.ok) {
          setStatus({ kind: "error", text: `Picture ${i + 1} failed. ${messageFor(step.code)}` });
          return;
        }
      }
      setStatus({ kind: "working", text: mode === "publish" ? "Publishing..." : "Refreshing the site..." });
      const done = await finishPublish({ projectId, mode });
      if (!done.ok) {
        setStatus({ kind: "error", text: messageFor(done.code) });
        return;
      }
      setStatus({ kind: "ok", text: mode === "publish" ? "Published. The site shows it now." : "Public copies rebuilt." });
      router.refresh();
    } catch {
      setStatus({ kind: "error", text: "The request did not complete. Check your connection and run it again; it is safe to repeat." });
    }
  }

  return (
    <div className="mt-3 grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {isPublished ? (
          <>
            <button type="button" disabled={busy} onClick={() => run("rebuild")} className={secondary}>
              {busy ? "Working..." : "Rebuild public copies"}
            </button>
            <Link href={`/portfolio/${slug}`} target="_blank" rel="noopener" className="text-sm underline underline-offset-4">
              View on the site
            </Link>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => run("publish")} className={primary}>
            {busy ? "Working..." : "Publish to the site"}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {status.kind === "working" ? <p className="text-sm text-[#4a5761]">{status.text}</p> : null}
        {status.kind === "ok" ? <p className={flashOk}>{status.text}</p> : null}
        {status.kind === "error" ? (
          <p role="alert" className={flashErr}>
            {status.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
