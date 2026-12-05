import "server-only";
import { createClient } from "@supabase/supabase-js";
import { readIntakeEnv } from "@/lib/intake/config";
import type { TrackingDeps, TrackingRow } from "@/lib/intake/tracking";

/** Real connections for the tracking page. The server key is used only here. */
export function realTrackingDeps(): TrackingDeps {
  const env = readIntakeEnv();
  const admin = createClient(env.supabaseUrl, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  return {
    env,
    async rpc(fn, args) {
      const { data, error } = await admin.rpc(fn, args);
      return { data, error: error ? { message: error.message, code: error.code } : null };
    },
    async findByTokenHash(hash) {
      const { data, error } = await admin
        .from("requests")
        .select("id,status,created_at,updated_at,email_verified_at,services(name)")
        .eq("tracking_token_hash", hash)
        .maybeSingle();
      if (error) throw new Error("lookup failed");
      if (!data) return null;
      const d = data as unknown as {
        id: string; status: string; created_at: string; updated_at: string;
        email_verified_at: string | null; services: { name: string } | { name: string }[] | null;
      };
      const svc = Array.isArray(d.services) ? d.services[0] : d.services;
      const row: TrackingRow = {
        id: d.id, status: d.status, created_at: d.created_at, updated_at: d.updated_at,
        email_verified_at: d.email_verified_at, serviceName: svc?.name ?? null,
      };
      return row;
    },
    async confirmByTokenHash(hash) {
      const { data: found, error: e1 } = await admin
        .from("requests").select("id").eq("tracking_token_hash", hash).maybeSingle();
      if (e1) throw new Error("lookup failed");
      if (!found) return false;
      const { error: e2 } = await admin
        .from("requests")
        .update({ email_verified_at: new Date().toISOString() })
        .eq("tracking_token_hash", hash)
        .is("email_verified_at", null);
      if (e2) throw new Error("update failed");
      return true;
    },
  };
}

export async function withTrackingDeps(run: (deps: TrackingDeps) => Promise<Response>): Promise<Response> {
  let deps: TrackingDeps;
  try {
    deps = realTrackingDeps();
  } catch (e) {
    console.error("[intake] configuration problem:", e instanceof Error ? e.message : e);
    return new Response(JSON.stringify({ error: "unavailable" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  return run(deps);
}
