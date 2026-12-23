import { RETENTION } from "./config";

/**
 * Closes and deletes requests that did not become an order within the retention
 * period. All side effects go through `deps`, so the order of steps (the part that
 * matters here) is tested with fakes.
 *
 * Per due request, in this order:
 *   1. Spam is deleted without an email. Anything else is emailed first, unless it
 *      already was (a retry after a crash), and that is recorded.
 *   2. If the email could not be sent, the request is left for the next run, until the
 *      grace period has also passed; then it is deleted without the notice.
 *   3. The database row is deleted (the database re-checks that the request is still
 *      due and not accepted, and refuses otherwise).
 *   4. The photo files are removed from storage. A failure there is only reported: the
 *      hourly intake cleanup removes orphaned files within hours.
 */

export type Candidate = {
  requestId: string;
  email: string;
  name: string;
  status: string;
  createdAt: string;
  notifiedAt: string | null;
};

export type RetentionDeps = {
  now(): number;
  candidates(days: number, limit: number): Promise<Candidate[] | null>;
  /** True when the message was handed to the email provider. */
  sendClosed(c: Candidate, days: number): Promise<boolean>;
  markNotified(requestId: string): Promise<boolean>;
  /** The photo paths, null when the request is no longer due, or "error". */
  deleteRequest(requestId: string, days: number): Promise<string[] | null | "error">;
  removeFiles(paths: string[]): Promise<boolean>;
};

export type RetentionReport = {
  dryRun: boolean;
  /** Requests found due in this run (every round together). */
  due: number;
  spam: number;
  /** Closing emails handed to the provider. */
  notified: number;
  emailFailed: number;
  /** Left for the next run because the email could not be sent yet. */
  deferred: number;
  deleted: number;
  /** Deleted after the grace period without a notice. */
  deletedWithoutNotice: number;
  /** No longer due when the delete ran (for example accepted a moment ago). */
  skipped: number;
  filesRemoved: number;
  fileFailures: number;
  failed: boolean;
};

const empty = (dryRun: boolean): RetentionReport => ({
  dryRun, due: 0, spam: 0, notified: 0, emailFailed: 0, deferred: 0, deleted: 0,
  deletedWithoutNotice: 0, skipped: 0, filesRemoved: 0, fileFailures: 0, failed: false,
});

export async function sweepRetention(
  deps: RetentionDeps,
  options: { dryRun: boolean; days?: number; graceHours?: number; batch?: number; maxRounds?: number },
): Promise<RetentionReport> {
  const days = options.days ?? RETENTION.days;
  const graceMs = (options.graceHours ?? RETENTION.graceHours) * 3_600_000;
  const batch = options.batch ?? RETENTION.batch;
  const rounds = options.maxRounds ?? RETENTION.maxRounds;
  const report = empty(options.dryRun);

  const handled = new Set<string>();
  for (let round = 0; round < rounds; round++) {
    const list = await deps.candidates(days, batch);
    if (list === null) {
      report.failed = true;
      return report;
    }
    const fresh = list.filter((c) => !handled.has(c.requestId));
    if (fresh.length === 0) break;

    if (options.dryRun) {
      // Count only: nothing is sent, marked or deleted, and no one's details are logged.
      report.due += fresh.length;
      report.spam += fresh.filter((c) => c.status === "spam").length;
      break;
    }

    let progress = false;
    for (const c of fresh) {
      handled.add(c.requestId);
      report.due += 1;
      const isSpam = c.status === "spam";
      if (isSpam) report.spam += 1;

      let noticeSent = true;
      if (!isSpam && c.notifiedAt === null) {
        const sent = await deps.sendClosed(c, days);
        if (sent) {
          report.notified += 1;
          // If recording it fails, the request is deleted next, so no second email can follow.
          await deps.markNotified(c.requestId);
        } else {
          report.emailFailed += 1;
          noticeSent = false;
          const dueAt = Date.parse(c.createdAt) + days * 86_400_000;
          if (!Number.isFinite(dueAt) || deps.now() < dueAt + graceMs) {
            report.deferred += 1;
            continue;
          }
        }
      }

      const paths = await deps.deleteRequest(c.requestId, days);
      if (paths === "error") {
        report.failed = true;
        continue;
      }
      if (paths === null) {
        report.skipped += 1;
        continue;
      }
      progress = true;
      report.deleted += 1;
      if (!noticeSent) report.deletedWithoutNotice += 1;
      if (paths.length > 0) {
        if (await deps.removeFiles(paths)) report.filesRemoved += paths.length;
        else report.fileFailures += 1;
      }
    }
    if (!progress || fresh.length < batch) break;
  }
  return report;
}
