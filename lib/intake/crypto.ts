import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** 32 random bytes as 43 URL-safe characters. Used for tickets and tracking links. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Lowercase hex SHA-256. The database stores only this, never the token. */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Keyed hash for rate-limit keys. A plain hash of an IPv4 address can be
 * reversed by trying every address; a keyed one cannot without the secret.
 */
export function hmacKey(secret: string, scope: string, value: string): string {
  return createHmac("sha256", secret).update(`${scope}:${value}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ha = Buffer.from(sha256Hex(a), "hex");
  const hb = Buffer.from(sha256Hex(b), "hex");
  return timingSafeEqual(ha, hb);
}
