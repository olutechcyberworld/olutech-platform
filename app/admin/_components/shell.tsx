import Link from "next/link";
import { signOut } from "@/app/auth/actions";

/** Rendered only AFTER the admin check has passed, never around it. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-[#c9d1d6] bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <nav aria-label="Admin" className="flex items-center gap-6 text-sm">
            <span className="font-semibold">Olutech admin</span>
            <Link href="/admin/requests" className="rounded px-1 py-1 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
              Requests
            </Link>
            <Link href="/admin/projects" className="rounded px-1 py-1 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
              Projects
            </Link>
            <Link href="/admin/clients" className="rounded px-1 py-1 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
              Clients
            </Link>
          </nav>
          <form action={signOut}>
            <button type="submit" className="min-h-11 rounded-md border border-[#9aa6ae] px-3 text-sm hover:bg-[#eef1f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5fbf]">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}

const BADGE: Record<string, string> = {
  new: "bg-[#e3edfb] text-[#173f7d]",
  reviewing: "bg-[#fff1cc] text-[#6b4d00]",
  quoted: "bg-[#ece6fa] text-[#46277f]",
  accepted: "bg-[#dff2e5] text-[#17592b]",
  declined: "bg-[#e7eaed] text-[#3a464f]",
  spam: "bg-[#fbe5e3] text-[#7a1913]",
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[status] ?? BADGE.declined}`}>
      {label}
    </span>
  );
}
