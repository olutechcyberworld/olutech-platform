import { z } from "zod";
import { CONSENT_BASES, IMAGE_KINDS } from "./config";
import { parseYouTubeId } from "@/lib/site/youtube";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** "Smart Energy: ESP32 Edition" -> "smart-energy-esp32-edition" (at most 80 characters). */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

/** Tags typed as one comma-separated line. Duplicates are ignored (case-insensitive). */
export function parseTags(raw: string): string[] {
  const out: string[] = [];
  const keys = new Set<string>();
  for (const part of raw.split(",")) {
    const t = part.trim().replace(/\s+/g, " ");
    if (t && !keys.has(t.toLowerCase())) {
      keys.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

export const projectInput = z
  .object({
    title: z.string().trim().min(3, "Give the project a title of at least 3 characters").max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and single hyphens")
      .max(80),
    problem: z.preprocess(blankToNull, z.string().trim().max(1500).nullable()),
    outcome: z.string().trim().min(10, "Describe the outcome in at least 10 characters").max(1500),
    tags: z.array(z.string().min(1).max(30)).max(8, "At most 8 tags"),
    serviceId: z.preprocess(blankToNull, z.string().regex(UUID).nullable()),
    consentBasis: z.enum(CONSENT_BASES),
    consentNote: z.preprocess(blankToNull, z.string().trim().max(1000).nullable()),
  })
  .superRefine((v, ctx) => {
    if (v.consentBasis === "legacy_client_permission" && !v.consentNote) {
      ctx.addIssue({
        code: "custom",
        path: ["consentNote"],
        message: "Say how and when the client agreed (for example a WhatsApp message and its date)",
      });
    }
  });
export type ProjectInput = z.infer<typeof projectInput>;

export const mediaDetails = z.object({
  kind: z.enum(IMAGE_KINDS),
  caption: z.preprocess(blankToNull, z.string().trim().max(300).nullable()),
  alt: z.preprocess(blankToNull, z.string().trim().max(200).nullable()),
});

export const videoInput = z.object({
  url: z
    .string()
    .trim()
    .max(300)
    .refine((u) => parseYouTubeId(u) !== null, "Paste a youtube.com or youtu.be link"),
  caption: z.preprocess(blankToNull, z.string().trim().max(300).nullable()),
});
