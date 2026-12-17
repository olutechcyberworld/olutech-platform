import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/env";
import type { createClient as createServerClient } from "@/lib/supabase/server";
import type { MediaRow, PortfolioDb, StorageDeps } from "./pipeline";
import type { SweepDeps } from "./sweep";

type SessionDb = Awaited<ReturnType<typeof createServerClient>>;

/**
 * Storage with the server (secret) key. The key bypasses row-level security,
 * so this is built only inside server actions that have already passed the
 * admin check, and it can reach only the paths the pipeline gives it.
 */
export function realStorage(): StorageDeps {
  const admin = createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return {
    newId: () => randomUUID(),
    async download(bucket, path) {
      const { data, error } = await admin.storage.from(bucket).download(path);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
    async upload(bucket, path, data, contentType, upsert) {
      const { error } = await admin.storage.from(bucket).upload(path, data, { contentType, upsert });
      if (error) console.error("[portfolio] storage upload failed:", error.message);
      return !error;
    },
    async remove(bucket, paths) {
      const { error } = await admin.storage.from(bucket).remove(paths);
      if (error) console.error("[portfolio] storage remove failed:", error.message);
      return !error;
    },
    async exists(bucket, path) {
      const { data, error } = await admin.storage.from(bucket).exists(path);
      return !error && data === true;
    },
    async list(bucket, folder) {
      const out: { name: string; isFolder: boolean; createdAt: string | null }[] = [];
      for (let offset = 0; offset < 20_000; offset += 1000) {
        const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset });
        if (error || !data) return null;
        for (const o of data) {
          // A folder entry has no id; a file has one.
          out.push({ name: o.name, isFolder: !o.id, createdAt: o.created_at ?? null });
        }
        if (data.length < 1000) break;
      }
      return out;
    },
    async createSignedUpload(bucket, path) {
      const { data, error } = await admin.storage.from(bucket).createSignedUploadUrl(path);
      if (error || !data?.token) return null;
      return { path: data.path, token: data.token };
    },
  };
}

/** Database access with the admin's own session: row-level security still applies. */
export function realDb(db: SessionDb): PortfolioDb {
  const fail = (what: string, e: { message?: string; code?: string } | null) => {
    console.error(`[portfolio] ${what} failed:`, e?.code ?? e?.message ?? "unknown");
    return false;
  };
  const toRow = (r: Record<string, unknown> | null): MediaRow | null =>
    r
      ? {
          id: String(r.id),
          kind: String(r.kind),
          publicPath: typeof r.public_path === "string" ? r.public_path : null,
          videoUrl: typeof r.video_url === "string" ? r.video_url : null,
        }
      : null;

  return {
    async projectExists(projectId) {
      const { data, error } = await db.from("projects").select("id").eq("id", projectId).maybeSingle();
      return !error && !!data;
    },
    async countMedia(projectId) {
      const { count, error } = await db
        .from("project_media")
        .select("id", { count: "exact", head: true })
        .eq("project_id", projectId);
      return error ? Number.MAX_SAFE_INTEGER : (count ?? 0);
    },
    async nextSortOrder(projectId) {
      const { data } = await db
        .from("project_media")
        .select("sort_order")
        .eq("project_id", projectId)
        .order("sort_order", { ascending: false })
        .limit(1);
      const top = data?.[0]?.sort_order;
      return typeof top === "number" ? top + 1 : 1;
    },
    async insertMedia(r) {
      const { error } = await db.from("project_media").insert({
        id: r.id,
        project_id: r.projectId,
        kind: r.kind,
        public_path: r.publicPath,
        caption: r.caption,
        alt_text: r.alt,
        sort_order: r.sortOrder,
      });
      return error ? fail("insert media", error) : true;
    },
    async upsertOriginal(mediaId, privatePath) {
      const { error } = await db
        .from("project_media_originals")
        .upsert({ media_id: mediaId, private_path: privatePath }, { onConflict: "media_id" });
      return error ? fail("upsert original", error) : true;
    },
    async deleteMedia(projectId, mediaId) {
      const { error } = await db.from("project_media").delete().eq("id", mediaId).eq("project_id", projectId);
      return error ? fail("delete media", error) : true;
    },
    async getMedia(projectId, mediaId) {
      const { data } = await db
        .from("project_media")
        .select("id, kind, public_path, video_url")
        .eq("id", mediaId)
        .eq("project_id", projectId)
        .maybeSingle();
      return toRow(data);
    },
    async getVideo(projectId) {
      const { data } = await db
        .from("project_media")
        .select("id, kind, public_path, video_url")
        .eq("project_id", projectId)
        .eq("kind", "video")
        .order("sort_order", { ascending: true })
        .limit(1)
        .maybeSingle();
      return toRow(data);
    },
    async getProject(projectId) {
      const { data } = await db
        .from("projects")
        .select("id, slug, is_published, consent_basis")
        .eq("id", projectId)
        .maybeSingle();
      return data
        ? { id: String(data.id), slug: String(data.slug), isPublished: data.is_published === true, consentBasis: String(data.consent_basis) }
        : null;
    },
    async listSyncable(projectId) {
      const { data } = await db
        .from("project_media")
        .select("id, public_path")
        .eq("project_id", projectId)
        .not("public_path", "is", null)
        .order("sort_order", { ascending: true });
      return (data ?? []).flatMap((r) => (typeof r.public_path === "string" ? [{ id: String(r.id), publicPath: r.public_path }] : []));
    },
    async countShowable(projectId) {
      const { count } = await db
        .from("project_media")
        .select("id", { count: "exact", head: true })
        .eq("project_id", projectId)
        .or("public_path.not.is.null,video_url.not.is.null");
      return count ?? 0;
    },
    async setPublished(projectId, published) {
      const { error } = await db.from("projects").update({ is_published: published }).eq("id", projectId);
      if (!error) return "ok";
      // The database's publish gate raises an error with this wording when consent is missing.
      if (/display consent/i.test(error.message ?? "")) return "refused";
      console.error("[portfolio] set published failed:", error.code ?? "unknown");
      return "error";
    },
    async deleteProject(projectId) {
      const { error } = await db.from("projects").delete().eq("id", projectId);
      return error ? fail("delete project", error) : true;
    },
    async setPoster(projectId, mediaId, publicPath) {
      const { error } = await db
        .from("project_media")
        .update({ public_path: publicPath })
        .eq("id", mediaId)
        .eq("project_id", projectId);
      return error ? fail("set poster", error) : true;
    },
  };
}

/** Everything the scheduled cleanup needs: storage and a read of all picture rows, with the server key. */
export function realSweepDeps(): SweepDeps {
  const storage = realStorage();
  const admin = createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return {
    now: () => Date.now(),
    list: storage.list,
    remove: storage.remove,
    async mediaKeys() {
      const all = new Set<string>();
      const ofPublished = new Set<string>();
      // The API returns at most 1000 rows per request, so read in pages.
      for (let from = 0; from < 100_000; from += 1000) {
        const { data, error } = await admin
          .from("project_media")
          .select("id, project_id, projects(is_published)")
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error || !data) {
          console.error("[portfolio] sweep could not read picture rows:", error?.code ?? "unknown");
          return null;
        }
        for (const r of data as unknown as { id: string; project_id: string; projects: { is_published: boolean } | { is_published: boolean }[] | null }[]) {
          const key = `${r.project_id}/${r.id}.webp`;
          all.add(key);
          const p = Array.isArray(r.projects) ? r.projects[0] : r.projects;
          if (p?.is_published) ofPublished.add(key);
        }
        if (data.length < 1000) break;
      }
      return { all, ofPublished };
    },
  };
}
