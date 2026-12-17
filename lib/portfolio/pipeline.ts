import { ImageRejected, rebuildImage, type RejectCode } from "@/lib/intake/images";
import { checkFileClaim, type ClaimError } from "./claims";
import { IMAGE_KINDS, PORTFOLIO, type ImageKind } from "./config";
import { isUuid } from "./schemas";

/**
 * The image pipeline for the portfolio editor. It holds the rules; the real
 * services (Storage with the server key, the database with the admin's own
 * session) are passed in, so the rules can be tested with stand-ins.
 *
 * Flow for one picture:
 *   1. prepareUpload: the server issues a short-lived upload link for one
 *      path inside the closed holding folder of the private bucket.
 *   2. The browser uploads the file straight to Storage.
 *   3. attachImage: the server downloads it, checks the signature, decodes it
 *      fully and writes a brand-new WebP "master" (EXIF orientation applied,
 *      all metadata dropped), saves the master under <project>/<media>.webp,
 *      records the rows, and deletes the holding file. The watermark is NOT
 *      applied here; it is applied when the project is published.
 */

export type StorageDeps = {
  download(bucket: string, path: string): Promise<Buffer | null>;
  upload(bucket: string, path: string, data: Buffer, contentType: string, upsert: boolean): Promise<boolean>;
  remove(bucket: string, paths: string[]): Promise<boolean>;
  createSignedUpload(bucket: string, path: string): Promise<{ path: string; token: string } | null>;
  exists(bucket: string, path: string): Promise<boolean>;
  /** Names directly inside a folder ("" is the bucket root); null when the listing failed. */
  list(bucket: string, folder: string): Promise<StoredEntry[] | null>;
  newId(): string;
};

export type StoredEntry = { name: string; isFolder: boolean; createdAt: string | null };

export type MediaRow = {
  id: string;
  kind: string;
  publicPath: string | null;
  videoUrl: string | null;
};

export type PortfolioDb = {
  projectExists(projectId: string): Promise<boolean>;
  countMedia(projectId: string): Promise<number>;
  nextSortOrder(projectId: string): Promise<number>;
  insertMedia(row: {
    id: string;
    projectId: string;
    kind: ImageKind;
    publicPath: string;
    caption: string | null;
    alt: string | null;
    sortOrder: number;
  }): Promise<boolean>;
  /** Insert or replace the private-master record of one media row. */
  upsertOriginal(mediaId: string, privatePath: string): Promise<boolean>;
  deleteMedia(projectId: string, mediaId: string): Promise<boolean>;
  getMedia(projectId: string, mediaId: string): Promise<MediaRow | null>;
  getVideo(projectId: string): Promise<MediaRow | null>;
  setPoster(projectId: string, mediaId: string, publicPath: string): Promise<boolean>;
  getProject(projectId: string): Promise<ProjectInfo | null>;
  /** Rows that have a public file to produce: every picture and any video poster. */
  listSyncable(projectId: string): Promise<{ id: string; publicPath: string }[]>;
  /** Rows that would show something on the page: a picture, a poster or a video link. */
  countShowable(projectId: string): Promise<number>;
  /** "refused" means the database's consent gate said no. */
  setPublished(projectId: string, published: boolean): Promise<"ok" | "refused" | "error">;
  deleteProject(projectId: string): Promise<boolean>;
};

export type ProjectInfo = { id: string; slug: string; isPublished: boolean; consentBasis: string };

export { checkFileClaim };

export type PipelineError =
  | ClaimError
  | "invalid"
  | "not_found"
  | "too_many"
  | "no_video"
  | "nothing_to_show"
  | "missing_master"
  | "not_synced"
  | "refused"
  | "published"
  | "storage"
  | "database"
  | RejectCode;

export type Failure = { ok: false; code: PipelineError };

export const incomingPath = (projectId: string, uploadId: string) =>
  `${PORTFOLIO.incomingPrefix}/${projectId}/${uploadId}`;
export const masterPath = (projectId: string, mediaId: string) => `${projectId}/${mediaId}.webp`;

export async function prepareUpload(
  storage: StorageDeps,
  db: Pick<PortfolioDb, "projectExists" | "countMedia">,
  input: { projectId: string; sizeBytes: number; declaredType: string },
): Promise<{ ok: true; uploadId: string; path: string; token: string } | Failure> {
  if (!isUuid(input.projectId)) return { ok: false, code: "invalid" };
  const claim = checkFileClaim(input.sizeBytes, input.declaredType);
  if (claim) return { ok: false, code: claim };
  if (!(await db.projectExists(input.projectId))) return { ok: false, code: "not_found" };
  if ((await db.countMedia(input.projectId)) >= PORTFOLIO.maxMediaPerProject) return { ok: false, code: "too_many" };

  const uploadId = storage.newId();
  const path = incomingPath(input.projectId, uploadId);
  const signed = await storage.createSignedUpload(PORTFOLIO.privateBucket, path);
  if (!signed) return { ok: false, code: "storage" };
  return { ok: true, uploadId, path: signed.path, token: signed.token };
}

type Master = { mediaId: string; path: string; width: number; height: number; bytes: number };

/** Download the holding file, rebuild it as a master, always delete the holding file. */
async function buildMaster(
  storage: StorageDeps,
  projectId: string,
  uploadId: string,
  mediaId: string,
  upsert: boolean,
): Promise<{ ok: true; master: Master } | Failure> {
  const from = incomingPath(projectId, uploadId);
  try {
    const original = await storage.download(PORTFOLIO.privateBucket, from);
    if (!original) return { ok: false, code: "not_found" };
    if (original.length > PORTFOLIO.maxInputBytes) return { ok: false, code: "too_big" };

    let built;
    try {
      built = await rebuildImage(original, {
        maxPixels: PORTFOLIO.maxInputPixels,
        maxDimension: PORTFOLIO.masterMaxDimension,
        maxOutputBytes: PORTFOLIO.masterMaxBytes,
        quality: PORTFOLIO.masterQuality,
      });
    } catch (e) {
      if (e instanceof ImageRejected) return { ok: false, code: e.code };
      console.error("[portfolio] image rebuild failed:", e instanceof Error ? e.message : "unknown");
      return { ok: false, code: "corrupt" };
    }

    const path = masterPath(projectId, mediaId);
    const stored = await storage.upload(PORTFOLIO.privateBucket, path, built.data, "image/webp", upsert);
    if (!stored) return { ok: false, code: "storage" };
    return { ok: true, master: { mediaId, path, width: built.width, height: built.height, bytes: built.data.length } };
  } finally {
    // Whatever happened, the unchecked upload does not stay in storage.
    await storage.remove(PORTFOLIO.privateBucket, [from]).catch(() => false);
  }
}

export async function attachImage(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string; uploadId: string; kind: string; caption: string | null; alt: string | null },
): Promise<{ ok: true; mediaId: string; width: number; height: number } | Failure> {
  if (!isUuid(input.projectId) || !isUuid(input.uploadId)) return { ok: false, code: "invalid" };
  if (!(IMAGE_KINDS as readonly string[]).includes(input.kind)) return { ok: false, code: "invalid" };
  const kind = input.kind as ImageKind;

  if (!(await db.projectExists(input.projectId))) {
    await storage.remove(PORTFOLIO.privateBucket, [incomingPath(input.projectId, input.uploadId)]).catch(() => false);
    return { ok: false, code: "not_found" };
  }
  if ((await db.countMedia(input.projectId)) >= PORTFOLIO.maxMediaPerProject) {
    await storage.remove(PORTFOLIO.privateBucket, [incomingPath(input.projectId, input.uploadId)]).catch(() => false);
    return { ok: false, code: "too_many" };
  }

  const mediaId = storage.newId();
  const built = await buildMaster(storage, input.projectId, input.uploadId, mediaId, false);
  if (!built.ok) return built;
  const { master } = built;

  const undo = async () => {
    await storage.remove(PORTFOLIO.privateBucket, [master.path]).catch(() => false);
  };

  const sortOrder = await db.nextSortOrder(input.projectId);
  const inserted = await db.insertMedia({
    id: mediaId,
    projectId: input.projectId,
    kind,
    publicPath: master.path, // the key the public copy will have once published
    caption: input.caption,
    alt: input.alt,
    sortOrder,
  });
  if (!inserted) {
    await undo();
    return { ok: false, code: "database" };
  }
  if (!(await db.upsertOriginal(mediaId, master.path))) {
    await db.deleteMedia(input.projectId, mediaId);
    await undo();
    return { ok: false, code: "database" };
  }
  return { ok: true, mediaId, width: master.width, height: master.height };
}

/** The poster picture of the project's video. Replaces any earlier poster. */
export async function attachPoster(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string; uploadId: string },
): Promise<{ ok: true; mediaId: string } | Failure> {
  if (!isUuid(input.projectId) || !isUuid(input.uploadId)) return { ok: false, code: "invalid" };
  const video = await db.getVideo(input.projectId);
  if (!video) {
    await storage.remove(PORTFOLIO.privateBucket, [incomingPath(input.projectId, input.uploadId)]).catch(() => false);
    return { ok: false, code: "no_video" };
  }
  const built = await buildMaster(storage, input.projectId, input.uploadId, video.id, true);
  if (!built.ok) return built;

  if (!(await db.upsertOriginal(video.id, built.master.path)) || !(await db.setPoster(input.projectId, video.id, built.master.path))) {
    // A replaced poster keeps its key, so the file is left; a brand-new one is removed.
    if (!video.publicPath) await storage.remove(PORTFOLIO.privateBucket, [built.master.path]).catch(() => false);
    return { ok: false, code: "database" };
  }
  return { ok: true, mediaId: video.id };
}

/**
 * Delete a media row, then its private master and any public copy. The
 * database goes first so a page never points at a file that is already gone;
 * a file that fails to delete is picked up by the scheduled sweep.
 */
export async function removeMedia(
  storage: StorageDeps,
  db: PortfolioDb,
  input: { projectId: string; mediaId: string },
): Promise<{ ok: true; leftovers: number } | Failure> {
  if (!isUuid(input.projectId) || !isUuid(input.mediaId)) return { ok: false, code: "invalid" };
  const row = await db.getMedia(input.projectId, input.mediaId);
  if (!row) return { ok: false, code: "not_found" };
  if (!(await db.deleteMedia(input.projectId, input.mediaId))) return { ok: false, code: "database" };

  const key = masterPath(input.projectId, input.mediaId);
  const results = await Promise.all([
    storage.remove(PORTFOLIO.privateBucket, [key]).catch(() => false),
    storage.remove(PORTFOLIO.publicBucket, [key]).catch(() => false),
  ]);
  return { ok: true, leftovers: results.filter((r) => !r).length };
}
