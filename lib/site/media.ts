/**
 * Address of a file in the public portfolio bucket. Keys are
 * <project_id>/<media_id>.<ext>, but each segment is encoded anyway.
 */
export function publicMediaUrl(path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return null;
  if (path.includes("..") || path.startsWith("/")) return null;
  const key = path.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/portfolio-public/${key}`;
}
