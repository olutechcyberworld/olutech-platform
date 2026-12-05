import { isIP } from "node:net";

/**
 * Turn the value of the trusted client-address header into one key per
 * visitor. When a header holds a list ("a, b, c"), proxies APPEND, so the
 * last entry is the one our own trusted proxy saw; earlier entries can be
 * forged by the visitor. IPv6 visitors normally hold a whole /64, so they are
 * keyed by that prefix; otherwise one visitor could mint endless keys.
 * Returns null when no usable address is present.
 */
export function extractClientIp(headerValue: string | null | undefined): string | null {
  return parseClientIp(headerValue)?.key ?? null;
}

/**
 * Same as extractClientIp, but also returns the plain address (for the
 * Turnstile "remoteip" field). The plain address is never stored.
 */
export function parseClientIp(
  headerValue: string | null | undefined,
): { raw: string; key: string } | null {
  if (!headerValue) return null;
  const parts = headerValue.split(",").map((s) => s.trim()).filter(Boolean);
  const last = parts[parts.length - 1];
  if (!last) return null;
  const raw = cleanIp(last);
  if (!raw) return null;
  const key = normalizeIp(raw);
  return key ? { raw, key } : null;
}

/** Strip a port, brackets or zone id; return the bare address, or null if it is not an address. */
export function cleanIp(input: string): string | null {
  let v = input.trim();
  if (v.startsWith("[")) {
    const end = v.indexOf("]");
    if (end === -1) return null;
    v = v.slice(1, end);
  } else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(v)) {
    v = v.slice(0, v.lastIndexOf(":"));
  }
  const zone = v.indexOf("%");
  if (zone !== -1) v = v.slice(0, zone);
  return isIP(v) ? v : null;
}

export function normalizeIp(raw: string): string | null {
  const v = cleanIp(raw);
  if (!v) return null;
  const kind = isIP(v);
  if (kind === 4) return v;

  const groups = expandIPv6(v);
  if (!groups) return null;
  // IPv4-mapped (::ffff:a.b.c.d) behaves like the IPv4 address.
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return `${groups[6] >> 8}.${groups[6] & 255}.${groups[7] >> 8}.${groups[7] & 255}`;
  }
  return `v6:${groups.slice(0, 4).map((g) => g.toString(16)).join(":")}`;
}

function expandIPv6(v: string): number[] | null {
  let s = v;
  const m = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) {
    if (isIP(m[2]) !== 4) return null;
    const o = m[2].split(".").map(Number);
    s = `${m[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups: string[];
  if (halves.length === 1) {
    groups = head;
  } else {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  }
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => (/^[0-9a-fA-F]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}
