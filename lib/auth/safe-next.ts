export const DEFAULT_PATH = "/dashboard";
// Never send people back into the sign-in machinery itself.
const BLOCKED_PREFIXES = ["/auth", "/login"];

/**
 * Turn an untrusted "where to go after sign-in" value into a safe,
 * same-site path. Anything that could leave this site, or that is not a
 * plain path, falls back to the default. Attackers like to pass values such
 * as "//evil.com", "/\evil.com" or "https://evil.com", so we reject them all.
 */
export function safeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 500) {
    return DEFAULT_PATH;
  }
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return DEFAULT_PATH;
  }
  // Reject control characters (including tabs and newlines).
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return DEFAULT_PATH;
  }

  // Resolve against a throwaway origin; a safe path must stay on that origin.
  const base = "http://placeholder.invalid";
  let parsed: URL;
  try {
    parsed = new URL(raw, base);
  } catch {
    return DEFAULT_PATH;
  }
  if (parsed.origin !== base) {
    return DEFAULT_PATH;
  }

  const path = parsed.pathname + parsed.search;
  if (BLOCKED_PREFIXES.some((p) => parsed.pathname === p || parsed.pathname.startsWith(`${p}/`))) {
    return DEFAULT_PATH;
  }
  return path;
}
