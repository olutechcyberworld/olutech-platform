import { withDeps } from "@/lib/intake/deps";
import { handleSweep } from "@/lib/intake/handlers";

// Schedulers call GET (Vercel Cron) or POST; both need the bearer secret.
export async function GET(request: Request) {
  return withDeps((deps) => handleSweep(request, deps));
}

export async function POST(request: Request) {
  return withDeps((deps) => handleSweep(request, deps));
}
