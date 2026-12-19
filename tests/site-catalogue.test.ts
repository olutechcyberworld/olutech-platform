import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ALL_CATALOGUE_SERVICES, CATALOGUE, FINDER_JOBS, groupOfSlug } from "@/lib/site/catalogue";
import { SCHEDULE } from "@/lib/site/schedule";
import { BRAND, NAV, SCHEDULE_PATH, whatsappLink } from "@/lib/site/config";

const root = join(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(name)) out.push(p);
  }
  return out;
}

test("the catalogue has four groups and ten services with unique, valid slugs", () => {
  assert.equal(CATALOGUE.length, 4);
  assert.equal(ALL_CATALOGUE_SERVICES.length, 10);
  const slugs = ALL_CATALOGUE_SERVICES.map((s) => s.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.match(s, /^[a-z0-9-]+$/, s); // same rule as the services table
  assert.deepEqual(CATALOGUE.map((g) => g.key), ["firmware", "circuits", "debugging", "prototyping"]);
});

test("every service has a name, a summary and a note, and the prototyping group is the hybrid one", () => {
  for (const s of ALL_CATALOGUE_SERVICES) {
    assert.ok(s.name.length > 3 && s.summary.length > 20 && s.note.length > 10, s.slug);
  }
  assert.deepEqual(CATALOGUE.filter((g) => g.mode === "Hybrid").map((g) => g.key), ["prototyping"]);
});

test("the seed file adds exactly the catalogue slugs, with matching names", () => {
  const sql = readFileSync(join(root, "supabase/seed-services-catalogue.sql"), "utf8");
  const insert = sql.slice(sql.indexOf("insert into public.services"), sql.indexOf("on conflict"));
  const seeded = [...insert.matchAll(/^\s+\('([a-z0-9-]+)',\n\s+'((?:[^']|'')+)',/gm)].map((m) => [m[1], m[2].replace(/''/g, "'")]);
  assert.deepEqual(
    seeded.map((r) => r[0]).sort(),
    ALL_CATALOGUE_SERVICES.map((s) => s.slug).sort(),
  );
  for (const [slug, name] of seeded) {
    assert.equal(name, ALL_CATALOGUE_SERVICES.find((s) => s.slug === slug)?.name, slug);
  }
  assert.match(sql, /on conflict \(slug\) do nothing/);
  for (const old of ["hardware-firmware-build", "iot-edge-ai", "project-documentation", "diagrams-system-design"]) {
    assert.ok(sql.includes(`'${old}'`), `retires ${old}`);
  }
});

test("every finder line points at a real service, and every service can be found", () => {
  for (const j of FINDER_JOBS) assert.ok(groupOfSlug(j.slug), j.slug);
  const reachable = new Set(FINDER_JOBS.map((j) => j.slug));
  for (const s of ALL_CATALOGUE_SERVICES) assert.ok(reachable.has(s.slug), `${s.slug} has no finder line`);
});

test("the schedule has the two sections the footer and request form link to", () => {
  assert.deepEqual(SCHEDULE.map((s) => s.id), ["privacy", "service-terms"]);
  const text = SCHEDULE.flatMap((s) => s.items.map((i) => i.text)).join(" ");
  assert.match(text, /50 percent deposit/);
  assert.match(text, /within 14 days after delivery/);
  assert.match(text, /6 months/);
  assert.match(text, /deleted after 48 hours/);
});

test("brand: the platform names itself Digital Lab and the old names are gone from public code", () => {
  assert.equal(BRAND.name, "Olutech Digital Lab");
  assert.equal(BRAND.umbrella, "Olutech DigitalHub");
  assert.equal(SCHEDULE_PATH, "/schedule");
  assert.ok(NAV.every((n) => n.href.startsWith("/")));
  const files = [...walk(join(root, "app")), ...walk(join(root, "lib"))];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    assert.ok(!/Olutech Cyberworld|Innovation ?Hub/i.test(text), `old brand name in ${f}`);
  }
});

test("house style: no em dashes in anything a visitor can read, and no 'students and small teams'", () => {
  const files = [
    ...walk(join(root, "app/(site)")),
    ...walk(join(root, "lib/site")),
    join(root, "lib/intake/copy.ts"),
    join(root, "lib/email/templates.ts"),
  ];
  for (const f of files) {
    if (f.endsWith(".css")) continue;
    const text = readFileSync(f, "utf8");
    assert.ok(!text.includes("\u2014"), `em dash in ${f}`);
    assert.ok(!/students and small teams/i.test(text), `old audience wording in ${f}`);
  }
});

test("the WhatsApp link needs a plausible number", () => {
  const saved = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  try {
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = "";
    assert.equal(whatsappLink("hi"), null);
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = "+234 701 000 0000";
    assert.equal(whatsappLink("hi there"), "https://wa.me/2347010000000?text=hi%20there");
  } finally {
    if (saved === undefined) delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
    else process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = saved;
  }
});
