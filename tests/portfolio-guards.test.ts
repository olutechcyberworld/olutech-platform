import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The portfolio actions use the SERVER key for storage, which bypasses row-level
// security. The admin check is therefore the only guard in front of it. This test
// reads the source and fails if any exported action touches storage, the
// pipeline or the database before it has called getAdminContext(), or has no
// refusal for a missing admin.

const root = join(__dirname, "..");
const src = readFileSync(join(root, "app/admin/projects/actions.ts"), "utf8");
const exported = src.split(/\nexport async function /).slice(1);

const DANGEROUS = ["realStorage(", "realDb(", "ctx.db", "prepareUpload(", "attachImage(", "attachPoster(", "removeMedia("];

test("every portfolio server action checks for the admin before doing anything else", () => {
  assert.ok(exported.length >= 8, `expected the actions to be found, got ${exported.length}`);
  for (const fn of exported) {
    const name = fn.slice(0, fn.indexOf("("));
    const body = fn.slice(fn.indexOf("{"));
    const guard = body.indexOf("await getAdminContext()");
    assert.ok(guard >= 0, `${name} never calls getAdminContext()`);
    const firstUse = Math.min(...DANGEROUS.map((d) => (body.includes(d) ? body.indexOf(d) : Infinity)));
    assert.ok(guard < firstUse, `${name} uses storage or the database before the admin check`);
    const after = body.slice(guard, guard + 160);
    assert.match(after, /if \(!ctx\) (notFound\(\)|return \{ ok: false)/, `${name} does not refuse when there is no admin`);
  }
});

test("the media route checks for the admin first", () => {
  const route = readFileSync(join(root, "app/admin/projects/[id]/media/[mediaId]/route.ts"), "utf8");
  const guard = route.indexOf("await getAdminContext()");
  assert.ok(guard >= 0);
  assert.ok(guard < route.indexOf("ctx.db"), "database used before the admin check");
  assert.match(route.slice(guard, guard + 120), /if \(!ctx\) return notFound\(\)/);
});

test("the server key is only created inside the portfolio adapter", () => {
  const files = ["app/admin/projects/actions.ts", "app/admin/projects/page.tsx", "app/admin/projects/[id]/page.tsx", "app/admin/projects/new/page.tsx"];
  for (const f of files) {
    assert.ok(!readFileSync(join(root, f), "utf8").includes("getSupabaseSecretKey"), `${f} must not read the secret key`);
  }
});
