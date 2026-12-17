import Link from "next/link";
import { Suspense } from "react";
import { AdminShell } from "@/app/admin/_components/shell";
import { requireAdmin } from "@/lib/auth/admin";
import { EMPTY_PROJECT, ProjectForm } from "../_components/project-form";

export default function NewProjectPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-4 py-6 text-sm">Loading...</p>}>
      <NewProjectContent />
    </Suspense>
  );
}

async function NewProjectContent() {
  const { db } = await requireAdmin("/admin/projects/new");
  const { data } = await db.from("services").select("id, name").order("sort_order", { ascending: true });
  const services = (data ?? []).map((s) => ({ id: String(s.id), name: String(s.name) }));

  return (
    <AdminShell>
      <p className="text-sm">
        <Link href="/admin/projects" className="underline underline-offset-4">
          Projects
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">New project</h1>
      <p className="mt-1 text-sm text-[#4a5761]">Create the entry first, then add its pictures. A new project is a draft and is not shown on the site.</p>
      <ProjectForm mode="create" initial={EMPTY_PROJECT} services={services} />
    </AdminShell>
  );
}
