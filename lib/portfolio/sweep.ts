import { PORTFOLIO } from "./config";
import type { StoredEntry } from "./pipeline";

/**
 * The scheduled cleanup for portfolio storage. It removes only files that no
 * database row accounts for AND that are old enough not to be in the middle of
 * being created or published:
 *
 *   - holding files (_incoming/...) left behind by an interrupted upload
 *   - private masters whose picture row no longer exists
 *   - public copies that do not belong to a PUBLISHED project's picture
 *
 * The age limit matters: a master exists for a moment before its row is
 * recorded, and public copies exist while a project is still being published.
 */

export const SWEEP_GRACE_MS = 3 * 60 * 60 * 1000;

export type SweepDeps = {
  now(): number;
  list(bucket: string, folder: string): Promise<StoredEntry[] | null>;
  remove(bucket: string, paths: string[]): Promise<boolean>;
  /** Keys <project>/<media>.webp: every picture row, and those of published projects only. */
  mediaKeys(): Promise<{ all: Set<string>; ofPublished: Set<string> } | null>;
};

export type SweepReport = {
  incomingRemoved: number;
  privateRemoved: number;
  publicRemoved: number;
  failed: boolean;
};

const isOld = (e: StoredEntry, now: number) => {
  if (!e.createdAt) return false; // unknown age: keep
  const t = Date.parse(e.createdAt);
  return Number.isFinite(t) && now - t > SWEEP_GRACE_MS;
};

async function removeAll(deps: SweepDeps, bucket: string, keys: string[], report: SweepReport): Promise<number> {
  let removed = 0;
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    if (await deps.remove(bucket, chunk).catch(() => false)) removed += chunk.length;
    else report.failed = true;
  }
  return removed;
}

/** Old files in a bucket (one folder level deep) that `keep` does not accept. */
async function strays(
  deps: SweepDeps,
  bucket: string,
  report: SweepReport,
  keep: (key: string) => boolean,
  skipFolder?: string,
): Promise<string[]> {
  const now = deps.now();
  const root = await deps.list(bucket, "");
  if (!root) {
    report.failed = true;
    return [];
  }
  const out: string[] = [];
  for (const e of root) {
    if (!e.isFolder) {
      if (isOld(e, now)) out.push(e.name);
      continue;
    }
    if (e.name === skipFolder) continue;
    const inside = await deps.list(bucket, e.name);
    if (!inside) {
      report.failed = true;
      continue;
    }
    for (const f of inside) {
      const key = `${e.name}/${f.name}`;
      if (!f.isFolder && isOld(f, now) && !keep(key)) out.push(key);
    }
  }
  return out;
}

export async function sweepPortfolio(deps: SweepDeps): Promise<SweepReport> {
  const report: SweepReport = { incomingRemoved: 0, privateRemoved: 0, publicRemoved: 0, failed: false };
  const now = deps.now();

  // 1. Interrupted uploads.
  const inc = await deps.list(PORTFOLIO.privateBucket, PORTFOLIO.incomingPrefix);
  if (!inc) report.failed = true;
  const oldIncoming: string[] = [];
  for (const folder of inc ?? []) {
    if (!folder.isFolder) continue;
    const prefix = `${PORTFOLIO.incomingPrefix}/${folder.name}`;
    const files = await deps.list(PORTFOLIO.privateBucket, prefix);
    if (!files) {
      report.failed = true;
      continue;
    }
    for (const f of files) if (!f.isFolder && isOld(f, now)) oldIncoming.push(`${prefix}/${f.name}`);
  }
  report.incomingRemoved = await removeAll(deps, PORTFOLIO.privateBucket, oldIncoming, report);

  // 2 and 3 need to know which pictures the database accounts for.
  const keys = await deps.mediaKeys();
  if (!keys) {
    report.failed = true;
    return report;
  }
  const orphanMasters = await strays(deps, PORTFOLIO.privateBucket, report, (k) => keys.all.has(k), PORTFOLIO.incomingPrefix);
  report.privateRemoved = await removeAll(deps, PORTFOLIO.privateBucket, orphanMasters, report);

  const strayPublic = await strays(deps, PORTFOLIO.publicBucket, report, (k) => keys.ofPublished.has(k));
  report.publicRemoved = await removeAll(deps, PORTFOLIO.publicBucket, strayPublic, report);
  return report;
}
