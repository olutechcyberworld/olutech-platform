import { createHmac } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  landingTarget, limitsFor, MFA_ROLES, postSignInPath, requiresMfa, roleHome, SESSION_LIMITS,
  sessionClock, staffAreaFor, stampVerdict, type Stamp,
} from "@/lib/auth/policy";
import { candidateFactors } from "@/lib/auth/totp";
import { readStamp, signStamp, stampSecret } from "@/lib/auth/stamp";

const SECRET = "s".repeat(40);
const T0 = 1_800_000_000;

test("admins land on /admin, everyone else on their dashboard", () => {
  assert.equal(roleHome("admin"), "/admin");
  assert.equal(roleHome("client"), "/dashboard");
  assert.equal(roleHome("contributor"), "/dashboard");
  assert.equal(roleHome(null), "/dashboard");
});

test("no stated destination means 'my own home'; a stated one is kept; unsafe ones are dropped", () => {
  assert.equal(landingTarget("admin", undefined), "/admin");
  assert.equal(landingTarget("admin", "/dashboard"), "/admin");
  assert.equal(landingTarget("admin", "/admin/clients"), "/admin/clients");
  assert.equal(landingTarget("admin", "/request?service=x"), "/request?service=x");
  assert.equal(landingTarget("client", "/dashboard"), "/dashboard");
  for (const bad of ["//evil.example", "https://evil.example", "/\\evil", "/auth/mfa", "/login"]) {
    assert.equal(landingTarget("admin", bad), "/admin", bad);
    assert.equal(landingTarget("client", bad), "/dashboard", bad);
  }
});

test("staff must pass the authenticator step before they land anywhere", () => {
  assert.equal(postSignInPath("admin", undefined, "aal2"), "/admin");
  assert.equal(postSignInPath("admin", undefined, "aal1"), "/auth/mfa?next=%2Fadmin");
  assert.equal(postSignInPath("admin", undefined, null), "/auth/mfa?next=%2Fadmin");
  assert.equal(postSignInPath("admin", "/admin/requests?tab=all", "aal1"), "/auth/mfa?next=%2Fadmin%2Frequests%3Ftab%3Dall");
  assert.equal(postSignInPath("admin", "/request", "aal1"), "/auth/mfa?next=%2Frequest");
  assert.equal(postSignInPath("contributor", undefined, "aal1"), "/auth/mfa?next=%2Fdashboard");
  assert.equal(postSignInPath("contributor", undefined, "aal2"), "/dashboard");
  assert.equal(postSignInPath("client", undefined, "aal1"), "/dashboard");
  assert.equal(postSignInPath(null, undefined, "aal1"), "/dashboard");
});

test("the second factor is required for admin and contributor only", () => {
  assert.deepEqual([...MFA_ROLES].sort(), ["admin", "contributor"]);
  assert.equal(requiresMfa("admin"), true);
  assert.equal(requiresMfa("contributor"), true);
  assert.equal(requiresMfa("client"), false);
  assert.equal(requiresMfa(null), false);
});

test("session limits: 15 minutes idle, 1 hour in total, boundaries exact, allowance for the page's reporting delay", () => {
  assert.equal(limitsFor("client"), null);
  assert.equal(limitsFor(null), null);
  const a = SESSION_LIMITS.admin!;
  assert.equal(a.idleSeconds, 900);
  assert.equal(a.idleWarnSeconds, 840);
  assert.equal(a.absoluteSeconds, 3600);
  assert.equal(a.stepUpLeadSeconds, 600);
  assert.ok(a.idleWarnSeconds < a.idleSeconds, "the prompt comes before the limit");
  assert.ok(a.stepUpLeadSeconds < a.absoluteSeconds);
  assert.deepEqual(SESSION_LIMITS.contributor, a);
  const mk = (started: number, seen: number): Stamp => ({ role: "admin", started, seen });
  const limit = a.idleSeconds + a.idleAllowanceSeconds; // 960
  assert.equal(stampVerdict(mk(T0, T0), T0 + 10), "ok");
  assert.equal(stampVerdict(mk(T0, T0 + 100), T0 + 100 + 900), "ok", "15 minutes idle: the page's own prompt ends it, not the server yet");
  assert.equal(stampVerdict(mk(T0, T0 + 100), T0 + 100 + limit - 1), "ok");
  assert.equal(stampVerdict(mk(T0, T0 + 100), T0 + 100 + limit), "idle");
  assert.equal(stampVerdict(mk(T0, T0 + 3000), T0 + 3599), "ok");
  assert.equal(stampVerdict(mk(T0, T0 + 3500), T0 + 3600), "too_old");
  // Absolute wins over idle: constant activity does not extend a session past the hour.
  assert.equal(stampVerdict(mk(T0, T0 + 3590), T0 + 3605), "too_old");
  assert.equal(stampVerdict({ role: "client", started: 1, seen: 1 }, T0), "ok");
});

test("the browser clock carries everything the prompts need", () => {
  const c = sessionClock({ role: "admin", started: T0, seen: T0 + 30 }, T0 + 60)!;
  assert.deepEqual(c, { now: T0 + 60, started: T0, seen: T0 + 30, idleSeconds: 900, idleWarnSeconds: 840, absoluteSeconds: 3600, stepUpLeadSeconds: 600 });
  assert.equal(sessionClock({ role: "client", started: T0, seen: T0 }, T0), null);
});

test("a code is tried on the right authenticators: any confirmed one to sign in, only the new one to add a device", () => {
  const list = {
    all: [{ id: "A", status: "verified" }, { id: "B", status: "verified" }, { id: "N", status: "unverified" }],
    totp: [{ id: "A" }, { id: "B" }],
  };
  assert.deepEqual(candidateFactors(list, "A"), ["A", "B"]);
  assert.deepEqual(candidateFactors(list, "B"), ["B", "A"]);
  assert.deepEqual(candidateFactors(list, "N"), ["N"], "a new device is confirmed only by its own code");
  assert.equal(candidateFactors(list, "someone-elses"), null);
});

test("staff areas are matched by whole path segments", () => {
  assert.equal(staffAreaFor("/admin")?.prefix, "/admin");
  assert.equal(staffAreaFor("/admin/requests/abc")?.prefix, "/admin");
  assert.equal(staffAreaFor("/contributor/jobs")?.prefix, "/contributor");
  assert.equal(staffAreaFor("/administrator"), null);
  assert.equal(staffAreaFor("/adminx/y"), null);
  assert.equal(staffAreaFor("/dashboard"), null);
  assert.deepEqual(staffAreaFor("/admin")?.roles, ["admin"]);
});

test("a signed stamp reads back, and any change to it is refused", () => {
  const s: Stamp = { role: "admin", started: T0, seen: T0 + 5 };
  const v = signStamp(s, SECRET);
  assert.match(v, /^v1\.admin\.1800000000\.1800000005\.[0-9a-f]{64}$/);
  assert.deepEqual(readStamp(v, SECRET), s);

  const [ver, role, started, seen, mac] = v.split(".");
  const tampered = [
    [ver, "client", started, seen, mac], // other role
    [ver, role, String(Number(started) + 1), seen, mac], // other start
    [ver, role, started, String(Number(seen) + 1), mac], // other last-seen
    [ver, role, started, seen, mac.replace(/.$/, mac.endsWith("0") ? "1" : "0")], // flipped signature bit
    ["v2", role, started, seen, mac],
    [ver, "root", started, seen, mac],
  ].map((p) => p.join("."));
  for (const t of tampered) assert.equal(readStamp(t, SECRET), null, t);
  // A client stamp re-labelled as admin must fail even though the shape is valid.
  const client = signStamp({ role: "client", started: T0, seen: T0 }, SECRET);
  assert.equal(readStamp(client.replace(".client.", ".admin."), SECRET), null);
});

test("a stamp made with another key, no key, or garbage is refused", () => {
  const v = signStamp({ role: "admin", started: T0, seen: T0 }, SECRET);
  assert.equal(readStamp(v, "x".repeat(40)), null);
  assert.equal(readStamp(v, null), null);
  assert.equal(readStamp(v, ""), null);
  for (const junk of [undefined, null, "", "v1", "v1.admin", "a.b.c.d.e", "v1.admin.1.2.zz", `${v}.extra`, "v1.admin.-1.2." + "0".repeat(64), "v1.admin.1e9.2." + "0".repeat(64)]) {
    assert.equal(readStamp(junk as string | null | undefined, SECRET), null, String(junk));
  }
});

test("the signing key must be at least 32 characters", () => {
  const saved = process.env.INTAKE_HMAC_SECRET;
  try {
    delete process.env.INTAKE_HMAC_SECRET;
    assert.equal(stampSecret(), null);
    process.env.INTAKE_HMAC_SECRET = "short";
    assert.equal(stampSecret(), null);
    process.env.INTAKE_HMAC_SECRET = SECRET;
    assert.equal(stampSecret(), SECRET);
  } finally {
    if (saved === undefined) delete process.env.INTAKE_HMAC_SECRET;
    else process.env.INTAKE_HMAC_SECRET = saved;
  }
});

test("a stamp for the idle check is not accepted as one for the intake form's own signatures", () => {
  // Same key, different message prefix: the stamp's signature cannot be reused elsewhere.
  const mac = createHmac("sha256", SECRET).update(`admin:${T0}:${T0}`).digest("hex");
  assert.equal(readStamp(`v1.admin.${T0}.${T0}.${mac}`, SECRET), null);
});
