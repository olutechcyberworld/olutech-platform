"use client";

import { createClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { finishImageUpload, startImageUpload } from "@/app/admin/projects/actions";
import { field, flashErr, flashOk, hint, label, primary } from "@/app/admin/_components/styles";
import { checkFileClaim } from "@/lib/portfolio/claims";
import { PORTFOLIO } from "@/lib/portfolio/config";
import { messageFor } from "@/lib/portfolio/copy";

let browserClient: ReturnType<typeof createClient> | null = null;
function storageClient() {
  browserClient ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return browserClient;
}

type Status = { kind: "idle" } | { kind: "working"; text: string } | { kind: "ok"; text: string } | { kind: "error"; text: string };

/** Sends one picture: ask for a link, upload straight to storage, then ask the server to process it. */
export function MediaUploader({ projectId, hasVideo }: { projectId: string; hasVideo: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "working";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const kind = String(data.get("kind") ?? "image");
    if (!(file instanceof File) || file.size === 0) {
      setStatus({ kind: "error", text: "Choose a picture first." });
      return;
    }
    const claim = checkFileClaim(file.size, file.type);
    if (claim) {
      setStatus({ kind: "error", text: messageFor(claim) });
      return;
    }

    try {
      setStatus({ kind: "working", text: "Preparing the upload..." });
      const start = await startImageUpload({ projectId, sizeBytes: file.size, declaredType: file.type });
      if (!start.ok) {
        setStatus({ kind: "error", text: messageFor(start.code) });
        return;
      }

      setStatus({ kind: "working", text: "Uploading..." });
      const { error } = await storageClient().storage.from(PORTFOLIO.privateBucket).uploadToSignedUrl(start.path, start.token, file, { contentType: file.type });
      if (error) {
        setStatus({ kind: "error", text: messageFor("upload") });
        return;
      }

      setStatus({ kind: "working", text: "Checking and processing the picture..." });
      const done = await finishImageUpload({
        projectId,
        uploadId: start.uploadId,
        kind,
        caption: String(data.get("caption") ?? ""),
        alt: String(data.get("alt") ?? ""),
      });
      if (!done.ok) {
        setStatus({ kind: "error", text: messageFor(done.code) });
        return;
      }
      form.reset();
      setStatus({ kind: "ok", text: kind === "poster" ? "Poster saved." : "Picture added." });
      router.refresh();
    } catch {
      setStatus({ kind: "error", text: "The upload did not complete. Check your connection and try again." });
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="mt-4 grid max-w-3xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kind" className={label}>What is it?</label>
          <select id="kind" name="kind" defaultValue="image" className={field}>
            <option value="image">Photo</option>
            <option value="diagram">Diagram</option>
            <option value="simulation">Simulation (labelled on the page)</option>
            <option value="poster" disabled={!hasVideo}>
              Poster for the video{hasVideo ? "" : " (add the video link first)"}
            </option>
          </select>
        </div>
        <div>
          <label htmlFor="file" className={label}>Picture</label>
          <input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" className={field} />
          <p className={hint}>JPEG, PNG or WebP, up to 12 MiB.</p>
        </div>
      </div>
      <div>
        <label htmlFor="caption" className={label}>Caption (optional)</label>
        <input id="caption" name="caption" maxLength={300} className={field} />
      </div>
      <div>
        <label htmlFor="alt" className={label}>Description for screen readers (optional)</label>
        <input id="alt" name="alt" maxLength={200} className={field} />
        <p className={hint}>One short sentence saying what the picture shows.</p>
      </div>
      <div>
        <button type="submit" disabled={busy} className={primary}>
          {busy ? "Working..." : "Upload picture"}
        </button>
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
    </form>
  );
}
