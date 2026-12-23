import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { NAV } from "@/lib/site/config";

const root = join(__dirname, "..");
const home = readFileSync(join(root, "app/(site)/page.tsx"), "utf8");
const nextConfig = readFileSync(join(root, "next.config.ts"), "utf8");

test("every section item in the menu has a matching id on the home page", () => {
  const sections = NAV.filter((n) => n.section);
  assert.ok(sections.length >= 4);
  for (const n of sections) {
    assert.equal(n.href, `/#${n.section}`, `${n.label} is written /#id so it works from any page`);
    assert.match(home, new RegExp(`id="${n.section}"`), `home page has id="${n.section}"`);
  }
});

test("page items are plain paths that exist, and section ids are unique", () => {
  for (const n of NAV.filter((x) => !x.section)) {
    assert.ok(!n.href.includes("#"), n.label);
    assert.ok(existsSync(join(root, "app/(site)", n.href, "page.tsx")), `${n.href} has a page`);
  }
  const ids = NAV.flatMap((n) => (n.section ? [n.section] : []));
  assert.equal(new Set(ids).size, ids.length);
});

test("the folded pages are gone and their old addresses redirect to the sections", () => {
  assert.ok(!existsSync(join(root, "app/(site)/about/page.tsx")));
  assert.ok(!existsSync(join(root, "app/(site)/how-we-work/page.tsx")));
  assert.match(nextConfig, /source: "\/about", destination: "\/#about", permanent: true/);
  assert.match(nextConfig, /source: "\/how-we-work", destination: "\/#how-it-works", permanent: true/);
  const sitemap = readFileSync(join(root, "app/sitemap.ts"), "utf8");
  assert.ok(!sitemap.includes("/about") && !sitemap.includes("/how-we-work"));
});

test("nothing links to the removed pages", () => {
  for (const f of ["app/(site)/_components/site-footer.tsx", "app/(site)/services/page.tsx", "app/(site)/page.tsx", "lib/site/config.ts"]) {
    const text = readFileSync(join(root, f), "utf8");
    assert.ok(!/href="\/(about|how-we-work)"/.test(text), f);
  }
});
