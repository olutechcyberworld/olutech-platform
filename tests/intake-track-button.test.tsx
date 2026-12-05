/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment -- loose typing is fine for test doubles */
// @ts-nocheck -- needs dev-only libraries (jsdom, testing-library); see lib/intake/README.md. Skipping the type check keeps `next build` safe without them.
import { test, before, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3000/track/x", pretendToBeVisual: true });
const w = dom.window as any;
const g = globalThis as any;
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Node", "Event", "MouseEvent", "MutationObserver", "getComputedStyle", "SVGElement", "KeyboardEvent"]) {
  Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
}
Object.defineProperty(g, "navigator", { value: w.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;

let render: any, screen: any, fireEvent: any, waitFor: any, cleanup: any, ConfirmEmailButton: any;
before(async () => {
  ({ render, screen, fireEvent, waitFor, cleanup } = await import("@testing-library/react"));
  ({ ConfirmEmailButton } = await import("@/app/track/confirm-email-button"));
});

let calls: any[] = []; let status = 200; let hang: (() => void) | null = null; let throwNet = false;
beforeEach(() => {
  calls = []; status = 200; hang = null; throwNet = false;
  g.fetch = async (url: string, init: any) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) });
    if (throwNet) throw new Error("offline");
    if (hang) await new Promise<void>((r) => { hang = r; });
    return new Response("{}", { status });
  };
});
afterEach(() => cleanup());
const btn = () => screen.getByRole("button") as HTMLButtonElement;

test("pressing the button sends a POST with the token, then reports done", async () => {
  let done = 0;
  render(<ConfirmEmailButton token={"T".repeat(43)} onDone={() => { done++; }} />);
  assert.equal(btn().textContent, "Confirm my email");
  assert.equal(calls.length, 0, "nothing happens on page load, only on a press");
  fireEvent.click(btn());
  await waitFor(() => assert.equal(done, 1));
  assert.equal(calls[0].url, "/api/requests/track/confirm");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls[0].body, { token: "T".repeat(43) });
});
test("while working the button is off, so a double press cannot send twice", async () => {
  let done = 0; hang = () => {};
  render(<ConfirmEmailButton token={"T".repeat(43)} onDone={() => { done++; }} />);
  fireEvent.click(btn());
  await waitFor(() => assert.equal(btn().disabled, true));
  assert.equal(btn().textContent, "Confirming...");
  fireEvent.click(btn());
  assert.equal(calls.length, 1);
  hang(); await waitFor(() => assert.equal(done, 1));
});
test("a refusal or a network failure shows one plain message and does not report done", async () => {
  for (const mode of ["status", "net"]) {
    cleanup(); calls = []; let done = 0;
    if (mode === "status") status = 404; else throwNet = true;
    render(<ConfirmEmailButton token={"T".repeat(43)} onDone={() => { done++; }} />);
    fireEvent.click(btn());
    await waitFor(() => assert.match(screen.getByRole("alert").textContent, /could not confirm it right now/));
    assert.equal(done, 0, mode);
    assert.equal(btn().disabled, false, "can try again");
  }
});
