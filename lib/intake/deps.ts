import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { INTAKE, readIntakeEnv } from "@/lib/intake/config";
import { newToken } from "@/lib/intake/crypto";
import { trackingEmailSender } from "@/lib/intake/email";
import type { IntakeDeps } from "@/lib/intake/handlers";
import { verifyTurnstile } from "@/lib/intake/turnstile";

const BUCKET = "request-files";

/**
 * Wire the handlers to the real services. The server (secret) key lives
 * only here and never leaves the server; every call it makes was already
 * authorised by the handler, because the key bypasses row-level security.
 */
export function realDeps(): IntakeDeps {
  const env = readIntakeEnv();
  const admin = createClient(env.supabaseUrl, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const files = admin.storage.from(BUCKET);

  return {
    env,

    async getSession() {
      const store = await cookies();
      const supabase = createServerClient(env.supabaseUrl, env.publishableKey, {
        cookies: { getAll: () => store.getAll(), setAll: () => {} },
      });
      const { data, error } = await supabase.auth.getClaims();
      const claims = data?.claims;
      if (error || !claims?.sub) return null;
      return {
        userId: String(claims.sub),
        email: typeof claims.email === "string" ? claims.email : null,
      };
    },

    verifyTurnstile: (token, remoteIp) =>
      verifyTurnstile({
        token,
        secret: env.turnstileSecret,
        remoteIp,
        expectedAction: INTAKE.turnstileAction,
        allowedHostnames: [env.siteHostname],
        strict: env.isProduction,
      }),

    async rpc(fn, args) {
      const { data, error } = await admin.rpc(fn, args);
      return { data, error: error ? { message: error.message, code: error.code } : null };
    },

    async lookupSlug(table, slug) {
      const query =
        table === "services"
          ? admin.from("services").select("id").eq("slug", slug).eq("is_active", true)
          : admin.from("projects").select("id").eq("slug", slug).eq("is_published", true);
      const { data } = await query.maybeSingle();
      return data?.id ?? null;
    },

    storage: {
      async createSignedUploadUrl(path) {
        const { data, error } = await files.createSignedUploadUrl(path);
        return error || !data ? null : { path: data.path, token: data.token };
      },
      async download(path) {
        const { data, error } = await files.download(path);
        return error || !data ? null : Buffer.from(await data.arrayBuffer());
      },
      async upload(path, data, contentType) {
        const { error } = await files.upload(path, data, { contentType, upsert: false });
        return !error;
      },
      async remove(paths) {
        const { error } = await files.remove(paths);
        return !error;
      },
    },

    sendEmail: trackingEmailSender({ isProduction: env.isProduction }),
    newToken,
    newUuid: () => crypto.randomUUID(),
  };
}

/** Run a handler; a missing setting becomes a clean 503 instead of a crash. */
export async function withDeps(run: (deps: IntakeDeps) => Promise<Response>): Promise<Response> {
  let deps: IntakeDeps;
  try {
    deps = realDeps();
  } catch (e) {
    console.error("[intake] configuration problem:", e instanceof Error ? e.message : e);
    return new Response(JSON.stringify({ error: "unavailable" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  return run(deps);
}
