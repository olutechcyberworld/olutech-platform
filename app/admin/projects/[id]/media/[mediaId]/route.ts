import { getAdminContext } from "@/lib/auth/admin";
import { getSupabaseUrl } from "@/lib/env";
import { PORTFOLIO } from "@/lib/portfolio/config";
import { masterPath } from "@/lib/portfolio/pipeline";
import { isUuid } from "@/lib/portfolio/schemas";

// Shows one private master to the admin. The browser asks this address; the
// server checks the admin and that the picture belongs to the project, then
// answers with a redirect to a link that works for one minute.
const NO_STORE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const SIGNED_SECONDS = 60;

function notFound() {
  return new Response("Not found", { status: 404, headers: NO_STORE });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; mediaId: string }> }) {
  const ctx = await getAdminContext();
  if (!ctx) return notFound();

  const { id, mediaId } = await params;
  if (!isUuid(id) || !isUuid(mediaId)) return notFound();

  const { data } = await ctx.db.from("project_media").select("id").eq("id", mediaId).eq("project_id", id).maybeSingle();
  if (!data) return notFound();

  const signed = await ctx.db.storage.from(PORTFOLIO.privateBucket).createSignedUrl(masterPath(id, mediaId), SIGNED_SECONDS);
  const url = signed.data?.signedUrl;
  if (signed.error || !url) return notFound();
  try {
    if (new URL(url).origin !== new URL(getSupabaseUrl()).origin) return notFound();
  } catch {
    return notFound();
  }
  return new Response(null, { status: 302, headers: { ...NO_STORE, location: url } });
}
