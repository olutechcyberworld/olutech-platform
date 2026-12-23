import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Checks a 6-digit code against authenticators, in order, until one accepts it.
 * Each authenticator (each phone) has its own secret, and a person may have two, so a
 * code is tried against each confirmed one. Returns true on the first success.
 */
export async function verifyAgainst(db: Db, factorIds: readonly string[], code: string): Promise<boolean> {
  for (const factorId of factorIds.slice(0, 10)) {
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code });
    if (!error) return true;
  }
  return false;
}

/**
 * Which authenticators may be tried for a posted factor id. A factor that is already
 * confirmed (signing in) is tried first, then the person's other confirmed ones, so a
 * code from either device works. A factor that is not yet confirmed (setting up a new
 * device) is tried alone: a code from the old device must not "confirm" the new one.
 * Returns null when the posted factor is not the person's own.
 */
export function candidateFactors(
  list: { all: readonly { id: string; status: string }[]; totp: readonly { id: string }[] },
  postedId: string,
): string[] | null {
  const posted = list.all.find((f) => f.id === postedId);
  if (!posted) return null;
  if (posted.status !== "verified") return [postedId];
  return [postedId, ...list.totp.map((f) => f.id).filter((id) => id !== postedId)];
}
