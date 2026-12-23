/**
 * Request retention (owner decision, 20 December 2026): a request that does not become
 * an order is closed and deleted after 7 days, and the person is emailed.
 * The same number appears in the public service schedule (lib/site/schedule.ts); a test
 * keeps the two together.
 */
export const RETENTION = {
  /** Days from the day a request was received. */
  days: 7,
  /**
   * If the closing email cannot be sent (provider down, no provider set up), the sweep
   * keeps retrying for this long after the deadline and then deletes anyway: the
   * promise to delete matters more than the courtesy of the notice.
   */
  graceHours: 24,
  /** Requests handled per round, and rounds per run. */
  batch: 50,
  maxRounds: 4,
} as const;

/**
 * The sweep starts in dry-run mode: it reports what it would do and changes nothing.
 * Only the exact value RETENTION_DRY_RUN=false turns deletion on, so a typo or a missing
 * setting is safe.
 */
export function isDryRun(src: Record<string, string | undefined> = process.env): boolean {
  return src.RETENTION_DRY_RUN !== "false";
}
