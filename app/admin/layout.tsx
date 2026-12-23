import type { Metadata } from "next";
import { SessionGuard } from "../auth/session/session-guard";

// The admin area is never indexed and never leaks its addresses in Referer headers.
export const metadata: Metadata = {
  title: "Admin | Olutech Digital Lab",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-[#f6f8f9] text-[#0e1317]">
      {children}
      {/* Staff sessions are limited; this asks before ending one (see lib/auth/policy.ts). */}
      <SessionGuard />
    </div>
  );
}
