"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { STATUSES, isUuid } from "@/lib/admin/desk";
import { getAdminContext } from "@/lib/auth/admin";

// Server actions are separate entry points, reachable by a direct POST, so each
// one repeats the admin check itself. Next.js also compares the Origin header
// with the Host header before an action runs.

const NOTE_MAX = 2000;

function text(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v : "";
}

function back(id: string, key: "done" | "error", value: string): never {
  redirect(`/admin/requests/${id}?${key}=${value}`);
}

const statusInput = z.object({
  status: z.enum(STATUSES),
  note: z.string().max(NOTE_MAX),
});

export async function changeStatus(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/requests");

  const parsed = statusInput.safeParse({ status: text(formData.get("status")), note: text(formData.get("note")) });
  if (!parsed.success) back(id, "error", "invalid");

  const { error } = await ctx.db.rpc("set_request_status", {
    p_request_id: id,
    p_status: parsed.data.status,
    p_note: parsed.data.note.trim() || null,
  });
  if (error) {
    console.error("[admin] set_request_status failed:", error.code ?? "unknown");
    back(id, "error", error.message.includes("Request not found") ? "not_found" : "failed");
  }
  back(id, "done", "status");
}

const noteInput = z.object({ note: z.string().trim().min(1).max(NOTE_MAX) });

export async function addNote(formData: FormData): Promise<void> {
  const ctx = await getAdminContext();
  if (!ctx) notFound();

  const id = text(formData.get("id"));
  if (!isUuid(id)) redirect("/admin/requests");

  const parsed = noteInput.safeParse({ note: text(formData.get("note")) });
  if (!parsed.success) back(id, "error", "invalid");

  const { error } = await ctx.db.rpc("add_request_note", { p_request_id: id, p_note: parsed.data.note });
  if (error) {
    console.error("[admin] add_request_note failed:", error.code ?? "unknown");
    back(id, "error", error.message.includes("Request not found") ? "not_found" : "failed");
  }
  back(id, "done", "note");
}
