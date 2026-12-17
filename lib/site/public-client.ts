import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A Supabase client for public, read-only pages. It carries no session and no
 * cookies, so it is safe inside cached code: it can only see what row-level
 * security shows to an anonymous visitor.
 */
export function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase public settings are missing (see .env.example).");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
