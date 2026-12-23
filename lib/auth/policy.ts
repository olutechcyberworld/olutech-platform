import { DEFAULT_PATH, safeNextPath } from "@/lib/auth/safe-next";

/**
 * One file that says who may do what, and how long and how strongly they must be
 * signed in. Pure functions, no I/O, so every rule can be tested directly.
 *
 * The three roles are the database's own (profiles.role). "Staff" means a role
 * that works on the platform rather than buys from it: admin today, contributor
 * when the contributor screens exist. Anything that applies to staff is written
 * once here and read by the sign-in callback, the proxy and the page guards.
 */

export type Role = "client" | "contributor" | "admin";

export function isRole(value: unknown): value is Role {
  return value === "client" || value === "contributor" || value === "admin";
}

/** Roles that must prove a second factor (an authenticator code) after Google sign-in. */
export const MFA_ROLES: readonly Role[] = ["admin", "contributor"];

export function requiresMfa(role: Role | null): boolean {
  return role !== null && MFA_ROLES.includes(role);
}

/**
 * Where a person lands after signing in when they did not ask for a particular page.
 * The contributor area does not exist yet, so contributors use the dashboard; change
 * that one line when it does.
 */
export function roleHome(role: Role | null): string {
  if (role === "admin") return "/admin";
  return DEFAULT_PATH;
}

/**
 * The page to open once a sign-in or a second-factor check is finished. "No stated
 * destination" (the default path) means "my own home". A stated destination is kept.
 */
export function landingTarget(role: Role | null, rawNext: unknown): string {
  const next = safeNextPath(rawNext);
  return next === DEFAULT_PATH ? roleHome(role) : next;
}

/**
 * Where to send someone who has just signed in, or who opens the sign-in page while
 * already signed in. Staff who have not yet passed the second factor go there first.
 */
export function postSignInPath(role: Role | null, rawNext: unknown, aal: string | null | undefined): string {
  const target = landingTarget(role, rawNext);
  if (requiresMfa(role) && aal !== "aal2") return `/auth/mfa?next=${encodeURIComponent(target)}`;
  return target;
}

// ---------------------------------------------------------------- session limits

/**
 * How long a staff session may live, and how the person is warned. Owner decision of
 * 20 December 2026:
 *   - after 15 minutes without activity the session ends, but only after an
 *     "Are you still there?" prompt (shown at 14 minutes, so the person has a minute
 *     to answer);
 *   - a session lasts 1 hour in total. Nobody is cut off mid-work: 10 minutes before
 *     the hour the page asks for a code from the authenticator, and entering it starts
 *     a new hour. Ignoring the prompt ends the session at the hour.
 *
 * The browser shows the prompts (app/auth/session/session-guard.tsx); the proxy and the
 * page guards enforce the same limits on the server, so a copied cookie used without
 * the page still runs out. Because the browser reports activity at most every 30
 * seconds, the server's idle limit has a one-minute allowance (idleAllowanceSeconds)
 * and so never ends a session earlier than the prompt would.
 *
 * Supabase can also enforce a session length and an inactivity timeout, on the Pro plan
 * only. When the project moves to Pro, set a time-box of 1 hour and an inactivity
 * timeout of 15 minutes there as a second layer.
 */
export type SessionLimits = {
  idleSeconds: number;
  idleAllowanceSeconds: number;
  idleWarnSeconds: number;
  absoluteSeconds: number;
  stepUpLeadSeconds: number;
};

const STAFF_LIMITS: SessionLimits = {
  idleSeconds: 15 * 60,
  idleAllowanceSeconds: 60,
  idleWarnSeconds: 14 * 60,
  absoluteSeconds: 60 * 60,
  stepUpLeadSeconds: 10 * 60,
};

export const SESSION_LIMITS: Partial<Record<Role, SessionLimits>> = {
  admin: STAFF_LIMITS,
  contributor: STAFF_LIMITS,
};

export function limitsFor(role: Role | null): SessionLimits | null {
  return (role && SESSION_LIMITS[role]) || null;
}

/** The staff areas of the site and who may open each. */
export const STAFF_AREAS: readonly { prefix: string; roles: readonly Role[] }[] = [
  { prefix: "/admin", roles: ["admin"] },
  { prefix: "/contributor", roles: ["contributor", "admin"] },
];

export function staffAreaFor(pathname: string) {
  return STAFF_AREAS.find((a) => pathname === a.prefix || pathname.startsWith(`${a.prefix}/`)) ?? null;
}

/** What the session stamp (see stamp.ts) records. Times are whole seconds since 1970. */
export type Stamp = { role: Role; started: number; seen: number };

export type Verdict = "ok" | "idle" | "too_old";

export function stampVerdict(stamp: Stamp, now: number): Verdict {
  const limits = limitsFor(stamp.role);
  if (!limits) return "ok";
  if (now - stamp.started >= limits.absoluteSeconds) return "too_old";
  if (now - stamp.seen >= limits.idleSeconds + limits.idleAllowanceSeconds) return "idle";
  return "ok";
}

/** What the browser needs to run its prompts. All times are whole seconds since 1970 (the server's clock). */
export type SessionClock = {
  now: number;
  started: number;
  seen: number;
  idleSeconds: number;
  idleWarnSeconds: number;
  absoluteSeconds: number;
  stepUpLeadSeconds: number;
};

export function sessionClock(stamp: Stamp, now: number): SessionClock | null {
  const l = limitsFor(stamp.role);
  if (!l) return null;
  return {
    now,
    started: stamp.started,
    seen: stamp.seen,
    idleSeconds: l.idleSeconds,
    idleWarnSeconds: l.idleWarnSeconds,
    absoluteSeconds: l.absoluteSeconds,
    stepUpLeadSeconds: l.stepUpLeadSeconds,
  };
}
