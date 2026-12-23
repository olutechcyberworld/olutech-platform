import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Run only where a session can matter. Public pages stay untouched so they
// can be prepared in advance and served fast. Add new private areas here
// when they are created. The proxy only refreshes the session and redirects
// signed-out visitors; the admin check itself is repeated inside every admin
// page, action and route handler (lib/auth/admin.ts).
export const config = {
  matcher: ["/login", "/auth/:path*", "/dashboard/:path*", "/admin/:path*", "/contributor/:path*"],
};
