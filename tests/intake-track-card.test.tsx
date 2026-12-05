import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { TrackingCard } from "@/app/track/tracking-card";
import type { TrackingView } from "@/lib/intake/tracking";

// Run WITHOUT the react-server condition (react-dom/server refuses it).
const ID = "3f2a9c1e-1111-4222-8333-444455556666";
const view = (status: TrackingView["status"], over: Partial<TrackingView> = {}): TrackingView => ({
  reference: "OLU-3F2A9C1E", status, receivedAt: "2026-11-30T23:30:00Z", updatedAt: "2026-12-01T09:05:00Z",
  emailConfirmed: false, serviceName: "IoT build", ...over,
});
const html = (v: TrackingView) => renderToStaticMarkup(<TrackingCard view={v} token={"T".repeat(43)} />);

test("card: each status says the right thing and marks the current step", () => {
  assert.match(html(view("received")), /We have your request/);
  assert.match(html(view("reviewing")), /preparing a quote/);
  assert.match(html(view("quoted")), /Your quote is ready/);
  assert.match(html(view("accepted")), /has been accepted/);
  assert.equal((html(view("reviewing")).match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(html(view("reviewing")), /aria-current="step"[^>]*>[\s\S]*?Under review/);
  const closed = html(view("closed"));
  assert.match(closed, /has been closed/);
  assert.ok(!/declined|spam/i.test(closed), "internal states are never named");
  assert.ok(!closed.includes('aria-label="Progress"'), "no progress list when closed");
});
test("card: reference, service and Lagos-time dates; nothing personal", () => {
  const h = html(view("received"));
  assert.match(h, /OLU-3F2A9C1E/);
  assert.match(h, /IoT build/);
  assert.match(h, /1 Dec 2026, 00:30/, "23:30 UTC is 00:30 in Lagos");
  assert.ok(!html(view("received", { serviceName: null })).includes("About"));
  assert.ok(!h.includes(ID));
});
test("card: the confirm box appears only while the email is unconfirmed", () => {
  assert.match(html(view("received")), /Confirm your email address/);
  assert.match(html(view("received")), /Confirm my email/);
  assert.ok(!html(view("received", { emailConfirmed: true })).includes("Confirm your email address"));
});
