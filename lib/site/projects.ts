import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "./public-client";
import { publicMediaUrl } from "./media";
import { parseYouTubeId } from "./youtube";

export type MediaKind = "image" | "video" | "diagram" | "simulation" | "document";

export type PublicMedia = {
  kind: MediaKind;
  imageUrl: string | null; // watermarked image, or the poster of a video
  youtubeId: string | null;
  caption: string | null;
  alt: string;
};

export type PublicProject = {
  slug: string;
  title: string;
  problem: string | null;
  outcome: string;
  tags: string[];
  serviceName: string | null;
  media: PublicMedia[];
};

export type ProjectsResult = { ok: true; projects: PublicProject[] } | { ok: false };
export type ProjectResult = { ok: true; project: PublicProject | null } | { ok: false };

const KINDS = new Set(["image", "video", "diagram", "simulation", "document"]);
export const SLUG = /^[a-z0-9-]{1,80}$/;

const SELECT =
  "slug, title, problem_summary, outcome_summary, tags, published_at, " +
  "services(name), project_media(kind, public_path, video_url, caption, alt_text, sort_order)";

type Row = Record<string, unknown>;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function mapProject(r: Row): PublicProject | null {
  const slug = str(r.slug);
  const title = str(r.title);
  const outcome = str(r.outcome_summary);
  if (!slug || !title || !outcome) return null;

  const rawMedia = Array.isArray(r.project_media) ? (r.project_media as Row[]) : [];
  const media: PublicMedia[] = rawMedia
    .slice()
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
    .flatMap((m): PublicMedia[] => {
      const kind = str(m.kind);
      if (!kind || !KINDS.has(kind) || kind === "document") return [];
      const imageUrl = publicMediaUrl(str(m.public_path));
      const youtubeId = parseYouTubeId(str(m.video_url));
      // A row must show something: a picture, or a playable video.
      if (!imageUrl && !youtubeId) return [];
      return [
        {
          kind: kind as MediaKind,
          imageUrl,
          youtubeId,
          caption: str(m.caption),
          alt: str(m.alt_text) ?? str(m.caption) ?? title,
        },
      ];
    });

  const svc = r.services as { name?: unknown } | null | undefined;
  return {
    slug,
    title,
    problem: str(r.problem_summary),
    outcome,
    tags: Array.isArray(r.tags) ? (r.tags as unknown[]).filter((t): t is string => typeof t === "string") : [],
    serviceName: svc && typeof svc === "object" ? str(svc.name) : null,
    media,
  };
}

/** Published projects, newest first. Cached for an hour; tag "portfolio". */
export async function getPublishedProjects(): Promise<ProjectsResult> {
  "use cache";
  cacheTag("portfolio");
  try {
    const { data, error } = await publicClient()
      .from("projects")
      .select(SELECT)
      .eq("is_published", true)
      .order("published_at", { ascending: false });
    if (error) throw error;
    cacheLife("hours");
    return {
      ok: true,
      projects: ((data ?? []) as unknown as Row[]).map(mapProject).filter((p): p is PublicProject => p !== null),
    };
  } catch (e) {
    console.error("[site] portfolio lookup failed", e instanceof Error ? e.message : "unknown");
    cacheLife("seconds");
    return { ok: false };
  }
}

/** One published project by slug, or null when it does not exist or is withdrawn. */
export async function getProject(slug: string): Promise<ProjectResult> {
  "use cache";
  cacheTag("portfolio", `portfolio:${slug}`);
  if (!SLUG.test(slug)) {
    cacheLife("hours");
    return { ok: true, project: null };
  }
  try {
    const { data, error } = await publicClient()
      .from("projects")
      .select(SELECT)
      .eq("is_published", true)
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    cacheLife("hours");
    return { ok: true, project: data ? mapProject(data as unknown as Row) : null };
  } catch (e) {
    console.error("[site] project lookup failed", e instanceof Error ? e.message : "unknown");
    cacheLife("seconds");
    return { ok: false };
  }
}

/** The picture used for a card or a link preview: first image, video poster or simulation. */
export function heroOf(p: PublicProject): PublicMedia | null {
  return p.media.find((m) => m.imageUrl && m.kind !== "diagram") ?? p.media.find((m) => m.imageUrl) ?? null;
}
