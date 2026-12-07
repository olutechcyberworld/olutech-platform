import { signedAttachmentUrl } from "@/lib/admin/queries";
import { getAdminContext } from "@/lib/auth/admin";
import { getSupabaseUrl } from "@/lib/env";

// Opens one attachment for the admin. The browser asks this address; the server
// checks the admin, then answers with a redirect to a link that works for one
// minute. Nothing long-lived is ever placed in a page.
const NO_STORE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

function notFound() {
  return new Response("Not found", { status: 404, headers: NO_STORE });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const ctx = await getAdminContext();
  if (!ctx) return notFound();

  const { id, fileId } = await params;
  const url = await signedAttachmentUrl(ctx.db, id, fileId, new URL(getSupabaseUrl()).origin);
  if (!url) return notFound();

  return new Response(null, { status: 302, headers: { ...NO_STORE, location: url } });
}
