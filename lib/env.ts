import "server-only";

/**
 * Read a required environment variable, failing loudly with a clear message
 * instead of letting an undefined value travel into the Supabase client.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Check .env.local (see .env.example).`,
    );
  }
  return value;
}

/** The public origin of this site, with no trailing slash. */
export function getSiteUrl(): string {
  const raw = required("NEXT_PUBLIC_SITE_URL");
  const url = new URL(raw); // throws on a malformed value
  return url.origin;
}

export function getSupabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabasePublishableKey(): string {
  return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
}

/** The server (secret) key. Bypasses row-level security: use it only after an explicit authorisation check. */
export function getSupabaseSecretKey(): string {
  return required("SUPABASE_SECRET_KEY");
}
