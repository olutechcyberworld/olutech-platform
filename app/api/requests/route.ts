import { withDeps } from "@/lib/intake/deps";
import { handleSubmit } from "@/lib/intake/handlers";

export async function POST(request: Request) {
  return withDeps((deps) => handleSubmit(request, deps));
}
