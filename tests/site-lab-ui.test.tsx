/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment -- loose typing is fine for test doubles */
// @ts-nocheck -- needs dev-only libraries (jsdom, testing-library); see lib/intake/README.md. Skipping the type check keeps `next build` safe without them.
import { test, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body><div class='lab'></div></body></html>", { url: "http://localhost:3000/", pretendToBeVisual: true });
const w = dom.window as any;
const g = globalThis as any;
for (const k of ["window", "document", "HTMLElement", "Node", "Event", "MouseEvent", "MutationObserver", "getComputedStyle", "SVGElement", "KeyboardEvent"]) {
  Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
}
Object.defineProperty(g, "navigator", { value: w.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;
// next/link reads self.requestIdleCallback in the browser.
Object.defineProperty(g, "self", { value: w, configurable: true, writable: true });
// jsdom has no matchMedia: pretend the visitor has no reduced-motion preference and uses a mouse.
w.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });

let render: any, screen: any, fireEvent: any, cleanup: any, act: any;
let ServiceFinder: any, MotionToggle: any, Typewriter: any;
before(async () => {
  ({ render, screen, fireEvent, cleanup, act } = await import("@testing-library/react"));
  ({ ServiceFinder, MotionToggle, Typewriter } = await import("@/app/(site)/_components/interactive"));
});
afterEach(() => {
  cleanup();
  document.querySelector(".lab")?.removeAttribute("data-paused");
});

test("the finder names the service and opens the request form preset to it", () => {
  render(<ServiceFinder />);
  assert.match(document.body.textContent, /Choose the line that sounds closest/);
  fireEvent.click(screen.getByLabelText("My circuit is not working"));
  assert.ok(screen.getByRole("heading", { name: "Guided fault isolation" }));
  const request = screen.getByRole("link", { name: "Request this service" });
  assert.equal(request.getAttribute("href"), "/request?service=guided-fault-isolation");
  const details = screen.getByRole("link", { name: "See the details" });
  assert.equal(details.getAttribute("href"), "/services#debugging");
});

test("the finder offers ten plain-language problems as one radio group", () => {
  render(<ServiceFinder />);
  assert.equal(screen.getAllByRole("radio").length, 10);
});

test("the pause control sets data-paused on the page wrapper and changes its label", () => {
  render(<MotionToggle />);
  const lab = document.querySelector(".lab");
  const button = screen.getByRole("button", { name: "Pause animations" });
  assert.equal(button.getAttribute("aria-pressed"), null, "the label changes, so aria-pressed is not used");
  fireEvent.click(button);
  assert.ok(lab.hasAttribute("data-paused"));
  assert.ok(screen.getByRole("button", { name: "Play animations" }));
  fireEvent.click(screen.getByRole("button"));
  assert.ok(!lab.hasAttribute("data-paused"));
});

test("the typewriter renders the first phrase in full, with one plain sentence for screen readers", () => {
  const { container } = render(<Typewriter prefix="Engineering support for" phrases={["embedded firmware.", "IoT dashboards."]} summary="Engineering support for embedded firmware and IoT dashboards." />);
  assert.match(container.querySelector(".visually-hidden").textContent, /Engineering support for embedded firmware and IoT/);
  assert.equal(container.querySelector(".typed-text").textContent, "embedded firmware.");
  assert.equal(container.querySelector("[aria-hidden='true']") !== null, true);
});

test("while paused the typewriter holds a complete phrase", () => {
  const { container } = render(<Typewriter prefix="x" phrases={["alpha.", "beta."]} summary="x" />);
  act(() => {
    document.querySelector(".lab").setAttribute("data-paused", "");
    window.dispatchEvent(new window.Event("lab-motion"));
  });
  assert.equal(container.querySelector(".typed-text").textContent, "alpha.");
});
