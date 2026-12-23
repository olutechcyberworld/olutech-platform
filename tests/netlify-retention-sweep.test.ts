import { test } from "node:test";
import assert from "node:assert/strict";
// The scheduled function is an .mts file that Netlify builds itself; TypeScript
// does not accept the extension in an import, and the test runner does.
// @ts-expect-error TS5097
import sweep, { config } from "../netlify/functions/retention-sweep.mts";

const SECRET = "cron-value-do-not-leak-123";
type Call = { url: string; init: RequestInit };

function withEnv(env: Record<string, string | undefined>, fetchImpl: typeof fetch, run: () => Promise<void>) {
  const saved = { site: process.env.NEXT_PUBLIC_SITE_URL, secret: process.env.CRON_SECRET, fetch: globalThis.fetch, err: console.error, log: console.log };
  const lines: string[] = [];
  process.env.NEXT_PUBLIC_SITE_URL = env.site as string;
  process.env.CRON_SECRET = env.secret as string;
  if (env.site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  if (env.secret === undefined) delete process.env.CRON_SECRET;
  globalThis.fetch = fetchImpl;
  console.error = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  console.log = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  return run().then(() => lines).finally(() => {
    if (saved.site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL; else process.env.NEXT_PUBLIC_SITE_URL = saved.site;
    if (saved.secret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = saved.secret;
    globalThis.fetch = saved.fetch; console.error = saved.err; console.log = saved.log;
  });
}

test("schedule is every six hours at a quarter past", () => assert.equal(config.schedule, "15 */6 * * *"));

test("calls the sweep endpoint with the bearer secret over https", async () => {
  const calls: Call[] = [];
  const f = (async (url: URL, init: RequestInit) => { calls.push({ url: String(url), init }); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
  const logs = await withEnv({ site: "https://olutechworld.com", secret: SECRET }, f, async () => {
    const r = await sweep();
    assert.equal(r.status, 200);
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://olutechworld.com/api/cron/retention-sweep");
  assert.equal(calls[0].init.method, "POST");
  assert.equal((calls[0].init.headers as Record<string, string>).authorization, `Bearer ${SECRET}`);
  assert.equal(logs.join("\n").includes("do-not-leak"), false, "the secret is never logged");
});

test("a site address with a path or trailing slash still reaches the right endpoint", async () => {
  const calls: Call[] = [];
  const f = (async (url: URL, init: RequestInit) => { calls.push({ url: String(url), init }); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
  await withEnv({ site: "https://olutechworld.com/", secret: SECRET }, f, async () => { await sweep(); });
  assert.equal(calls[0].url, "https://olutechworld.com/api/cron/retention-sweep");
});

test("missing settings: answers 500, calls nothing, logs no secret", async () => {
  let called = 0;
  const f = (async () => { called++; return new Response("{}"); }) as unknown as typeof fetch;
  for (const env of [{ site: undefined, secret: SECRET }, { site: "https://olutechworld.com", secret: undefined }, { site: "", secret: "" }]) {
    const logs = await withEnv(env, f, async () => { assert.equal((await sweep()).status, 500); });
    assert.equal(logs.join("\n").includes("do-not-leak"), false);
  }
  assert.equal(called, 0);
});

test("never sends the secret over plain http or to a malformed address", async () => {
  let called = 0;
  const f = (async () => { called++; return new Response("{}"); }) as unknown as typeof fetch;
  for (const site of ["http://olutechworld.com", "http://localhost:3000", "ftp://x.co", "not a url"]) {
    await withEnv({ site, secret: SECRET }, f, async () => { assert.equal((await sweep()).status, 500, site); });
  }
  assert.equal(called, 0);
});

test("a failing or unreachable application answers 502 and leaks nothing", async () => {
  const bad = (async () => new Response("boom", { status: 500 })) as unknown as typeof fetch;
  await withEnv({ site: "https://olutechworld.com", secret: SECRET }, bad, async () => { assert.equal((await sweep()).status, 502); });

  const down = (async () => { throw new Error(`connect failed with ${SECRET}`); }) as unknown as typeof fetch;
  const logs = await withEnv({ site: "https://olutechworld.com", secret: SECRET }, down, async () => { assert.equal((await sweep()).status, 502); });
  assert.equal(logs.join("\n").includes("do-not-leak"), false, "error text is never logged");

});
