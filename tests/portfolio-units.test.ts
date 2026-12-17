import { test } from "node:test";
import assert from "node:assert/strict";
import { isUuid, parseTags, projectInput, slugify, videoInput } from "../lib/portfolio/schemas";

const base = {
  title: "Smart energy meter",
  slug: "smart-energy-meter",
  problem: "",
  outcome: "Reads and reports energy use.",
  tags: ["ESP32"],
  serviceId: "",
  consentBasis: "own_work",
  consentNote: "",
};

test("slugify makes safe lowercase addresses", () => {
  assert.equal(slugify("Smart Energy: ESP32 Edition!"), "smart-energy-esp32-edition");
  assert.equal(slugify("  Café & Bar  "), "cafe-and-bar");
  assert.equal(slugify("---"), "");
  assert.equal(slugify("a".repeat(120)).length, 80);
  assert.match(slugify("Ünï cødé"), /^[a-z0-9-]*$/);
});

test("tags are trimmed, de-duplicated and kept in order", () => {
  assert.deepEqual(parseTags(" ESP32, IoT ,esp32,, low   power "), ["ESP32", "IoT", "low power"]);
  assert.deepEqual(parseTags(""), []);
});

test("a valid project passes and blanks become null", () => {
  const r = projectInput.safeParse(base);
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal(r.data.problem, null);
    assert.equal(r.data.serviceId, null);
    assert.equal(r.data.consentNote, null);
  }
});

test("project rules: title, slug, outcome, tags and consent", () => {
  const bad = (patch: object) => projectInput.safeParse({ ...base, ...patch }).success;
  assert.equal(bad({ title: "ab" }), false);
  assert.equal(bad({ slug: "Has Spaces" }), false);
  assert.equal(bad({ slug: "double--hyphen" }), false);
  assert.equal(bad({ slug: "-leading" }), false);
  assert.equal(bad({ outcome: "short" }), false);
  assert.equal(bad({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }), false);
  assert.equal(bad({ serviceId: "not-a-uuid" }), false);
  assert.equal(bad({ consentBasis: "order" }), false, "the order basis cannot be set by hand");
  assert.equal(bad({ consentBasis: "something" }), false);
  assert.equal(bad({ consentBasis: "legacy_client_permission", consentNote: "" }), false, "legacy permission needs a note");
  assert.equal(bad({ consentBasis: "legacy_client_permission", consentNote: "WhatsApp, 3 Dec 2026" }), true);
});

test("video links must be YouTube", () => {
  assert.equal(videoInput.safeParse({ url: "https://youtu.be/dQw4w9WgXcQ", caption: "" }).success, true);
  assert.equal(videoInput.safeParse({ url: "https://vimeo.com/123", caption: "" }).success, false);
  assert.equal(videoInput.safeParse({ url: "javascript:alert(1)", caption: "" }).success, false);
});

test("isUuid", () => {
  assert.equal(isUuid("11111111-1111-4111-8111-111111111111"), true);
  assert.equal(isUuid("nope"), false);
  assert.equal(isUuid(null), false);
});
