import "server-only";

/**
 * Request intake: every tunable number lives here, so a limit can change
 * without touching the logic. The matching database limits are in
 * migration 0006 (ticket allowance, holding-folder fuse).
 */
export const INTAKE = {
  maxFiles: 5,
  /** Matches the request-files bucket limit (10 MiB). */
  maxInputBytesPerFile: 10 * 1024 * 1024,
  /** Every rebuilt image is kept at or below this, so a ticket can promise it. */
  maxOutputBytesPerFile: 4 * 1024 * 1024,
  /** Refuse to decode anything larger than this many pixels (decompression bombs). */
  maxInputPixels: 25_000_000,
  /** Longest side of a rebuilt image. */
  maxOutputDimension: 2000,
  ticketTtlSeconds: 1800,
  /** Keep in step with the 0006 default (300 MiB). */
  defaultPendingCapBytes: 300 * 1024 * 1024,
  bodyLimitPrepareBytes: 8 * 1024,
  bodyLimitSubmitBytes: 32 * 1024,
  turnstileAction: "request",
  sweepOlderThanHours: 3,
  sweepMaxRounds: 10,
  limits: {
    ipAny: { bucket: "ip_any", windowSeconds: 3600, limit: 20 },
    ipFilesHour: { bucket: "ip_files_h", windowSeconds: 3600, limit: 5 },
    ipFilesDay: { bucket: "ip_files_d", windowSeconds: 86400, limit: 10 },
    userFiles: { bucket: "user_files", windowSeconds: 3600, limit: 5 },
    emailDay: { bucket: "email_day", windowSeconds: 86400, limit: 3 },
    emailMail: { bucket: "email_mail", windowSeconds: 600, limit: 1 },
    ipTrack: { bucket: "ip_track", windowSeconds: 3600, limit: 60 },
  },
} as const;

export type RateRule = { bucket: string; windowSeconds: number; limit: number };

export const DECLARED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PENDING_EXT: Record<(typeof DECLARED_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type IntakeEnv = {
  siteUrl: string;
  siteOrigin: string;
  siteHostname: string;
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
  turnstileSecret: string;
  hmacSecret: string;
  /** Name of the request header the host sets with the real client address. */
  trustedIpHeader: string;
  cronSecret: string | undefined;
  pendingCapBytes: number;
  isProduction: boolean;
};

function need(src: Record<string, string | undefined>, name: string): string {
  const v = src[name];
  if (!v || !v.trim()) {
    throw new Error(`Missing environment variable ${name} (see lib/intake/README.md)`);
  }
  return v.trim();
}

export function readIntakeEnv(
  src: Record<string, string | undefined> = process.env,
): IntakeEnv {
  const siteUrl = need(src, "NEXT_PUBLIC_SITE_URL");
  const site = new URL(siteUrl);
  const hmacSecret = need(src, "INTAKE_HMAC_SECRET");
  if (hmacSecret.length < 32) {
    throw new Error("INTAKE_HMAC_SECRET must be at least 32 characters");
  }
  const isProduction = src.NODE_ENV === "production";
  const header = (src.TRUSTED_IP_HEADER ?? "").trim().toLowerCase();
  if (isProduction && !header) {
    throw new Error("TRUSTED_IP_HEADER is required in production (see lib/intake/README.md)");
  }
  // An empty or blank value counts as "not set" (otherwise Number("") is 0 and
  // the holding-folder fuse would refuse every file ticket).
  const capText = src.INTAKE_PENDING_CAP_BYTES?.trim();
  const cap = capText ? Number(capText) : INTAKE.defaultPendingCapBytes;
  if (!Number.isFinite(cap) || cap < 0) {
    throw new Error("INTAKE_PENDING_CAP_BYTES must be a non-negative number");
  }
  return {
    siteUrl: site.origin,
    siteOrigin: site.origin,
    siteHostname: site.hostname,
    supabaseUrl: need(src, "NEXT_PUBLIC_SUPABASE_URL"),
    publishableKey: need(src, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    secretKey: need(src, "SUPABASE_SECRET_KEY"),
    turnstileSecret: need(src, "TURNSTILE_SECRET_KEY"),
    hmacSecret,
    trustedIpHeader: header || "x-forwarded-for",
    cronSecret: src.CRON_SECRET?.trim() || undefined,
    pendingCapBytes: cap,
    isProduction,
  };
}
