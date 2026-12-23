import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "@/lib/auth/session-timing";
import { sessionClock } from "@/lib/auth/policy";

const T0 = 1_800_000_000;
const clock = sessionClock({ role: "admin", started: T0, seen: T0 }, T0)!;
const at = (minutesIn: number, idleMin: number) => decide(clock, T0 + minutesIn * 60, idleMin * 60);

test("an active person early in the hour sees nothing", () => {
  assert.deepEqual(at(5, 0), { kind: "none" });
  assert.deepEqual(at(30, 13.9), { kind: "none" });
});

test("idle: the question comes at 14 minutes, with a minute to answer, and the session ends at 15", () => {
  assert.deepEqual(at(20, 14), { kind: "warn", remaining: 60 });
  assert.deepEqual(at(20, 14.5), { kind: "warn", remaining: 30 });
  const late = at(20, 14.99);
  assert.equal(late.kind, "warn");
  assert.ok(late.kind === "warn" && Math.abs(late.remaining - 0.6) < 1e-6);
  assert.deepEqual(at(20, 15), { kind: "end" });
  assert.deepEqual(at(20, 40), { kind: "end" });
});

test("total: nobody is cut off without a prompt; the code request starts 10 minutes before the hour", () => {
  assert.deepEqual(at(49.9, 0), { kind: "none" });
  assert.deepEqual(at(50, 0), { kind: "stepup", remaining: 600 });
  assert.deepEqual(at(59, 0), { kind: "stepup", remaining: 60 });
  assert.deepEqual(at(60, 0), { kind: "end" });
  assert.deepEqual(at(75, 0), { kind: "end" });
});

test("the code request wins over the idle question, and the hour wins over everything", () => {
  assert.deepEqual(at(55, 14.5), { kind: "stepup", remaining: 300 });
  assert.deepEqual(at(55, 15.5), { kind: "stepup", remaining: 300 }, "the hour is nearer than the idle limit, so the code is asked first");
  assert.deepEqual(at(61, 0), { kind: "end" });
});

test("a correct code starts a new hour: the same moment then shows nothing", () => {
  const renewed = sessionClock({ role: "admin", started: T0 + 55 * 60, seen: T0 + 55 * 60 }, T0 + 55 * 60)!;
  assert.deepEqual(decide(renewed, T0 + 56 * 60, 60), { kind: "none" });
  assert.deepEqual(decide(renewed, T0 + 106 * 60, 0), { kind: "stepup", remaining: 540 + 0 });
});

test("the server clock decides, not the laptop's: skew shifts both sides equally", () => {
  const skewMs = 7 * 60 * 1000; // device 7 minutes behind
  const serverNow = (Date.now() + skewMs) / 1000;
  const c = sessionClock({ role: "admin", started: Math.floor(serverNow) - 3000, seen: Math.floor(serverNow) }, Math.floor(serverNow))!;
  assert.equal(decide(c, serverNow, 0).kind, "stepup");
});
