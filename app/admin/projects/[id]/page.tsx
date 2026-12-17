import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, StatusBadge } from "@/app/admin/_components/shell";
import { danger, field, flashErr, flashOk, hint, label, primary, secondary } from "@/app/admin/_components/styles";
import { addVideo, deleteMedia, deleteProject, moveMedia, unpublishProject, updateMedia } from "@/app/admin/projects/actions";
import { formatWhen } from "@/lib/admin/desk";
import { requireAdmin } from "@/lib/auth/admin";
import { CONSENT_LABEL, KIND_LABEL } from "@/lib/portfolio/config";
import { FLASH_DONE, FLASH_ERROR } from "@/lib/portfolio/copy";
import { isUuid } from "@/lib/portfolio/schemas";
import { MediaUploader } from "../_components/media-uploader";
import { ProjectForm } from "../_components/project-form";
import { PublishPanel } from "../_components/publish-panel";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ProjectEditorPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <EditorContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

type Media = {
  id: string;
  kind: string;
  public_path: string | null;
  video_url: string | null;
  caption: string | null;
  alt_text: string | null;
  sort_order: number;
};

function Thumb({ projectId, mediaId, alt }: { projectId: string; mediaId: string; alt: string }) {
  return (
    <Image
      src={`/admin/projects/${projectId}/media/${mediaId}`}
      alt={alt}
      width={160}
      height={120}
      unoptimized
      className="h-[120px] w-[160px] rounded border border-[#c9d1d6] bg-[#eef1f3] object-contain"
    />
  );
}

function RemoveButton({ projectId, mediaId, what }: { projectId: string; mediaId: string; what: string }) {
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-md border border-[#c4554d] px-4 text-[#7a1913] hover:bg-[#fbeceb]">
        Remove
      </summary>
      <form action={deleteMedia} className="mt-2 rounded-md border border-[#c4554d] bg-[#fbeceb] p-3">
        <input type="hidden" name="id" value={projectId} />
        <input type="hidden" name="mediaId" value={mediaId} />
        <p>
          Remove this {what}? Its stored copies are deleted. Your full-size original on your own disk is not affected.
        </p>
        <button type="submit" className={`${danger} mt-2`}>
          Yes, remove it
        </button>
      </form>
    </details>
  );
}

async function EditorContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/projects/${isUuid(id) ? id : ""}`);
  if (!isUuid(id)) notFound();
  const sp = await searchParams;
  const done = one(sp.done);
  const err = one(sp.error);

  const [projectRes, mediaRes, servicesRes] = await Promise.all([
    db
      .from("projects")
      .select("id, slug, title, problem_summary, outcome_summary, tags, service_id, consent_basis, consent_note, is_published, updated_at")
      .eq("id", id)
      .maybeSingle(),
    db
      .from("project_media")
      .select("id, kind, public_path, video_url, caption, alt_text, sort_order")
      .eq("project_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    db.from("services").select("id, name").order("sort_order", { ascending: true }),
  ]);
  if (projectRes.error || mediaRes.error) {
    console.error("[admin] project editor failed:", projectRes.error?.code ?? mediaRes.error?.code ?? "unknown");
    return (
      <AdminShell>
        <p role="alert" className={flashErr}>
          This project could not be loaded just now. Reload the page; if it keeps happening, check the server log.
        </p>
      </AdminShell>
    );
  }
  const p = projectRes.data;
  if (!p) notFound();

  const media = (mediaRes.data ?? []) as Media[];
  const video = media.find((m) => m.kind === "video") ?? null;
  const pictures = media.filter((m) => m.kind !== "video");
  const services = (servicesRes.data ?? []).map((s) => ({ id: String(s.id), name: String(s.name) }));
  const orderBased = p.consent_basis === "order";

  return (
    <AdminShell>
      <p className="text-sm">
        <Link href="/admin/projects" className="underline underline-offset-4">
          Projects
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{p.title}</h1>
        <StatusBadge status={p.is_published ? "accepted" : "declined"} label={p.is_published ? "Published" : "Draft"} />
      </div>
      <p className="mt-1 text-sm text-[#4a5761]">
        /portfolio/{p.slug} &middot; last saved {formatWhen(p.updated_at)}
      </p>
      {done && FLASH_DONE[done] ? (
        <p role="status" className={flashOk}>
          {FLASH_DONE[done]}
        </p>
      ) : null}
      {err && FLASH_ERROR[err] ? (
        <p role="alert" className={flashErr}>
          {FLASH_ERROR[err]}
        </p>
      ) : null}

      <h2 className="mt-8 text-lg font-semibold">Publishing</h2>
      <p className="mt-1 max-w-3xl text-sm text-[#4a5761]">
        {p.is_published
          ? "This project is on the public site. Changes you save here appear at once. If you ever change the watermark style, rebuild the public copies."
          : "This is a draft and is not shown on the site. Publishing adds the olutechworld.com watermark to a copy of every picture, then shows the project. Your clean private masters are never changed."}
      </p>
      <PublishPanel projectId={p.id} isPublished={p.is_published} slug={p.slug} />
      {p.is_published ? (
        <details className="mt-3 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-md border border-[#c4554d] px-4 text-[#7a1913] hover:bg-[#fbeceb]">
            Withdraw from the site
          </summary>
          <form action={unpublishProject} className="mt-2 max-w-xl rounded-md border border-[#c4554d] bg-[#fbeceb] p-3">
            <input type="hidden" name="id" value={p.id} />
            <p>The project is hidden at once and its public copies are deleted. Your private masters stay, so you can publish again later.</p>
            <button type="submit" className={`${danger} mt-2`}>
              Yes, withdraw it
            </button>
          </form>
        </details>
      ) : null}

      <h2 className="mt-8 text-lg font-semibold">Details</h2>
      {orderBased ? (
        <p className="mt-2 text-sm">
          This project is tied to an order ({CONSENT_LABEL.order}). Its details are managed by the order system.
        </p>
      ) : (
        <ProjectForm
          mode="update"
          projectId={p.id}
          services={services}
          initial={{
            title: p.title,
            slug: p.slug,
            problem: p.problem_summary ?? "",
            outcome: p.outcome_summary,
            tags: (p.tags ?? []).join(", "),
            serviceId: p.service_id ?? "",
            consentBasis: p.consent_basis,
            consentNote: p.consent_note ?? "",
          }}
        />
      )}

      <h2 className="mt-10 text-lg font-semibold">Video</h2>
      {video ? (
        <div className="mt-3 flex flex-wrap items-start gap-4">
          {video.public_path ? (
            <Thumb projectId={p.id} mediaId={video.id} alt="Poster of the video" />
          ) : (
            <div className="flex h-[120px] w-[160px] items-center justify-center rounded border border-dashed border-[#9aa6ae] text-xs text-[#4a5761]">
              No poster yet
            </div>
          )}
          <div className="grid gap-2 text-sm">
            <p className="break-all">{video.video_url}</p>
            {video.caption ? <p className="text-[#4a5761]">{video.caption}</p> : null}
            <p className={hint}>The page shows the poster first and loads YouTube only after a click. Upload the poster below, as &ldquo;Poster for the video&rdquo;.</p>
            <RemoveButton projectId={p.id} mediaId={video.id} what="video" />
          </div>
        </div>
      ) : (
        <form action={addVideo} className="mt-3 grid max-w-3xl gap-3">
          <input type="hidden" name="id" value={p.id} />
          <div>
            <label htmlFor="url" className={label}>YouTube link</label>
            <input id="url" name="url" type="url" required className={field} placeholder="https://youtu.be/..." />
            <p className={hint}>Set the video to public when you publish the project. Burn the watermark into the file before you upload it to YouTube.</p>
          </div>
          <div>
            <label htmlFor="vcaption" className={label}>Caption (optional)</label>
            <input id="vcaption" name="caption" maxLength={300} className={field} />
          </div>
          <div>
            <button type="submit" className={primary}>
              Add video link
            </button>
          </div>
        </form>
      )}

      <h2 className="mt-10 text-lg font-semibold">Pictures</h2>
      <p className="mt-1 max-w-3xl text-sm text-[#4a5761]">
        Each upload is checked, rotated, resized and rebuilt from its pixels, so hidden camera data is removed. The clean
        version is stored privately; the watermark is added only when the project is published.
      </p>
      {pictures.length === 0 ? (
        <p className="mt-4 text-sm">No pictures yet.</p>
      ) : (
        <ul className="mt-4 grid gap-4">
          {pictures.map((m, i) => (
            <li key={m.id} className="flex flex-wrap gap-4 rounded-md border border-[#c9d1d6] bg-white p-3">
              <Thumb projectId={p.id} mediaId={m.id} alt={m.alt_text ?? m.caption ?? "Uploaded picture"} />
              <div className="grid min-w-[16rem] flex-1 gap-3">
                <form action={updateMedia} className="grid gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="mediaId" value={m.id} />
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`k-${m.id}`} className={label}>Kind</label>
                      <select id={`k-${m.id}`} name="kind" defaultValue={m.kind} className={field}>
                        <option value="image">{KIND_LABEL.image}</option>
                        <option value="diagram">{KIND_LABEL.diagram}</option>
                        <option value="simulation">{KIND_LABEL.simulation}</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`c-${m.id}`} className={label}>Caption</label>
                      <input id={`c-${m.id}`} name="caption" defaultValue={m.caption ?? ""} maxLength={300} className={field} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`a-${m.id}`} className={label}>Description for screen readers</label>
                    <input id={`a-${m.id}`} name="alt" defaultValue={m.alt_text ?? ""} maxLength={200} className={field} />
                  </div>
                  <div>
                    <button type="submit" className={secondary}>
                      Save details
                    </button>
                  </div>
                </form>
                <div className="flex flex-wrap items-start gap-2">
                  <form action={moveMedia}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="mediaId" value={m.id} />
                    <input type="hidden" name="dir" value="up" />
                    <button type="submit" disabled={i === 0} className={secondary} aria-label="Move earlier">
                      Move earlier
                    </button>
                  </form>
                  <form action={moveMedia}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="mediaId" value={m.id} />
                    <input type="hidden" name="dir" value="down" />
                    <button type="submit" disabled={i === pictures.length - 1} className={secondary} aria-label="Move later">
                      Move later
                    </button>
                  </form>
                  <RemoveButton projectId={p.id} mediaId={m.id} what="picture" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-8 font-semibold">Add a picture</h3>
      <MediaUploader projectId={p.id} hasVideo={!!video} />

      {p.is_published ? null : (
        <>
          <h2 className="mt-12 text-lg font-semibold">Delete this project</h2>
          <details className="mt-3 text-sm">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-md border border-[#c4554d] px-4 text-[#7a1913] hover:bg-[#fbeceb]">
              Delete project
            </summary>
            <form action={deleteProject} className="mt-2 max-w-xl rounded-md border border-[#c4554d] bg-[#fbeceb] p-3">
              <input type="hidden" name="id" value={p.id} />
              <p>This deletes the project, all its pictures and the private masters. Your full-size originals on your own disk are not affected. It cannot be undone.</p>
              <button type="submit" className={`${danger} mt-2`}>
                Yes, delete it for good
              </button>
            </form>
          </details>
        </>
      )}
    </AdminShell>
  );
}
