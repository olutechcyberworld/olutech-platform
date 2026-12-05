import { z } from "zod";
import { DECLARED_TYPES, INTAKE } from "@/lib/intake/config";

// These mirror the database checks on public.requests, so a refusal here
// is the same refusal the database would give, with a friendlier message.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const whatsapp = z.preprocess(
  (v) => {
    if (typeof v !== "string") return v;
    const s = v.replace(/[\s\-().]/g, "");
    return s === "" ? undefined : s;
  },
  z.string().regex(/^\+?[0-9]{7,15}$/).optional(),
);

const slug = z.preprocess(emptyToUndefined, z.string().regex(/^[a-z0-9-]{1,80}$/).optional());

export const prepareBody = z.strictObject({
  turnstileToken: z.string().min(1).max(2048),
  files: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(255),
        size: z.number().int().positive().max(INTAKE.maxInputBytesPerFile),
        type: z.enum(DECLARED_TYPES),
      }),
    )
    .max(INTAKE.maxFiles)
    .default([]),
});

export const submitBody = z.strictObject({
  ticket: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  fields: z.strictObject({
    name: z.string().trim().min(1).max(120),
    // Optional here: a signed-in ticket takes the account's own email instead.
    email: z.preprocess(
      emptyToUndefined,
      z.string().trim().toLowerCase().max(254).regex(EMAIL).optional(),
    ),
    whatsapp,
    description: z.string().trim().min(10).max(5000),
    serviceSlug: slug,
    projectSlug: slug,
    source: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  }),
  files: z
    .array(
      z.strictObject({
        path: z.string().min(1).max(300),
        name: z.string().max(255).optional(),
      }),
    )
    .max(INTAKE.maxFiles)
    .default([]),
});

export type PrepareBody = z.infer<typeof prepareBody>;
export type SubmitBody = z.infer<typeof submitBody>;

/** Make an uploaded file name safe to store and show: no folders, no control characters. */
export function safeFileName(raw: string | undefined): string {
  const base = (raw ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim().slice(0, 255);
  return cleaned || "image";
}
