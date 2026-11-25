import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Run only where a session can matter. Public pages stay untouched so they
// can be prepared in advance and served fast. Add new private areas here
// (for example "/admin/:path*") when they are created.
export const config = {
  matcher: ["/login", "/auth/:path*", "/dashboard/:path*"],
};
