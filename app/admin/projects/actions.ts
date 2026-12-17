"use server";

import { updateTag } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";
import { checkFileClaim } from "@/lib/portfolio/claims";
import { IMAGE_KINDS } from "@/lib/portfolio/config";
import { attachImage, attachPoster, prepareUpload, removeMedia } from "@/lib/portfolio/pipeline";
import { completePublish, deleteProjectFully, planPublish, syncOne, unpublish } from "@/lib/portfolio/publish";
import { realDb, realStorage } from "@/lib/portfolio/real";
import { isUuid, mediaDetails, parseTags, projectInput, slugify, videoInput } from "@/lib/portfolio/schemas";

// Server actions are separate entry points, reachable by a direct POST, so each
// one repeats the admin check itself. Next.js also compares the Origin header
// with the Host header before an action runs.

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

function text(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v : "";
}

/**
 * Public portfolio pages are cached. After any change, expire them at once so
 * the next visitor sees the new state (a withdrawal must not linger).
 */
function fresh(): void {
  updateTag("portfolio");
}

function back(id: string, key: "done" | "error", value: string): never {
  if (key === "done") fresh();
  redirect(`/admin/projects/${id}?${key}=${value}`);
}

function readProject(formData: FormData) {
  const title = text(formData.get("title"));
  const slugRaw = text(formData.get("slug")).trim();
  const values: Record<string, string> = {
    title,
    slug: slugRaw,
    problem: text(formData.get("problem")),
    outcome: text(formData.get("outcome")),
    tags: text(formData.get("tags")),
    serviceId: text(formData.get("serviceId")),
    consentBasis: text(formData.get("consentBasis")),
    consentNote: text(formData.get("consentNote")),
  };
  const parsed = projectInput.safeParse({
    ...values,
    slug: slugRaw || slugify(title),
    tags: parseTags(values.tags),
  });
  return { values, parsed };
}

function problems(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

function row(p: NonNullable<ReturnType<typeof readProject>["parsed"]["data"]>) {
  return {
    slug: p.slug,
    title: p.title,
    problem_summary: p.problem,
    outcome_summary: p.outcome,
    tags: p.tags,
    service_id: p.serviceId,
    consent_basis: p.consentBasis,
    consent_note: p.consentNote,
  };
}

export async function createProject(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const { values, parsed } = readProject(formData);
  if (!parsed.success) return { values, fieldErrors: problems(parsed.error.issues) };

  const { data, error } = await ctx.db.from("projects").insert(row(parsed.data)).select("id").single();
  if (error || !data) {
    if (error?.code === "23505") return { values, fieldErrors: { slug: "That address is already used by another project" } };
    console.error("[admin] create project failed:", error?.code ?? "unknown");
    return { values, error: "The project could not be saved. Try again in a moment." };
  }
  fresh();
  redirect(`/admin/projects/${data.id}?done=created`);
}

export async function updateProject(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/projects");

  const { values, parsed } = readProject(formData);
  if (!parsed.success) return { values, fieldErrors: problems(parsed.error.issues) };

  const { error } = await ctx.db.from("projects").update(row(parsed.data)).eq("id", id);
  if (error) {
    if (error.code === "23505") return { values, fieldErrors: { slug: "That address is already used by another project" } };
    console.error("[admin] update project failed:", error.code ?? "unknown");
    return { values, error: "The changes could not be saved. Try again in a moment." };
  }
  fresh();
  redirect(`/admin/projects/${id}?done=saved`);
}

export async function addVideo(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/projects");

  const parsed = videoInput.safeParse({ url: text(formData.get("url")), caption: text(formData.get("caption")) });
  if (!parsed.success) back(id, "error", "video_invalid");

  const db = realDb(ctx.db);
  if (await db.getVideo(id)) back(id, "error", "video_exists");
  if (!(await db.projectExists(id))) back(id, "error", "not_found");

  const { error } = await ctx.db.from("project_media").insert({
    project_id: id,
    kind: "video",
    video_url: parsed.data.url,
    caption: parsed.data.caption,
    alt_text: null,
    sort_order: await db.nextSortOrder(id),
  });
  if (error) {
    console.error("[admin] add video failed:", error.code ?? "unknown");
    back(id, "error", "failed");
  }
  back(id, "done", "video");
}

export async function deleteMedia(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  const mediaId = text(formData.get("mediaId"));
  if (!isUuid(id) || !isUuid(mediaId)) redirect("/admin/projects");

  const res = await removeMedia(realStorage(), realDb(ctx.db), { projectId: id, mediaId });
  if (!res.ok) back(id, "error", res.code === "not_found" ? "not_found" : "failed");
  back(id, "done", res.leftovers > 0 ? "removed_leftovers" : "removed");
}

export async function updateMedia(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  const mediaId = text(formData.get("mediaId"));
  if (!isUuid(id) || !isUuid(mediaId)) redirect("/admin/projects");

  // The kind is only editable for pictures; a video keeps its own.
  const kind = text(formData.get("kind"));
  const isPicture = (IMAGE_KINDS as readonly string[]).includes(kind);
  const parsed = mediaDetails.safeParse({
    kind: isPicture ? kind : "image",
    caption: text(formData.get("caption")),
    alt: text(formData.get("alt")),
  });
  if (!parsed.success) back(id, "error", "invalid");

  const patch: Record<string, unknown> = { caption: parsed.data.caption, alt_text: parsed.data.alt };
  if (isPicture) patch.kind = parsed.data.kind;
  const { error } = await ctx.db.from("project_media").update(patch).eq("id", mediaId).eq("project_id", id);
  if (error) {
    console.error("[admin] update media failed:", error.code ?? "unknown");
    back(id, "error", "failed");
  }
  back(id, "done", "media");
}

/** Swap the order of a picture with its neighbour. */
export async function moveMedia(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  const mediaId = text(formData.get("mediaId"));
  const dir = text(formData.get("dir"));
  if (!isUuid(id) || !isUuid(mediaId) || (dir !== "up" && dir !== "down")) redirect("/admin/projects");

  const { data, error } = await ctx.db
    .from("project_media")
    .select("id, sort_order")
    .eq("project_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !data) back(id, "error", "failed");

  const list = data.map((r) => ({ id: String(r.id) }));
  const i = list.findIndex((r) => r.id === mediaId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) back(id, "done", "media");

  // Renumber the whole list, so ties and gaps are repaired as a side effect.
  [list[i], list[j]] = [list[j], list[i]];
  for (let n = 0; n < list.length; n++) {
    const { error: e } = await ctx.db.from("project_media").update({ sort_order: n + 1 }).eq("id", list[n].id).eq("project_id", id);
    if (e) {
      console.error("[admin] reorder failed:", e.code ?? "unknown");
      back(id, "error", "failed");
    }
  }
  back(id, "done", "media");
}

// --- Upload steps, called from the browser uploader ----------------------

export type StartResult =
  | { ok: true; uploadId: string; path: string; token: string }
  | { ok: false; code: string };

export async function startImageUpload(input: { projectId: string; sizeBytes: number; declaredType: string }): Promise<StartResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, code: "invalid" };
  if (typeof input?.projectId !== "string") return { ok: false, code: "invalid" };
  const claim = checkFileClaim(input.sizeBytes, input.declaredType);
  if (claim) return { ok: false, code: claim };
  return prepareUpload(realStorage(), realDb(ctx.db), input);
}

export type FinishResult = { ok: true } | { ok: false; code: string };

export async function finishImageUpload(input: {
  projectId: string;
  uploadId: string;
  kind: string;
  caption: string;
  alt: string;
}): Promise<FinishResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, code: "invalid" };
  if (typeof input?.projectId !== "string" || typeof input?.uploadId !== "string") return { ok: false, code: "invalid" };

  const storage = realStorage();
  const db = realDb(ctx.db);

  if (input.kind === "poster") {
    const res = await attachPoster(storage, db, { projectId: input.projectId, uploadId: input.uploadId });
    if (res.ok) fresh();
    return res.ok ? { ok: true } : { ok: false, code: res.code };
  }
  const parsed = mediaDetails.safeParse({ kind: input.kind, caption: input.caption, alt: input.alt });
  if (!parsed.success) return { ok: false, code: "invalid" };
  const res = await attachImage(storage, db, {
    projectId: input.projectId,
    uploadId: input.uploadId,
    kind: parsed.data.kind,
    caption: parsed.data.caption,
    alt: parsed.data.alt,
  });
  if (res.ok) fresh();
  return res.ok ? { ok: true } : { ok: false, code: res.code };
}

// --- Publishing: small steps, so no single request runs long ---------------

export type PlanResult = { ok: true; slug: string; mediaIds: string[] } | { ok: false; code: string };

/** Step 1: check the project can be shown and list the pictures to prepare. */
export async function beginPublish(input: { projectId: string; mode: "publish" | "rebuild" }): Promise<PlanResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, code: "invalid" };
  if (input?.mode !== "publish" && input?.mode !== "rebuild") return { ok: false, code: "invalid" };
  const plan = await planPublish(realDb(ctx.db), { projectId: String(input.projectId), mode: input.mode });
  return plan.ok ? { ok: true, slug: plan.slug, mediaIds: plan.mediaIds } : { ok: false, code: plan.code };
}

/** Step 2, once per picture: make the watermarked public copy from the private master. */
export async function syncPicture(input: { projectId: string; mediaId: string }): Promise<FinishResult> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, code: "invalid" };
  const res = await syncOne(realStorage(), realDb(ctx.db), { projectId: String(input?.projectId), mediaId: String(input?.mediaId) });
  return res.ok ? { ok: true } : { ok: false, code: res.code };
}

/** Step 3: confirm every copy exists, switch the project on (if publishing) and refresh the public pages. */
export async function finishPublish(input: { projectId: string; mode: "publish" | "rebuild" }): Promise<{ ok: true; slug: string } | { ok: false; code: string }> {
  const ctx = await getAdminContext();
  if (!ctx) return { ok: false, code: "invalid" };
  if (input?.mode !== "publish" && input?.mode !== "rebuild") return { ok: false, code: "invalid" };
  const res = await completePublish(realStorage(), realDb(ctx.db), { projectId: String(input.projectId), mode: input.mode });
  if (res.ok) fresh();
  return res.ok ? { ok: true, slug: res.slug } : { ok: false, code: res.code };
}

/** Withdraw a project: switched off first, public copies removed after. */
export async function unpublishProject(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/projects");

  const res = await unpublish(realStorage(), realDb(ctx.db), { projectId: id });
  if (!res.ok) back(id, "error", res.code === "not_found" ? "not_found" : "failed");
  back(id, "done", res.leftovers > 0 ? "withdrawn_leftovers" : "withdrawn");
}

/** Delete a draft project and everything stored for it. */
export async function deleteProject(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();
  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/projects");

  const res = await deleteProjectFully(realStorage(), realDb(ctx.db), { projectId: id });
  if (!res.ok) back(id, "error", res.code === "published" ? "is_published" : res.code === "not_found" ? "not_found" : "failed");
  fresh();
  redirect(`/admin/projects?done=${res.leftovers > 0 ? "deleted_leftovers" : "deleted"}`);
}
