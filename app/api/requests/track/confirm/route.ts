import { handleConfirm } from "@/lib/intake/tracking";
import { withTrackingDeps } from "@/lib/intake/tracking-deps";

export async function POST(request: Request) {
  return withTrackingDeps((deps) => handleConfirm(request, deps));
}
