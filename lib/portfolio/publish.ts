import { PORTFOLIO } from "./config";
import { masterPath, type Failure, type PortfolioDb, type StorageDeps } from "./pipeline";
import { isUuid } from "./schemas";
import { makePublicCopy } from "./watermark";

/**
 * Publish, rebuild, withdraw and delete. The rules:
 *
 *  - Publishing is a series of small steps (one picture per step), so no single
 *    request runs long: begin -> one syncOne per picture -> complete.
 *  - The public copies are made BEFORE the project is switched on, so a visitor
 *    never meets a project whose pictures are missing.
 *  - Withdrawing switches the project off FIRST and removes the public copies
 *    afterwards, so a visitor never meets a project pointing at deleted files.
 *  - A file that fails to delete is reported and left for the scheduled sweep;
 *    it is never hidden from the admin.
 */

export type Plan = { ok: true; slug: string; isPublished: boolean; mediaIds: string[] };

export async function planPublish(
  db: PortfolioDb,
  input: { projectId: string; mode: "publish" | "rebuild" },
): Promise<Plan | Failure> {
  if (!isUuid(input.projectId)) return { ok: false, code: "invalid" };
  const project = await db.getProject(input.projectId);
  if (!project) return { ok: false, code: "not_found" };
  if (input.mode === "rebuild" && !project.isPublished) return { ok: false, code: "invalid" };

  const rows = await db.listSyncable(input.projectId);
  const showable = await db.countShowable(input.projectId);
  if (showable === 0) return { ok: false, code: "nothing_to_show" };
  return { ok: true, slug: project.slug, isPublished: project.isPublished, mediaIds: rows.map((r) => r.id) };
}

/** Make or refresh the public, watermarked copy of one picture. */
export async function syncOne(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string; mediaId: string },
): Promise<{ ok: true; bytes: number } | Failure> {
  if (!isUuid(input.projectId) || !isUuid(input.mediaId)) return { ok: false, code: "invalid" };
  const row = await db.getMedia(input.projectId, input.mediaId);
  const key = masterPath(input.projectId, input.mediaId);
  // The row must really be this project's picture and point at its own key.
  if (!row || row.publicPath !== key) return { ok: false, code: "not_found" };

  const master = await storage.download(PORTFOLIO.privateBucket, key);
  if (!master) return { ok: false, code: "missing_master" };

  let copy;
  try {
    copy = await makePublicCopy(master);
  } catch (e) {
    console.error("[portfolio] stamping failed:", e instanceof Error ? e.message : "unknown");
    return { ok: false, code: "corrupt" };
  }
  if (!(await storage.upload(PORTFOLIO.publicBucket, key, copy.data, "image/webp", true))) {
    return { ok: false, code: "storage" };
  }
  return { ok: true, bytes: copy.data.length };
}

/** Check every public copy exists, then (for a draft) switch the project on. */
export async function completePublish(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string; mode: "publish" | "rebuild" },
): Promise<{ ok: true; slug: string } | Failure> {
  if (!isUuid(input.projectId)) return { ok: false, code: "invalid" };
  const project = await db.getProject(input.projectId);
  if (!project) return { ok: false, code: "not_found" };

  const rows = await db.listSyncable(input.projectId);
  if ((await db.countShowable(input.projectId)) === 0) return { ok: false, code: "nothing_to_show" };
  for (const r of rows) {
    if (!(await storage.exists(PORTFOLIO.publicBucket, r.publicPath))) return { ok: false, code: "not_synced" };
  }

  if (input.mode === "publish" && !project.isPublished) {
    const set = await db.setPublished(input.projectId, true);
    if (set === "refused") return { ok: false, code: "refused" };
    if (set === "error") return { ok: false, code: "database" };
  }
  return { ok: true, slug: project.slug };
}

/** Public file names that belong to a project (listed from storage, so strays are included). */
async function publicFilesOf(storage: StorageDeps, bucket: string, folder: string): Promise<string[] | null> {
  const entries = await storage.list(bucket, folder);
  return entries ? entries.filter((e) => !e.isFolder).map((e) => `${folder}/${e.name}`) : null;
}

export async function unpublish(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string },
): Promise<{ ok: true; leftovers: number } | Failure> {
  if (!isUuid(input.projectId)) return { ok: false, code: "invalid" };
  const project = await db.getProject(input.projectId);
  if (!project) return { ok: false, code: "not_found" };

  // 1. Off first.
  if (project.isPublished) {
    const set = await db.setPublished(input.projectId, false);
    if (set !== "ok") return { ok: false, code: "database" };
  }

  // 2. Then the public copies: the ones the database knows, and anything else in the folder.
  const known = (await db.listSyncable(input.projectId)).map((r) => r.publicPath);
  const found = (await publicFilesOf(storage, PORTFOLIO.publicBucket, input.projectId)) ?? [];
  const keys = [...new Set([...known, ...found])];
  if (keys.length === 0) return { ok: true, leftovers: 0 };
  const removed = await storage.remove(PORTFOLIO.publicBucket, keys).catch(() => false);
  return { ok: true, leftovers: removed ? 0 : keys.length };
}

/** Delete a draft project completely: its rows, masters, public copies and holding files. */
export async function deleteProjectFully(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string },
): Promise<{ ok: true; leftovers: number } | Failure> {
  if (!isUuid(input.projectId)) return { ok: false, code: "invalid" };
  const project = await db.getProject(input.projectId);
  if (!project) return { ok: false, code: "not_found" };
  if (project.isPublished) return { ok: false, code: "published" };

  // Remember what to delete before the rows (and their cascade) disappear.
  const folderKeys = async (bucket: string, folder: string) => (await publicFilesOf(storage, bucket, folder)) ?? [];
  const privateKeys = await folderKeys(PORTFOLIO.privateBucket, input.projectId);
  const publicKeys = await folderKeys(PORTFOLIO.publicBucket, input.projectId);
  const incomingKeys = await folderKeys(PORTFOLIO.privateBucket, `${PORTFOLIO.incomingPrefix}/${input.projectId}`);

  if (!(await db.deleteProject(input.projectId))) return { ok: false, code: "database" };

  let leftovers = 0;
  const groups: Array<[string, string[]]> = [
    [PORTFOLIO.privateBucket, [...privateKeys, ...incomingKeys]],
    [PORTFOLIO.publicBucket, publicKeys],
  ];
  for (const [bucket, keys] of groups) {
    if (keys.length === 0) continue;
    if (!(await storage.remove(bucket, keys).catch(() => false))) leftovers += keys.length;
  }
  return { ok: true, leftovers };
}
