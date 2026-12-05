import { withDeps } from "@/lib/intake/deps";
import { handlePrepare } from "@/lib/intake/handlers";

export async function POST(request: Request) {
  return withDeps((deps) => handlePrepare(request, deps));
}
