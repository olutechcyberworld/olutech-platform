import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { incomingPath, type MediaRow, type PortfolioDb, type ProjectInfo, type StorageDeps, type StoredEntry } from "../../lib/portfolio/pipeline";
import { PORTFOLIO } from "../../lib/portfolio/config";

export const PROJECT = "11111111-1111-4111-8111-111111111111";
export const B = PORTFOLIO.privateBucket;
export const PUB = PORTFOLIO.publicBucket;

export type Rig = ReturnType<typeof rig>;
export type RigOptions = { failUpload?: boolean; failRemovePublic?: boolean; failRemoveAll?: boolean };

/** In-memory stand-ins for Storage and the database, with switches to make single steps fail. */
export function rig(opts: RigOptions = {}) {
  const files = new Map<string, Buffer>();
  const created = new Map<string, string>(); // key -> ISO created_at
  const key = (b: string, p: string) => `${b}/${p}`;
  const media = new Map<string, MediaRow & { projectId: string; sort: number }>();
  const originals = new Map<string, string>();
  const project: ProjectInfo & { deleted: boolean } = { id: PROJECT, slug: "sample", isPublished: false, consentBasis: "own_work", deleted: false };
  const order: string[] = []; // the order of important steps, to check "off first, files after"
  const calls = { failInsert: false, failOriginal: false, failPoster: false, setPublished: "ok" as "ok" | "refused" | "error", signed: [] as string[], clock: Date.now() };

  const storage: StorageDeps = {
    newId: () => randomUUID(),
    async download(b, p) {
      return files.get(key(b, p)) ?? null;
    },
    async upload(b, p, data, _ct, upsert) {
      if (opts.failUpload) return false;
      if (!upsert && files.has(key(b, p))) return false;
      files.set(key(b, p), data);
      created.set(key(b, p), new Date(calls.clock).toISOString());
      return true;
    },
    async remove(b, paths) {
      if (opts.failRemoveAll || (opts.failRemovePublic && b === PUB)) return false;
      order.push(`remove:${b}:${paths.length}`);
      for (const p of paths) {
        files.delete(key(b, p));
        created.delete(key(b, p));
      }
      return true;
    },
    async createSignedUpload(b, p) {
      calls.signed.push(key(b, p));
      return { path: p, token: "tok" };
    },
    async exists(b, p) {
      return files.has(key(b, p));
    },
    async list(b, folder) {
      const prefix = folder === "" ? `${b}/` : `${b}/${folder}/`;
      const seen = new Map<string, StoredEntry>();
      for (const k of files.keys()) {
        if (!k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        const [first, ...more] = rest.split("/");
        if (more.length > 0) seen.set(first, { name: first, isFolder: true, createdAt: null });
        else seen.set(first, { name: first, isFolder: false, createdAt: created.get(k) ?? null });
      }
      return [...seen.values()];
    },
  };

  const db: PortfolioDb = {
    async projectExists(id) {
      return id === PROJECT && !project.deleted;
    },
    async countMedia(id) {
      return [...media.values()].filter((m) => m.projectId === id).length;
    },
    async nextSortOrder(id) {
      return [...media.values()].filter((m) => m.projectId === id).length + 1;
    },
    async insertMedia(r) {
      if (calls.failInsert) return false;
      media.set(r.id, { id: r.id, kind: r.kind, publicPath: r.publicPath, videoUrl: null, projectId: r.projectId, sort: r.sortOrder });
      return true;
    },
    async upsertOriginal(id, path) {
      if (calls.failOriginal) return false;
      originals.set(id, path);
      return true;
    },
    async deleteMedia(pid, id) {
      const m = media.get(id);
      if (!m || m.projectId !== pid) return true;
      media.delete(id);
      originals.delete(id);
      return true;
    },
    async getMedia(pid, id) {
      const m = media.get(id);
      return m && m.projectId === pid ? m : null;
    },
    async getVideo(pid) {
      return [...media.values()].find((m) => m.projectId === pid && m.kind === "video") ?? null;
    },
    async setPoster(pid, id, path) {
      if (calls.failPoster) return false;
      const m = media.get(id);
      if (!m || m.projectId !== pid) return false;
      m.publicPath = path;
      return true;
    },
    async getProject(id) {
      return id === PROJECT && !project.deleted ? { id: project.id, slug: project.slug, isPublished: project.isPublished, consentBasis: project.consentBasis } : null;
    },
    async listSyncable(pid) {
      return [...media.values()]
        .filter((m) => m.projectId === pid && m.publicPath)
        .sort((a, b) => a.sort - b.sort)
        .map((m) => ({ id: m.id, publicPath: m.publicPath as string }));
    },
    async countShowable(pid) {
      return [...media.values()].filter((m) => m.projectId === pid && (m.publicPath || m.videoUrl)).length;
    },
    async setPublished(_pid, published) {
      order.push(`db:published=${published}`);
      if (calls.setPublished !== "ok") return calls.setPublished;
      project.isPublished = published;
      return "ok";
    },
    async deleteProject(pid) {
      order.push("db:deleteProject");
      for (const [id, m] of [...media]) if (m.projectId === pid) { media.delete(id); originals.delete(id); }
      project.deleted = true;
      return true;
    },
  };
  return { files, created, media, originals, calls, storage, db, key, project, order };
}

/** Put a file in the holding folder, as the browser's upload would. */
export function stage(r: Rig, data: Buffer): string {
  const uploadId = randomUUID();
  r.files.set(r.key(B, incomingPath(PROJECT, uploadId)), data);
  r.created.set(r.key(B, incomingPath(PROJECT, uploadId)), new Date(r.calls.clock).toISOString());
  return uploadId;
}

export async function jpegWithExif(w: number, h: number, orientation = 1) {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 10, g: 120, b: 60 } } })
    .jpeg()
    .withMetadata({ orientation, exif: { IFD0: { Copyright: "SECRET-OWNER" } } })
    .toBuffer();
}
