import type { SessionClock } from "@/lib/auth/policy";

/**
 * What the staff session prompts should do at a given moment. Pure, so the order of
 * the rules (which is where such code goes wrong) is tested directly.
 *
 *   end     the hour is up, or 15 minutes have passed with no activity
 *   stepup  within the last 10 minutes of the hour: ask for an authenticator code
 *   warn    14 minutes without activity: ask "Are you still there?"
 *   none    nothing to show
 *
 * The code request wins over the idle question, because the hour is the nearer limit.
 */
export type Decision =
  | { kind: "end" }
  | { kind: "stepup"; remaining: number }
  | { kind: "warn"; remaining: number }
  | { kind: "none" };

export function decide(clock: SessionClock, serverNow: number, idleFor: number): Decision {
  const totalLeft = clock.started + clock.absoluteSeconds - serverNow;
  if (totalLeft <= 0) return { kind: "end" };
  if (totalLeft <= clock.stepUpLeadSeconds) return { kind: "stepup", remaining: totalLeft };
  if (idleFor >= clock.idleSeconds) return { kind: "end" };
  if (idleFor >= clock.idleWarnSeconds) return { kind: "warn", remaining: clock.idleSeconds - idleFor };
  return { kind: "none" };
}
