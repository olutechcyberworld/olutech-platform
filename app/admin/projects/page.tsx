import Link from "next/link";
import { Suspense } from "react";
import { AdminShell, StatusBadge } from "@/app/admin/_components/shell";
import { flashErr, flashOk, primary } from "@/app/admin/_components/styles";
import { formatWhen } from "@/lib/admin/desk";
import { requireAdmin } from "@/lib/auth/admin";
import { CONSENT_LABEL } from "@/lib/portfolio/config";
import { LIST_DONE } from "@/lib/portfolio/copy";

export default function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <ProjectsContent searchParams={searchParams} />
    </Suspense>
  );
}

type Row = {
  id: string;
  slug: string;
  title: string;
  is_published: boolean;
  consent_basis: string;
  updated_at: string;
  project_media: { count: number }[] | null;
};

async function ProjectsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/projects");
  const sp = await searchParams;
  const doneRaw = Array.isArray(sp.done) ? sp.done[0] : sp.done;
  const { data, error } = await db
    .from("projects")
    .select("id, slug, title, is_published, consent_basis, updated_at, project_media(count)")
    .order("updated_at", { ascending: false });
  if (error) console.error("[admin] project list failed:", error.code ?? "unknown");
  const rows = (data ?? []) as unknown as Row[];

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <Link href="/admin/projects/new" className={`${primary} inline-flex items-center`}>
          New project
        </Link>
      </div>
      <p className="mt-1 text-sm text-[#4a5761]">The portfolio entries shown on the public site once they are published.</p>
      {doneRaw && LIST_DONE[doneRaw] ? (
        <p role="status" className={flashOk}>
          {LIST_DONE[doneRaw]}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className={flashErr}>
          The project list could not be loaded just now. Reload the page; if it keeps happening, check the server log.
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-sm">No projects yet. Create the first one.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-md border border-[#c9d1d6] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#c9d1d6] bg-[#eef1f3]">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Title</th>
                <th scope="col" className="px-3 py-2 font-medium">Status</th>
                <th scope="col" className="px-3 py-2 font-medium">Why it may be shown</th>
                <th scope="col" className="px-3 py-2 font-medium">Pictures</th>
                <th scope="col" className="px-3 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-[#e3e8eb] last:border-0">
                  <td className="px-3 py-2">
                    <Link href={`/admin/projects/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                      {r.title}
                    </Link>
                    <div className="text-xs text-[#4a5761]">/portfolio/{r.slug}</div>
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.is_published ? "accepted" : "declined"} label={r.is_published ? "Published" : "Draft"} />
                  </td>
                  <td className="px-3 py-2">{CONSENT_LABEL[r.consent_basis] ?? r.consent_basis}</td>
                  <td className="px-3 py-2">{r.project_media?.[0]?.count ?? 0}</td>
                  <td className="px-3 py-2">{formatWhen(r.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
