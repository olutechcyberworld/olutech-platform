import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSiteUrl, getSupabaseSecretKey, getSupabaseUrl } from "@/lib/env";
import { closedEmailSender } from "./email";
import type { Candidate, RetentionDeps } from "./sweep";

type Row = {
  request_id: string;
  contact_email: string;
  contact_name: string;
  status: string;
  created_at: string;
  notified_at: string | null;
};

/**
 * The real connections for the retention sweep: the database functions of migration
 * 0011 (callable only with the server key), Storage, and the email provider. Built only
 * inside the cron route, after it has checked the shared secret.
 */
export function realRetentionDeps(): RetentionDeps {
  const admin = createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const sendClosed = closedEmailSender({ siteUrl: getSiteUrl() });

  return {
    now: () => Date.now(),
    async candidates(days, limit) {
      const { data, error } = await admin.rpc("retention_candidates", { p_days: days, p_limit: limit });
      if (error || !Array.isArray(data)) {
        console.error("[retention] could not list due requests:", error?.code ?? "unknown");
        return null;
      }
      return (data as Row[]).map<Candidate>((r) => ({
        requestId: r.request_id,
        email: r.contact_email,
        name: r.contact_name,
        status: r.status,
        createdAt: r.created_at,
        notifiedAt: r.notified_at,
      }));
    },
    sendClosed,
    async markNotified(requestId) {
      const { data, error } = await admin.rpc("retention_mark_notified", { p_request_id: requestId });
      if (error) console.error("[retention] could not record the notice:", error.code ?? "unknown");
      return !error && data === true;
    },
    async deleteRequest(requestId, days) {
      const { data, error } = await admin.rpc("retention_delete_request", { p_request_id: requestId, p_days: days });
      if (error) {
        console.error("[retention] could not delete a request:", error.code ?? "unknown");
        return "error";
      }
      return Array.isArray(data) ? (data as string[]) : null;
    },
    async removeFiles(paths) {
      const { error } = await admin.storage.from("request-files").remove(paths);
      if (error) console.error("[retention] could not remove files:", error.message);
      return !error;
    },
  };
}
