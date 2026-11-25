import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase client for code that runs in the browser (Client Components).
 * Sign-in itself goes through server actions, so this is only needed for
 * browser-side features added later, such as realtime subscriptions.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
