import { PORTFOLIO, UPLOAD_TYPES } from "./config";

export type ClaimError = "bad_type" | "invalid" | "too_big";

/**
 * Cheap checks on what a file claims to be (its declared type and size). The
 * browser runs them before sending anything and the server runs them again;
 * the real check is the server's inspection of the bytes.
 */
export function checkFileClaim(sizeBytes: unknown, declaredType: unknown): ClaimError | null {
  if (typeof declaredType !== "string" || !(UPLOAD_TYPES as readonly string[]).includes(declaredType)) return "bad_type";
  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return "invalid";
  if (sizeBytes > PORTFOLIO.maxInputBytes) return "too_big";
  return null;
}
