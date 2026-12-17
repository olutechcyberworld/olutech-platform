import { test } from "node:test";
import assert from "node:assert/strict";
import { SWEEP_GRACE_MS, sweepPortfolio, type SweepDeps } from "../lib/portfolio/sweep";
import type { StoredEntry } from "../lib/portfolio/pipeline";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const OLD = new Date(NOW - SWEEP_GRACE_MS - 60_000).toISOString();
const YOUNG = new Date(NOW - 60_000).toISOString();
const P = "11111111-1111-4111-8111-111111111111";
const Q = "22222222-2222-4222-8222-222222222222";
const M = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

type Stored = Record<string, string | null>; // "bucket/key" -> created_at
function deps(stored: Stored, keys: { all: string[]; published: string[] } | null, opts: { failList?: string; failRemove?: boolean } = {}) {
  const removed: string[] = [];
  const d: SweepDeps = {
    now: () => NOW,
    async list(bucket, folder) {
      if (opts.failList === `${bucket}/${folder}`) return null;
      const prefix = folder === "" ? `${bucket}/` : `${bucket}/${folder}/`;
      const seen = new Map<string, StoredEntry>();
      for (const [k, at] of Object.entries(stored)) {
        if (!k.startsWith(prefix)) continue;
        const [first, ...more] = k.slice(prefix.length).split("/");
        seen.set(first, more.length ? { name: first, isFolder: true, createdAt: null } : { name: first, isFolder: false, createdAt: at });
      }
      return [...seen.values()];
    },
    async remove(bucket, paths) {
      if (opts.failRemove) return false;
      for (const p of paths) {
        removed.push(`${bucket}/${p}`);
        delete stored[`${bucket}/${p}`];
      }
      return true;
    },
    async mediaKeys() {
      return keys ? { all: new Set(keys.all), ofPublished: new Set(keys.published) } : null;
    },
  };
  return { d, removed, stored };
}

test("old holding files go, young ones stay (they may be mid-upload)", async () => {
  const t = deps(
    { [`portfolio-private/_incoming/${P}/old`]: OLD, [`portfolio-private/_incoming/${P}/young`]: YOUNG },
    { all: [], published: [] },
  );
  const r = await sweepPortfolio(t.d);
  assert.deepEqual(t.removed, [`portfolio-private/_incoming/${P}/old`]);
  assert.equal(r.incomingRemoved, 1);
  assert.equal(r.failed, false);
});

test("private masters with no picture row are removed once old; recorded and young ones stay", async () => {
  const kept = `${P}/${M(1)}.webp`;
  const orphan = `${P}/${M(2)}.webp`;
  const youngOrphan = `${P}/${M(3)}.webp`;
  const t = deps(
    { [`portfolio-private/${kept}`]: OLD, [`portfolio-private/${orphan}`]: OLD, [`portfolio-private/${youngOrphan}`]: YOUNG },
    { all: [kept], published: [] },
  );
  const r = await sweepPortfolio(t.d);
  assert.deepEqual(t.removed, [`portfolio-private/${orphan}`]);
  assert.equal(r.privateRemoved, 1);
});

test("public copies are kept only for pictures of PUBLISHED projects", async () => {
  const live = `${P}/${M(1)}.webp`;
  const draftOld = `${Q}/${M(2)}.webp`; // copy of a draft project, abandoned
  const draftYoung = `${Q}/${M(3)}.webp`; // a publish in progress
  const unknown = `${Q}/${M(4)}.webp`;
  const t = deps(
    {
      [`portfolio-public/${live}`]: OLD,
      [`portfolio-public/${draftOld}`]: OLD,
      [`portfolio-public/${draftYoung}`]: YOUNG,
      [`portfolio-public/${unknown}`]: OLD,
    },
    { all: [live, draftOld, draftYoung], published: [live] },
  );
  const r = await sweepPortfolio(t.d);
  assert.deepEqual(t.removed.sort(), [`portfolio-public/${draftOld}`, `portfolio-public/${unknown}`].sort());
  assert.equal(r.publicRemoved, 2);
  assert.ok(`portfolio-public/${live}` in t.stored && `portfolio-public/${draftYoung}` in t.stored);
});

test("a file with an unknown age is never deleted", async () => {
  const t = deps({ [`portfolio-public/${P}/${M(9)}.webp`]: null }, { all: [], published: [] });
  await sweepPortfolio(t.d);
  assert.deepEqual(t.removed, []);
});

test("if the database cannot be read, nothing in the masters or public buckets is deleted and the run is marked failed", async () => {
  const t = deps({ [`portfolio-public/${P}/${M(1)}.webp`]: OLD, [`portfolio-private/${P}/${M(1)}.webp`]: OLD }, null);
  const r = await sweepPortfolio(t.d);
  assert.deepEqual(t.removed, []);
  assert.equal(r.failed, true);
});

test("a failed listing or removal marks the run failed instead of looking healthy", async () => {
  let t = deps({ [`portfolio-public/${P}/${M(1)}.webp`]: OLD }, { all: [], published: [] }, { failRemove: true });
  assert.equal((await sweepPortfolio(t.d)).failed, true);
  t = deps({ [`portfolio-public/${P}/${M(1)}.webp`]: OLD }, { all: [], published: [] }, { failList: "portfolio-public/" });
  const r = await sweepPortfolio(t.d);
  assert.equal(r.failed, true);
  assert.deepEqual(t.removed, []);
});

test("the holding folder is never treated as a picture folder", async () => {
  const t = deps({ [`portfolio-private/_incoming/${P}/x`]: OLD }, { all: [], published: [] });
  await sweepPortfolio(t.d);
  // removed once, as an interrupted upload, not twice as an orphan master
  assert.equal(t.removed.length, 1);
});
